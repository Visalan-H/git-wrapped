import { InFlightDeduper } from './dedupe.js';

describe('InFlightDeduper', () => {
  it('shares one concurrent generation and removes it after success', async () => {
    const deduper = new InFlightDeduper();
    let complete!: (value: string) => void;
    const generation = vi.fn(() => new Promise<string>((resolve) => { complete = resolve; }));

    const first = deduper.run('same-key', generation);
    const second = deduper.run('same-key', generation);
    expect(generation).toHaveBeenCalledTimes(1);
    expect(deduper.size()).toBe(1);

    complete('generated');
    await expect(Promise.all([first, second])).resolves.toEqual(['generated', 'generated']);
    expect(deduper.size()).toBe(0);
  });

  it('removes rejected work so a later request can retry', async () => {
    const deduper = new InFlightDeduper();
    await expect(deduper.run('retry', async () => { throw new Error('failed'); })).rejects.toThrow('failed');
    expect(deduper.size()).toBe(0);

    await expect(deduper.run('retry', async () => 'recovered')).resolves.toBe('recovered');
    expect(deduper.size()).toBe(0);
  });
});
