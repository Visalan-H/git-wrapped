import axios, { type AxiosInstance } from 'axios';

import {
  githubUsernameSchema,
  publicApiErrorSchema,
  type PublicApiError,
  wrappedResponseV1Schema,
  type WrappedResponseV1,
} from '../../shared/contracts';
import { PUBLIC_API_ERROR_MESSAGES } from '../../shared/constants';
import { localDateString, windowForVisitorDate } from '../../shared/reportingWindow';

/**
 * The browser is intentionally limited to application-owned endpoints. GitHub
 * credentials and upstream URLs must remain on the server.
 */
export const appApiClient: AxiosInstance = axios.create({
  baseURL: '/api',
  headers: { Accept: 'application/json' },
});

export class ApiClientError extends Error {
  readonly code: PublicApiError['code'];
  readonly retryAfterSeconds: number | undefined;

  constructor(error: PublicApiError) {
    super(error.message);
    this.name = 'ApiClientError';
    this.code = error.code;
    this.retryAfterSeconds = 'retryAfterSeconds' in error ? error.retryAfterSeconds : undefined;
  }
}

/** A cancellation is not an API failure and should not replace newer route data. */
export class ApiRequestAbortedError extends Error {
  constructor() {
    super('The API request was aborted.');
    this.name = 'ApiRequestAbortedError';
  }
}

export function isApiRequestAborted(error: unknown): error is ApiRequestAbortedError {
  return error instanceof ApiRequestAbortedError;
}

function unknownApiError(): ApiClientError {
  return new ApiClientError({
    code: 'UNKNOWN_ERROR',
    message: PUBLIC_API_ERROR_MESSAGES.UNKNOWN_ERROR,
  });
}

function invalidUsernameError(): ApiClientError {
  return new ApiClientError({
    code: 'INVALID_USERNAME',
    message: PUBLIC_API_ERROR_MESSAGES.INVALID_USERNAME,
  });
}

/**
 * Fetches one normalized report. Response payloads are never logged here: they
 * contain public profile data that does not belong in browser diagnostics.
 */
export async function getWrappedReport(
  username: string,
  options: { signal?: AbortSignal } = {},
): Promise<WrappedResponseV1> {
  if (!githubUsernameSchema.safeParse(username).success) {
    throw invalidUsernameError();
  }

  const today = localDateString(new Date());
  if (windowForVisitorDate(today) === null) {
    throw new ApiClientError({
      code: 'YEAR_NOT_STARTED',
      message: PUBLIC_API_ERROR_MESSAGES.YEAR_NOT_STARTED,
    });
  }

  try {
    const response = await appApiClient.get<unknown>(
      `/wrapped/${encodeURIComponent(username)}`,
      { signal: options.signal, params: { today } },
    );
    const parsed = wrappedResponseV1Schema.safeParse(response.data);

    if (!parsed.success) {
      throw unknownApiError();
    }

    return parsed.data;
  } catch (error: unknown) {
    if (error instanceof ApiClientError || error instanceof ApiRequestAbortedError) {
      throw error;
    }

    if (axios.isCancel(error) || (axios.isAxiosError(error) && error.code === 'ERR_CANCELED')) {
      throw new ApiRequestAbortedError();
    }

    if (axios.isAxiosError(error)) {
      const parsed = publicApiErrorSchema.safeParse(error.response?.data);
      if (parsed.success) {
        throw new ApiClientError(parsed.data);
      }
    }

    throw unknownApiError();
  }
}
