import { computed, reactive, shallowRef } from 'vue';
import * as Astronomy from 'astronomy-engine';
import type {
  BodyMeshState,
  GeoLocation,
  LayerKey,
  Layers,
  PermissionPhase,
  SensorMode,
  SkyObject,
  Toast,
  VrSettings,
} from '../types';
import { ASTEROID_DEFS, DISTANT_MOON_DEFS } from '../data/bodies';
import tleSnapshotRaw from '../data/tleFallback.json';
import {
  buildDistantMoonStates,
  buildSmallBodies,
  computeCatalogObjects,
  computeSolarObjects,
  makeObserver,
  norm360,
  type DistantMoonState,
  type HorizonsMap,
} from '../lib/astro';
import {
  defaultLocation,
  fetchIpLocation,
  formatCoords,
  getDeviceTimezone,
  requestGpsPosition,
  reverseGeocode,
  safeTimezone,
  type PlaceResult,
} from '../lib/geo';
import {
  orientationTracker,
  waitForOrientation,
  type MotionPermissionResult,
} from '../lib/sensors';
import {
  fetchHorizonsBatch,
  type HorizonsTarget,
} from '../lib/horizons';
import { getNativeOrientation, nativeCall } from '../lib/nativeBridge';
import {
  buildSatCatalog,
  fetchSatelliteCatalog,
  makeObserverGd,
  propagateSat,
  satelliteBlurb,
  type SatEntry,
  type SatelliteGroup,
  type TleLoadResult,
} from '../lib/satellites';

const LAYERS_KEY = 'opensky:layers:v1';
const VR_SETTINGS_KEY = 'opensky:vr:v1';
const DEFAULT_VR_SETTINGS: VrSettings = {
  ipdMm: 63.5,
  fovDeg: 90,
  distortion: 0.45,
  screenWidthMm: 150,
};
const VR_LIMITS: Record<keyof VrSettings, [number, number]> = {
  ipdMm: [52, 76],
  fovDeg: [65, 105],
  distortion: [0, 0.9],
  screenWidthMm: [100, 200],
};

function clampVrValue(key: keyof VrSettings, value: number): number {
  const [lo, hi] = VR_LIMITS[key];
  if (!Number.isFinite(value)) return DEFAULT_VR_SETTINGS[key];
  return Math.min(hi, Math.max(lo, value));
}

/** Rough physical landscape screen width from CSS pixels (~1/160 inch per CSS pixel on phones). */
function estimateVrScreenWidthMm(): number {
  if (typeof window === 'undefined') return DEFAULT_VR_SETTINGS.screenWidthMm;
  const ua = navigator.userAgent || '';
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  if (!mobile) return DEFAULT_VR_SETTINGS.screenWidthMm;
  const cssLong = Math.max(window.screen?.width || 0, window.screen?.height || 0);
  if (!Number.isFinite(cssLong) || cssLong <= 0) return DEFAULT_VR_SETTINGS.screenWidthMm;
  return clampVrValue('screenWidthMm', cssLong * 0.159);
}

function loadVrSettings(): VrSettings {
  try {
    const raw = localStorage.getItem(VR_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VrSettings>;
      return {
        ipdMm: clampVrValue('ipdMm', Number(parsed.ipdMm ?? DEFAULT_VR_SETTINGS.ipdMm)),
        fovDeg: clampVrValue('fovDeg', Number(parsed.fovDeg ?? DEFAULT_VR_SETTINGS.fovDeg)),
        distortion: clampVrValue(
          'distortion',
          Number(parsed.distortion ?? DEFAULT_VR_SETTINGS.distortion),
        ),
        screenWidthMm: clampVrValue(
          'screenWidthMm',
          Number(parsed.screenWidthMm ?? estimateVrScreenWidthMm()),
        ),
      };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_VR_SETTINGS, screenWidthMm: estimateVrScreenWidthMm() };
}

function persistVrSettings() {
  try {
    localStorage.setItem(VR_SETTINGS_KEY, JSON.stringify(state.vrSettings));
  } catch {
    /* ignore */
  }
}

const DEFAULT_LAYERS: Layers = {
  starLabels: true,
  constellations: true,
  deepSky: true,
  satellites: true,
  smallBodies: true,
  orbits: true,
  asteroidBelt: false,
  ecliptic: false,
  grid: false,
};

export type ArStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'insecure' | 'unsupported' | 'error';
export type HorizonsStatus = 'idle' | 'loading' | 'live' | 'cached' | 'partial' | 'fallback';
export type SatelliteStatus = 'idle' | 'loading' | 'live' | 'cached' | 'stale' | 'snapshot' | 'empty';

export interface FlyRequest {
  nonce: number;
  az: number;
  alt: number;
  fov: number;
  duration: number;
}

function loadLayers(): Layers {
  try {
    const raw = localStorage.getItem(LAYERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Layers>;
      return { ...DEFAULT_LAYERS, ...parsed };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_LAYERS };
}

function saveLayers(layers: Layers) {
  try {
    localStorage.setItem(LAYERS_KEY, JSON.stringify(layers));
  } catch {
    /* ignore */
  }
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Module-level singleton state
// ---------------------------------------------------------------------------

const state = reactive({
  phase: 'intro' as PermissionPhase,
  entering: false,
  enterStep: 'Preparing your window on the universe…',
  mode: 'manual' as SensorMode,
  motionStatus: 'idle' as 'idle' | 'requesting' | 'active' | 'denied' | 'unsupported' | 'no-events' | 'insecure',
  location: defaultLocation() as GeoLocation,
  locationResolved: false,
  now: new Date(),
  fov: 66,
  hudAz: 180,
  hudAlt: 34,
  selectedId: null as string | null,
  follow: false,
  searchOpen: false,
  locationOpen: false,
  aboutOpen: false,
  layersOpen: false,
  layers: loadLayers(),
  labelsVisible: true,
  layersPanelTab: 'layers' as 'layers' | 'data',
  dataStatus: {
    horizons: 'idle' as HorizonsStatus,
    horizonsCount: 0,
    horizonsTotal: ASTEROID_DEFS.length + DISTANT_MOON_DEFS.length,
    horizonsFetchedAt: 0,
    horizonsErrors: 0,
    satellites: 'idle' as SatelliteStatus,
    satCount: 0,
    satFetchedAt: 0,
    satErrors: 0,
  },
  zoomNonce: 0,
  zoomFactor: 1,
  toasts: [] as Toast[],
  // Cardboard / headset VR
  vrActive: false,
  vrTracking: false,
  vrSettings: loadVrSettings(),
  vrTriggerNonce: 0,
  vrPrevMode: 'manual' as SensorMode,
  isNativeApp: false,
  // AR camera passthrough
  arActive: false,
  arStatus: 'idle' as ArStatus,
});

const objects = shallowRef<SkyObject[]>([]);
const meshes = shallowRef<BodyMeshState[]>([]);
const distantMoons = shallowRef<Record<string, DistantMoonState[]>>({});
const satCatalog = shallowRef<SatEntry[]>([]);
const flyRequest = shallowRef<FlyRequest | null>(null);

const objectMap = computed(() => {
  const map = new Map<string, SkyObject>();
  for (const o of objects.value) map.set(o.id, o);
  return map;
});
const selectedObject = computed(() => (state.selectedId ? objectMap.value.get(state.selectedId) ?? null : null));

let observer = makeObserver(state.location);
let currentRot: Astronomy.RotationMatrix | null = null;
const horizonsMap: HorizonsMap = {};
let initialized = false;
let ipPromise: Promise<GeoLocation | null> | null = null;
let horizonsInFlight = false;
let horizonsQueued = false;
let horizonsKey = '';
let tleInFlight = false;
let flyNonce = 0;
let toastSeq = 0;
let recomputeQueued = false;
let arStream: MediaStream | null = null;
let arVideoEl: HTMLVideoElement | null = null;
let arRequestSeq = 0;

function toast(message: string, tone: Toast['tone'] = 'info', ttl = 4600) {
  const id = ++toastSeq;
  state.toasts.push({ id, message, tone });
  if (state.toasts.length > 3) state.toasts.shift();
  window.setTimeout(() => dismissToast(id), ttl);
}

function dismissToast(id: number) {
  const i = state.toasts.findIndex((t) => t.id === id);
  if (i >= 0) state.toasts.splice(i, 1);
}

function satelliteSourceLabel(status: SatelliteStatus): string {
  switch (status) {
    case 'live':
      return 'CelesTrak TLE · SGP4 live';
    case 'cached':
      return 'CelesTrak TLE · cached';
    case 'stale':
      return 'CelesTrak TLE · saved cache';
    case 'snapshot':
      return 'Offline TLE snapshot';
    default:
      return 'CelesTrak TLE · SGP4';
  }
}

function buildSatelliteObjects(date: Date): SkyObject[] {
  const loc = state.location;
  const gd = makeObserverGd(loc.lat, loc.lon, loc.elevation || 0);
  const out: SkyObject[] = [];
  for (const sat of satCatalog.value) {
    const pos = propagateSat(sat, date, gd);
    if (!pos) continue;
    const special = sat.noradId === 25544 || sat.noradId === 48274 || sat.name === 'Hubble Space Telescope';
    let minFov = 40;
    let priority = 40;
    if (sat.noradId === 25544) {
      minFov = 0;
      priority = 96;
    } else if (sat.noradId === 48274) {
      minFov = 0;
      priority = 88;
    } else if (sat.name === 'Hubble Space Telescope') {
      minFov = 0;
      priority = 84;
    } else if (sat.group === 'stations') {
      minFov = 0;
      priority = 66;
    } else if (sat.group === 'science' || sat.group === 'weather') {
      minFov = 34;
      priority = 47;
    }
    out.push({
      id: `sat-${sat.noradId}`,
      name: sat.name,
      kind: 'satellite',
      group: 'satellite',
      category: sat.category,
      subtitle: sat.intlDes ? `NORAD ${sat.noradId} · ${sat.intlDes}` : `NORAD ${sat.noradId}`,
      dir: pos.dir,
      alt: pos.alt,
      az: pos.az,
      mag: null,
      visible: pos.alt > 0.3,
      priority,
      layer: 'satellites',
      minFov,
      focusFov: 58,
      labelMode: 'satellite',
      color: '#ffc36a',
      distanceAu: null,
      distanceKm: pos.rangeKm,
      dataSource: 'CelesTrak TLE → SGP4',
      live: state.dataStatus.satellites === 'live' || state.dataStatus.satellites === 'cached',
      description: satelliteBlurb(sat),
      meta: {
        satellite: {
          noradId: sat.noradId,
          name: sat.name,
          intlDes: sat.intlDes,
          epoch: sat.epoch,
          inclination: sat.inclination,
          periodMin: sat.periodMin,
          group: sat.group,
          category: sat.category,
        },
        rangeKm: pos.rangeKm,
        speedKmS: pos.speedKmS,
        satelliteAltitudeKm: pos.altitudeKm,
        subPoint: `${formatCoords(pos.subLat, pos.subLon)}`,
        sourceLabel: satelliteSourceLabel(state.dataStatus.satellites),
      },
    });
  }
  return out;
}

function recomputeCore() {
  const date = new Date();
  const rot = Astronomy.Rotation_EQJ_HOR(date, observer);
  currentRot = rot;
  const solar = computeSolarObjects(date, observer, rot, state.fov);
  const catalog = computeCatalogObjects(date, observer, rot);
  const small = buildSmallBodies(date, observer, rot, horizonsMap);
  const parentDirs: Record<string, [number, number, number]> = {};
  for (const o of solar.objects) {
    if (o.group === 'solar') parentDirs[o.id] = o.dir;
  }
  distantMoons.value = buildDistantMoonStates(date, observer, horizonsMap, parentDirs);
  const sats = buildSatelliteObjects(date);
  meshes.value = solar.meshes;
  objects.value = [...solar.objects, ...catalog, ...small, ...sats];
  if (state.selectedId && !objects.value.some((o) => o.id === state.selectedId)) {
    state.selectedId = null;
    state.follow = false;
  }
}

function recompute() {
  recomputeCore();
}

function queueRecompute() {
  if (recomputeQueued) return;
  recomputeQueued = true;
  const run = () => {
    recomputeQueued = false;
    recompute();
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  else setTimeout(run, 16);
}

// ---------------------------------------------------------------------------
// Data synchronisation
// ---------------------------------------------------------------------------

/** Seed the satellite layer immediately from the bundled TLE snapshot so the sky is never empty while live data loads. */
function seedSnapshotSatellites() {
  if (satCatalog.value.length > 0) return;
  try {
    const snap = tleSnapshotRaw as unknown as {
      fetchedAt: string;
      groups: Partial<Record<SatelliteGroup, string>>;
    };
    const entries = buildSatCatalog(snap.groups || {});
    if (entries.length > 0) {
      satCatalog.value = entries;
      state.dataStatus.satCount = entries.length;
      state.dataStatus.satFetchedAt = Date.parse(snap.fetchedAt) || 0;
      state.dataStatus.satellites = 'snapshot';
    }
  } catch {
    /* ignore — live fetch will still run */
  }
}

async function syncSatellites(force = false) {
  if (tleInFlight) return;
  if (!force && state.dataStatus.satellites !== 'idle' && state.dataStatus.satellites !== 'snapshot') return;
  seedSnapshotSatellites();
  tleInFlight = true;
  state.dataStatus.satellites = 'loading';
  try {
    const res: TleLoadResult = await fetchSatelliteCatalog();
    satCatalog.value = res.entries;
    state.dataStatus.satCount = res.entries.length;
    state.dataStatus.satFetchedAt = res.fetchedAt;
    state.dataStatus.satErrors = res.errors.length;
    state.dataStatus.satellites =
      res.entries.length === 0
        ? 'empty'
        : res.source === 'celestrak'
          ? 'live'
          : res.source === 'cache'
            ? 'cached'
            : res.source;
    queueRecompute();
    if (res.source === 'snapshot' && state.phase === 'sky') {
      toast('Live satellite feed unavailable — using the bundled TLE snapshot.', 'warn');
    }
  } catch {
    state.dataStatus.satellites = 'empty';
  } finally {
    tleInFlight = false;
  }
}

function horizonsTargets(): HorizonsTarget[] {
  return [
    ...ASTEROID_DEFS.map((a) => ({ key: a.id, command: a.horizons })),
    ...DISTANT_MOON_DEFS.map((m) => ({ key: m.id, command: m.horizons })),
  ];
}

async function syncHorizons(force = false) {
  const loc = state.location;
  const key = `${loc.lat.toFixed(1)}:${loc.lon.toFixed(1)}`;
  if (horizonsInFlight) {
    if (key !== horizonsKey) horizonsQueued = true;
    return;
  }
  if (
    !force &&
    key === horizonsKey &&
    state.dataStatus.horizonsFetchedAt > 0 &&
    Date.now() - state.dataStatus.horizonsFetchedAt < 30 * 60 * 1000 &&
    (state.dataStatus.horizons === 'live' || state.dataStatus.horizons === 'cached' || state.dataStatus.horizons === 'partial')
  ) {
    return;
  }
  horizonsInFlight = true;
  horizonsKey = key;
  horizonsQueued = false;
  state.dataStatus.horizons = 'loading';
  state.dataStatus.horizonsErrors = 0;
  const targets = horizonsTargets();
  const requestKey = key;
  try {
    const res = await fetchHorizonsBatch({
      lat: loc.lat,
      lon: loc.lon,
      elevation: loc.elevation || 0,
      targets,
      concurrency: 2,
      onResult: (k, epoch) => {
        const liveKey = `${state.location.lat.toFixed(1)}:${state.location.lon.toFixed(1)}`;
        if (liveKey !== requestKey) return; // stale response for a previous observer site
        horizonsMap[k] = epoch;
        state.dataStatus.horizonsCount = Object.keys(horizonsMap).length;
        state.dataStatus.horizonsFetchedAt = Date.now();
        queueRecompute();
      },
    });
    const liveKeyNow = `${state.location.lat.toFixed(1)}:${state.location.lon.toFixed(1)}`;
    if (liveKeyNow !== requestKey) {
      // Observer moved while this batch was in flight; drop it and let the queued sync handle the new site.
      return;
    }
    const count = Object.keys(res.results).length;
    state.dataStatus.horizonsCount = Math.max(count, Object.keys(horizonsMap).length);
    state.dataStatus.horizonsErrors = Object.keys(res.errors).length;
    state.dataStatus.horizonsFetchedAt = Date.now();
    if (res.fromCache) state.dataStatus.horizons = 'cached';
    else if (count === 0 || count < targets.length / 2) state.dataStatus.horizons = count > 0 ? 'partial' : 'fallback';
    else state.dataStatus.horizons = count < targets.length ? 'partial' : 'live';
    queueRecompute();
  } catch {
    state.dataStatus.horizons = state.dataStatus.horizonsCount > 0 ? 'partial' : 'fallback';
  } finally {
    horizonsInFlight = false;
    const currentKey = `${state.location.lat.toFixed(1)}:${state.location.lon.toFixed(1)}`;
    if (horizonsQueued || currentKey !== requestKey) {
      horizonsQueued = false;
      void syncHorizons(false);
    }
  }
}

// ---------------------------------------------------------------------------
// Location
// ---------------------------------------------------------------------------

function setLocation(loc: GeoLocation, opts: { silent?: boolean } = {}) {
  const prevKey = `${state.location.lat.toFixed(1)}:${state.location.lon.toFixed(1)}`;
  const nextKey = `${loc.lat.toFixed(1)}:${loc.lon.toFixed(1)}`;
  state.location = loc;
  state.locationResolved = true;
  observer = makeObserver(loc);
  if (prevKey !== nextKey) {
    // Topocentric Horizons results are location-specific: drop the old site's small-body data
    // and show the honest Keplerian fallback until the new site's live positions arrive.
    for (const k of Object.keys(horizonsMap)) delete horizonsMap[k];
    state.dataStatus.horizonsCount = 0;
    state.dataStatus.horizonsFetchedAt = 0;
    horizonsKey = '';
  }
  queueRecompute();
  void syncHorizons(false);
  if (!opts.silent && state.phase === 'sky') {
    // location changes are reflected immediately
  }
}

async function gpsToLocation(lat: number, lon: number, accuracy: number): Promise<GeoLocation> {
  const timezone = getDeviceTimezone();
  const rev = await reverseGeocode(lat, lon);
  return {
    lat,
    lon,
    elevation: 0,
    name: rev.name || formatCoords(lat, lon),
    region: rev.region,
    country: rev.country,
    countryCode: rev.countryCode,
    timezone: safeTimezone(timezone),
    source: 'gps',
    accuracy,
  };
}

function startIntroLocation() {
  if (!ipPromise) {
    ipPromise = fetchIpLocation()
      .then((loc) => {
        // Do not override a location the user already chose or a GPS fix.
        if (state.location.source === 'default') {
          setLocation(loc, { silent: true });
          if (state.phase === 'sky') {
            toast(`Approximate location detected: ${loc.name}. Tap the location chip to change it.`, 'info');
          }
        }
        return loc;
      })
      .catch(() => {
        if (!state.locationResolved) {
          state.location = defaultLocation();
          state.locationResolved = true;
          observer = makeObserver(state.location);
          queueRecompute();
          void syncHorizons(false);
        }
        return null;
      });
  }
  return ipPromise;
}

async function ensureLocationForManual(): Promise<GeoLocation> {
  if (state.location.source !== 'default' && state.locationResolved) return state.location;
  // Wait briefly for the background lookup, then use whatever we have.
  startIntroLocation();
  await Promise.race([ipPromise ?? Promise.resolve(null), delay(3800)]);
  if (state.location.source === 'default') {
    state.location = defaultLocation();
    state.locationResolved = true;
    observer = makeObserver(state.location);
    queueRecompute();
    void syncHorizons(false);
  } else if (!state.locationResolved) {
    state.locationResolved = true;
  }
  return state.location;
}

// ---------------------------------------------------------------------------
// Motion sensors
// ---------------------------------------------------------------------------

async function enableMotionInternal(waitMs = 1800): Promise<MotionPermissionResult> {
  // The Android wrapper streams fused rotation-vector samples through the native bridge.
  if (getNativeOrientation(900)) {
    state.motionStatus = 'active';
    return { ok: true };
  }
  if (state.motionStatus === 'active' && orientationTracker.latest) return { ok: true };
  state.motionStatus = 'requesting';
  const perm = await orientationTracker.requestPermission();
  if (!perm.ok) {
    state.motionStatus = perm.reason;
    return perm;
  }
  orientationTracker.start();
  const got = await waitForOrientation(orientationTracker, waitMs);
  if (!got) {
    orientationTracker.stop();
    state.motionStatus = 'no-events';
    return { ok: false, reason: 'no-events' };
  }
  state.motionStatus = 'active';
  return { ok: true };
}

function motionFailureMessage(reason: string): string {
  switch (reason) {
    case 'denied':
      return 'Motion access was denied — swipe to look around instead.';
    case 'unsupported':
      return 'This device has no motion sensors — swipe to look around.';
    case 'insecure':
      return 'Motion tracking needs a secure HTTPS connection — swipe to look around.';
    case 'no-events':
      return 'No gyroscope data arrived — swipe to look around instead.';
    default:
      return 'Motion tracking unavailable — swipe to look around.';
  }
}

async function tryEnableMotion() {
  if (state.mode === 'motion' && state.motionStatus === 'active') return;
  const res = await enableMotionInternal(1800);
  if (res.ok) {
    state.mode = 'motion';
    state.follow = false;
  } else {
    state.mode = 'manual';
    toast(motionFailureMessage(res.reason), 'warn');
  }
}

function setManualMode() {
  state.mode = 'manual';
}

// ---------------------------------------------------------------------------
// Entering the sky
// ---------------------------------------------------------------------------

function finishEntering(silentLocationToast = false) {
  state.phase = 'sky';
  state.entering = false;
  state.enterStep = '';
  void silentLocationToast;
  // Make sure anything queued by location updates is reflected immediately.
  recompute();
}

async function enterWithPermissions() {
  if (state.entering) return;
  state.entering = true;
  state.enterStep = 'Asking for motion & location access…';

  // Both permission requests are kicked off synchronously from the user gesture.
  const motionPromise = enableMotionInternal(1900);
  const gpsPromise = requestGpsPosition(6500);
  startIntroLocation();

  const [motionRes, gpsRes] = await Promise.all([motionPromise, gpsPromise]);

  state.enterStep = 'Finding your place under the sky…';
  const notes: Toast[] = [];

  if (motionRes.ok) {
    state.mode = 'motion';
    state.follow = false;
  } else {
    state.mode = 'manual';
    notes.push({ id: 0, message: motionFailureMessage(motionRes.reason), tone: 'warn' });
  }

  let finalLoc: GeoLocation;
  if (gpsRes.ok) {
    finalLoc = await gpsToLocation(gpsRes.lat, gpsRes.lon, gpsRes.accuracy);
    state.enterStep = 'Syncing live ephemerides…';
    setLocation(finalLoc, { silent: true });
  } else {
    state.enterStep = 'Using an approximate location…';
    // IP lookup may already be in flight from the intro; give it a moment if not done.
    if (state.location.source === 'default') {
      await Promise.race([ipPromise ?? Promise.resolve(null), delay(3500)]);
    }
    finalLoc = state.location;
    if (finalLoc.source === 'default') {
      finalLoc = defaultLocation();
      setLocation(finalLoc, { silent: true });
    }
    const reasonText =
      gpsRes.reason === 'denied'
        ? 'Location access was denied'
        : gpsRes.reason === 'unsupported'
          ? 'GPS is unavailable on this device'
          : 'GPS could not get a fix';
    notes.push({
      id: 0,
      message: `${reasonText} — using an approximate location (${finalLoc.name}). Tap the location chip to set it.`,
      tone: 'warn',
    });
  }

  // Wait very briefly so the first Horizons/Satellite responses can land, without delaying entry.
  if (state.dataStatus.horizons === 'idle') void syncHorizons(false);
  await delay(120);
  finishEntering(true);
  for (const n of notes) toast(n.message, n.tone, 5600);
}

async function enterWithSwipe() {
  if (state.entering) return;
  state.entering = true;
  state.mode = 'manual';
  state.follow = false;
  state.enterStep = 'Reading the sky above you…';
  startIntroLocation();
  await ensureLocationForManual();
  state.enterStep = 'Syncing live ephemerides…';
  void syncHorizons(false);
  await delay(140);
  finishEntering(true);
  if (state.location.source === 'approx') {
    toast(`Using an approximate network location: ${state.location.name}. Tap the location chip to refine it.`, 'info', 5200);
  } else if (state.location.source === 'default') {
    toast('Could not detect your location — showing the sky from Greenwich. Tap the location chip to set it.', 'warn', 5600);
  }
}

// ---------------------------------------------------------------------------
// Selection, flight, follow, zoom
// ---------------------------------------------------------------------------

function selectObject(id: string | null, opts: { fly?: boolean } = {}) {
  if (!id) {
    state.selectedId = null;
    state.follow = false;
    return;
  }
  const obj = objectMap.value.get(id);
  if (!obj) return;
  const changed = state.selectedId !== id;
  state.selectedId = id;
  if (opts.fly) {
    if (state.mode === 'motion') {
      state.mode = 'manual';
    }
    state.follow = obj.group === 'satellite';
    flyNonce++;
    flyRequest.value = {
      nonce: flyNonce,
      az: obj.az,
      alt: Math.max(-90, Math.min(90, obj.alt)),
      fov: obj.focusFov ?? 30,
      duration: 1100,
    };
  } else if (changed) {
    state.follow = false;
  }
}

function closePanel() {
  state.selectedId = null;
  state.follow = false;
}

function centerSelected() {
  const obj = selectedObject.value;
  if (!obj) return;
  selectObject(obj.id, { fly: true });
}

function toggleFollow() {
  const obj = selectedObject.value;
  if (!obj) return;
  if (state.follow) {
    state.follow = false;
    return;
  }
  if (state.mode === 'motion') {
    state.mode = 'manual';
  }
  state.follow = true;
  flyNonce++;
  flyRequest.value = {
    nonce: flyNonce,
    az: obj.az,
    alt: Math.max(-90, Math.min(90, obj.alt)),
    fov: Math.max(10, state.fov),
    duration: 850,
  };
}

function notifyUserPan() {
  if (state.follow) state.follow = false;
}

function requestZoom(factor: number) {
  state.zoomFactor *= factor;
  state.zoomNonce++;
}

function consumeZoom(): number {
  const f = state.zoomFactor;
  state.zoomFactor = 1;
  return f;
}

function reportHud(az: number, alt: number, fov: number) {
  state.hudAz = norm360(az);
  state.hudAlt = alt;
  state.fov = fov;
}

// ---------------------------------------------------------------------------
// Layers, modal helpers
// ---------------------------------------------------------------------------

function toggleLayer(key: LayerKey) {
  state.layers[key] = !state.layers[key];
  saveLayers(state.layers);
  if (key === 'satellites' && state.layers.satellites && satCatalog.value.length === 0) {
    void syncSatellites();
  }
  queueRecompute();
}

function toggleLabels() {
  state.labelsVisible = !state.labelsVisible;
}

function openSearch() {
  state.locationOpen = false;
  state.aboutOpen = false;
  state.searchOpen = true;
  state.layersOpen = false;
}
function closeSearch() {
  state.searchOpen = false;
}
function openLocation() {
  state.searchOpen = false;
  state.aboutOpen = false;
  state.locationOpen = true;
  state.layersOpen = false;
}
function closeLocation() {
  state.locationOpen = false;
}
function openAbout() {
  state.searchOpen = false;
  state.locationOpen = false;
  state.aboutOpen = true;
  state.layersOpen = false;
}
function closeAbout() {
  state.aboutOpen = false;
}
function toggleLayersPanel() {
  state.layersOpen = !state.layersOpen;
  if (state.layersOpen) {
    state.searchOpen = false;
  }
}

// Location modal actions
async function useGpsFromModal() {
  const res = await requestGpsPosition(9000);
  if (!res.ok) {
    toast(
      res.reason === 'denied'
        ? 'Location access is blocked in your browser. Pick a place or use network estimate.'
        : 'Could not get a GPS fix. Pick a place or use network estimate.',
      'warn',
    );
    return false;
  }
  const loc = await gpsToLocation(res.lat, res.lon, res.accuracy);
  setLocation(loc);
  toast(`Location updated from GPS: ${loc.name}.`, 'ok');
  return true;
}

async function useApproxFromModal() {
  try {
    const loc = await fetchIpLocation();
    setLocation(loc);
    toast(`Approximate location updated: ${loc.name}.`, 'ok');
    return true;
  } catch {
    toast('Could not estimate your location from the network.', 'warn');
    return false;
  }
}

function usePlaceFromModal(place: PlaceResult) {
  const loc: GeoLocation = {
    lat: place.lat,
    lon: place.lon,
    elevation: place.elevation || 0,
    name: place.name,
    region: place.admin1,
    country: place.country,
    countryCode: place.countryCode,
    timezone: safeTimezone(place.timezone),
    source: 'manual',
  };
  setLocation(loc);
  toast(`Location set to ${place.name}${place.country ? `, ${place.country}` : ''}.`, 'ok');
}

function refreshData() {
  void syncHorizons(true);
  void syncSatellites(false);
}

// ---------------------------------------------------------------------------
// Cardboard / VR mode (works in desktop & mobile browsers and the Android app)
// ---------------------------------------------------------------------------

function lockLandscapeForVR() {
  try {
    const so = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    if (so && typeof so.lock === 'function') {
      const p = so.lock('landscape');
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch {
    /* not supported */
  }
}

function requestBrowserVRComfort() {
  // The Android wrapper handles immersive mode + forced landscape natively (and WebView does not
  // implement the Fullscreen API custom-view plumbing). Only browsers need these calls.
  if (state.isNativeApp) return;
  // Must be triggered from a user gesture for fullscreen; orientation lock works best once fullscreen resolves.
  try {
    const root = document.documentElement;
    if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
      let req: Promise<void> | undefined;
      try {
        req = root.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } catch {
        req = root.requestFullscreen();
      }
      if (req && typeof req.then === 'function') {
        req.then(() => lockLandscapeForVR()).catch(() => lockLandscapeForVR());
      } else {
        lockLandscapeForVR();
      }
    } else {
      lockLandscapeForVR();
    }
  } catch {
    lockLandscapeForVR();
  }
}

function enterVR() {
  if (state.phase !== 'sky' || state.vrActive) return;
  state.vrPrevMode = state.mode;
  state.vrActive = true;
  state.vrTracking = false;
  state.searchOpen = false;
  state.locationOpen = false;
  state.aboutOpen = false;
  state.layersOpen = false;
  state.follow = false;
  state.vrTriggerNonce = 0;
  nativeCall('setVR', true);
  nativeCall('haptic');
  requestBrowserVRComfort();
  // On phones in a normal browser, tapping VR is itself a user gesture: ask for motion sensors now
  // so head tracking can start even if the visitor began with "Explore with swipe".
  if (!getNativeOrientation(1200) && state.motionStatus !== 'active') {
    void enableMotionInternal(1600).then((res) => {
      if (res.ok) state.motionStatus = 'active';
      else state.motionStatus = res.reason;
    });
  }
}

function exitVR() {
  if (!state.vrActive) return;
  state.vrActive = false;
  state.vrTracking = false;
  nativeCall('setVR', false);
  try {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      void Promise.resolve(document.exitFullscreen()).catch(() => {});
    }
  } catch {
    /* ignore */
  }
  try {
    const so = screen.orientation as (ScreenOrientation & { unlock?: () => void }) | undefined;
    if (so && typeof so.unlock === 'function') so.unlock();
  } catch {
    /* ignore */
  }
  const hasTracking = state.motionStatus === 'active' || getNativeOrientation(1200) !== null;
  state.mode = state.vrPrevMode === 'motion' && hasTracking ? 'motion' : 'manual';
}

/** Native volume keys / viewer trigger button while in VR. */
function triggerVR() {
  state.vrTriggerNonce++;
  if (state.vrActive) nativeCall('haptic');
}

function reportVrTracking(tracking: boolean) {
  if (state.vrTracking !== tracking) state.vrTracking = tracking;
}

function updateVrSetting(key: keyof VrSettings, value: number) {
  state.vrSettings[key] = clampVrValue(key, Number(value));
  persistVrSettings();
}

function resetVrSettings() {
  state.vrSettings.ipdMm = DEFAULT_VR_SETTINGS.ipdMm;
  state.vrSettings.fovDeg = DEFAULT_VR_SETTINGS.fovDeg;
  state.vrSettings.distortion = DEFAULT_VR_SETTINGS.distortion;
  state.vrSettings.screenWidthMm = estimateVrScreenWidthMm();
  persistVrSettings();
}

// ---------------------------------------------------------------------------
// AR camera passthrough (web + Android WebView)
// ---------------------------------------------------------------------------

function arFailureMessage(status: ArStatus): string {
  switch (status) {
    case 'denied':
      return 'Camera access was denied. Allow camera permission for this site and try again.';
    case 'insecure':
      return 'AR camera passthrough needs HTTPS (or localhost). Open the app over HTTPS and try again.';
    case 'unsupported':
      return 'No usable rear camera was found on this device for AR passthrough.';
    default:
      return 'The camera could not be started for AR passthrough. Tap AR to try again.';
  }
}

function stopArMedia() {
  if (arStream) {
    for (const track of arStream.getTracks()) {
      try {
        track.stop();
      } catch {
        /* ignore */
      }
    }
    arStream = null;
  }
  if (arVideoEl) {
    try {
      arVideoEl.pause();
    } catch {
      /* ignore */
    }
    try {
      arVideoEl.srcObject = null;
    } catch {
      /* ignore */
    }
    arVideoEl.remove();
    arVideoEl = null;
  }
}

/**
 * Starts the rear camera and overlays the sky on the live video feed.
 * The video element is owned by the store; SkyCanvas wraps it in a THREE.VideoTexture.
 */
async function enterAR() {
  if (state.phase !== 'sky' || state.arActive || state.arStatus === 'requesting') return;
  if (!navigator.mediaDevices?.getUserMedia) {
    const status: ArStatus = window.isSecureContext ? 'unsupported' : 'insecure';
    state.arStatus = status;
    state.arActive = false;
    toast(arFailureMessage(status), 'warn', 5200);
    return;
  }
  // AR needs the compass/gyro so the sky follows the rear camera. Start the motion request
  // synchronously inside this user gesture (required by iOS permission prompts) and switch to
  // motion tracking even if the visitor entered the sky with swipe mode.
  const hasMotion = getNativeOrientation(1200) !== null || orientationTracker.latest !== null;
  const motionPromise = hasMotion ? null : enableMotionInternal(1600);
  if (hasMotion) {
    state.mode = 'motion';
    state.follow = false;
  }
  const seq = ++arRequestSeq;
  state.arStatus = 'requesting';
  state.searchOpen = false;
  state.locationOpen = false;
  state.aboutOpen = false;
  state.layersOpen = false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    });
    if (seq !== arRequestSeq || state.phase !== 'sky') {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    stopArMedia();
    const video = document.createElement('video');
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('muted', '');
    video.srcObject = stream;
    video.setAttribute('aria-hidden', 'true');
    // Kept in the DOM (tiny + transparent) so mobile browsers keep decoding frames for the texture.
    video.style.cssText =
      'position:fixed;left:-4px;top:-4px;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1;';
    document.body.appendChild(video);
    arStream = stream;
    arVideoEl = video;
    try {
      await video.play();
    } catch {
      /* Muted inline video usually autoplays; the texture still updates once frames arrive. */
    }
    if (seq !== arRequestSeq || state.phase !== 'sky') {
      stopArMedia();
      if (seq === arRequestSeq) state.arStatus = 'idle';
      return;
    }
    state.arActive = true;
    state.arStatus = 'active';
    if (state.motionStatus === 'active') {
      state.mode = 'motion';
      state.follow = false;
    } else if (motionPromise) {
      void motionPromise.then((res) => {
        if (res.ok) {
          if (seq === arRequestSeq && state.arActive && !state.vrActive) {
            state.mode = 'motion';
            state.follow = false;
          }
        } else if (seq === arRequestSeq && state.arActive && !state.vrActive) {
          toast('AR needs motion tracking to line up with the camera — allow motion sensors or drag to look around.', 'warn', 5200);
        }
      });
    }
    nativeCall('haptic');
  } catch (err) {
    if (seq !== arRequestSeq) return;
    stopArMedia();
    const name = (err as { name?: string } | null)?.name || '';
    let status: ArStatus = 'error';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') status = 'denied';
    else if (name === 'SecurityError') status = 'insecure';
    else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') {
      status = 'unsupported';
    }
    state.arStatus = status;
    state.arActive = false;
    toast(arFailureMessage(status), 'warn', 5200);
  }
}

function exitAR() {
  arRequestSeq++;
  stopArMedia();
  state.arActive = false;
  state.arStatus = 'idle';
}

function toggleAR() {
  if (state.arActive || state.arStatus === 'requesting') exitAR();
  else void enterAR();
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

function initStore() {
  if (initialized) return;
  initialized = true;

  // Initial computation before network data arrives.
  observer = makeObserver(state.location);
  seedSnapshotSatellites();
  recompute();

  // 8 Hz ephemeris / satellite ticker (smooth satellite motion, accurate alt/az)
  window.setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    recompute();
  }, 125);

  // 1 Hz clock for UI
  window.setInterval(() => {
    state.now = new Date();
  }, 1000);

  // Intro background location + satellite catalogue
  startIntroLocation();
  void syncSatellites();

  // Release the camera if the tab/app is sent to the background.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (state.arActive || state.arStatus === 'requesting')) exitAR();
  });
}

// Expose a readable snapshot for the scenic initial camera choice.
function pickScenicDirection(): { az: number; alt: number } {
  const preferred = ['moon', 'jupiter', 'saturn', 'venus', 'mars', 'sun'];
  const map = objectMap.value;
  for (const key of preferred) {
    const o = map.get(key);
    if (o && o.visible && o.alt > 8) {
      return { az: o.az, alt: Math.min(60, Math.max(18, o.alt)) };
    }
  }
  const any = objects.value.find((o) => o.group === 'solar' && o.visible && o.alt > 12);
  if (any) return { az: any.az, alt: Math.min(55, Math.max(16, any.alt)) };
  return { az: 180, alt: 32 };
}

function rotationNow(): Astronomy.RotationMatrix | null {
  return currentRot;
}

export function useSky() {
  return {
    state,
    objects,
    meshes,
    distantMoons,
    selectedObject,
    objectMap,
    flyRequest,
    satCatalog,
    initStore,
    enterWithPermissions,
    enterWithSwipe,
    tryEnableMotion,
    setManualMode,
    syncSatellites,
    syncHorizons,
    refreshData,
    selectObject,
    closePanel,
    centerSelected,
    toggleFollow,
    notifyUserPan,
    requestZoom,
    consumeZoom,
    reportHud,
    toggleLayer,
    toggleLabels,
    openSearch,
    closeSearch,
    openLocation,
    closeLocation,
    openAbout,
    closeAbout,
    toggleLayersPanel,
    useGpsFromModal,
    useApproxFromModal,
    usePlaceFromModal,
    toast,
    dismissToast,
    pickScenicDirection,
    rotationNow,
    setLocation,
    enterVR,
    exitVR,
    triggerVR,
    reportVrTracking,
    updateVrSetting,
    resetVrSettings,
    toggleAR,
    enterAR,
    exitAR,
    getArVideoElement: () => arVideoEl,
  };
}

export type SkyStore = ReturnType<typeof useSky>;
