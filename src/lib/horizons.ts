import type { HorizonsEpoch } from './astro';

const HORIZONS_PROXY = '/api/horizons';
const HORIZONS_DIRECT = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const CACHE_PREFIX = 'opensky:horizons:v1:';
const CACHE_TTL_MS = 3 * 60 * 60 * 1000;

export interface HorizonsTarget {
  key: string;
  command: string;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function formatHorizonsUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(
    d.getUTCMinutes(),
  )}`;
}

function buildQuery(command: string, lat: number, lon: number, elevationM: number, start: Date): string {
  const stop = new Date(start.getTime() + 30 * 60000);
  const params = new URLSearchParams();
  params.set('format', 'json');
  params.set('COMMAND', `'${command}'`);
  params.set('OBJ_DATA', "'NO'");
  params.set('MAKE_EPHEM', "'YES'");
  params.set('EPHEM_TYPE', "'OBSERVER'");
  params.set('CENTER', "'coord@399'");
  params.set('COORD_TYPE', "'GEODETIC'");
  params.set('SITE_COORD', `'${lon.toFixed(5)},${lat.toFixed(5)},${(elevationM / 1000).toFixed(3)}'`);
  params.set('START_TIME', `'${formatHorizonsUtc(start)}'`);
  params.set('STOP_TIME', `'${formatHorizonsUtc(stop)}'`);
  params.set('STEP_SIZE', "'30 m'");
  params.set('QUANTITIES', "'2,4,9,13,20,24'");
  params.set('ANG_FORMAT', "'DEG'");
  params.set('CSV_FORMAT', "'YES'");
  params.set('EXTRA_PREC', "'YES'");
  return params.toString();
}

function parseNum(s: string | undefined): number | null {
  if (s == null) return null;
  const t = s.trim();
  if (!t || /n\.?a\.?/i.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Parse the first observer row from a Horizons CSV-style result. */
export function parseHorizonsRow(result: string, fetchedAt: number): HorizonsEpoch | null {
  if (!result) return null;
  const startIdx = result.indexOf('$$SOE');
  const endIdx = result.indexOf('$$EOE');
  if (startIdx < 0 || endIdx < 0) return null;
  const block = result.slice(startIdx + 5, endIdx).trim();
  const line = block.split(/\r?\n/).find((l) => l.trim().length > 0);
  if (!line) return null;
  const parts = line.split(',');
  if (parts.length < 12) return null;
  const raDeg = parseNum(parts[3]);
  const decDeg = parseNum(parts[4]);
  if (raDeg == null || decDeg == null) return null;
  return {
    fetchedAt,
    epoch: parts[0].trim(),
    raDeg,
    decDeg,
    azDeg: parseNum(parts[5]) ?? 0,
    elDeg: parseNum(parts[6]) ?? 0,
    mag: parseNum(parts[7]),
    angDiamArcsec: parseNum(parts[9]),
    deltaAu: parseNum(parts[10]),
    stoAngleDeg: parseNum(parts[12]),
  };
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJson(url: string, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch one epoch from JPL Horizons via our same-origin proxy, with a direct attempt as backup. */
async function fetchOne(target: HorizonsTarget, query: string): Promise<HorizonsEpoch> {
  let lastErr = 'Horizons request failed';
  const endpoints = [`${HORIZONS_PROXY}?${query}`, `${HORIZONS_DIRECT}?${query}`];
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const endpoint of endpoints) {
      try {
        const res = await fetchJson(endpoint, attempt === 0 ? 8000 : 12000);
        if (!res.ok) {
          lastErr = `HTTP ${res.status}`;
          if (res.status === 503 || res.status === 429) continue;
          continue;
        }
        const text = await res.text();
        if (text.trim().startsWith('<')) {
          lastErr = 'Proxy unavailable';
          continue;
        }
        const json = JSON.parse(text);
        if (json.error) {
          lastErr = String(json.error);
          continue;
        }
        const parsed = parseHorizonsRow(String(json.result || ''), Date.now());
        if (parsed) return parsed;
        lastErr = 'No ephemeris row in response';
      } catch (e) {
        lastErr = e instanceof Error ? e.message : 'Network error';
      }
    }
    if (attempt < 2) await sleep(500 + attempt * 900);
  }
  throw new Error(`${target.key}: ${lastErr}`);
}

function cacheKey(lat: number, lon: number) {
  return `${CACHE_PREFIX}${lat.toFixed(1)}:${lon.toFixed(1)}`;
}

interface CacheFile {
  at: number;
  items: Record<string, HorizonsEpoch>;
}

export function readHorizonsCache(lat: number, lon: number): { items: Record<string, HorizonsEpoch>; ageMs: number } | null {
  try {
    const raw = localStorage.getItem(cacheKey(lat, lon));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheFile;
    if (!parsed || typeof parsed.at !== 'number' || !parsed.items) return null;
    const age = Date.now() - parsed.at;
    if (age > CACHE_TTL_MS) return null;
    return { items: parsed.items, ageMs: age };
  } catch {
    return null;
  }
}

function writeHorizonsCache(lat: number, lon: number, items: Record<string, HorizonsEpoch>, at: number) {
  try {
    const file: CacheFile = { at, items };
    localStorage.setItem(cacheKey(lat, lon), JSON.stringify(file));
  } catch {
    /* storage full or blocked — non-fatal */
  }
}

export interface HorizonsBatchOptions {
  lat: number;
  lon: number;
  elevation: number;
  at?: Date;
  targets: HorizonsTarget[];
  concurrency?: number;
  onResult?: (key: string, epoch: HorizonsEpoch) => void;
  onError?: (key: string, message: string) => void;
}

/**
 * Fetch real-time astrometric positions for small bodies and moons from JPL Horizons.
 * Requests are queued with limited concurrency; results are cached per approximate location.
 */
export async function fetchHorizonsBatch(opts: HorizonsBatchOptions): Promise<{
  results: Record<string, HorizonsEpoch>;
  errors: Record<string, string>;
  fromCache: boolean;
}> {
  const { lat, lon, elevation, targets, concurrency = 2, onResult, onError } = opts;
  const results: Record<string, HorizonsEpoch> = {};
  const errors: Record<string, string> = {};

  const cached = readHorizonsCache(lat, lon);
  const now = Date.now();
  const start = opts.at ? new Date(opts.at) : new Date();
  start.setUTCSeconds(0, 0);

  const queue: HorizonsTarget[] = [];
  for (const t of targets) {
    const hit = cached?.items?.[t.key];
    if (hit && now - hit.fetchedAt < CACHE_TTL_MS) {
      results[t.key] = hit;
      onResult?.(t.key, hit);
    } else {
      queue.push(t);
    }
  }
  const fromCache = queue.length === 0;
  if (queue.length === 0) return { results, errors, fromCache };

  const fetchedAt = Date.now();
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (cursor < queue.length) {
      const target = queue[cursor++];
      try {
        const query = buildQuery(target.command, lat, lon, elevation, start);
        const epoch = await fetchOne(target, query);
        results[target.key] = epoch;
        onResult?.(target.key, epoch);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Request failed';
        errors[target.key] = msg;
        onError?.(target.key, msg);
      }
    }
  });
  await Promise.all(workers);
  writeHorizonsCache(lat, lon, results, fetchedAt);
  return { results, errors, fromCache };
}
