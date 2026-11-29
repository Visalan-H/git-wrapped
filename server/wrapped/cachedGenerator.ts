import { REPORTING_WINDOW_START } from '../../shared/constants.js';
import type { WrappedResponseV1 } from '../../shared/contracts.js';
import { clampVisitorDate, windowForVisitorDate, type ReportingWindow } from '../../shared/reportingWindow.js';
import {
  CACHE_DEFAULT_TTL_MS,
  createWrappedCacheKey,
  loadOrCacheWrapped,
  type Cache,
  type CacheableWrappedResult,
} from '../infrastructure/cache.js';
import type { InFlightDeduper } from '../infrastructure/dedupe.js';
import { WrappedServiceError } from './errors.js';

export interface WrappedGenerator {
  generateWrapped(username: string, window: ReportingWindow | null): Promise<WrappedResponseV1>;
}

export interface CachedWrappedGeneratorDependencies {
  service: WrappedGenerator;
  cache: Cache<CacheableWrappedResult<WrappedResponseV1>>;
  deduper: InFlightDeduper;
  cacheTtlMs?: number;
  clock?: () => Date;
}

export interface CachedWrappedGenerator {
  /**
   * `visitorDate` is the visitor's own date (YYYY-MM-DD) straight from the request, so it is untrusted. The report
   * ends on the day before it. Throws WrappedServiceError('NOT_FOUND') for an unknown account, and
   * 'YEAR_NOT_STARTED' while no day of the reporting year is complete.
   */
  generate(username: string, visitorDate?: string | null): Promise<WrappedResponseV1>;
  /**
   * The cached report, or undefined. Never calls GitHub and never throws. Without a date it looks for the report of
   * any visitor whose day is today on the server's clock or one day either side.
   */
  peek(username: string, visitorDate?: string | null): Promise<WrappedResponseV1 | undefined>;
}

/**
 * Wraps the raw wrapped service with caching and in-flight de-duplication.
 * Both the /wrapped and /card routes are built on this so a visitor who
 * views the story and then downloads the card triggers at most one GitHub
 * fetch, not two — they read and write the exact same cache key.
 */
export function createCachedWrappedGenerator(
  dependencies: CachedWrappedGeneratorDependencies,
): CachedWrappedGenerator {
  const cacheTtlMs = dependencies.cacheTtlMs ?? CACHE_DEFAULT_TTL_MS;
  const clock = dependencies.clock ?? (() => new Date());
  // The last covered day is part of the key, so a report cached yesterday is never served as today's.
  // A visitor ahead of UTC can ask for a day that is still running in UTC. GitHub is then asked only up to now, so that
  // report gets its own key and never reaches a visitor for whom the day is over.
  const keyFor = (username: string, window: ReportingWindow, now: Date) =>
    createWrappedCacheKey({
      // Bumped when the report's contents change, so stale entries are not served after a deploy.
      schemaVersion: '3',
      username,
      windowStart: REPORTING_WINDOW_START,
      windowEnd: Date.parse(window.to) > now.getTime() ? `${window.to}:partial` : window.to,
    });

  return {
    async peek(username: string, visitorDate?: string | null): Promise<WrappedResponseV1 | undefined> {
      const now = clock();
      // A link-preview bot has no visitor date, so look for any report whose day the server's clock allows.
      const serverMs = Date.parse(`${clampVisitorDate(undefined, now)}T00:00:00.000Z`);
      const candidates = visitorDate
        ? [visitorDate]
        : [0, 1, -1].map((offset) => new Date(serverMs + offset * 86_400_000).toISOString().slice(0, 10));

      for (const candidate of candidates) {
        const window = windowForVisitorDate(clampVisitorDate(candidate, now));
        if (!window) continue;
        try {
          const cached = await dependencies.cache.get(keyFor(username, window, now));
          if (cached?.kind === 'success') return cached.value;
        } catch {
          return undefined;
        }
      }
      return undefined;
    },

    async generate(username: string, visitorDate?: string | null): Promise<WrappedResponseV1> {
      const window = windowForVisitorDate(clampVisitorDate(visitorDate, clock()));
      if (!window) throw new WrappedServiceError('YEAR_NOT_STARTED');
      const cacheKey = keyFor(username, window, clock());

      const result = await loadOrCacheWrapped(
        dependencies.cache,
        cacheKey,
        () =>
          dependencies.deduper.run(cacheKey, async (): Promise<CacheableWrappedResult<WrappedResponseV1>> => {
            try {
              const value = await dependencies.service.generateWrapped(username, window);
              return { kind: 'success', value };
            } catch (error) {
              if (error instanceof WrappedServiceError && error.code === 'NOT_FOUND') {
                return { kind: 'not-found' };
              }
              throw error;
            }
          }),
        cacheTtlMs,
      );

      if (result.kind === 'not-found') throw new WrappedServiceError('NOT_FOUND');
      return result.value;
    },
  };
}
