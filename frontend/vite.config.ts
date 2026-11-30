import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const apiProxy = { '/api': { target: process.env.API_TARGET || 'http://localhost:8002', changeOrigin: true } };

// Injects the hashed build assets into dist/sw.js so the whole app shell is precached on first visit.
function precacheAssets(): Plugin {
  let outDir = 'dist';
  return {
    name: 'mk-precache-assets',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    writeBundle(_opts, bundle) {
      const assets = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.endsWith('.woff')).map((f) => `/${f}`);
      const swPath = path.resolve(outDir, 'sw.js');
      const version = Date.now().toString(36);
      const sw = fs.readFileSync(swPath, 'utf8')
        .replace('/*__ASSETS__*/[]', JSON.stringify(assets))
        .replace("'mehnat-khata-v1'", `'mehnat-khata-${version}'`);
      fs.writeFileSync(swPath, sw);
    },
  };
}

export default defineConfig({
  plugins: [react(), precacheAssets()],
  server: { allowedHosts: true, proxy: apiProxy },
  preview: { allowedHosts: true, proxy: apiProxy },
  test: { environment: 'node' },
} as any);
