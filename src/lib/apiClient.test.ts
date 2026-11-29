import { CanceledError } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { publicApiErrorFixtures, typicalActiveUserFixture } from '../../tests/fixtures';
import {
  ApiClientError,
  appApiClient,
  getWrappedReport,
  isApiRequestAborted,
} from './apiClient';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setVisitorClock(instant: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(instant));
}

describe('getWrappedReport', () => {
  it('calls only the encoded app endpoint and validates the normalized response', async () => {
    const get = vi.spyOn(appApiClient, 'get').mockResolvedValue({
      data: typicalActiveUserFixture,
    } as never);

    setVisitorClock('2026-12-18T12:00:00Z');

    await expect(getWrappedReport('atlas-coder')).resolves.toEqual(typicalActiveUserFixture);
    expect(get).toHaveBeenCalledWith('/wrapped/atlas-coder', { signal: undefined, params: { today: '2026-12-18' } });
  });

  it('sends the visitor date, not the UTC date', async () => {
    const get = vi.spyOn(appApiClient, 'get').mockResolvedValue({ data: typicalActiveUserFixture } as never);
    setVisitorClock('2026-12-31T20:00:00Z');
    process.env.TZ = 'Asia/Kolkata';

    try {
      await getWrappedReport('atlas-coder');
      expect(get).toHaveBeenCalledWith('/wrapped/atlas-coder', { signal: undefined, params: { today: '2027-01-01' } });
    } finally {
      delete process.env.TZ;
    }
  });

  it('answers YEAR_NOT_STARTED on January 1 without any request', async () => {
    const get = vi.spyOn(appApiClient, 'get');
    setVisitorClock('2026-01-01T12:00:00Z');

    await expect(getWrappedReport('atlas-coder')).rejects.toMatchObject({
      name: 'ApiClientError',
      code: 'YEAR_NOT_STARTED',
    });
    expect(get).not.toHaveBeenCalled();
  });

  it('rejects invalid usernames before making an HTTP request', async () => {
    const get = vi.spyOn(appApiClient, 'get');

    await expect(getWrappedReport('not valid')).rejects.toMatchObject({
      code: 'INVALID_USERNAME',
    });
    expect(get).not.toHaveBeenCalled();
  });

  it('maps every validated public error without exposing an upstream body', async () => {
    const get = vi.spyOn(appApiClient, 'get');

    for (const error of Object.values(publicApiErrorFixtures)) {
      get.mockRejectedValueOnce({
        isAxiosError: true,
        response: { data: error },
      });

      await expect(getWrappedReport('atlas-coder')).rejects.toMatchObject({
        name: 'ApiClientError',
        code: error.code,
        message: error.message,
      } satisfies Partial<ApiClientError>);
    }
  });

  it('maps malformed success and error payloads to the generic safe error', async () => {
    vi.spyOn(appApiClient, 'get')
      .mockResolvedValueOnce({ data: { profile: { login: 'atlas-coder' } } } as never)
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { data: { code: 'NOT_FOUND', message: 'upstream secret' } },
      });

    await expect(getWrappedReport('atlas-coder')).rejects.toMatchObject({
      code: 'UNKNOWN_ERROR',
    });
    await expect(getWrappedReport('atlas-coder')).rejects.toMatchObject({
      code: 'UNKNOWN_ERROR',
    });
  });

  it('maps an aborted Axios request separately from an API failure', async () => {
    vi.spyOn(appApiClient, 'get').mockRejectedValue(new CanceledError());

    await expect(getWrappedReport('atlas-coder')).rejects.toSatisfy(isApiRequestAborted);
  });
});
