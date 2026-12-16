import { Body } from 'astronomy-engine';
import type { Fact } from '../types';
import { publicAsset } from '../lib/assets';

export interface BodyDef {
  key: string;
  astro: Body;
  id: string;
  name: string;
  kind: 'sun' | 'moon' | 'planet' | 'dwarf';
  category: string;
  subtitle: string;
  description: string;
  radiusKm: number;
  texture: string;
  ring?: boolean;
  /** Minimum visual angular diameter (degrees) used so bodies stay legible at wide fields. */
  minDiameterDeg: number;
  focusFov: number;
  color: string;
  priority: number;
  facts: Fact[];
  phaseLabel?: boolean;
}

export const BODY_DEFS: BodyDef[] = [
  {
    key: 'sun',
    astro: Body.Sun,
    id: 'sun',
    name: 'Sun',
    kind: 'sun',
    category: 'Star',
    subtitle: 'G2V main-sequence star · Our star',
    description:
      'The star at the heart of our Solar System, holding 99.86% of its mass. Its light takes about 8 minutes and 20 seconds to reach Earth, and its gravity steers every planet, asteroid and comet around it.',
    radiusKm: 696340,
    texture: 'sun',
    minDiameterDeg: 2.6,
    focusFov: 34,
    color: '#ffc978',
    priority: 150,
    facts: [
      { label: 'Diameter', value: '1,392,700 km' },
      { label: 'Surface temp', value: '5,505 °C' },
      { label: 'Core temp', value: '15 million °C' },
      { label: 'Rotation', value: '~25 Earth days' },
      { label: 'Age', value: '4.6 billion years' },
    ],
  },
  {
    key: 'moon',
    astro: Body.Moon,
    id: 'moon',
    name: 'Moon',
    kind: 'moon',
    category: 'Natural satellite',
    subtitle: "Earth's Moon",
    description:
      "Earth's only natural satellite and the fifth-largest moon in the Solar System. It is tidally locked, so the same familiar face always turns toward us, and its gravity raises the tides that shape our oceans.",
    radiusKm: 1737.4,
    texture: 'moon',
    minDiameterDeg: 1.35,
    focusFov: 12,
    color: '#e8e2d2',
    priority: 140,
    phaseLabel: true,
    facts: [
      { label: 'Diameter', value: '3,474.8 km' },
      { label: 'Orbital period', value: '27.32 days' },
      { label: 'Surface gravity', value: '1.62 m/s²' },
      { label: 'Temperature', value: '−173 to 127 °C' },
      { label: 'Rotation', value: 'Tidally locked' },
    ],
  },
  {
    key: 'mercury',
    astro: Body.Mercury,
    id: 'mercury',
    name: 'Mercury',
    kind: 'planet',
    category: 'Terrestrial planet',
    subtitle: 'Closest planet to the Sun',
    description:
      "The smallest planet and the fastest, racing around the Sun every 88 days. With almost no atmosphere to hold heat, its cratered surface swings between scorching days and frigid nights.",
    radiusKm: 2439.7,
    texture: 'mercury',
    minDiameterDeg: 0.4,
    focusFov: 10,
    color: '#c7c1b8',
    priority: 118,
    phaseLabel: true,
    facts: [
      { label: 'Diameter', value: '4,879 km' },
      { label: 'Solar day', value: '176 Earth days' },
      { label: 'Year', value: '88.0 Earth days' },
      { label: 'Moons', value: '0' },
      { label: 'Temperature', value: '−173 to 427 °C' },
    ],
  },
  {
    key: 'venus',
    astro: Body.Venus,
    id: 'venus',
    name: 'Venus',
    kind: 'planet',
    category: 'Terrestrial planet',
    subtitle: "Earth's hellish twin",
    description:
      'Nearly Earth-sized but wrapped in a runaway greenhouse of carbon dioxide and sulfuric-acid clouds. Its surface is hot enough to melt lead, and it spins backwards, slower than it orbits the Sun.',
    radiusKm: 6051.8,
    texture: 'venus_atmosphere',
    minDiameterDeg: 0.72,
    focusFov: 10,
    color: '#f2d8a4',
    priority: 126,
    phaseLabel: true,
    facts: [
      { label: 'Diameter', value: '12,104 km' },
      { label: 'Rotation', value: '243 Earth days (retrograde)' },
      { label: 'Year', value: '224.7 Earth days' },
      { label: 'Surface temp', value: '464 °C' },
      { label: 'Pressure', value: '92 × Earth' },
    ],
  },
  {
    key: 'mars',
    astro: Body.Mars,
    id: 'mars',
    name: 'Mars',
    kind: 'planet',
    category: 'Terrestrial planet',
    subtitle: 'The Red Planet',
    description:
      'A cold desert world coloured rust-red by iron oxide dust. Mars hosts Olympus Mons — the tallest volcano in the Solar System — and Valles Marineris, a canyon that would stretch across the United States.',
    radiusKm: 3389.5,
    texture: 'mars',
    minDiameterDeg: 0.56,
    focusFov: 10,
    color: '#e58a61',
    priority: 124,
    phaseLabel: true,
    facts: [
      { label: 'Diameter', value: '6,779 km' },
      { label: 'Day', value: '24h 37m' },
      { label: 'Year', value: '687 Earth days' },
      { label: 'Moons', value: '2' },
      { label: 'Mean temp', value: '−63 °C' },
    ],
  },
  {
    key: 'jupiter',
    astro: Body.Jupiter,
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'planet',
    category: 'Gas giant',
    subtitle: 'The largest planet',
    description:
      'A colossal ball of hydrogen and helium more massive than all the other planets combined. Its Great Red Spot is a storm wider than Earth, and its four Galilean moons are worlds in their own right.',
    radiusKm: 69911,
    texture: 'jupiter',
    minDiameterDeg: 1.1,
    focusFov: 10.5,
    color: '#e6c496',
    priority: 132,
    facts: [
      { label: 'Diameter', value: '139,820 km' },
      { label: 'Day', value: '9h 56m' },
      { label: 'Year', value: '11.86 Earth years' },
      { label: 'Known moons', value: '97' },
      { label: 'Cloud-top temp', value: '−108 °C' },
    ],
  },
  {
    key: 'saturn',
    astro: Body.Saturn,
    id: 'saturn',
    name: 'Saturn',
    kind: 'planet',
    category: 'Gas giant',
    subtitle: 'The ringed jewel',
    description:
      'The sixth planet and the least dense in the Solar System — it would float in a large enough ocean. Its dazzling rings are made mostly of water ice and stretch some 280,000 km across, yet are often only tens of metres thick.',
    radiusKm: 58232,
    texture: 'saturn',
    ring: true,
    minDiameterDeg: 1.18,
    focusFov: 13,
    color: '#ead7a6',
    priority: 134,
    facts: [
      { label: 'Diameter', value: '116,460 km' },
      { label: 'Day', value: '10h 42m' },
      { label: 'Year', value: '29.45 Earth years' },
      { label: 'Known moons', value: '274' },
      { label: 'Cloud-top temp', value: '−139 °C' },
    ],
  },
  {
    key: 'uranus',
    astro: Body.Uranus,
    id: 'uranus',
    name: 'Uranus',
    kind: 'planet',
    category: 'Ice giant',
    subtitle: 'The sideways planet',
    description:
      'An ice giant tipped over on its side by about 98°, likely by an ancient collision. Methane in its atmosphere absorbs red light, giving the planet its pale cyan colour, and each pole endures 42 years of sunlight followed by 42 years of darkness.',
    radiusKm: 25362,
    texture: 'uranus',
    minDiameterDeg: 0.5,
    focusFov: 10,
    color: '#a8e2e6',
    priority: 114,
    facts: [
      { label: 'Diameter', value: '50,724 km' },
      { label: 'Day', value: '17h 14m (retrograde)' },
      { label: 'Year', value: '84.0 Earth years' },
      { label: 'Known moons', value: '29' },
      { label: 'Cloud-top temp', value: '−197 °C' },
    ],
  },
  {
    key: 'neptune',
    astro: Body.Neptune,
    id: 'neptune',
    name: 'Neptune',
    kind: 'planet',
    category: 'Ice giant',
    subtitle: 'The windiest world',
    description:
      'The most distant major planet, found in 1846 through mathematics before it was seen in a telescope. Supersonic winds tear through its deep-blue atmosphere at up to 2,100 km/h, the fastest in the Solar System.',
    radiusKm: 24622,
    texture: 'neptune',
    minDiameterDeg: 0.5,
    focusFov: 10,
    color: '#7ea7ee',
    priority: 112,
    facts: [
      { label: 'Diameter', value: '49,244 km' },
      { label: 'Day', value: '16h 6m' },
      { label: 'Year', value: '164.8 Earth years' },
      { label: 'Known moons', value: '16' },
      { label: 'Cloud-top temp', value: '−201 °C' },
    ],
  },
  {
    key: 'pluto',
    astro: Body.Pluto,
    id: 'pluto',
    name: 'Pluto',
    kind: 'dwarf',
    category: 'Dwarf planet',
    subtitle: 'Kuiper Belt world',
    description:
      'A frozen dwarf planet in the Kuiper Belt, orbited by the large moon Charon. NASA’s New Horizons flew past in July 2015 and revealed a surprisingly young, geologically active world with nitrogen-ice glaciers and a heart-shaped plain.',
    radiusKm: 1188.3,
    texture: 'pluto',
    minDiameterDeg: 0.31,
    focusFov: 9,
    color: '#d9b795',
    priority: 108,
    facts: [
      { label: 'Diameter', value: '2,377 km' },
      { label: 'Day', value: '6.4 Earth days' },
      { label: 'Year', value: '248 Earth years' },
      { label: 'Known moons', value: '5' },
      { label: 'Mean temp', value: '−229 °C' },
      { label: 'Discovered', value: '18 Feb 1930 · Clyde Tombaugh' },
      { label: 'First visited', value: 'New Horizons · 14 Jul 2015' },
    ],
  },
];

export const BODY_BY_KEY: Record<string, BodyDef> = Object.fromEntries(
  BODY_DEFS.map((b) => [b.key, b]),
);
export const BODY_BY_ID: Record<string, BodyDef> = Object.fromEntries(
  BODY_DEFS.map((b) => [b.id, b]),
);

export const TEXTURE_URLS: Record<string, string> = {
  sun: publicAsset('/textures/planets/sun.webp'),
  moon: publicAsset('/textures/planets/moon.webp'),
  mercury: publicAsset('/textures/planets/mercury.webp'),
  venus: publicAsset('/textures/planets/venus_atmosphere.webp'),
  mars: publicAsset('/textures/planets/mars.webp'),
  jupiter: publicAsset('/textures/planets/jupiter.webp'),
  saturn: publicAsset('/textures/planets/saturn.webp'),
  uranus: publicAsset('/textures/planets/uranus.webp'),
  neptune: publicAsset('/textures/planets/neptune.webp'),
  pluto: publicAsset('/textures/planets/pluto.webp'),
  saturnRing: publicAsset('/textures/planets/saturn_ring.png'),
};

/** Offline Keplerian elements for visible asteroids (J2000 ecliptic, epoch 2026-06-09). */
export interface KeplerElements {
  epoch: number;
  a: number;
  e: number;
  i: number;
  om: number;
  w: number;
  ma: number;
  per: number;
}

export interface SmallBodyDef {
  id: string;
  horizons: string;
  name: string;
  designation: string;
  kind: 'asteroid' | 'dwarf';
  category: string;
  subtitle: string;
  description: string;
  diameterKm: number;
  color: string;
  priority: number;
  focusFov: number;
  facts: Fact[];
  fallback: KeplerElements;
}

export const ASTEROID_DEFS: SmallBodyDef[] = [
  {
    id: 'ceres',
    horizons: '1;',
    name: 'Ceres',
    designation: '1 Ceres',
    kind: 'dwarf',
    category: 'Dwarf planet',
    subtitle: 'Largest object in the asteroid belt',
    description:
      'The largest object in the asteroid belt and the closest dwarf planet to Earth. NASA’s Dawn orbiter found bright salt deposits and hints of a subsurface reservoir of briny water beneath its cratered crust.',
    diameterKm: 939.4,
    color: '#d8c8ae',
    priority: 76,
    focusFov: 11,
    facts: [
      { label: 'Diameter', value: '939 km' },
      { label: 'Rotation', value: '9.07 hours' },
      { label: 'Orbit', value: '4.6 Earth years' },
      { label: 'Distance from Sun', value: '2.77 AU' },
      { label: 'Spectral type', value: 'C (carbonaceous)' },
    ],
    fallback: { epoch: 2461200.5, a: 2.77, e: 0.0797, i: 10.6, om: 80.2, w: 73.3, ma: 274, per: 1680 },
  },
  {
    id: 'vesta',
    horizons: '4;',
    name: 'Vesta',
    designation: '4 Vesta',
    kind: 'asteroid',
    category: 'Asteroid',
    subtitle: 'A dry protoplanet',
    description:
      'The second-most-massive asteroid and a differentiated protoplanet with a crust, mantle and iron core. A giant impact carved its south-polar basin, and NASA’s Dawn spacecraft orbited it from 2011 to 2012.',
    diameterKm: 525.4,
    color: '#cfc0a6',
    priority: 70,
    focusFov: 11,
    facts: [
      { label: 'Diameter', value: '525 km' },
      { label: 'Rotation', value: '5.34 hours' },
      { label: 'Orbit', value: '3.6 Earth years' },
      { label: 'Distance from Sun', value: '2.36 AU' },
      { label: 'Spectral type', value: 'V (basaltic)' },
    ],
    fallback: { epoch: 2461200.5, a: 2.36, e: 0.0902, i: 7.14, om: 104, w: 151, ma: 81.2, per: 1330 },
  },
  {
    id: 'pallas',
    horizons: '2;',
    name: 'Pallas',
    designation: '2 Pallas',
    kind: 'asteroid',
    category: 'Asteroid',
    subtitle: 'The tilted asteroid',
    description:
      'The third-largest asteroid, travelling on an unusually steep 35° orbit. Its heavily cratered, water-altered surface was shaped by a violent collisional history.',
    diameterKm: 513,
    color: '#b9c2c8',
    priority: 66,
    focusFov: 11,
    facts: [
      { label: 'Diameter', value: '513 km' },
      { label: 'Rotation', value: '7.81 hours' },
      { label: 'Orbit', value: '4.6 Earth years' },
      { label: 'Distance from Sun', value: '2.77 AU' },
      { label: 'Spectral type', value: 'B (carbonaceous)' },
    ],
    fallback: { epoch: 2461200.5, a: 2.77, e: 0.231, i: 34.9, om: 173, w: 311, ma: 254, per: 1680 },
  },
  {
    id: 'juno',
    horizons: '3;',
    name: 'Juno',
    designation: '3 Juno',
    kind: 'asteroid',
    category: 'Asteroid',
    subtitle: 'One of the first asteroids found',
    description:
      'A large stony asteroid discovered in 1804 and counted as a planet for half a century. It spins rapidly in just over seven hours and is one of the most massive asteroids in the belt.',
    diameterKm: 246.6,
    color: '#c9b79c',
    priority: 62,
    focusFov: 11,
    facts: [
      { label: 'Diameter', value: '247 km' },
      { label: 'Rotation', value: '7.21 hours' },
      { label: 'Orbit', value: '4.4 Earth years' },
      { label: 'Distance from Sun', value: '2.67 AU' },
      { label: 'Spectral type', value: 'S (stony)' },
    ],
    fallback: { epoch: 2461200.5, a: 2.67, e: 0.256, i: 13, om: 170, w: 248, ma: 263, per: 1590 },
  },
  {
    id: 'psyche',
    horizons: '16;',
    name: 'Psyche',
    designation: '16 Psyche',
    kind: 'asteroid',
    category: 'Asteroid',
    subtitle: 'A world made of metal',
    description:
      'A metal-rich asteroid that may be the exposed iron-nickel core of a shattered protoplanet. NASA’s Psyche spacecraft is on its way to orbit it and study how planets like Earth formed.',
    diameterKm: 222,
    color: '#b7b3ad',
    priority: 64,
    focusFov: 11,
    facts: [
      { label: 'Diameter', value: '222 km' },
      { label: 'Rotation', value: '4.20 hours' },
      { label: 'Orbit', value: '5.0 Earth years' },
      { label: 'Distance from Sun', value: '2.93 AU' },
      { label: 'Spectral type', value: 'M (metallic)' },
    ],
    fallback: { epoch: 2461200.5, a: 2.93, e: 0.135, i: 3.1, om: 150, w: 230, ma: 79.8, per: 1830 },
  },
  {
    id: 'eros',
    horizons: '433;',
    name: 'Eros',
    designation: '433 Eros',
    kind: 'asteroid',
    category: 'Near-Earth asteroid',
    subtitle: 'First asteroid ever orbited',
    description:
      'A peanut-shaped near-Earth asteroid and the first asteroid to be orbited and landed on, by NASA’s NEAR Shoemaker spacecraft in 2001. Its gravity is so weak you could jump off it entirely.',
    diameterKm: 16.84,
    color: '#c7ad8f',
    priority: 60,
    focusFov: 11,
    facts: [
      { label: 'Diameter', value: '16.8 km' },
      { label: 'Rotation', value: '5.27 hours' },
      { label: 'Orbit', value: '1.76 Earth years' },
      { label: 'Distance from Sun', value: '1.46 AU' },
      { label: 'Spectral type', value: 'S (stony)' },
    ],
    fallback: { epoch: 2461200.5, a: 1.46, e: 0.223, i: 10.8, om: 304, w: 179, ma: 62.5, per: 643 },
  },
];

export const ASTEROID_BY_ID: Record<string, SmallBodyDef> = Object.fromEntries(
  ASTEROID_DEFS.map((b) => [b.id, b]),
);

export interface DistantMoonDef {
  id: string;
  horizons: string;
  name: string;
  parentId: string;
  parentName: string;
  diameterKm: number;
  periodDays: string;
  description: string;
}

/** Major moons fetched live from JPL Horizons and shown inside their parent planet's panel. */
export const DISTANT_MOON_DEFS: DistantMoonDef[] = [
  {
    id: 'titan',
    horizons: '606',
    name: 'Titan',
    parentId: 'saturn',
    parentName: 'Saturn',
    diameterKm: 5149.5,
    periodDays: '15.95 days',
    description:
      'Saturn’s largest moon and the only moon with a thick atmosphere. Beneath its orange nitrogen haze lie rivers, rain and seas of liquid methane and ethane.',
  },
  {
    id: 'enceladus',
    horizons: '602',
    name: 'Enceladus',
    parentId: 'saturn',
    parentName: 'Saturn',
    diameterKm: 504.2,
    periodDays: '1.37 days',
    description:
      'A brilliant white ice moon that fires geysers of water vapour from a global subsurface ocean through cracks at its south pole.',
  },
  {
    id: 'triton',
    horizons: '801',
    name: 'Triton',
    parentId: 'neptune',
    parentName: 'Neptune',
    diameterKm: 2706.8,
    periodDays: '5.88 days (retrograde)',
    description:
      'Neptune’s largest moon, orbiting backwards — a sign it was probably captured from the Kuiper Belt. Nitrogen geysers erupt from its frozen surface.',
  },
  {
    id: 'charon',
    horizons: '901',
    name: 'Charon',
    parentId: 'pluto',
    parentName: 'Pluto',
    diameterKm: 1212,
    periodDays: '6.39 days',
    description:
      'Half the size of Pluto, Charon forms a binary dance with it: the two worlds are tidally locked, always showing each other the same face.',
  },
];

export const GALILEAN_MOONS = [
  { key: 'io', name: 'Io', diameterKm: 3643.2, blurb: 'The most volcanically active world in the Solar System.' },
  { key: 'europa', name: 'Europa', diameterKm: 3121.6, blurb: 'An icy crust hiding a global salt-water ocean.' },
  { key: 'ganymede', name: 'Ganymede', diameterKm: 5268.2, blurb: 'The largest moon in the Solar System — bigger than Mercury.' },
  { key: 'callisto', name: 'Callisto', diameterKm: 4820.6, blurb: 'One of the most heavily cratered objects known.' },
] as const;

export const DSO_TYPE_GROUP_LABEL: Record<string, string> = {
  galaxy: 'Galaxy',
  nebula: 'Nebula',
  cluster: 'Cluster',
  other: 'Deep-sky object',
};
