import * as Astronomy from 'astronomy-engine';
import type { BodyDef, DistantMoonDef, SmallBodyDef } from '../data/bodies';
import {
  ASTEROID_DEFS,
  BODY_BY_ID,
  BODY_DEFS,
  DISTANT_MOON_DEFS,
  GALILEAN_MOONS,
} from '../data/bodies';
import { CONSTELLATIONS, DEEP_SKY, STARS } from '../data/catalogs';
import { CONSTELLATION_NOTES, STAR_NOTES } from '../data/notes';
import type {
  BodyMeshState,
  ConstellationInfo,
  GeoLocation,
  SkyObject,
} from '../types';

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;
export const AU_KM = 149597870.7;
export const OBLIQUITY_J2000 = 23.4392911 * D2R;

export type Vec3 = [number, number, number];

export function makeObserver(loc: Pick<GeoLocation, 'lat' | 'lon' | 'elevation'>) {
  return new Astronomy.Observer(loc.lat, loc.lon, loc.elevation || 0);
}

export function norm360(deg: number) {
  return ((deg % 360) + 360) % 360;
}

export function norm180(deg: number) {
  const x = norm360(deg);
  return x > 180 ? x - 360 : x;
}

export function shortestAngle(from: number, to: number) {
  return norm180(to - from);
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** Convert an Astronomy Engine HOR vector (x=N, y=W, z=Up) into our world frame (x=E, y=Up, z=S). */
export function horToWorld(x: number, y: number, z: number): Vec3 {
  return [-y, z, -x];
}

export function eqjVecToWorld(v: { x: number; y: number; z: number }, rot: Astronomy.RotationMatrix): Vec3 {
  // Astronomy Engine stores RotationMatrix.rot transposed relative to its RotateVector multiply order.
  const m = rot.rot;
  const hx = m[0][0] * v.x + m[1][0] * v.y + m[2][0] * v.z;
  const hy = m[0][1] * v.x + m[1][1] * v.y + m[2][1] * v.z;
  const hz = m[0][2] * v.x + m[1][2] * v.y + m[2][2] * v.z;
  return horToWorld(hx, hy, hz);
}

export function raDecToEqj(raDeg: number, decDeg: number) {
  const ra = raDeg * D2R;
  const dec = decDeg * D2R;
  const cd = Math.cos(dec);
  return { x: cd * Math.cos(ra), y: cd * Math.sin(ra), z: Math.sin(dec) };
}

export function eqjToWorld(raDeg: number, decDeg: number, rot: Astronomy.RotationMatrix): Vec3 {
  const v = raDecToEqj(raDeg, decDeg);
  const d = eqjVecToWorld(v, rot);
  return normalize(d);
}

export function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function altAzToDir(altDeg: number, azDeg: number): Vec3 {
  const alt = altDeg * D2R;
  const az = azDeg * D2R;
  const ca = Math.cos(alt);
  return [ca * Math.sin(az), Math.sin(alt), -ca * Math.cos(az)];
}

export function dirToAltAz(dir: Vec3): { alt: number; az: number } {
  const n = normalize(dir);
  const alt = Math.asin(clamp(n[1], -1, 1)) * R2D;
  const az = norm360(Math.atan2(n[0], -n[2]) * R2D);
  return { alt, az };
}

/** Basis columns that map local EQJ coordinates to our horizon-frame world. */
export function skyBasis(rot: Astronomy.RotationMatrix): { x: Vec3; y: Vec3; z: Vec3 } {
  return {
    x: eqjVecToWorld({ x: 1, y: 0, z: 0 }, rot),
    y: eqjVecToWorld({ x: 0, y: 1, z: 0 }, rot),
    z: eqjVecToWorld({ x: 0, y: 0, z: 1 }, rot),
  };
}

/** Angular separation in degrees between two world unit vectors. */
export function angleBetween(a: Vec3, b: Vec3) {
  const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
  return Math.acos(dot) * R2D;
}

/** Visual magnification of Solar System bodies so they remain legible in wide fields. */
export function bodyVisualScale(fov: number) {
  return clamp(Math.sqrt(55 / Math.max(fov, 4)), 1, 3.2);
}

export function moonPhaseName(elong: number): string {
  const e = norm360(elong);
  if (e < 20 || e >= 340) return 'New Moon';
  if (e < 80) return 'Waxing crescent';
  if (e < 100) return 'First quarter';
  if (e < 170) return 'Waxing gibbous';
  if (e < 190) return 'Full Moon';
  if (e < 260) return 'Waning gibbous';
  if (e < 280) return 'Last quarter';
  return 'Waning crescent';
}

export function moonIlluminationFraction(elong: number) {
  return (1 - Math.cos(norm360(elong) * D2R)) / 2;
}

const BV_STOPS: [number, [number, number, number]][] = [
  [-0.4, [0.58, 0.69, 1.0]],
  [-0.1, [0.71, 0.8, 1.0]],
  [0.2, [0.9, 0.93, 1.0]],
  [0.5, [1.0, 0.96, 0.86]],
  [0.9, [1.0, 0.85, 0.64]],
  [1.3, [1.0, 0.72, 0.46]],
  [1.8, [1.0, 0.6, 0.36]],
];

export function bvToRgb(bv: number | undefined | null): [number, number, number] {
  const x = bv == null || Number.isNaN(bv) ? 0.55 : clamp(bv, -0.4, 1.8);
  for (let i = 0; i < BV_STOPS.length - 1; i++) {
    const [a, ca] = BV_STOPS[i];
    const [b, cb] = BV_STOPS[i + 1];
    if (x >= a && x <= b) {
      const t = (x - a) / (b - a);
      return [
        ca[0] + (cb[0] - ca[0]) * t,
        ca[1] + (cb[1] - ca[1]) * t,
        ca[2] + (cb[2] - ca[2]) * t,
      ];
    }
  }
  return BV_STOPS[0][1];
}

export function rgbToHex(rgb: [number, number, number]) {
  const c = (v: number) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0');
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

export function starColorHex(bv: number | undefined | null) {
  return rgbToHex(bvToRgb(bv));
}

export function bvColorName(bv: number | undefined | null): string {
  const x = bv == null || Number.isNaN(bv) ? 0.55 : bv;
  if (x < -0.05) return 'Blue-white';
  if (x < 0.3) return 'White';
  if (x < 0.6) return 'Yellow-white';
  if (x < 1.0) return 'Orange-yellow';
  if (x < 1.45) return 'Orange';
  return 'Red-orange';
}

export interface SolarResult {
  objects: SkyObject[];
  meshes: BodyMeshState[];
}

/** Compute real-time topocentric positions of the Sun, Moon and planets. */
export function computeSolarObjects(
  date: Date,
  observer: Astronomy.Observer,
  rot: Astronomy.RotationMatrix,
  fov: number,
): SolarResult {
  const objects: SkyObject[] = [];
  const meshes: BodyMeshState[] = [];
  const scale = bodyVisualScale(fov);
  const moonElong = Astronomy.MoonPhase(date);

  for (const def of BODY_DEFS) {
    const eq = Astronomy.Equator(def.astro, date, observer, true, true);
    const hor = Astronomy.Horizon(date, observer, eq.ra, eq.dec, 'normal');
    const illum = Astronomy.Illumination(def.astro, date);
    const alt = hor.altitude;
    const az = norm360(hor.azimuth);
    const dir = altAzToDir(alt, az);
    const distanceAu = illum.geo_dist;
    const distanceKm = distanceAu * AU_KM;
    const angularDiameter = 2 * Math.atan(def.radiusKm / Math.max(distanceKm, 1)) * R2D;
    const baseDisplay = Math.max(angularDiameter * 1.25, def.minDiameterDeg * scale);
    const displayDiameter = Math.min(baseDisplay, Math.max(fov * 0.64, angularDiameter * 1.25));
    const visible = alt > 0.05;

    let phaseFraction = illum.phase_fraction;
    let phaseAngle = illum.phase_angle;
    let phaseName: string | undefined;
    if (def.key === 'moon') {
      phaseFraction = moonIlluminationFraction(moonElong);
      // Signed elongation → Sun–Moon–Earth phase angle in [0, 180], so the lit limb always faces the Sun.
      phaseAngle = Math.abs(180 - norm360(moonElong));
      phaseName = moonPhaseName(moonElong);
    } else if (def.key === 'sun') {
      phaseFraction = 1;
      phaseAngle = 0;
    }

    const subtitleBits: string[] = [def.subtitle];
    const obj: SkyObject = {
      id: def.id,
      name: def.name,
      kind: def.kind,
      group: 'solar',
      category: def.category,
      subtitle: subtitleBits.join(''),
      dir,
      alt,
      az,
      mag: illum.mag,
      visible,
      priority: def.priority,
      focusFov: def.focusFov,
      labelMode: 'body',
      color: def.color,
      angularDiameter,
      displayDiameter,
      phaseAngle,
      phaseFraction,
      ringTilt: illum.ring_tilt ?? null,
      distanceAu,
      distanceKm,
      dataSource: 'Astronomical Engine · live',
      live: true,
      description: def.description,
      meta: {
        defId: def.key,
        phaseName,
        sourceLabel: 'VSOP87 / ELP-2000',
      },
    };
    objects.push(obj);
    meshes.push({
      id: def.id,
      dir,
      displayDiameter,
      phaseAngle,
      visible,
      textureKey: def.texture,
      hasRing: !!def.ring,
      ringTilt: illum.ring_tilt ?? 0,
      color: def.color,
    });
  }
  return { objects, meshes };
}

/** Sidereal orbital periods in days for the Moon and planets, used to sample their sky-projected orbits. */
const SOLAR_ORBIT_PERIOD_DAYS: Record<string, number> = {
  moon: 27.321661,
  mercury: 87.9691,
  venus: 224.701,
  mars: 686.98,
  jupiter: 4332.589,
  saturn: 10759.22,
  uranus: 30685.4,
  neptune: 60189,
  pluto: 90560,
};

/**
 * Sample the selected body's orbit as seen from the current observer, in EQJ J2000 unit vectors.
 * The Earth (and observer) are held at the current instant while the body sweeps one sidereal
 * period around its primary, so the resulting closed loop projects the true orbit onto the sky
 * sphere (Earth-centred for the Moon, heliocentric for planets) instead of tracing Earth's daily
 * rotation.
 */
export function computeSolarOrbitEqj(
  bodyId: string,
  date: Date,
  observer: Astronomy.Observer,
  segments = 240,
): Vec3[] {
  const def = BODY_BY_ID[bodyId];
  const periodDays = SOLAR_ORBIT_PERIOD_DAYS[bodyId];
  if (!def || def.key === 'sun' || !periodDays) return [];

  const nowMs = date.getTime();
  const periodMs = periodDays * 86400000;
  const obs = Astronomy.ObserverVector(date, observer, false);
  const isMoon = def.key === 'moon';
  const earth = isMoon ? null : Astronomy.HelioVector(Astronomy.Body.Earth, date);
  const points: Vec3[] = [];

  for (let i = 0; i < segments; i++) {
    const t = new Date(nowMs + (i / segments - 0.5) * periodMs);
    let vx: number;
    let vy: number;
    let vz: number;
    if (isMoon) {
      const m = Astronomy.GeoMoon(t);
      vx = m.x - obs.x;
      vy = m.y - obs.y;
      vz = m.z - obs.z;
    } else {
      const p = Astronomy.HelioVector(def.astro, t);
      vx = p.x - earth!.x - obs.x;
      vy = p.y - earth!.y - obs.y;
      vz = p.z - earth!.z - obs.z;
    }
    const len = Math.hypot(vx, vy, vz) || 1;
    points.push([vx / len, vy / len, vz / len]);
  }
  return points;
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface AsteroidBeltBody {
  /** Geocentric EQJ J2000 unit direction. */
  dir: Vec3;
  distanceAu: number;
}

/**
 * Deterministically populate the main asteroid belt (2.1–3.3 AU) with low-poly belt members and
 * return their current geocentric sky directions for instanced rendering.
 */
export function computeAsteroidBelt(date: Date, count = 760): AsteroidBeltBody[] {
  const rand = mulberry32(0x0a57e20d);
  const earth = Astronomy.HelioVector(Astronomy.Body.Earth, date);
  const jd = date.getTime() / 86400000 + 2440587.5;
  const ce = Math.cos(OBLIQUITY_J2000);
  const se = Math.sin(OBLIQUITY_J2000);
  const out: AsteroidBeltBody[] = [];

  for (let i = 0; i < count; i++) {
    const a = 2.08 + 1.22 * rand();
    const e = 0.012 + 0.17 * Math.pow(rand(), 1.6);
    const inc = Math.pow(rand(), 1.7) * 16 * D2R;
    const om = rand() * Math.PI * 2;
    const w = rand() * Math.PI * 2;
    const m0 = rand() * Math.PI * 2;
    const periodDays = 365.2568983 * Math.pow(a, 1.5);
    const M = m0 + ((2 * Math.PI) / periodDays) * (jd - 2451545.0);
    let E = M + e * Math.sin(M);
    for (let k = 0; k < 6; k++) {
      E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    }
    const xv = a * (Math.cos(E) - e);
    const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(w);
    const sw = Math.sin(w);
    const co = Math.cos(om);
    const so = Math.sin(om);
    const ci = Math.cos(inc);
    const si = Math.sin(inc);
    const xe = (co * cw - so * sw * ci) * xv + (-co * sw - so * cw * ci) * yv;
    const ye = (so * cw + co * sw * ci) * xv + (-so * sw + co * cw * ci) * yv;
    const ze = sw * si * xv + cw * si * yv;
    const xEq = xe;
    const yEq = ye * ce - ze * se;
    const zEq = ye * se + ze * ce;
    const gx = xEq - earth.x;
    const gy = yEq - earth.y;
    const gz = zEq - earth.z;
    const dist = Math.hypot(gx, gy, gz) || 1;
    out.push({ dir: [gx / dist, gy / dist, gz / dist], distanceAu: dist });
  }
  return out;
}

export interface CatalogObjectOptions {
  showAll?: boolean;
}

/** Stars, deep-sky objects and constellations transformed into the current horizon frame. */
export function computeCatalogObjects(
  date: Date,
  observer: Astronomy.Observer,
  rot: Astronomy.RotationMatrix,
): SkyObject[] {
  void date;
  void observer;
  const out: SkyObject[] = [];

  // --- Named stars ---
  for (const star of STARS) {
    if (!star.name) continue;
    const dir = eqjToWorld(star.ra, star.dec, rot);
    const { alt, az } = dirToAltAz(dir);
    const note = STAR_NOTES[star.name];
    const mag = star.mag;
    const minFov = mag <= 1.8 ? 0 : mag <= 3.0 ? 32 : mag <= 4.2 ? 24 : 18;
    const priority = 54 + clamp(5.5 - mag, -1.5, 8) * 4.2;
    const color = starColorHex(star.ci);
    const constellation = star.constellation || star.con || '';
    const generic = `A ${bvColorName(star.ci).toLowerCase()} ${spectralWords(star.spect)} in ${constellation}${star.dist ? `, about ${formatNumber(star.dist, star.dist < 100 ? 1 : 0)} light-years from Earth` : ''}.`;
    out.push({
      id: `star-${star.id}`,
      name: star.name,
      kind: 'star',
      group: 'star',
      category: 'Star',
      subtitle: [star.desig, constellation].filter(Boolean).join(' · '),
      dir,
      alt,
      az,
      mag,
      visible: alt > 0,
      priority,
      layer: 'starLabels',
      minFov,
      focusFov: 28,
      labelMode: 'star',
      color,
      distanceAu: null,
      dataSource: 'HYG / Hipparcos catalogue',
      description: note?.note || generic,
      meta: {
        star,
        colorName: bvColorName(star.ci),
        sourceLabel: 'Hipparcos · HYG v4.1',
      },
    });
  }

  // --- Deep-sky objects ---
  for (const dso of DEEP_SKY) {
    const dir = eqjToWorld(dso.ra, dso.dec, rot);
    const { alt, az } = dirToAltAz(dir);
    const minFov = dso.featured ? 0 : dso.mag != null && dso.mag <= 6 ? 36 : dso.mag != null && dso.mag <= 8.2 ? 25 : 17;
    const color = dso.group === 'galaxy' ? '#d8c4ff' : dso.group === 'nebula' ? '#ffb4c8' : dso.group === 'cluster' ? '#9fe4d1' : '#cbd6ee';
    const angular = parseDsoSize(dso.dim);
    out.push({
      id: `dso-${dso.id}`,
      name: dso.name,
      kind: dso.group === 'galaxy' ? 'galaxy' : dso.group === 'nebula' ? 'nebula' : dso.group === 'cluster' ? 'cluster' : 'dso',
      group: 'deepsky',
      category: dso.typeLabel,
      subtitle: dso.catalog,
      dir,
      alt,
      az,
      mag: dso.mag,
      visible: alt > 0,
      priority: dso.priority,
      layer: 'deepSky',
      minFov,
      focusFov: dso.focusFov,
      labelMode: 'dso',
      color,
      angularDiameter: angular,
      distanceAu: null,
      dataSource: 'Messier / NGC catalogue',
      description: dso.desc,
      meta: {
        dso,
        sourceLabel: 'Messier · d3-celestial',
      },
    });
  }

  // --- Constellations (label anchors) ---
  for (const con of CONSTELLATIONS) {
    const dir = eqjToWorld(con.ra, con.dec, rot);
    const { alt, az } = dirToAltAz(dir);
    out.push({
      id: `constellation-${con.abbr}`,
      name: con.name,
      kind: 'constellation',
      group: 'constellation',
      category: 'Constellation',
      subtitle: `${con.abbr} · IAU constellation`,
      dir,
      alt,
      az,
      mag: null,
      visible: alt > 2,
      priority: con.rank === 1 ? 44 : con.rank === 2 ? 38 : 32,
      layer: 'constellations',
      minFov: con.rank <= 2 ? 0 : 36,
      focusFov: 68,
      labelMode: 'constellation',
      color: '#a8bce6',
      distanceAu: null,
      description: constellationDescription(con),
      meta: { constellation: con },
    });
  }

  return out;
}

function spectralWords(spect: string | undefined) {
  if (!spect) return 'star';
  const s = spect.trim().toUpperCase();
  if (s.startsWith('O') || s.startsWith('B')) return 'hot blue star';
  if (s.startsWith('A')) return 'white star';
  if (s.startsWith('F')) return 'yellow-white star';
  if (s.startsWith('G')) return 'Sun-like yellow star';
  if (s.startsWith('K')) return 'orange star';
  if (s.startsWith('M') || s.startsWith('C') || s.startsWith('S')) return 'red star';
  return 'star';
}

export function constellationDescription(con: ConstellationInfo): string {
  const note = CONSTELLATION_NOTES[con.name];
  if (note) return note;
  const hemi = con.dec >= 0 ? 'northern' : 'southern';
  return `${con.name} is one of the 88 internationally recognised constellations. It lies in the ${hemi} celestial hemisphere and is best seen from ${hemi} latitudes during its season in the night sky.`;
}

export function parseDsoSize(dim: string): number | null {
  if (!dim) return null;
  const first = dim.split('x')[0];
  const n = parseFloat(first);
  if (!Number.isFinite(n)) return null;
  return n / 60; // arcminutes -> degrees
}

export function formatNumber(v: number, digits = 0) {
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// ---------------------------------------------------------------------------
// Small bodies (asteroids) — online JPL Horizons results with Kepler fallback
// ---------------------------------------------------------------------------

export interface HorizonsEpoch {
  fetchedAt: number;
  epoch: string;
  raDeg: number;
  decDeg: number;
  azDeg: number;
  elDeg: number;
  mag: number | null;
  angDiamArcsec: number | null;
  deltaAu: number | null;
  stoAngleDeg: number | null;
  targetName?: string;
}

export type HorizonsMap = Record<string, HorizonsEpoch>;

export function keplerAsteroidDir(
  def: SmallBodyDef,
  date: Date,
  rot: Astronomy.RotationMatrix,
): { dir: Vec3; distAu: number } {
  const el = def.fallback;
  const jd = date.getTime() / 86400000 + 2440587.5;
  const meanAnomaly = norm360(el.ma + (360 / el.per) * (jd - el.epoch));
  const M = meanAnomaly * D2R;
  const e = el.e;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 6; i++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  const xv = el.a * (Math.cos(E) - e);
  const yv = el.a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = el.w * D2R;
  const om = el.om * D2R;
  const inc = el.i * D2R;
  const cw = Math.cos(w), sw = Math.sin(w), co = Math.cos(om), so = Math.sin(om), ci = Math.cos(inc), si = Math.sin(inc);
  const xe = (co * cw - so * sw * ci) * xv + (-co * sw - so * cw * ci) * yv;
  const ye = (so * cw + co * sw * ci) * xv + (-so * sw + co * cw * ci) * yv;
  const ze = (sw * si) * xv + (cw * si) * yv;
  // Ecliptic J2000 -> equatorial J2000
  const xEq = xe;
  const yEq = ye * Math.cos(OBLIQUITY_J2000) - ze * Math.sin(OBLIQUITY_J2000);
  const zEq = ye * Math.sin(OBLIQUITY_J2000) + ze * Math.cos(OBLIQUITY_J2000);
  const earth = Astronomy.HelioVector(Astronomy.Body.Earth, date);
  const gx = xEq - earth.x;
  const gy = yEq - earth.y;
  const gz = zEq - earth.z;
  const distAu = Math.hypot(gx, gy, gz);
  const dir = eqjVecToWorld({ x: gx / distAu, y: gy / distAu, z: gz / distAu }, rot);
  return { dir, distAu };
}

export function buildSmallBodies(
  date: Date,
  observer: Astronomy.Observer,
  rot: Astronomy.RotationMatrix,
  horizons: HorizonsMap,
): SkyObject[] {
  const out: SkyObject[] = [];
  for (const def of ASTEROID_DEFS) {
    const fetched = horizons[def.id];
    let dir: Vec3;
    let alt: number;
    let az: number;
    let mag: number | null = null;
    let angularDiameter: number | null = null;
    let distanceAu: number | null = null;
    let phaseAngle: number | null = null;
    let source: 'horizons' | 'kepler' = 'kepler';
    let sourceLabel = 'Keplerian elements · approximate';
    const ageMs = fetched ? Date.now() - fetched.fetchedAt : Infinity;
    const fresh = ageMs < 20 * 60 * 1000;
    if (fetched) {
      const hor = Astronomy.Horizon(date, observer, fetched.raDeg / 15, fetched.decDeg, 'normal');
      alt = hor.altitude;
      az = norm360(hor.azimuth);
      dir = altAzToDir(alt, az);
      mag = fetched.mag;
      distanceAu = fetched.deltaAu;
      phaseAngle = fetched.stoAngleDeg;
      angularDiameter =
        fetched.angDiamArcsec ??
        (distanceAu ? 2 * Math.atan(def.diameterKm / 2 / (distanceAu * AU_KM)) * R2D * 3600 : null);
      source = 'horizons';
      sourceLabel = fresh
        ? 'JPL Horizons · live'
        : `JPL Horizons · cached ${ageMs < 3600000 ? `${Math.max(1, Math.round(ageMs / 60000))}m` : `${Math.round(ageMs / 3600000)}h`} ago`;
    } else {
      const k = keplerAsteroidDir(def, date, rot);
      dir = k.dir;
      const aa = dirToAltAz(dir);
      alt = aa.alt;
      az = aa.az;
      distanceAu = k.distAu;
      angularDiameter = 2 * Math.atan(def.diameterKm / 2 / (k.distAu * AU_KM)) * R2D * 3600;
    }
    const angularDeg = angularDiameter != null ? angularDiameter / 3600 : null;
    out.push({
      id: `asteroid-${def.id}`,
      name: def.name,
      kind: def.kind,
      group: 'smallbody',
      category: def.category,
      subtitle: def.designation,
      dir,
      alt,
      az,
      mag,
      visible: alt > 0,
      priority: def.priority,
      layer: 'smallBodies',
      minFov: 0,
      focusFov: def.focusFov,
      labelMode: 'small',
      color: def.color,
      angularDiameter: angularDeg,
      distanceAu,
      phaseAngle,
      dataSource: fetched ? 'JPL Horizons' : 'Kepler approximation',
      live: !!fetched && fresh,
      description: def.description,
      meta: {
        defId: def.id,
        smallBody: {
          defId: def.id,
          horizonsAt: fetched?.fetchedAt ?? 0,
          source,
          epoch: fetched?.epoch,
          angularDiameterArcsec: angularDiameter,
          distanceAu,
          phaseAngle,
        },
        sourceLabel,
      },
    });
  }
  return out;
}

export interface DistantMoonState {
  def: DistantMoonDef;
  dir: Vec3;
  alt: number;
  az: number;
  mag: number | null;
  separationArcmin: number | null;
  positionAngle: number | null;
  fetchedAt: number;
}

/** Build panel-only moon rows (Titan, Enceladus, Triton, Charon) from Horizons data. */
export function buildDistantMoonStates(
  date: Date,
  observer: Astronomy.Observer,
  horizons: HorizonsMap,
  parentDirs: Record<string, Vec3>,
): Record<string, DistantMoonState[]> {
  const byParent: Record<string, DistantMoonState[]> = {};
  for (const def of DISTANT_MOON_DEFS) {
    const fetched = horizons[def.id];
    if (!fetched) continue;
    const hor = Astronomy.Horizon(date, observer, fetched.raDeg / 15, fetched.decDeg, 'normal');
    const alt = hor.altitude;
    const az = norm360(hor.azimuth);
    const dir = altAzToDir(alt, az);
    let sep: number | null = null;
    let pa: number | null = null;
    const pdir = parentDirs[def.parentId];
    if (pdir) {
      sep = angleBetween(dir, pdir) * 60;
      // local east/north at parent direction
      const ra = Math.atan2(pdir[0], -pdir[2]);
      const dec = Math.asin(clamp(pdir[1], -1, 1));
      const east: Vec3 = [Math.cos(ra), 0, Math.sin(ra)];
      const north: Vec3 = [-Math.sin(dec) * Math.sin(ra), Math.cos(dec), -Math.sin(dec) * Math.cos(ra)];
      const dd: Vec3 = [dir[0] - pdir[0], dir[1] - pdir[1], dir[2] - pdir[2]];
      const e = dd[0] * east[0] + dd[2] * east[2];
      const n = dd[0] * north[0] + dd[1] * north[1] + dd[2] * north[2];
      pa = norm360(Math.atan2(e, n) * R2D);
    }
    if (!byParent[def.parentId]) byParent[def.parentId] = [];
    byParent[def.parentId].push({
      def,
      dir,
      alt,
      az,
      mag: fetched.mag,
      separationArcmin: sep,
      positionAngle: pa,
      fetchedAt: fetched.fetchedAt,
    });
  }
  return byParent;
}

export interface GalileanState {
  key: string;
  name: string;
  diameterKm: number;
  blurb: string;
  separationArcmin: number;
  positionAngle: number;
}

/** Compute live sky-plane offsets of Jupiter's four Galilean moons (arcminutes, PA from N through E). */
export function computeGalileanMoons(date: Date): GalileanState[] {
  const info = Astronomy.JupiterMoons(date);
  const jup = Astronomy.GeoVector(Astronomy.Body.Jupiter, date, true);
  const ra = Math.atan2(jup.y, jup.x);
  const dec = Math.asin(clamp(jup.z / Math.hypot(jup.x, jup.y, jup.z), -1, 1));
  const dist = Math.hypot(jup.x, jup.y, jup.z);
  const east = { x: -Math.sin(ra), y: Math.cos(ra), z: 0 };
  const north = {
    x: -Math.cos(ra) * Math.sin(dec),
    y: -Math.sin(ra) * Math.sin(dec),
    z: Math.cos(dec),
  };
  return GALILEAN_MOONS.map((m) => {
    const v = info[m.key];
    const e = v.x * east.x + v.y * east.y + v.z * east.z;
    const n = v.x * north.x + v.y * north.y + v.z * north.z;
    const sepRad = Math.hypot(e, n) / dist;
    return {
      key: m.key,
      name: m.name,
      diameterKm: m.diameterKm,
      blurb: m.blurb,
      separationArcmin: sepRad * R2D * 60,
      positionAngle: norm360(Math.atan2(e, n) * R2D),
    };
  });
}

export function formatPa(paDeg: number): string {
  // Convert position angle to one of 8 compass-like directions on the sky (relative to celestial north/east)
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(norm360(paDeg) / 45) % 8];
}

export interface NextHorizonEvent {
  kind: 'rise' | 'set';
  time: Date;
  label: string;
}

/** Next rise/set for a solar-system body, or null when circumpolar / never rises. */
export function nextRiseSet(def: BodyDef, date: Date, observer: Astronomy.Observer): { rise: Date | null; set: Date | null; circumpolar: boolean } {
  const riseT = Astronomy.SearchRiseSet(def.astro, observer, +1, date, 2);
  const setT = Astronomy.SearchRiseSet(def.astro, observer, -1, date, 2);
  return {
    rise: riseT ? riseT.date : null,
    set: setT ? setT.date : null,
    circumpolar: !riseT && !setT,
  };
}

export function angularRadiusPx(angularDiameterDeg: number, fovDeg: number, viewportHeight: number) {
  const halfFov = (fovDeg * D2R) / 2;
  const pxPerRad = viewportHeight / (2 * Math.tan(halfFov));
  const rad = (angularDiameterDeg * D2R) / 2;
  return Math.tan(rad) * pxPerRad;
}

export function deepSkyFallbackNote(): string {
  return 'If JPL Horizons is unreachable, small bodies fall back to Keplerian elements and are labelled accordingly.';
}
