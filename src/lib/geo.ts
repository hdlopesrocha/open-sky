import type { GeoLocation } from '../types';

export type GpsResult =
  | { ok: true; lat: number; lon: number; accuracy: number }
  | { ok: false; reason: 'denied' | 'unavailable' | 'timeout' | 'unsupported' };

function fetchWithTimeout(url: string, ms = 6000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } }).finally(() =>
    clearTimeout(timer),
  );
}

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function safeTimezone(tz: string | undefined | null): string {
  if (!tz) return getDeviceTimezone();
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return 'UTC';
  }
}

/** True when the page can use device sensors (https or localhost). */
export function isSecureForSensors(): boolean {
  if (typeof window === 'undefined') return false;
  return window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
}

/** Must be called as directly as possible from a user gesture. */
export function requestGpsPosition(timeoutMs = 9000): Promise<GpsResult> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({ ok: false, reason: 'unsupported' });
      return;
    }
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            ok: true,
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracy: pos.coords.accuracy ?? 0,
          });
        },
        (err) => {
          if (err.code === 1) resolve({ ok: false, reason: 'denied' });
          else if (err.code === 3) resolve({ ok: false, reason: 'timeout' });
          else resolve({ ok: false, reason: 'unavailable' });
        },
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 120000 },
      );
    } catch {
      resolve({ ok: false, reason: 'unavailable' });
    }
  });
}

export interface ReverseGeocode {
  name: string;
  region?: string;
  country?: string;
  countryCode?: string;
}

/** Free client-side reverse geocoding (BigDataCloud). Falls back to coordinates as a name. */
export async function reverseGeocode(lat: number, lon: number): Promise<ReverseGeocode> {
  try {
    const res = await fetchWithTimeout(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&localityLanguage=en`,
      4500,
    );
    if (res.ok) {
      const j = await res.json();
      const city = (j.city || j.locality || j.principalSubdivision || '').trim();
      const region = (j.principalSubdivision || '').trim();
      const country = (j.countryName || '').trim();
      const countryCode = (j.countryCode || '').trim();
      if (city || country) {
        return {
          name: city || country || formatCoords(lat, lon),
          region: region && region !== city ? region : undefined,
          country: country || undefined,
          countryCode: countryCode || undefined,
        };
      }
    }
  } catch {
    /* ignore and fall through */
  }
  return { name: formatCoords(lat, lon) };
}

/** Network (IP-based) approximate location; no permission needed but city-level accuracy only. */
export async function fetchIpLocation(): Promise<GeoLocation> {
  // 1) ipwho.is — city-level, includes timezone
  try {
    const res = await fetchWithTimeout('https://ipwho.is/', 5500);
    if (res.ok) {
      const j = await res.json();
      if (j && j.success !== false && Number.isFinite(Number(j.latitude)) && Number.isFinite(Number(j.longitude))) {
        return {
          lat: Number(j.latitude),
          lon: Number(j.longitude),
          elevation: 0,
          name: (j.city || j.region || j.country || 'Approximate location').trim(),
          region: j.region && j.region !== j.city ? j.region : undefined,
          country: j.country || undefined,
          countryCode: j.country_code || undefined,
          timezone: safeTimezone(j.timezone?.id),
          source: 'approx',
        };
      }
    }
  } catch {
    /* try next provider */
  }
  // 2) geojs.io — reliable fallback
  try {
    const res = await fetchWithTimeout('https://get.geojs.io/v1/ip/geo.json', 5500);
    if (res.ok) {
      const j = await res.json();
      const lat = Number(j.latitude);
      const lon = Number(j.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          elevation: 0,
          name: (j.city || j.region || j.country || 'Approximate location').trim(),
          region: j.region && j.region !== j.city ? j.region : undefined,
          country: j.country || undefined,
          countryCode: j.country_code || undefined,
          timezone: safeTimezone(j.timezone || j.timezone_id),
          source: 'approx',
        };
      }
    }
  } catch {
    /* try next provider */
  }
  // 3) ipapi.co — last resort
  try {
    const res = await fetchWithTimeout('https://ipapi.co/json/', 5000);
    if (res.ok) {
      const j = await res.json();
      const lat = Number(j.latitude);
      const lon = Number(j.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          elevation: 0,
          name: (j.city || j.region || j.country_name || 'Approximate location').trim(),
          region: j.region && j.region !== j.city ? j.region : undefined,
          country: j.country_name || undefined,
          countryCode: j.country_code || undefined,
          timezone: safeTimezone(j.timezone),
          source: 'approx',
        };
      }
    }
  } catch {
    /* exhausted */
  }
  throw new Error('Unable to determine approximate location from the network.');
}

export function defaultLocation(): GeoLocation {
  return {
    lat: 51.4779,
    lon: -0.0015,
    elevation: 0,
    name: 'Greenwich',
    region: 'London',
    country: 'United Kingdom',
    countryCode: 'GB',
    timezone: 'Europe/London',
    source: 'default',
  };
}

export function formatCoords(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
}

export interface PlaceResult {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  countryCode?: string;
  lat: number;
  lon: number;
  elevation: number;
  timezone: string;
  population?: number;
}

/** Search places via Open-Meteo geocoding; also understands "lat, lon" pairs. */
export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  const q = query.trim();
  if (!q) return [];
  const coord = q.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (coord) {
    const lat = Number(coord[1]);
    const lon = Number(coord[2]);
    if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return [
        {
          id: -1,
          name: formatCoords(lat, lon),
          admin1: 'Custom coordinates',
          lat,
          lon,
          elevation: 0,
          timezone: getDeviceTimezone(),
        },
      ];
    }
  }
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=7&language=en&format=json`;
  const res = await fetchWithTimeout(url, 6000);
  if (!res.ok) throw new Error('Place search failed');
  const j = await res.json();
  const results = Array.isArray(j.results) ? j.results : [];
  return results.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    name: String(r.name),
    admin1: r.admin1 ? String(r.admin1) : undefined,
    country: r.country ? String(r.country) : undefined,
    countryCode: r.country_code ? String(r.country_code) : undefined,
    lat: Number(r.latitude),
    lon: Number(r.longitude),
    elevation: Number(r.elevation) || 0,
    timezone: safeTimezone(r.timezone as string | undefined),
    population: r.population ? Number(r.population) : undefined,
  }));
}
