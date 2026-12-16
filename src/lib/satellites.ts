import * as satellite from 'satellite.js';
import type { SatellitePass } from '../types';

export type SatelliteGroup = 'stations' | 'visual' | 'science' | 'weather';

export interface SatEntry {
  noradId: number;
  name: string;
  intlDes: string;
  line1: string;
  line2: string;
  satrec: satellite.SatRec;
  epoch: Date;
  inclination: number;
  periodMin: number;
  group: SatelliteGroup;
  category: string;
}

export interface SatSkyPosition {
  noradId: number;
  az: number;
  alt: number;
  dir: [number, number, number];
  rangeKm: number;
  speedKmS: number;
  altitudeKm: number;
  subLat: number;
  subLon: number;
}

const TLE_CACHE_KEY = 'opensky:tle:v1';
const TLE_TTL = 2 * 60 * 60 * 1000;
const GROUPS: SatelliteGroup[] = ['stations', 'science', 'weather', 'visual'];

const NICE_NAMES: Record<string, string> = {
  'ISS (ZARYA)': 'ISS',
  'CSS (TIANHE)': 'Tiangong',
  HST: 'Hubble Space Telescope',
  'ISS (NAUKA)': 'ISS · Nauka',
  'ISS (POISK)': 'ISS · Poisk',
  'ISS (UNITY)': 'ISS · Unity',
  'ISS (DESTINY)': 'ISS · Destiny',
  'ISS (ZVEZDA)': 'ISS · Zvezda',
  'ISS (CANADARM2)': 'ISS · Canadarm2',
  'ISS (KIBO)': 'ISS · Kibo',
  'ISS (COLUMBUS)': 'ISS · Columbus',
};

const STATION_BLURBS: Record<string, string> = {
  ISS:
    'The International Space Station: a football-field-sized laboratory orbiting about 400 km above Earth, continuously crewed since November 2000. It circles the planet roughly every 93 minutes and is often the brightest moving “star” in the sky.',
  Tiangong:
    'Tiangong (“Heavenly Palace”): China’s modular space station, assembled in low Earth orbit and continuously crewed since 2022. Its dark, T-shaped silhouette can occasionally be spotted crossing the twilight sky.',
  'ISS (ZARYA)':
    'The International Space Station: a football-field-sized laboratory orbiting about 400 km above Earth, continuously crewed since November 2000. It circles the planet roughly every 93 minutes and is often the brightest moving “star” in the sky.',
  'CSS (TIANHE)':
    'Tiangong (“Heavenly Palace”): China’s modular space station, assembled in low Earth orbit and continuously crewed since 2022. Its dark, T-shaped silhouette can occasionally be spotted crossing the twilight sky.',
  HST: 'The Hubble Space Telescope has orbited above Earth’s atmosphere since 1990, returning deep-field images of the universe that reshaped astronomy.',
};

function inferCategory(name: string, group: SatelliteGroup): string {
  const n = name.toUpperCase();
  if (group === 'stations') {
    if (/R\/B|DEB|AKM|OBJECT|PLATFORM/.test(n)) return 'Orbital debris / rocket body';
    return 'Space station / crewed spacecraft';
  }
  if (/R\/B|DEB|AKM|FRAGMENT|OBJECT [A-Z]$/.test(n)) return 'Rocket body / orbital debris';
  if (n === 'HST') return 'Space telescope';
  if (/NOAA|METEOR|GOES|FENGYUN|HIMAWARI|DMSP|NPP|SUOMI|TERRA|AQUA|LANDSAT|SENTINEL|ERS|ENVISAT|TIROS|NIMBUS|GEOSAT|OCEANSAT|RESURS|KANOPUS|ELEKTRO/.test(n))
    return 'Earth observation satellite';
  if (/IRIDIUM|GLOBALSTAR|ORBCOMM|ONEWEB|STARLINK|INTELSAT|INMARSAT|EUTELSAT|SES|TDRS|MOLNIYA|MERIDIAN|LUCH|GONETS|YAOGAN|TDRS/.test(n))
    return 'Communications satellite';
  if (/NAVSTAR|GPS|GLONASS|GALILEO|BEIDOU|CZ-3/.test(n)) return 'Navigation satellite';
  if (group === 'science') return 'Science satellite';
  if (group === 'weather') return 'Weather satellite';
  if (/USA|NROL|KH-|LACROSSE|KEYHOLE/.test(n)) return 'Reconnaissance satellite';
  return 'Tracked orbital object';
}

function niceName(raw: string): string {
  const n = raw.trim().replace(/\s+/g, ' ');
  return NICE_NAMES[n] || n;
}

/** Parse a multi-object 3-line TLE file. */
export function parseTleText(text: string, group: SatelliteGroup): Array<{
  noradId: number;
  rawName: string;
  intlDes: string;
  line1: string;
  line2: string;
}> {
  const lines = text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  const out: Array<{ noradId: number; rawName: string; intlDes: string; line1: string; line2: string }> = [];
  for (let i = 0; i < lines.length - 2; i++) {
    if (lines[i + 1].startsWith('1 ') && lines[i + 2].startsWith('2 ')) {
      const rawName = lines[i].trim();
      const line1 = lines[i + 1];
      const line2 = lines[i + 2];
      const noradId = parseInt(line1.slice(2, 7), 10);
      if (Number.isFinite(noradId) && line1.length >= 60 && line2.length >= 60) {
        out.push({
          noradId,
          rawName,
          intlDes: line1.slice(9, 17).trim(),
          line1,
          line2,
        });
      }
      i += 2;
    }
  }
  void group;
  return out;
}

export function buildSatCatalog(groupTexts: Partial<Record<SatelliteGroup, string>>): SatEntry[] {
  const byId = new Map<number, SatEntry>();
  for (const group of GROUPS) {
    const text = groupTexts[group];
    if (!text) continue;
    for (const t of parseTleText(text, group)) {
      // Stations win over duplicates in other groups.
      if (byId.has(t.noradId) && group !== 'stations') continue;
      let satrec: satellite.SatRec;
      try {
        satrec = satellite.twoline2satrec(t.line1, t.line2);
      } catch {
        continue;
      }
      if (!satrec || !Number.isFinite(satrec.no) || satrec.no <= 0) continue;
      const epoch = new Date((satrec.jdsatepoch - 2440587.5) * 86400000);
      const periodMin = (2 * Math.PI) / satrec.no;
      const name = niceName(t.rawName);
      const entry: SatEntry = {
        noradId: t.noradId,
        name,
        intlDes: t.intlDes,
        line1: t.line1,
        line2: t.line2,
        satrec,
        epoch,
        inclination: (satrec.inclo * 180) / Math.PI,
        periodMin,
        group,
        category: inferCategory(t.rawName, group),
      };
      byId.set(t.noradId, entry);
    }
  }
  const groupOrder: Record<SatelliteGroup, number> = { stations: 0, science: 1, weather: 2, visual: 3 };
  return [...byId.values()].sort((a, b) => groupOrder[a.group] - groupOrder[b.group] || a.noradId - b.noradId);
}

export interface TleLoadResult {
  entries: SatEntry[];
  source: 'celestrak' | 'cache' | 'stale' | 'snapshot';
  fetchedAt: number;
  errors: string[];
}

interface TleCache {
  at: number;
  groups: Partial<Record<SatelliteGroup, string>>;
}

const CELESTRAK_BASE = 'https://celestrak.org/NORAD/elements/gp.php';
const CELESTRAK_PROXY = '/api/celestrak';

async function fetchText(url: string, timeoutMs: number): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const head = text.trimStart().slice(0, 20).toLowerCase();
    if (!text || head.startsWith('<') || head.startsWith('{') || /No GP data found/i.test(text)) {
      throw new Error('unexpected response');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGroup(group: SatelliteGroup): Promise<string> {
  let lastErr = 'unavailable';
  // 1) Same-origin cached proxy (dev server, self-hosted server.mjs, Vercel/Netlify functions)
  try {
    return await fetchText(`${CELESTRAK_PROXY}?GROUP=${group}&FORMAT=tle`, 24000);
  } catch (e) {
    lastErr = e instanceof Error ? e.message : 'proxy failed';
  }
  // 2) Direct CelesTrak (CORS-enabled, works on any static host)
  try {
    return await fetchText(`${CELESTRAK_BASE}?GROUP=${group}&FORMAT=tle`, 18000);
  } catch (e) {
    lastErr = e instanceof Error ? e.message : 'direct fetch failed';
  }
  throw new Error(`CelesTrak ${group}: ${lastErr}`);
}

/**
 * Load live TLEs from CelesTrak (with a local cache and a small bundled snapshot as last resort).
 * CelesTrak supports CORS, so this works in static deployments as well.
 */
export async function fetchSatelliteCatalog(onTexts?: (texts: Partial<Record<SatelliteGroup, string>>, source: TleLoadResult['source']) => void): Promise<TleLoadResult> {
  let cache: TleCache | null = null;
  try {
    const raw = localStorage.getItem(TLE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TleCache;
      if (parsed && parsed.groups) cache = parsed;
    }
  } catch {
    /* ignore */
  }
  if (cache && Date.now() - cache.at < TLE_TTL) {
    const entries = buildSatCatalog(cache.groups);
    if (entries.length > 0) {
      onTexts?.(cache.groups, 'cache');
      return { entries, source: 'cache', fetchedAt: cache.at, errors: [] };
    }
  }

  const errors: string[] = [];
  const texts: Partial<Record<SatelliteGroup, string>> = {};
  const results = await Promise.allSettled(GROUPS.map(async (g) => ({ g, text: await fetchGroup(g) })));
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.status === 'fulfilled') {
      texts[r.value.g] = r.value.text;
    } else {
      errors.push(r.reason instanceof Error ? r.reason.message : `CelesTrak ${GROUPS[i]} failed`);
    }
  }

  const fetchedGroups = Object.keys(texts).length;
  if (fetchedGroups > 0) {
    // Keep cached groups for any that failed.
    const merged: Partial<Record<SatelliteGroup, string>> = { ...(cache?.groups || {}), ...texts };
    const entries = buildSatCatalog(merged);
    if (entries.length > 0) {
      const at = Date.now();
      try {
        localStorage.setItem(TLE_CACHE_KEY, JSON.stringify({ at, groups: merged }));
      } catch {
        /* ignore */
      }
      onTexts?.(merged, 'celestrak');
      return { entries, source: 'celestrak', fetchedAt: at, errors };
    }
  }

  if (cache) {
    const entries = buildSatCatalog(cache.groups);
    if (entries.length > 0) {
      onTexts?.(cache.groups, 'stale');
      return { entries, source: 'stale', fetchedAt: cache.at, errors };
    }
  }

  // Bundled offline snapshot
  try {
    const snap = (await import('../data/tleFallback.json')).default as { fetchedAt: string; groups: Partial<Record<SatelliteGroup, string>> };
    const entries = buildSatCatalog(snap.groups);
    onTexts?.(snap.groups, 'snapshot');
    return {
      entries,
      source: 'snapshot',
      fetchedAt: new Date(snap.fetchedAt).getTime(),
      errors,
    };
  } catch {
    return { entries: [], source: 'stale', fetchedAt: 0, errors };
  }
}

export function makeObserverGd(lat: number, lon: number, elevationM: number): satellite.GeodeticLocation {
  return {
    longitude: (lon * Math.PI) / 180,
    latitude: (lat * Math.PI) / 180,
    height: elevationM / 1000,
  };
}

/** Propagate one TLE with SGP4 and return apparent topocentric look angles. */
export function propagateSat(sat: SatEntry, date: Date, observerGd: satellite.GeodeticLocation): SatSkyPosition | null {
  let pv: satellite.PositionAndVelocity;
  try {
    pv = satellite.propagate(sat.satrec, date);
  } catch {
    return null;
  }
  if (!pv || !pv.position || typeof pv.position === 'boolean' || !pv.velocity || typeof pv.velocity === 'boolean') {
    return null;
  }
  const pos = pv.position;
  const vel = pv.velocity;
  const gmst = satellite.gstime(date);
  let look: satellite.LookAngles;
  let geo: satellite.GeodeticLocation;
  try {
    const ecf = satellite.eciToEcf(pos, gmst);
    look = satellite.ecfToLookAngles(observerGd, ecf);
    geo = satellite.eciToGeodetic(pos, gmst);
  } catch {
    return null;
  }
  const altDeg = look.elevation * (180 / Math.PI);
  const azDeg = look.azimuth * (180 / Math.PI);
  const az = ((azDeg % 360) + 360) % 360;
  const altRad = (altDeg * Math.PI) / 180;
  const azRad = (az * Math.PI) / 180;
  const dir: [number, number, number] = [
    Math.cos(altRad) * Math.sin(azRad),
    Math.sin(altRad),
    -Math.cos(altRad) * Math.cos(azRad),
  ];
  return {
    noradId: sat.noradId,
    az,
    alt: altDeg,
    dir,
    rangeKm: look.rangeSat,
    speedKmS: Math.hypot(vel.x, vel.y, vel.z),
    altitudeKm: geo.height,
    subLat: satellite.degreesLat(geo.latitude),
    subLon: satellite.degreesLong(geo.longitude),
  };
}

export function satelliteBlurb(sat: SatEntry): string {
  return (
    STATION_BLURBS[sat.name] ||
    `A ${sat.category.toLowerCase()} tracked in Earth orbit. Its position is propagated live from the latest public two-line element set using SGP4; range, speed and altitude update in real time.`
  );
}

/** Compute a short sky-track arc for the selected satellite (minutes relative to now). */
export function computeOrbitTrack(
  sat: SatEntry,
  observerGd: satellite.GeodeticLocation,
  date: Date,
  beforeMin = 25,
  afterMin = 65,
  stepSec = 45,
): Array<{ dir: [number, number, number]; alt: number; at: number }> {
  const out: Array<{ dir: [number, number, number]; alt: number; at: number }> = [];
  for (let m = -beforeMin; m <= afterMin; m += stepSec / 60) {
    const t = new Date(date.getTime() + m * 60000);
    const p = propagateSat(sat, t, observerGd);
    if (p && p.alt > -5) out.push({ dir: p.dir, alt: p.alt, at: t.getTime() });
  }
  return out;
}

/** Find the next pass above minElevation degrees by scanning forward with SGP4. */
export function findNextPass(
  sat: SatEntry,
  observerGd: satellite.GeodeticLocation,
  from: Date,
  minElevation = 10,
  hours = 36,
  stepSec = 30,
): SatellitePass | null {
  const totalSteps = Math.floor((hours * 3600) / stepSec);
  let inPass = false;
  let start: Date | null = null;
  let maxEl = -90;
  let lastAbove: Date | null = null;
  for (let i = 0; i <= totalSteps; i++) {
    const t = new Date(from.getTime() + i * stepSec * 1000);
    const p = propagateSat(sat, t, observerGd);
    const el = p ? p.alt : -90;
    if (el >= minElevation) {
      if (!inPass) {
        inPass = true;
        start = t;
        maxEl = el;
      }
      if (el > maxEl) maxEl = el;
      lastAbove = t;
    } else if (inPass) {
      if (start && lastAbove && maxEl >= minElevation + 4) {
        return { start, maxElevation: maxEl, durationMin: (lastAbove.getTime() - start.getTime()) / 60000 };
      }
      inPass = false;
    }
  }
  if (inPass && start && lastAbove && maxEl >= minElevation + 4) {
    return { start, maxElevation: maxEl, durationMin: (lastAbove.getTime() - start.getTime()) / 60000 };
  }
  return null;
}

export function satelliteGroupLabel(sat: SatEntry): string {
  switch (sat.group) {
    case 'stations':
      return 'CelesTrak · stations';
    case 'visual':
      return 'CelesTrak · brightest 150';
    case 'science':
      return 'CelesTrak · science';
    case 'weather':
      return 'CelesTrak · weather';
  }
}
