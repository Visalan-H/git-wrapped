import { describe, expect, it, vi } from 'vitest';

const vercelTrack = vi.hoisted(() => vi.fn());
vi.mock('@vercel/analytics', () => ({ track: vercelTrack }));

import {
  analyticsEventSchema,
  createAnalytics,
  scrubAnalyticsEvent,
  scrubAnalyticsUrl,
  vercelAnalyticsProvider,
  type AnalyticsEvent,
  type AnalyticsProvider,
} from './analytics';
import { sampleReport } from '../features/landing/sampleReport';
import { buildStorySlides } from '../features/story/storyModel';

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

  it('accepts a completed event for every slide in the story', () => {
    const slideCount = buildStorySlides(sampleReport).length;
    const slide = (number: number) =>
      analyticsEventSchema.safeParse({ name: 'slide_completed', payload: { slide: number } }).success;

    expect(slide(slideCount)).toBe(true);
    expect(slide(slideCount + 1)).toBe(false);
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

describe('scrubAnalyticsUrl', () => {
  it.each([
    ['https://gitwrapped.dev/wrapped/atlas-coder', 'https://gitwrapped.dev/wrapped/[username]'],
    ['/wrapped/atlas-coder', '/wrapped/[username]'],
    ['/wrapped/atlas-coder/', '/wrapped/[username]'],
    ['/wrapped/atlas-coder?utm=x&u=atlas-coder', '/wrapped/[username]'],
    ['/wrapped/atlas-coder#atlas-coder', '/wrapped/[username]'],
    ['https://gitwrapped.dev/wrapped/atlas-coder/?a=1#b', 'https://gitwrapped.dev/wrapped/[username]'],
    ['/wrapped/atlas%2Dcoder', '/wrapped/[username]'],
    ['/wrapped/%E2%9C%93', '/wrapped/[username]'],
    ['/Wrapped/Atlas-Coder', '/wrapped/[username]'],
    ['/WRAPPED/atlas-coder', '/wrapped/[username]'],
    ['/%77rapped/atlas-coder', '/wrapped/[username]'],
    ['//wrapped//atlas-coder', '/wrapped/[username]'],
    ['/wrapped/atlas-coder/extra', '/wrapped/[username]'],
    ['/wrapped/%E0%A4%A', '/wrapped/[username]'],
  ])('rewrites %s', (input, expected) => {
    expect(scrubAnalyticsUrl(input)).toBe(expected);
  });

  it.each([
    'https://gitwrapped.dev/',
    'https://gitwrapped.dev',
    '/',
    '/?ref=home',
    '/wrapped',
    '/wrapped/',
    '/about',
    'https://gitwrapped.dev/not-wrapped/atlas-coder',
  ])('leaves %s untouched', (input) => {
    expect(scrubAnalyticsUrl(input)).toBe(input);
  });

  it('keeps the event type and rewrites its url', () => {
    expect(
      scrubAnalyticsEvent({ type: 'pageview', url: 'https://gitwrapped.dev/wrapped/atlas-coder?x=1' }),
    ).toEqual({ type: 'pageview', url: 'https://gitwrapped.dev/wrapped/[username]' });
    expect(scrubAnalyticsEvent({ type: 'event', url: '/' })).toEqual({ type: 'event', url: '/' });
  });
});

describe('default Vercel provider', () => {
  it('forwards only the event name and the validated payload', () => {
    vercelTrack.mockClear();
    const instance = createAnalytics(vercelAnalyticsProvider);

    instance.track({ name: 'slide_completed', payload: { slide: 3 } });
    instance.track({ name: 'username_submission_result', payload: { result: 'NOT_FOUND' } });
    instance.track({ name: 'finale_reached', payload: {} });

    expect(vercelTrack.mock.calls).toEqual([
      ['slide_completed', { slide: 3 }],
      ['username_submission_result', { result: 'NOT_FOUND' }],
      ['finale_reached'],
    ]);
  });

  it('never reaches the provider with events outside the allowlist', () => {
    vercelTrack.mockClear();
    const instance = createAnalytics(vercelAnalyticsProvider);

    expect(instance.track({ name: 'landing_view', payload: { username: 'atlas-coder' } })).toBe(false);
    expect(instance.track({ name: 'profile_viewed', payload: {} })).toBe(false);
    expect(vercelTrack).not.toHaveBeenCalled();
  });
});
