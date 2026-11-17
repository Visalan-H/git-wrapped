import { describe, expect, it, vi } from 'vitest';

import { typicalActiveUserFixture } from '../../tests/fixtures/index.js';
import { InMemoryCache, type CacheableWrappedResult } from '../infrastructure/cache.js';
import { InFlightDeduper } from '../infrastructure/dedupe.js';
import { createCachedWrappedGenerator } from './cachedGenerator.js';
import { WrappedServiceError } from './errors.js';
import type { WrappedResponseV1 } from '../../shared/contracts.js';

function makeGenerator(generateWrapped: ReturnType<typeof vi.fn>) {
  return createCachedWrappedGenerator({
    service: { generateWrapped },
    cache: new InMemoryCache<CacheableWrappedResult<WrappedResponseV1>>(),
    deduper: new InFlightDeduper(),
  });
}

describe('createCachedWrappedGenerator', () => {
  it('calls the service once and serves the second call from cache', async () => {
    const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
    const generator = makeGenerator(generateWrapped);

    await expect(generator.generate('atlas-coder')).resolves.toEqual(typicalActiveUserFixture);
    await expect(generator.generate('atlas-coder')).resolves.toEqual(typicalActiveUserFixture);

    expect(generateWrapped).toHaveBeenCalledOnce();
  });

  it('deduplicates concurrent calls for the same username into one service call', async () => {
    let resolveGenerate!: (value: WrappedResponseV1) => void;
    const generateWrapped = vi.fn(() => new Promise<WrappedResponseV1>((resolve) => { resolveGenerate = resolve; }));
    const generator = makeGenerator(generateWrapped);

    const first = generator.generate('atlas-coder');
    const second = generator.generate('atlas-coder');
    await vi.waitFor(() => expect(generateWrapped).toHaveBeenCalled());
    resolveGenerate(typicalActiveUserFixture);

    await expect(Promise.all([first, second])).resolves.toEqual([typicalActiveUserFixture, typicalActiveUserFixture]);
    expect(generateWrapped).toHaveBeenCalledOnce();
  });

  it('re-throws NOT_FOUND instead of caching a value, but still caches the not-found result itself', async () => {
    const generateWrapped = vi.fn().mockRejectedValue(new WrappedServiceError('NOT_FOUND'));
    const generator = makeGenerator(generateWrapped);

    await expect(generator.generate('nobody')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(generator.generate('nobody')).rejects.toMatchObject({ code: 'NOT_FOUND' });

    expect(generateWrapped).toHaveBeenCalledOnce();
  });

  it('does not cache other service errors', async () => {
    const generateWrapped = vi.fn().mockRejectedValue(new WrappedServiceError('UPSTREAM_UNAVAILABLE'));
    const generator = makeGenerator(generateWrapped);

    await expect(generator.generate('atlas-coder')).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
    await expect(generator.generate('atlas-coder')).rejects.toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });

    expect(generateWrapped).toHaveBeenCalledTimes(2);
  });
});
