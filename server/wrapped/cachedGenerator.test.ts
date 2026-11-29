import { describe, expect, it, vi } from 'vitest';

import { typicalActiveUserFixture } from '../../tests/fixtures/index.js';
import { InMemoryCache, type CacheableWrappedResult } from '../infrastructure/cache.js';
import { InFlightDeduper } from '../infrastructure/dedupe.js';
import { createCachedWrappedGenerator } from './cachedGenerator.js';
import { windowForVisitorDate } from '../../shared/reportingWindow.js';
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

  describe('the visitor day', () => {
    const makeAt = (generateWrapped: ReturnType<typeof vi.fn>, now: string) =>
      createCachedWrappedGenerator({
        service: { generateWrapped },
        cache: new InMemoryCache<CacheableWrappedResult<WrappedResponseV1>>(),
        deduper: new InFlightDeduper(),
        clock: () => new Date(now),
      });

    it('asks the service for a window that ends the day before the visitor date', async () => {
      const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
      const generator = makeAt(generateWrapped, '2026-12-18T10:00:00Z');

      await generator.generate('atlas-coder', '2026-12-18');

      expect(generateWrapped).toHaveBeenCalledWith('atlas-coder', windowForVisitorDate('2026-12-18'));
      expect(generateWrapped.mock.calls[0][1]).toMatchObject({ through: '2026-12-17' });
    });

    it('does not serve a report cached for one end day to a visitor on the next day', async () => {
      const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
      const generator = makeAt(generateWrapped, '2026-12-18T10:00:00Z');

      await generator.generate('atlas-coder', '2026-12-18');
      await generator.generate('atlas-coder', '2026-12-18');
      expect(generateWrapped).toHaveBeenCalledTimes(1);

      await generator.generate('atlas-coder', '2026-12-19');
      expect(generateWrapped).toHaveBeenCalledTimes(2);
    });

    it('clamps a far-away visitor date to one day from the server date', async () => {
      const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
      const generator = makeAt(generateWrapped, '2026-12-18T10:00:00Z');

      await generator.generate('atlas-coder', '2027-05-05');

      expect(generateWrapped.mock.calls[0][1]).toMatchObject({ through: '2026-12-18' });
    });

    it('refuses on 1 January of the reporting year without calling the service', async () => {
      const generateWrapped = vi.fn();
      const generator = makeAt(generateWrapped, '2026-01-01T10:00:00Z');

      await expect(generator.generate('atlas-coder', '2026-01-01')).rejects.toMatchObject({ code: 'YEAR_NOT_STARTED' });
      expect(generateWrapped).not.toHaveBeenCalled();
    });

    it('lets a peek without a date find a report cached for any nearby visitor day', async () => {
      const generator = makeAt(vi.fn().mockResolvedValue(typicalActiveUserFixture), '2026-12-18T10:00:00Z');
      await expect(generator.peek('atlas-coder')).resolves.toBeUndefined();

      await generator.generate('atlas-coder', '2026-12-19');

      await expect(generator.peek('atlas-coder')).resolves.toEqual(typicalActiveUserFixture);
      await expect(generator.peek('atlas-coder', '2026-12-17')).resolves.toBeUndefined();
    });

    it('keeps a report cut off at the current instant away from visitors for whom the day is over', async () => {
      const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
      let now = '2026-11-29T23:30:00Z';
      const generator = createCachedWrappedGenerator({
        service: { generateWrapped },
        cache: new InMemoryCache<CacheableWrappedResult<WrappedResponseV1>>(),
        deduper: new InFlightDeduper(),
        clock: () => new Date(now),
      });

      // UTC+1 visitor at 00:30 on 30 November: their 29 November is still running in UTC.
      await generator.generate('atlas-coder', '2026-11-30');
      now = '2026-11-30T09:00:00Z';
      await generator.generate('atlas-coder', '2026-11-30');

      expect(generateWrapped).toHaveBeenCalledTimes(2);
    });
  });
});
