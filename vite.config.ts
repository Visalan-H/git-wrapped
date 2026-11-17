import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveBuildBaseUrl } from './src/config/baseUrl';

/** Adds an absolute og:url when a public base URL is known at build time. */
function absoluteMetaTags(baseUrl: string): Plugin {
  return {
    name: 'absolute-meta-tags',
    transformIndexHtml() {
      if (!baseUrl) return [];
      return [
        {
          tag: 'meta',
          attrs: { property: 'og:url', content: `${baseUrl}/` },
          injectTo: 'head',
        },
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
