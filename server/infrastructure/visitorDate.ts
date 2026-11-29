import type { Request } from 'express';

/** The visitor's own date from `?today=`, untrusted until the window code clamps it. */
export function readVisitorDate(request: Request): string | undefined {
  const raw = request.query.today;
  return typeof raw === 'string' ? raw : undefined;
}
