import { useCallback, useEffect, useRef, useState } from 'react';

import type { WrappedResponseV1 } from '../../../shared/contracts';
import { analytics } from '../../lib/analytics';
import { ApiClientError, getWrappedReport, isApiRequestAborted } from '../../lib/apiClient';

export type WrappedReportState =
  | { status: 'loading' }
  | { status: 'success'; data: WrappedResponseV1 }
  | { status: 'error'; code: ApiClientError['code']; retryAfterSeconds?: number };

export interface UseWrappedReportResult {
  state: WrappedReportState;
  retry: () => void;
}

/** Fetches one wrapped report, discarding any response that no longer matches the current username. */
export function useWrappedReport(username: string): UseWrappedReportResult {
  const [state, setState] = useState<WrappedReportState>({ status: 'loading' });
  const [retryToken, setRetryToken] = useState(0);
  const latestUsername = useRef(username);
  latestUsername.current = username;

  useEffect(() => {
    if (!username) return;

    const controller = new AbortController();
    setState({ status: 'loading' });

    getWrappedReport(username, { signal: controller.signal })
      .then((data) => {
        if (latestUsername.current !== username) return;
        setState({ status: 'success', data });
        analytics.track({ name: 'wrapped_generated', payload: {} });
      })
      .catch((error: unknown) => {
        if (isApiRequestAborted(error)) return;
        if (latestUsername.current !== username) return;

        if (error instanceof ApiClientError) {
          setState({ status: 'error', code: error.code, retryAfterSeconds: error.retryAfterSeconds });
          return;
        }
        setState({ status: 'error', code: 'UNKNOWN_ERROR' });
      });

    return () => controller.abort();
  }, [username, retryToken]);

  const retry = useCallback(() => setRetryToken((token) => token + 1), []);

  return { state, retry };
}
