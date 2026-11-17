import express, { type Express } from 'express';

import { createCardHandler, type CardHandlerDependencies } from './card/handler.js';
import { createOgImageHandler, createSharePageHandler, type OgHandlerDependencies } from './og/handler.js';
import { createWrappedHandler, type WrappedHandlerDependencies } from './wrapped/handler.js';

export interface AppDependencies {
  wrapped: WrappedHandlerDependencies;
  card: CardHandlerDependencies;
  og: OgHandlerDependencies;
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
  app.get('/api/og/:username', createOgImageHandler(dependencies.og));

  // Vercel may hand the function either path after the bot rewrite, so both route here.
  const sharePage = createSharePageHandler(dependencies.og);
  app.get('/api/share/:username', sharePage);
  app.get('/wrapped/:username', sharePage);

  // Without this, an unknown API path falls through to the default HTML 404.
  app.use('/api', (_request, response) => {
    response.status(404).json({ code: 'NOT_FOUND', message: 'No API route matches this path.' });
  });

  return app;
}
