import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_NAME, SITE_TAGLINE } from './brand.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// بيحط الاسم في index.html وقت البناء، من نفس المصدر اللي الواجهة بتقرا منه.
const brandHtml = {
  name: 'brand-html',
  transformIndexHtml(html) {
    return html
      .replaceAll('__SITE_NAME__', SITE_NAME)
      .replaceAll('__SITE_TAGLINE__', SITE_TAGLINE);
  }
};

export default defineConfig({
  root: 'client',
  plugins: [react(), brandHtml],
  resolve: { alias: { '@brand': path.resolve(__dirname, 'brand.js') } },
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: { '/api': 'http://127.0.0.1:8787' }
  },
  build: { outDir: '../dist', emptyOutDir: true }
});
