import { describe, expect, it, vi } from 'vitest';

import {
  analyticsEventSchema,
  createAnalytics,
  type AnalyticsEvent,
  type AnalyticsProvider,
} from './analytics';

describe('analytics', () => {
  it('represents every approved privacy-safe product event', () => {
    const events: AnalyticsEvent[] = [
      { name: 'landing_view', payload: {} },
      { name: 'username_submission_result', payload: { result: 'NOT_FOUND' } },
      { name: 'wrapped_generated', payload: {} },
      { name: 'slide_completed', payload: { slide: 4 } },
      { name: 'finale_reached', payload: {} },
      { name: 'card_downloaded', payload: {} },
      { name: 'native_share_invoked', payload: {} },
      { name: 'copy_link_clicked', payload: {} },
    ];

    expect(events.map((event) => analyticsEventSchema.safeParse(event).success)).toEqual(
      Array(events.length).fill(true),
    );
  });

  it('rejects accidental profile and repository data from the event payload', () => {
    expect(
      analyticsEventSchema.safeParse({
        name: 'landing_view',
        payload: { username: 'atlas-coder' },
      }).success,
    ).toBe(false);
    expect(
      analyticsEventSchema.safeParse({
        name: 'slide_completed',
        payload: { slide: 1, repository: 'signal-lantern' },
      }).success,
    ).toBe(false);
    expect(
      analyticsEventSchema.safeParse({
        name: 'username_submission_result',
        payload: { result: 'SUCCESS', profileUrl: 'https://github.com/atlas-coder' },
      }).success,
    ).toBe(false);
  });

  it('deduplicates mount events while allowing distinct events', () => {
    const provider: AnalyticsProvider = { track: vi.fn() };
    const analytics = createAnalytics(provider);

    expect(analytics.trackOnce({ name: 'landing_view', payload: {} })).toBe(true);
    expect(analytics.trackOnce({ name: 'landing_view', payload: {} })).toBe(false);
    expect(analytics.trackOnce({ name: 'finale_reached', payload: {} })).toBe(true);
    expect(provider.track).toHaveBeenCalledTimes(2);

    analytics.resetDeduplication();
    expect(analytics.trackOnce({ name: 'landing_view', payload: {} })).toBe(true);
  });

  it('does not block on synchronous or asynchronous provider failures', async () => {
    const synchronousFailure = createAnalytics(
      { track: () => { throw new Error('provider unavailable'); } },
      vi.fn(),
    );
    const onAsyncError = vi.fn();
    const asynchronousFailure = createAnalytics(
      { track: () => Promise.reject(new Error('provider unavailable')) },
      onAsyncError,
    );

    expect(synchronousFailure.track({ name: 'wrapped_generated', payload: {} })).toBe(true);
    expect(asynchronousFailure.track({ name: 'wrapped_generated', payload: {} })).toBe(true);

    await Promise.resolve();
    expect(onAsyncError).toHaveBeenCalledOnce();
  });
});
