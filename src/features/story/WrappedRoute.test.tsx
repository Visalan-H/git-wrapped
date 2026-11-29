import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { noActivityUserFixture, publicApiErrorFixtures, typicalActiveUserFixture } from '../../../tests/fixtures';
import { appApiClient } from '../../lib/apiClient';
import { WrappedRoute } from './WrappedRoute';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function renderWrappedRoute(username: string) {
  return render(
    <MemoryRouter initialEntries={[`/wrapped/${username}`]}>
      <Routes>
        <Route element={<WrappedRoute />} path="/wrapped/:username" />
      </Routes>
    </MemoryRouter>,
  );
}

describe('WrappedRoute', () => {
  it('shows a not-found page for a malformed username without any network request', () => {
    const get = vi.spyOn(appApiClient, 'get');

    renderWrappedRoute('--nope--');

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('shows loading then the story once the report resolves', async () => {
    vi.spyOn(appApiClient, 'get').mockResolvedValue({ data: typicalActiveUserFixture } as never);

    renderWrappedRoute(typicalActiveUserFixture.profile.login);

    expect(screen.getByRole('status')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Slide 1 of 8')).toBeInTheDocument());
  });

  it('shows the no-activity state for a zero-contribution profile', async () => {
    vi.spyOn(appApiClient, 'get').mockResolvedValue({ data: noActivityUserFixture } as never);

    renderWrappedRoute(noActivityUserFixture.profile.login);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /next commit starts the story/i })).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /try another username/i })).toBeInTheDocument();
  });

  it('shows a kind day-one state on January 1 with no request and no story', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    const get = vi.spyOn(appApiClient, 'get');

    renderWrappedRoute('atlas-coder');

    return waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Your year starts tomorrow' })).toBeInTheDocument();
      expect(screen.getByText(/Today is day one of 2026\. Your first full day of commits is done tomorrow/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Back to the landing page' })).toBeInTheDocument();
      expect(get).not.toHaveBeenCalled();
    }).finally(() => vi.useRealTimers());
  });

  it('shows a not-found error with a correction action', async () => {
    vi.spyOn(appApiClient, 'get').mockRejectedValue({
      isAxiosError: true,
      response: { data: publicApiErrorFixtures.notFound },
    });

    renderWrappedRoute('atlas-coder');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(publicApiErrorFixtures.notFound.message));
    expect(screen.getByRole('button', { name: /try a different username/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/searching for/i)).not.toBeInTheDocument();
  });

  it('shows a retryable error for an upstream failure and retries on demand', async () => {
    const get = vi
      .spyOn(appApiClient, 'get')
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { data: publicApiErrorFixtures.upstreamUnavailable },
      })
      .mockResolvedValueOnce({ data: typicalActiveUserFixture } as never);

    renderWrappedRoute(typicalActiveUserFixture.profile.login);

    await waitFor(() => expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => expect(screen.getByText('Slide 1 of 8')).toBeInTheDocument());
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('shows the accessible summary from the story and can return to it', async () => {
    vi.spyOn(appApiClient, 'get').mockResolvedValue({ data: typicalActiveUserFixture } as never);

    renderWrappedRoute(typicalActiveUserFixture.profile.login);

    await waitFor(() => expect(screen.getByText('Slide 1 of 8')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Review all stats' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Totals' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /back to the story/i }));

    expect(screen.getByText('Slide 1 of 8')).toBeInTheDocument();
  });
});
