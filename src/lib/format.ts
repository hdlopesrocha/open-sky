import { AU_KM, D2R, clamp } from './astro';

export function formatClock(date: Date, timeZone: string, withSeconds = false): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString().slice(11, withSeconds ? 19 : 16);
  }
}

export function formatDateShort(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
      .format(date)
      .toUpperCase();
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatLongDate(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(date)
      .toUpperCase();
  } catch {
    return date.toDateString().toUpperCase();
  }
}

export function formatTimeZoneAbbr(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'short' }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || timeZone.split('/').pop() || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatTimeAt(date: Date, timeZone: string): string {
  return formatClock(date, timeZone, false);
}

export function formatAlt(alt: number): string {
  const rounded = Math.round(alt * 10) / 10;
  const sign = rounded >= 0 ? '+' : '−';
  return `${sign}${Math.abs(rounded).toFixed(1)}°`;
}

export function formatAltShort(alt: number): string {
  const r = Math.round(alt);
  return `${r >= 0 ? '+' : '−'}${Math.abs(r)}°`;
}

export function formatAz(az: number): string {
  const a = ((az % 360) + 360) % 360;
  return `${a.toFixed(1)}°`;
}

export function formatMag(mag: number | null | undefined): string {
  if (mag == null || !Number.isFinite(mag)) return '—';
  return mag < 0 ? `−${Math.abs(mag).toFixed(2)}` : `+${mag.toFixed(2)}`;
}

export function formatMag1(mag: number | null | undefined): string {
  if (mag == null || !Number.isFinite(mag)) return '—';
  return mag < 0 ? `−${Math.abs(mag).toFixed(1)}` : `+${mag.toFixed(1)}`;
}

export function formatAngular(deg: number | null | undefined): string {
  if (deg == null || !Number.isFinite(deg)) return '—';
  if (deg >= 1) return `${deg.toFixed(2)}°`;
  const arcmin = deg * 60;
  if (arcmin >= 1) return `${arcmin.toFixed(1)}′`;
  const arcsec = arcmin * 60;
  return `${arcsec < 10 ? arcsec.toFixed(2) : arcsec.toFixed(1)}″`;
}

export function formatDistanceAu(au: number | null | undefined): string {
  if (au == null || !Number.isFinite(au)) return '—';
  if (au < 0.01) return `${Math.round(au * AU_KM).toLocaleString('en-US')} km`;
  if (au < 10) return `${au.toFixed(3)} AU`;
  return `${au.toFixed(2)} AU`;
}

export function lightTimeFromAu(au: number | null | undefined): string {
  if (au == null || !Number.isFinite(au)) return '—';
  const sec = au * 499.004784;
  if (sec < 90) return `${sec.toFixed(1)} s`;
  if (sec < 3600) {
    const m = Math.floor(sec / 60);
    const s = Math.round(sec - m * 60);
    return `${m}m ${s.toString().padStart(2, '0')}s`;
  }
  if (sec < 86400) return `${(sec / 3600).toFixed(1)} h`;
  return `${(sec / 86400).toFixed(2)} days`;
}

export function formatKm(kn: number | null | undefined, digits = 0): string {
  if (kn == null || !Number.isFinite(kn)) return '—';
  return `${kn.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })} km`;
}

export function formatLightYears(ly: number | null | undefined): string {
  if (ly == null || !Number.isFinite(ly)) return '—';
  if (ly >= 1_000_000) return `${(ly / 1_000_000).toFixed(2)} million ly`;
  if (ly >= 10_000) return `${Math.round(ly / 1000).toLocaleString('en-US')},000 ly`;
  if (ly >= 1000) return `${(ly / 1000).toFixed(2)}k ly`;
  return `${ly < 10 ? ly.toFixed(2) : ly.toFixed(1)} ly`;
}

export function formatNumber(n: number, digits = 0): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function padDeg(deg: number): string {
  const r = ((Math.round(deg) % 360) + 360) % 360;
  return r.toString().padStart(3, '0');
}

export function signDeg(deg: number): string {
  const r = Math.round(deg);
  return `${r >= 0 ? '+' : '−'}${Math.abs(r).toString().padStart(2, '0')}°`;
}

export function compassPoint(azDeg: number): string {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const i = Math.round((((azDeg % 360) + 360) % 360) / 45) % 8;
  return names[i];
}

export function formatCoordPair(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? 'E' : 'W'}`;
}

export function formatDurationMinutes(min: number): string {
  if (min < 1) return '<1 min';
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min - h * 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function formatCountdown(from: Date, to: Date): string {
  const ms = to.getTime() - from.getTime();
  if (ms <= 0) return 'now';
  const mins = ms / 60000;
  if (mins < 60) return `in ${Math.max(1, Math.round(mins))} min`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins - h * 60);
  return m > 0 ? `in ${h}h ${m}m` : `in ${h}h`;
}

export function formatAgo(ts: number, now = Date.now()): string {
  if (!ts) return '—';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return `${h}h ago`;
}

/** Horizontal FOV for a vertical fov and aspect ratio. */
export function horizontalFovDeg(fovDeg: number, aspect: number): number {
  return 2 * Math.atan(Math.tan((clamp(fovDeg, 1, 179) * D2R) / 2) * aspect) * (180 / Math.PI);
}
