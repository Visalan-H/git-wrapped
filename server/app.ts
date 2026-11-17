import express, { type Express } from 'express';

import { createCardHandler, type CardHandlerDependencies } from './card/handler.js';
import { createWrappedHandler, type WrappedHandlerDependencies } from './wrapped/handler.js';

export interface AppDependencies {
  wrapped: WrappedHandlerDependencies;
  card: CardHandlerDependencies;
}

/** The whole API as one Express app, so every route shares the same in-process cache/dedupe state. */
export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  // Vercel terminates TLS and forwards the real client IP in X-Forwarded-For.
  app.set('trust proxy', true);

  app.get('/api/health', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  app.get('/api/wrapped/:username', createWrappedHandler(dependencies.wrapped));
  app.get('/api/card/:username', createCardHandler(dependencies.card));

  return app;
}
