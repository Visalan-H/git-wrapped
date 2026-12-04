import { useEffect, useRef, useState } from 'react';

import { Button } from '../../components/ui/Button';
import { StatusMessage } from '../../components/ui/StatusMessage';
import { analytics } from '../../lib/analytics';
import { prepareCard, type CardFile } from './cardExport';

export interface ShareActionsProps {
  cardUrl: string;
  login: string;
  publicUrl: string;
}

type StatusState = { message: string; tone: 'success' | 'error' } | undefined;

const SHARE_TITLE = 'My Git Wrapped';

function cardFileName(login: string, extension: CardFile['extension']): string {
  return `git-wrapped-${login}.${extension}`;
}

async function downloadCard(cardUrl: string, login: string): Promise<void> {
  const { blob, extension } = await prepareCard(cardUrl);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = cardFileName(login, extension);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

function isCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function ShareActions({ cardUrl, login, publicUrl }: ShareActionsProps) {
  const [status, setStatus] = useState<StatusState>(undefined);
  const preparedCard = useRef<CardFile | null>(null);
  const canShareFiles = typeof navigator.canShare === 'function';
  const canShare = typeof navigator.share === 'function';

  useEffect(() => {
    if (!canShareFiles) return;
    let active = true;
    prepareCard(cardUrl).then(
      (card) => {
        if (active) preparedCard.current = card;
      },
      () => {
        // The share tap tries again, and falls back to a download if that fails too.
      },
    );
    return () => {
      active = false;
    };
  }, [cardUrl, canShareFiles]);

  /** Calls navigator.share with no await before it, so the tap's user activation still holds. */
  function shareNow(card: CardFile | null): Promise<void> {
    try {
      if (card && canShareFiles) {
        const type = card.extension === 'png' ? 'image/png' : 'image/svg+xml';
        const file = new File([card.blob], cardFileName(login, card.extension), { type });
        if (navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: SHARE_TITLE, url: publicUrl });
        }
      }
      return navigator.share({ title: SHARE_TITLE, url: publicUrl });
    } catch (error) {
      return Promise.reject(error);
    }
  }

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
      // The card is usually ready by the time the finale shows. If it is not, wait for it:
      // Chrome still shares, and Safari may refuse, which the catch below handles.
      const ready = preparedCard.current;
      const card = ready ?? (canShareFiles ? await prepareCard(cardUrl).catch(() => null) : null);
      await shareNow(card);
    } catch (error) {
      if (isCancelled(error)) return;
      // Safari refuses a share whose user activation has expired. Saving the card still gets it to the person.
      try {
        await downloadCard(cardUrl, login);
        setStatus({ message: 'Sharing was blocked, so the card was downloaded instead.', tone: 'success' });
      } catch {
        setStatus({ message: 'Could not open the share sheet. Please try again.', tone: 'error' });
      }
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
    <div className="share">
      <div className="share__actions">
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
      {status ? (
        <StatusMessage tone={status.tone}>{status.message}</StatusMessage>
      ) : (
        <p className="share__note">Anyone with this link can see this page. It never shows private repository names.</p>
      )}
    </div>
  );
}
