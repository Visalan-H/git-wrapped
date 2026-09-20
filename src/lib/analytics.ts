import { z } from 'zod';

import { PUBLIC_API_ERROR_CODES } from '../../shared/constants';

const noPayloadSchema = z.object({}).strict();
const submissionResultSchema = z.object({
  result: z.union([z.literal('SUCCESS'), z.enum(PUBLIC_API_ERROR_CODES)]),
}).strict();
const slideCompletedSchema = z.object({
  slide: z.number().int().min(1).max(8),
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

/** Implement this adapter with an approved provider (Vercel Analytics by default). */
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

/** The default application instance is inert until an approved provider is wired in. */
export const analytics = createAnalytics();
