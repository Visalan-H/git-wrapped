import type { PublicApiErrorCode } from '../../shared/constants.js';

/** A payload-free failure boundary between GitHub/server internals and the API. */
export class WrappedServiceError extends Error {
  readonly name = 'WrappedServiceError';

  constructor(readonly code: PublicApiErrorCode) {
    super(code);
  }

  toJSON(): { code: PublicApiErrorCode } {
    return { code: this.code };
  }
}
