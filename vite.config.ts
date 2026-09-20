import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Local API server started with `npm run dev:api` (see server/dev.ts).
      '/api': 'http://localhost:3001',
    },
  },
});
