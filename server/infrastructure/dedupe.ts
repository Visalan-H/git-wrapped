/**
 * Shares work only within one function instance. Redis locking is deliberately
 * omitted: cached responses bound cross-instance stampedes, while a distributed
 * lock would add availability and lock-expiry failure modes to generation.
 */
export class InFlightDeduper {
  private readonly inFlight = new Map<string, Promise<unknown>>();

  run<T>(key: string, generate: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const pending: Promise<T> = (async () => {
      try {
        return await generate();
      } finally {
        if (this.inFlight.get(key) === pending) this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, pending);
    return pending;
  }

  size(): number {
    return this.inFlight.size;
  }
}
