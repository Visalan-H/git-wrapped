import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveBuildBaseUrl } from './src/config/baseUrl';

/**
 * Adds og:url and the site-wide preview image. Link-preview bots need
 * absolute URLs, so both wait for a public base URL known at build time.
 */
function absoluteMetaTags(baseUrl: string): Plugin {
  return {
    name: 'absolute-meta-tags',
    transformIndexHtml() {
      if (!baseUrl) return [];
      const meta = (attrs: Record<string, string>) => ({ tag: 'meta', attrs, injectTo: 'head' as const });
      return [
        meta({ property: 'og:url', content: `${baseUrl}/` }),
        meta({ property: 'og:image', content: `${baseUrl}/og.png` }),
        meta({ name: 'twitter:image', content: `${baseUrl}/og.png` }),
      ];
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  return {
    plugins: [react(), absoluteMetaTags(resolveBuildBaseUrl(env))],
    server: {
      proxy: {
        // Local API server started with `npm run dev:api` (see server/dev.ts).
        '/api': 'http://localhost:3001',
      },
    },
  };
});
