import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetPreparedCards } from './cardExport';
import { ShareActions } from './ShareActions';

const cardUrl = '/api/card/octo-user';
const publicUrl = 'https://example.test/wrapped/octo-user';

function svgResponse() {
  return {
    ok: true,
    blob: () => Promise.resolve(new Blob(['<svg></svg>'], { type: 'image/svg+xml' })),
  } as Response;
}

beforeEach(() => {
  forgetPreparedCards();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(svgResponse()));
  vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:mock'), revokeObjectURL: vi.fn() });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ShareActions', () => {
  it('asks for the card on the visitor date so it ends where the story does', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share: vi.fn() });
    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);

    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/card/octo-user?today=2026-12-18'));
    vi.useRealTimers();
  });

  it('downloads the card as a blob with a sanitized filename', async () => {
    // jsdom attempts real navigation on <a>.click(); the download itself never navigates the page.
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);

    fireEvent.click(screen.getByRole('button', { name: 'Download card' }));

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock');
  });

  it('shows an error status when the download fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false } as Response));
    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);

    fireEvent.click(screen.getByRole('button', { name: 'Download card' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/could not download/i));
  });

  it('copies the public link and shows a success status', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });

    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy public link' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(publicUrl));
    expect(screen.getByRole('status')).toHaveTextContent('Link copied.');
  });

  it('falls back to a manual-copy message when the clipboard API is unavailable', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });

    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy public link' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(publicUrl));
  });

  it('hides the Share button when the Web Share API is unsupported', () => {
    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);

    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  });

  it('shares the public URL when only navigator.share is available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: navigator.clipboard });

    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: 'My Git Wrapped', url: publicUrl }));
  });

  it('treats a cancelled share as cancellation, not an error', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError'));
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: navigator.clipboard });

    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('prepares the card before the tap and shares it with no await in between', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, share, canShare, clipboard: navigator.clipboard });

    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);
    // Let the prepared card settle, as it does while the finale is on screen.
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/card\/octo-user\?today=\d{4}-\d{2}-\d{2}$/)));
    await new Promise((resolve) => setTimeout(resolve, 0));

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    // Called inside the click handler itself, while the user activation is still live.
    expect(share).toHaveBeenCalledTimes(1);
    const [payload] = share.mock.calls[0] as [ShareData];
    expect(payload.files?.[0]?.name).toBe('git-wrapped-octo-user.svg');
    expect(payload.url).toBe(publicUrl);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('downloads the card when the browser refuses to share', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const share = vi.fn().mockRejectedValue(new DOMException('No user activation', 'NotAllowedError'));
    const canShare = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, share, canShare, clipboard: navigator.clipboard });

    render(<ShareActions cardUrl={cardUrl} login="octo-user" publicUrl={publicUrl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled());
    expect(share).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/card was downloaded instead/i);
  });
});
