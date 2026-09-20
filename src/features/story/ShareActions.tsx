import { useState } from 'react';

import { Button } from '../../components/ui/Button';
import { StatusMessage } from '../../components/ui/StatusMessage';
import { analytics } from '../../lib/analytics';

export interface ShareActionsProps {
  cardUrl: string;
  login: string;
  publicUrl: string;
}

type StatusState = { message: string; tone: 'success' | 'error' } | undefined;

async function downloadCard(cardUrl: string, login: string): Promise<void> {
  const response = await fetch(cardUrl);
  if (!response.ok) throw new Error('Card request failed');

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `git-wrapped-${login}.svg`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export function ShareActions({ cardUrl, login, publicUrl }: ShareActionsProps) {
  const [status, setStatus] = useState<StatusState>(undefined);
  const canShareFiles = typeof navigator.canShare === 'function';
  const canShare = typeof navigator.share === 'function';

  async function handleDownload() {
    try {
      await downloadCard(cardUrl, login);
      analytics.track({ name: 'card_downloaded', payload: {} });
    } catch {
      setStatus({ message: 'Could not download the card. Please try again.', tone: 'error' });
    }
  }

  async function handleShare() {
    analytics.track({ name: 'native_share_invoked', payload: {} });
    try {
      if (canShareFiles) {
        const response = await fetch(cardUrl);
        const blob = await response.blob();
        const file = new File([blob], `git-wrapped-${login}.svg`, { type: 'image/svg+xml' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'My Git Wrapped', url: publicUrl });
          return;
        }
      }
      if (canShare) {
        await navigator.share({ title: 'My Git Wrapped', url: publicUrl });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setStatus({ message: 'Could not open the share sheet. Please try again.', tone: 'error' });
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setStatus({ message: 'Link copied.', tone: 'success' });
      analytics.track({ name: 'copy_link_clicked', payload: {} });
    } catch {
      setStatus({ message: `Copy this link manually: ${publicUrl}`, tone: 'error' });
    }
  }

  return (
    <div className="slide__share-controls">
      <div className="showcase__actions">
        <Button onClick={handleDownload} tone="primary">
          Download card
        </Button>
        {canShare ? (
          <Button onClick={handleShare} tone="secondary">
            Share
          </Button>
        ) : null}
        <Button onClick={handleCopyLink} tone="secondary">
          Copy public link
        </Button>
      </div>
      <p>Anyone with this link can view regenerated public GitHub data.</p>
      {status ? (
        <StatusMessage tone={status.tone}>{status.message}</StatusMessage>
      ) : null}
    </div>
  );
}
