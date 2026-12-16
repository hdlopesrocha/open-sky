import starsRaw from './stars.json';
import constellationsRaw from './constellations.json';
import deepskyRaw from './deepsky.json';
import type { ConstellationInfo, DsoInfo, StarInfo } from '../types';

export const STARS = (starsRaw as unknown as { stars: StarInfo[] }).stars;
export const CONSTELLATIONS = (constellationsRaw as unknown as { constellations: ConstellationInfo[] }).constellations;
export const DEEP_SKY = (deepskyRaw as unknown as { deepsky: DsoInfo[] }).deepsky;

export const CONSTELLATION_BY_ABBR: Record<string, ConstellationInfo> = Object.fromEntries(
  CONSTELLATIONS.map((c) => [c.abbr, c]),
);
export const DSO_BY_ID: Record<string, DsoInfo> = Object.fromEntries(
  DEEP_SKY.map((d) => [d.id, d]),
);
export const STAR_BY_ID: Record<string, StarInfo> = Object.fromEntries(
  STARS.map((s) => [s.id, s]),
);
