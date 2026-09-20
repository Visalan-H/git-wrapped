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

    const clearIfCurrent = (promise: Promise<T>) => {
      if (this.inFlight.get(key) === promise) this.inFlight.delete(key);
    };
    const pending: Promise<T> = generate().finally(() => clearIfCurrent(pending));

    this.inFlight.set(key, pending);
    return pending;
  }

  size(): number {
    return this.inFlight.size;
  }
}
