import { track as vercelTrack, type BeforeSendEvent } from '@vercel/analytics';
import { z } from 'zod';

import { PUBLIC_API_ERROR_CODES } from '../../shared/constants';

const noPayloadSchema = z.object({}).strict();
const submissionResultSchema = z.object({
  result: z.union([z.literal('SUCCESS'), z.enum(PUBLIC_API_ERROR_CODES)]),
}).strict();
const slideCompletedSchema = z.object({
  slide: z.number().int().min(1).max(11),
}).strict();

/**
 * The allowlist is deliberately narrower than product data. In particular it
 * cannot represent a username, profile, repository, URL, contribution count,
 * card content, or a stable per-profile identifier.
 */
export const analyticsEventSchema = z.discriminatedUnion('name', [
  z.object({ name: z.literal('landing_view'), payload: noPayloadSchema }).strict(),
  z
    .object({
      name: z.literal('username_submission_result'),
      payload: submissionResultSchema,
    })
    .strict(),
  z.object({ name: z.literal('wrapped_generated'), payload: noPayloadSchema }).strict(),
  z
    .object({ name: z.literal('slide_completed'), payload: slideCompletedSchema })
    .strict(),
  z.object({ name: z.literal('finale_reached'), payload: noPayloadSchema }).strict(),
  z.object({ name: z.literal('card_downloaded'), payload: noPayloadSchema }).strict(),
  z
    .object({ name: z.literal('native_share_invoked'), payload: noPayloadSchema })
    .strict(),
  z.object({ name: z.literal('copy_link_clicked'), payload: noPayloadSchema }).strict(),
]);

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;

/** Adapter for an approved analytics provider. Vercel Analytics is the default. */
export interface AnalyticsProvider {
  track(event: AnalyticsEvent): void | Promise<void>;
}

export type Analytics = {
  /** Returns false when an event violates the privacy allowlist. */
  track(event: unknown): boolean;
  /** Emits a one-time event for mount effects that can run twice in Strict Mode. */
  trackOnce(event: unknown): boolean;
  resetDeduplication(): void;
};

const noOpProvider: AnalyticsProvider = { track: () => undefined };

/**
 * Provider calls are intentionally not awaited. Analytics must never delay or
 * prevent generation, navigation, download, or sharing.
 */
export function createAnalytics(
  provider: AnalyticsProvider = noOpProvider,
  onProviderError: () => void = () => undefined,
): Analytics {
  const emittedOnce = new Set<string>();

  const reportProviderError = () => {
    try {
      onProviderError();
    } catch {
      // Error reporting must be as non-blocking as analytics itself.
    }
  };

  const track = (event: unknown): boolean => {
    const parsed = analyticsEventSchema.safeParse(event);
    if (!parsed.success) {
      return false;
    }

    try {
      void Promise.resolve(provider.track(parsed.data)).catch(reportProviderError);
    } catch {
      reportProviderError();
    }

    return true;
  };

  return {
    track,
    trackOnce(event: unknown) {
      const parsed = analyticsEventSchema.safeParse(event);
      if (!parsed.success) {
        return false;
      }

      const key = parsed.data.name;
      if (emittedOnce.has(key)) {
        return false;
      }

      emittedOnce.add(key);
      return track(parsed.data);
    },
    resetDeduplication() {
      emittedOnce.clear();
    },
  };
}

/**
 * Sends schema-validated events to Vercel Analytics. It receives only parsed
 * events, so it forwards the event name and the validated payload and nothing
 * else. Outside production the Analytics component is not mounted, so
 * `window.va` is unset and the call does nothing.
 */
export const vercelAnalyticsProvider: AnalyticsProvider = {
  track(event) {
    const payload: Record<string, string | number> = event.payload;
    if (Object.keys(payload).length === 0) {
      vercelTrack(event.name);
      return;
    }

    vercelTrack(event.name, payload);
  },
};

const WRAPPED_USERNAME_PLACEHOLDER = '/wrapped/[username]';

function decodePath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

/**
 * Rewrites any `/wrapped/<name>` URL to `/wrapped/[username]` and drops its
 * query string and hash, so a GitHub username never reaches the provider.
 * The router matches case-insensitively, ignores repeated slashes and decodes
 * the path, so this does too. Other URLs pass through unchanged.
 */
export function scrubAnalyticsUrl(url: string): string {
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(url);
  let parsed: URL;
  try {
    // Treat a leading `//` as a path, as the router does, not as a host.
    parsed = new URL(hasScheme || !url.startsWith('/') ? url : `http://localhost${url}`, 'http://localhost');
  } catch {
    return url;
  }

  const segments = decodePath(parsed.pathname)
    .split('/')
    .filter((segment) => segment !== '');
  if (segments.length < 2 || segments[0]?.toLowerCase() !== 'wrapped') {
    return url;
  }

  return `${hasScheme ? parsed.origin : ''}${WRAPPED_USERNAME_PLACEHOLDER}`;
}

/** The `beforeSend` handler for the Analytics component. */
export function scrubAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: scrubAnalyticsUrl(event.url) };
}

export const analytics = createAnalytics(vercelAnalyticsProvider);
