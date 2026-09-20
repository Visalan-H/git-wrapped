import type { VercelRequest, VercelResponse } from '@vercel/node';

export const healthPayload = Object.freeze({ status: 'ok' as const });

export default function handler(_request: VercelRequest, response: VercelResponse) {
  response.status(200).json(healthPayload);
}
