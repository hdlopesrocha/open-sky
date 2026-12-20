export type LocationSource = 'gps' | 'approx' | 'manual' | 'default';

export interface GeoLocation {
  lat: number;
  lon: number;
  elevation: number;
  name: string;
  region?: string;
  country?: string;
  countryCode?: string;
  timezone: string;
  source: LocationSource;
  accuracy?: number;
}

export type LayerKey =
  | 'starLabels'
  | 'constellations'
  | 'deepSky'
  | 'satellites'
  | 'smallBodies'
  | 'orbits'
  | 'asteroidBelt'
  | 'ecliptic'
  | 'grid';

export type Layers = Record<LayerKey, boolean>;

export type ObjectGroup =
  | 'solar'
  | 'star'
  | 'deepsky'
  | 'constellation'
  | 'satellite'
  | 'smallbody';

export type ObjectKind =
  | 'sun'
  | 'moon'
  | 'planet'
  | 'dwarf'
  | 'asteroid'
  | 'natural-moon'
  | 'star'
  | 'galaxy'
  | 'nebula'
  | 'cluster'
  | 'dso'
  | 'constellation'
  | 'satellite';

export type LabelMode =
  | 'body'
  | 'star'
  | 'dso'
  | 'small'
  | 'satellite'
  | 'constellation'
  | 'moon';

export interface Fact {
  label: string;
  value: string;
}

export interface StarInfo {
  id: string;
  ra: number;
  dec: number;
  mag: number;
  name?: string;
  desig?: string;
  con?: string;
  constellation?: string;
  dist?: number;
  absmag?: number;
  ci?: number;
  spect?: string;
  lum?: number;
}

export interface DsoInfo {
  id: string;
  name: string;
  catalog: string;
  alt: string;
  type: string;
  typeLabel: string;
  group: 'galaxy' | 'nebula' | 'cluster' | 'other';
  mag: number | null;
  dim: string;
  ra: number;
  dec: number;
  desc: string;
  focusFov: number;
  priority: number;
  distance?: number;
  featured?: boolean;
}

export interface ConstellationInfo {
  abbr: string;
  name: string;
  ra: number;
  dec: number;
  rank: number;
  lines: [number, number][][];
}

export interface SatellitePass {
  start: Date;
  maxElevation: number;
  durationMin: number;
}

export interface SatelliteInfo {
  noradId: number;
  name: string;
  intlDes: string;
  epoch: Date;
  inclination: number;
  periodMin: number;
  group: 'stations' | 'visual' | 'science' | 'weather' | 'other';
  category?: string;
  country?: string;
  summary?: string;
}

export interface SmallBodyRuntimeInfo {
  defId: string;
  horizonsAt: number;
  source: 'horizons' | 'kepler';
  epoch?: string;
  angularDiameterArcsec?: number | null;
  distanceAu?: number | null;
  phaseAngle?: number | null;
  parentId?: string;
}

export type ObjectMeta = {
  defId?: string;
  star?: StarInfo;
  dso?: DsoInfo;
  constellation?: ConstellationInfo;
  satellite?: SatelliteInfo;
  smallBody?: SmallBodyRuntimeInfo;
  parentName?: string;
  phaseName?: string;
  colorName?: string;
  rangeKm?: number;
  speedKmS?: number;
  satelliteAltitudeKm?: number;
  subPoint?: string;
  pass?: SatellitePass | null;
  fetchedAgo?: number;
  sourceLabel?: string;
};

export interface SkyObject {
  id: string;
  name: string;
  kind: ObjectKind;
  group: ObjectGroup;
  category: string;
  subtitle?: string;
  dir: [number, number, number];
  alt: number;
  az: number;
  mag?: number | null;
  visible: boolean;
  priority: number;
  layer?: LayerKey;
  minFov?: number;
  focusFov?: number;
  labelMode: LabelMode;
  color?: string;
  angularDiameter?: number | null;
  displayDiameter?: number | null;
  phaseAngle?: number | null;
  phaseFraction?: number | null;
  ringTilt?: number | null;
  distanceAu?: number | null;
  distanceKm?: number | null;
  dataSource?: string;
  live?: boolean;
  updatedAt?: number;
  parentId?: string;
  description?: string;
  meta?: ObjectMeta;
}

export interface BodyMeshState {
  id: string;
  dir: [number, number, number];
  displayDiameter: number;
  phaseAngle: number;
  visible: boolean;
  textureKey: string;
  hasRing: boolean;
  ringTilt: number;
  color: string;
}

export type SensorMode = 'manual' | 'motion';
export type PermissionPhase = 'intro' | 'entering' | 'sky';

export interface Toast {
  id: number;
  message: string;
  tone?: 'info' | 'warn' | 'ok';
}

/** Tunable Cardboard-style VR profile (persisted in localStorage). */
export interface VrSettings {
  /** Interpupillary / inter-lens distance in millimetres (52–76). */
  ipdMm: number;
  /** Vertical field of view per eye in degrees (65–105). */
  fovDeg: number;
  /** Lens pre-distortion strength 0–0.9 (controls radial K1/K2). */
  distortion: number;
  /** Physical landscape screen width in millimetres (100–200), used to align each eye with its lens. */
  screenWidthMm: number;
}
