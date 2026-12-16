import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
  version: string;
};
const appVersion = packageJson.version;

/** Use the self-signed cert in certs/ for the dev/preview servers when present (or VITE_HTTPS=1). */
function devHttps() {
  const keyPath = process.env.SSL_KEY || path.join(rootDir, 'certs', 'server.key');
  const certPath = process.env.SSL_CERT || path.join(rootDir, 'certs', 'server.crt');
  const hasCerts = fs.existsSync(keyPath) && fs.existsSync(certPath);
  const enabled = process.env.VITE_HTTPS === '1' || (process.env.VITE_HTTPS !== '0' && hasCerts);
  if (!enabled || !hasCerts) return undefined;
  return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) };
}

const https = devHttps();

const apiProxy = {
  '/api/horizons': {
    target: 'https://ssd.jpl.nasa.gov',
    changeOrigin: true,
    secure: true,
    rewrite: (path: string) => path.replace(/^\/api\/horizons/, '/api/horizons.api'),
  },
  '/api/celestrak': {
    target: 'https://celestrak.org',
    changeOrigin: true,
    secure: true,
    rewrite: (path: string) => path.replace(/^\/api\/celestrak/, '/NORAD/elements/gp.php'),
  },
};

export default defineConfig({
  // Set VITE_BASE=/open-sky/ for GitHub Pages project sites; root is the default
  // so the Android WebView shell (https://appassets.androidplatform.net/) works.
  base: process.env.VITE_BASE || '/',
  define: {
    // Single source of truth for the app version: package.json.
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  plugins: [vue()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: apiProxy,
    ...(https ? { https } : {}),
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    proxy: apiProxy,
    ...(https ? { https } : {}),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          astronomy: ['astronomy-engine'],
          satellite: ['satellite.js'],
        },
      },
    },
  },
});
