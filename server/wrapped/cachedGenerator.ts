import { REPORTING_WINDOW_END, REPORTING_WINDOW_START } from '../../shared/constants.js';
import type { WrappedResponseV1 } from '../../shared/contracts.js';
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
  generateWrapped(username: string): Promise<WrappedResponseV1>;
}

export interface CachedWrappedGeneratorDependencies {
  service: WrappedGenerator;
  cache: Cache<CacheableWrappedResult<WrappedResponseV1>>;
  deduper: InFlightDeduper;
  cacheTtlMs?: number;
}

export interface CachedWrappedGenerator {
  /** Throws WrappedServiceError('NOT_FOUND') for an unknown account, same as the raw service. */
  generate(username: string): Promise<WrappedResponseV1>;
  /** The cached report, or undefined. Never calls GitHub and never throws. */
  peek(username: string): Promise<WrappedResponseV1 | undefined>;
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
  const keyFor = (username: string) =>
    createWrappedCacheKey({
      // Bumped when the report's contents change, so stale entries are not served after a deploy.
      schemaVersion: '3',
      username,
      windowStart: REPORTING_WINDOW_START,
      windowEnd: REPORTING_WINDOW_END,
    });

  return {
    async peek(username: string): Promise<WrappedResponseV1 | undefined> {
      try {
        const cached = await dependencies.cache.get(keyFor(username));
        return cached?.kind === 'success' ? cached.value : undefined;
      } catch {
        return undefined;
      }
    },

    async generate(username: string): Promise<WrappedResponseV1> {
      const cacheKey = keyFor(username);

      const result = await loadOrCacheWrapped(
        dependencies.cache,
        cacheKey,
        () =>
          dependencies.deduper.run(cacheKey, async (): Promise<CacheableWrappedResult<WrappedResponseV1>> => {
            try {
              const value = await dependencies.service.generateWrapped(username);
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
