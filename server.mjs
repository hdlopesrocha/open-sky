import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

/** Small in-memory cache for proxied upstream responses (used mainly for CelesTrak TLEs). */
const upstreamCache = new Map();

async function proxy(req, res, url, { upstream, cacheTtlMs = 0 }) {
  const cacheKey = `${url.pathname}?${url.searchParams.toString()}`;
  if (cacheTtlMs > 0) {
    const hit = upstreamCache.get(cacheKey);
    if (hit && Date.now() - hit.at < cacheTtlMs) {
      res.writeHead(200, {
        'Content-Type': hit.type,
        'Cache-Control': `public, max-age=${Math.floor(cacheTtlMs / 1000)}`,
        'X-Cache': 'HIT',
      });
      res.end(hit.body);
      return;
    }
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 28000);
    const target = `${upstream}${url.search}`;
    const r = await fetch(target, { headers: { Accept: '*/*' }, signal: controller.signal });
    clearTimeout(timer);
    const body = await r.text();
    const type = r.headers.get('content-type') || 'text/plain; charset=utf-8';
    if (cacheTtlMs > 0 && r.ok) {
      upstreamCache.set(cacheKey, { at: Date.now(), body, type });
    }
    res.writeHead(r.status, {
      'Content-Type': type,
      'Cache-Control': cacheTtlMs > 0 ? `public, max-age=${Math.floor(cacheTtlMs / 1000)}` : 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(body);
  } catch {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Upstream astronomy service is temporarily unavailable.' }));
  }
}

async function handleRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/api/horizons') {
    // Re-map our clean endpoint to JPL's API path while keeping the query string.
    await proxy(req, res, url, { upstream: 'https://ssd.jpl.nasa.gov/api/horizons.api' });
    return;
  }
  if (url.pathname === '/api/celestrak') {
    await proxy(req, res, url, {
      upstream: 'https://celestrak.org/NORAD/elements/gp.php',
      cacheTtlMs: 30 * 60 * 1000,
    });
    return;
  }

  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const filePath = path.normalize(path.join(DIST, rel));
  if (!filePath.startsWith(DIST)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let finalPath = filePath;
  if (!fs.existsSync(finalPath) || fs.statSync(finalPath).isDirectory()) {
    finalPath = path.join(DIST, 'index.html');
  }
  try {
    const data = fs.readFileSync(finalPath);
    const ext = path.extname(finalPath).toLowerCase();
    const isAsset =
      finalPath.includes(`${path.sep}assets${path.sep}`) || finalPath.includes(`${path.sep}textures${path.sep}`);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': isAsset ? 'public, max-age=86400' : 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal server error');
  }
}

// HTTPS is needed for phone motion sensors, geolocation and AR camera on a LAN.
// Certificates come from SSL_KEY / SSL_CERT, or automatically from ./certs/server.key + server.crt
// (generate them with `make cert` or `bash scripts/gen-cert.sh`).
const DEFAULT_KEY = path.join(__dirname, 'certs', 'server.key');
const DEFAULT_CERT = path.join(__dirname, 'certs', 'server.crt');
const keyPath = process.env.SSL_KEY || (fs.existsSync(DEFAULT_KEY) ? DEFAULT_KEY : '');
const certPath = process.env.SSL_CERT || (fs.existsSync(DEFAULT_CERT) ? DEFAULT_CERT : '');

let server;
let protocol = 'http';
if (keyPath && certPath) {
  try {
    server = https.createServer(
      { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) },
      handleRequest,
    );
    protocol = 'https';
  } catch (err) {
    console.warn(`Could not load TLS certificate (${err.message}); falling back to HTTP.`);
    server = http.createServer(handleRequest);
  }
} else {
  server = http.createServer(handleRequest);
}

function lanAddresses() {
  const out = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) out.push(entry.address);
    }
  }
  return out;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Open Sky is running at ${protocol}://localhost:${PORT}`);
  for (const ip of lanAddresses()) {
    console.log(`  Network: ${protocol}://${ip}:${PORT}`);
  }
  if (protocol === 'https') {
    console.log('  Self-signed certificate: accept the browser warning once on each device.');
  } else {
    console.log("  Tip: run 'make cert' (or 'make https') to serve over HTTPS for phone sensors and AR camera.");
  }
});
