<template>
  <div
    ref="wrapEl"
    class="sky-stage"
    :class="{ 'is-ready': ready, 'is-ar': state.arActive }"
    aria-label="Interactive 3D sky map"
  >
    <div ref="labelEl" class="sky-label-layer"></div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, type WatchStopHandle } from 'vue';
import * as THREE from 'three';
import { useSky } from '../store/sky';
import type { LabelMode, SkyObject } from '../types';
import {
  BODY_BY_ID,
  TEXTURE_URLS,
  type BodyDef,
} from '../data/bodies';
import { CONSTELLATIONS, STARS } from '../data/catalogs';
import { publicAsset } from '../lib/assets';
import {
  D2R,
  R2D,
  angleBetween,
  bodyVisualScale,
  clamp,
  computeAsteroidBelt,
  computeSolarOrbitEqj,
  makeObserver,
  norm360,
  shortestAngle,
  skyBasis,
  starColorHex,
} from '../lib/astro';
import { LabelLayer } from '../lib/labelLayer';
import { getScreenAngle, orientationSampleToQuaternion, orientationTracker } from '../lib/sensors';
import { computeOrbitTrack, makeObserverGd } from '../lib/satellites';
import {
  getNativeOrientation,
  nativeCall,
  nativeQuaternionToCamera,
} from '../lib/nativeBridge';
import {
  getVrCardData,
  makeVrLabelVisual,
  paintVrInfoCard,
  VR_CARD_CANVAS,
  VR_CARD_CLOSE,
  type VrLabelVisual,
} from '../lib/vrUi';

const store = useSky();
const { state } = store;

const wrapEl = ref<HTMLDivElement | null>(null);
const labelEl = ref<HTMLDivElement | null>(null);
const ready = ref(false);

// ---------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------

const SKY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldDir;
  void main() {
    vUv = uv;
    vWorldDir = normalize(mat3(modelMatrix) * normalize(position));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vWorldDir;
  void main() {
    vec3 col = texture2D(uMap, vUv).rgb;
    float h = clamp(vWorldDir.y, 0.0, 1.0);
    float haze = pow(1.0 - h, 26.0);
    col = col * (1.0 - 0.30 * haze) + vec3(0.013, 0.024, 0.052) * haze;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const STAR_VERTEX = /* glsl */ `
  uniform float uPixelRatio;
  uniform float uFov;
  attribute vec3 aColor;
  attribute float aMag;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float bright = pow(10.0, -0.28 * (aMag - 0.55));
    float zoom = clamp(55.0 / uFov, 0.9, 3.0);
    float cssSize = (1.10 + bright * 2.15) * zoom;
    gl_PointSize = clamp(cssSize * uPixelRatio, 1.25 * uPixelRatio, 9.0 * uPixelRatio);
    vColor = aColor;
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float glow = pow(1.0 - d, 2.6);
    float core = smoothstep(0.42, 0.0, d);
    vec3 col = vColor * (glow * 0.82 + core * 0.95);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const BODY_VERTEX = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BODY_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform vec3 uColor;
  uniform vec3 uLightDir;
  uniform float uAmbient;
  uniform float uEmissive;
  uniform float uGain;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vec3 base = uColor;
    if (uHasMap > 0.5) {
      base = texture2D(uMap, vUv).rgb;
    }
    vec3 col;
    if (uEmissive > 0.5) {
      col = base * uGain;
    } else {
      vec3 n = normalize(vWorldNormal);
      float ndl = dot(n, normalize(uLightDir));
      float lit = smoothstep(-0.11, 0.30, ndl);
      float shade = mix(uAmbient, 1.0, lit);
      vec3 viewDir = normalize(-vWorldPos);
      float facing = clamp(dot(n, viewDir), 0.0, 1.0);
      float limb = mix(0.74, 1.0, pow(facing, 0.34));
      col = base * shade * limb * uGain;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const RING_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    if (r > 1.0) discard;
    vec4 t = texture2D(uMap, vec2(clamp(r, 0.004, 0.996), 0.5));
    vec3 col = t.rgb * vec3(1.06, 0.99, 0.88) * 1.35;
    gl_FragColor = vec4(col, t.a * 0.94);
    #include <colorspace_fragment>
  }
`;

const GLOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float g = pow(max(1.0 - d, 0.0), 3.0);
    float core = pow(max(1.0 - d * 1.8, 0.0), 3.0);
    vec3 col = uColor * (g * 0.45 + core * 0.85) * uIntensity;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const SAT_VERTEX = /* glsl */ `
  uniform float uPixelRatio;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = 5.6 * uPixelRatio;
  }
`;

const SAT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float ring = smoothstep(0.62, 0.78, d) * (1.0 - smoothstep(0.88, 1.0, d));
    float dot_ = 1.0 - smoothstep(0.28, 0.46, d);
    float halo = (1.0 - d) * 0.35;
    float a = clamp(max(max(ring * 0.95, dot_), halo), 0.0, 1.0);
    vec3 col = mix(uColor, vec3(1.0, 0.96, 0.86), dot_ * 0.75);
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;


const CLOSE_BUTTON_FRAGMENT = /* glsl */ `
  uniform float uHover;
  uniform float uProgress;
  uniform vec3 uAccent;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float aa = 0.035;
    float disc = 1.0 - smoothstep(0.78 - aa, 0.78 + aa, r);
    float ring = smoothstep(0.82 - aa, 0.82 + aa, r) * (1.0 - smoothstep(0.94 - aa, 0.96 + aa, r));
    float ang = atan(p.x, p.y);
    float t = fract(ang / 6.2831853 + 1.0);
    float arc = ring * step(t, uProgress);

    // X glyph
    float diag = min(abs(p.x - p.y), abs(p.x + p.y)) * 0.70710678;
    float arm = max(abs(p.x), abs(p.y));
    float glyph = (1.0 - smoothstep(0.085, 0.135, diag)) * (1.0 - smoothstep(0.26, 0.32, arm));

    vec3 base = mix(vec3(0.055, 0.078, 0.14), vec3(0.20, 0.09, 0.035), uHover);
    vec3 glyphCol = mix(vec3(0.80, 0.85, 0.93), vec3(1.0, 0.90, 0.70), uHover);
    vec3 col = mix(base, glyphCol, glyph);

    float rim = smoothstep(0.72 - aa, 0.72, r) * (1.0 - smoothstep(0.79, 0.79 + aa, r));
    col = mix(col, mix(vec3(0.55, 0.62, 0.76), uAccent, uHover), rim * 0.65);

    vec3 ringCol = mix(vec3(0.62, 0.68, 0.80), uAccent, clamp(uHover + step(0.001, uProgress), 0.0, 1.0));
    col = mix(col, ringCol, ring * (0.32 + 0.25 * uHover));
    col = mix(col, uAccent, arc * 0.95);

    float alpha = clamp(disc * (0.92 + 0.08 * uHover) + ring * (0.5 + 0.35 * uHover) + arc * 0.85, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

const DISTORTION_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const DISTORTION_FRAGMENT = /* glsl */ `
  uniform sampler2D uTexL;
  uniform sampler2D uTexR;
  uniform float uAspect;
  uniform float uK1;
  uniform float uK2;
  uniform float uLensOffset;
  uniform float uVignette;
  uniform float uGap;
  varying vec2 vUv;

  vec3 sampleEye(sampler2D tex, vec2 p, float lensCenter) {
    // Cardboard-style barrel pre-distortion around each lens optical axis: push samples outward
    // toward the edges so the pincushion distortion of real viewer lenses straightens the image
    // and keeps text crisp. Normalise by the farthest-corner radius and distortion factor so the
    // warped coordinates stay inside the eye texture (no black corners) and fill the viewport.
    vec2 rel = vec2(p.x - lensCenter, p.y);
    vec2 q = vec2(rel.x * uAspect, rel.y);
    float farX = 1.0 + abs(lensCenter);
    float cornerR2 = uAspect * uAspect * farX * farX + 1.0;
    float r2 = dot(q, q) / cornerR2;
    float d = 1.0 + uK1 * r2 + uK2 * r2 * r2;
    float dMax = 1.0 + uK1 + uK2;
    vec2 warpedRel = rel * (d / dMax);
    vec2 uv = (vec2(warpedRel.x + lensCenter, warpedRel.y)) * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec3(0.0);
    return texture2D(tex, uv).rgb;
  }

  void main() {
    bool rightEye = vUv.x >= 0.5;
    vec2 e = vec2(fract(vUv.x * 2.0), vUv.y);
    vec2 p = e * 2.0 - 1.0;
    // Lens optical centres sit slightly inward from the centre of each screen half (by
    // inter-lens distance vs. physical screen width); mirror the left offset for the right eye.
    float lensCenter = rightEye ? -uLensOffset : uLensOffset;
    vec3 col = rightEye ? sampleEye(uTexR, p, lensCenter) : sampleEye(uTexL, p, lensCenter);

    vec2 rel = vec2(p.x - lensCenter, p.y);
    vec2 q = vec2(rel.x * uAspect, rel.y);
    float r = length(q);
    float vig = 1.0 - smoothstep(0.72, 1.52, r) * 0.78;
    col *= mix(1.0, vig, uVignette);

    float sideEdge = min(e.x, 1.0 - e.x);
    col *= 0.55 + 0.45 * smoothstep(0.0, 0.014, sideEdge);
    col *= 0.82 + 0.18 * smoothstep(0.0, 0.02, min(e.y, 1.0 - e.y));
    if (abs(vUv.x - 0.5) < uGap) col = vec3(0.0);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const RETICLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RETICLE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uHover;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float aa = 0.035;
    float dotA = 1.0 - smoothstep(0.035, 0.085, d);
    float ring = smoothstep(0.40 - aa, 0.40 + aa, d) * (1.0 - smoothstep(0.48 - aa, 0.48 + aa, d));
    float ang = atan(p.x, p.y);
    float t = fract(ang / 6.2831853 + 1.0);
    float arc = ring * step(t, uProgress);
    float baseRing = ring * (0.22 + 0.30 * uHover);
    float alpha = clamp(dotA * (0.5 + 0.25 * uHover) + baseRing + arc * 0.92, 0.0, 1.0);
    vec3 col = mix(vec3(0.86, 0.88, 0.92), uColor, clamp(uHover + step(0.001, uProgress), 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// Geometry builders
// ---------------------------------------------------------------------------

function createSkyGeometry(radius: number, lonSegments = 128, latSegments = 64) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= latSegments; y++) {
    const v = y / latSegments;
    const dec = Math.PI / 2 - v * Math.PI; // +90 → -90
    const cd = Math.cos(dec);
    const sd = Math.sin(dec);
    for (let x = 0; x <= lonSegments; x++) {
      const u = x / lonSegments;
      const ra = -Math.PI + u * Math.PI * 2; // -180° → +180° (seam opposite RA 0)
      positions.push(radius * cd * Math.cos(ra), radius * cd * Math.sin(ra), radius * sd);
      // Texture is centered on RA 0 with RA increasing to the left. flipY=true means v=1 is the top.
      uvs.push(1 - u, 1 - v);
    }
  }
  for (let y = 0; y < latSegments; y++) {
    for (let x = 0; x < lonSegments; x++) {
      const a = y * (lonSegments + 1) + x;
      const b = a + lonSegments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function eqjLocal(raDeg: number, decDeg: number, radius: number): [number, number, number] {
  const ra = raDeg * D2R;
  const dec = decDeg * D2R;
  const cd = Math.cos(dec);
  return [radius * cd * Math.cos(ra), radius * cd * Math.sin(ra), radius * Math.sin(dec)];
}

function buildConstellationGeometry(radius: number) {
  const pts: number[] = [];
  for (const con of CONSTELLATIONS) {
    for (const line of con.lines) {
      for (let i = 0; i < line.length - 1; i++) {
        const a = eqjLocal(line[i][0], line[i][1], radius);
        const b = eqjLocal(line[i + 1][0], line[i + 1][1], radius);
        pts.push(...a, ...b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

function buildEclipticGeometry(radius: number) {
  const eps = 23.4392911 * D2R;
  const pts: number[] = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    const l = lon * D2R;
    const x = Math.cos(l);
    const y = Math.sin(l) * Math.cos(eps);
    const z = Math.sin(l) * Math.sin(eps);
    pts.push(x * radius, y * radius, z * radius);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

function buildGridGeometry(radius: number) {
  const pts: number[] = [];
  const pushDir = (altDeg: number, azDeg: number) => {
    const alt = altDeg * D2R;
    const az = azDeg * D2R;
    pts.push(
      radius * Math.cos(alt) * Math.sin(az),
      radius * Math.sin(alt),
      -radius * Math.cos(alt) * Math.cos(az),
    );
  };
  // Vertical circles every 30° of azimuth
  for (let az = 0; az < 360; az += 30) {
    for (let alt = 0; alt < 88; alt += 8) {
      pushDir(alt, az);
      pushDir(alt + 8, az);
    }
  }
  // Almucantars every 15° of altitude
  for (const alt of [15, 30, 45, 60, 75]) {
    for (let az = 0; az < 360; az += 5) {
      pushDir(alt, az);
      pushDir(alt, az + 5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

function buildStarGeometry(radius: number) {
  const n = STARS.length;
  const positions = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const mags = new Float32Array(n);
  const color = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const s = STARS[i];
    const ra = s.ra * D2R;
    const dec = s.dec * D2R;
    const cd = Math.cos(dec);
    positions[i * 3] = radius * cd * Math.cos(ra);
    positions[i * 3 + 1] = radius * cd * Math.sin(ra);
    positions[i * 3 + 2] = radius * Math.sin(dec);
    color.set(starColorHex(s.ci));
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    mags[i] = s.mag;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aMag', new THREE.BufferAttribute(mags, 1));
  return geo;
}

function hashUnit(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Low-poly faceted rock (icosahedron with deterministic vertex jitter + baked face shading). */
function buildLowPolyAsteroidGeometry() {
  const base = new THREE.IcosahedronGeometry(1, 0);
  const geo = base.index ? base.toNonIndexed() : base;
  if (geo !== base) base.dispose();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const jitter = 0.82 + hashUnit(v.x * 3.1 + v.y * 5.3 + v.z * 7.7) * 0.36;
    pos.setXYZ(i, v.x * jitter, v.y * jitter, v.z * jitter);
  }
  pos.needsUpdate = true;

  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const light = new THREE.Vector3(0.45, 0.8, 0.55).normalize();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    normal.crossVectors(ab, ac).normalize();
    const brightness = 0.34 + 0.66 * Math.pow(Math.abs(normal.dot(light)), 0.85);
    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      colors[idx] = brightness;
      colors[idx + 1] = brightness;
      colors[idx + 2] = brightness;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// ---------------------------------------------------------------------------
// Component state
// ---------------------------------------------------------------------------

interface BodyUnit {
  def: BodyDef;
  root: THREE.Group;
  sphere: THREE.Mesh;
  material: THREE.ShaderMaterial;
  ring?: THREE.Mesh;
  ringMaterial?: THREE.ShaderMaterial;
  glowA?: THREE.Mesh;
  glowB?: THREE.Mesh;
  glowMatA?: THREE.ShaderMaterial;
  glowMatB?: THREE.ShaderMaterial;
}

const BODY_DISTANCE = 95;
const SAT_DISTANCE = 93;
const TRAIL_DISTANCE = 92;
const SOLAR_ORBIT_RADIUS = 96.5;
const SOLAR_ORBIT_SEGMENTS = 240;
const ALL_SOLAR_ORBIT_SEGMENTS = 180;
const ASTEROID_BELT_COUNT = 760;
const ASTEROID_BELT_COLORS = ['#9a8b79', '#7d766d', '#a89884', '#6f675f', '#8f8378', '#b0a08b'];
const BODY_GAIN: Record<string, number> = {
  sun: 1.18,
  moon: 1.12,
  mercury: 1.08,
  venus: 1.0,
  mars: 1.06,
  jupiter: 1.06,
  saturn: 1.08,
  uranus: 1.06,
  neptune: 1.08,
  pluto: 1.08,
};

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let labelLayer: LabelLayer;
let skyRig: THREE.Group;
let skyUniforms: { uMap: { value: THREE.Texture } };
let starUniforms: { uPixelRatio: { value: number }; uFov: { value: number } };
let constellationLines: THREE.LineSegments;
let eclipticLine: THREE.Line;
let gridLines: THREE.LineSegments;
let horizonRing: THREE.LineLoop;
let satPoints: THREE.Points;
let satUniforms: { uPixelRatio: { value: number }; uColor: { value: THREE.Color } };
let satPositions: Float32Array;
let orbitLine: THREE.Line;
let orbitPositions: Float32Array;
let solarOrbitLine: THREE.LineLoop;
let solarOrbitPositions: Float32Array;
let solarOrbitKey = '';
let solarOrbitsGroup: THREE.Group | null = null;
let solarOrbitLines: { id: string; line: THREE.LineLoop; positions: Float32Array }[] = [];
let allSolarOrbitsKey = '';
let asteroidBeltMesh: THREE.InstancedMesh | null = null;
let asteroidBeltKey = '';
let bodyUnits: BodyUnit[] = [];
let sharedSphereGeo: THREE.SphereGeometry | null = null;
let stopWatchers: WatchStopHandle[] = [];
let disposed = false;

// AR passthrough: hidden sky dome pieces + live camera background rendered before the sky overlay.
let skyMeshRef: THREE.Mesh | null = null;
let starPointsRef: THREE.Points | null = null;
let arScene: THREE.Scene | null = null;
let arCamera: THREE.OrthographicCamera | null = null;
let arPlane: THREE.Mesh | null = null;
let arVideoTexture: THREE.VideoTexture | null = null;
let arVideo: HTMLVideoElement | null = null;

let width = 1;
let height = 1;
let pixelRatio = 1;
let raf = 0;
let lastFrame = 0;
let startTime = 0;
let introBase = { az: 180, alt: 32 };
let hudTimer = 0;
let trailTimer = 0;
let lastTrailKey = '';

// Full-sphere altitude range: the entire celestial sphere (zenith to nadir) is reachable.
const MIN_ALT = -90;
const MAX_ALT = 90;

// Manual camera state
const view = {
  az: 180,
  alt: 32,
  fov: 66,
  fovTarget: 66,
  velAz: 0,
  velAlt: 0,
};

interface FlyState {
  t0: number;
  dur: number;
  az0: number;
  dAz: number;
  alt0: number;
  alt1: number;
}
let fly: FlyState | null = null;
let sensorNeedsSnap = true;
let lastScreenAngle = getScreenAngle();

// ---------------------------------------------------------------------------
// VR / Cardboard stereo state
// ---------------------------------------------------------------------------

interface VrLabelEntry {
  id: string;
  kind: LabelMode;
  priority: number;
  visual: VrLabelVisual;
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  isConstellation: boolean;
}

const VR_LABEL_RADIUS = 94;
const VR_CARD_RADIUS = 92;
const VR_CARD_HEIGHT_DEG = 18.5;
const VR_CARD_GAP_DEG = 3.5;
const VR_CARD_CENTER_OFFSET_DEG = VR_CARD_GAP_DEG + VR_CARD_HEIGHT_DEG / 2;
const VR_CARD_HEIGHT_WORLD = 2 * VR_CARD_RADIUS * Math.tan((VR_CARD_HEIGHT_DEG * D2R) / 2);
const VR_CARD_WIDTH_WORLD = VR_CARD_HEIGHT_WORLD * 2;
const VR_CARD_PX_SCALE = VR_CARD_HEIGHT_WORLD / VR_CARD_CANVAS.height;
const VR_CARD_CLOSE_SIZE_WORLD = VR_CARD_CLOSE.sizePx * VR_CARD_PX_SCALE;
const VR_CARD_CLOSE_HIT_WORLD = (VR_CARD_CLOSE.sizePx / 2 + 32) * VR_CARD_PX_SCALE;
const VR_DWELL_MS = 950;
const VR_BODY_SCALE = 2.35;
const bodyRadii = new Map<string, number>();

const vrCloseLocalPos = new THREE.Vector3(
  VR_CARD_WIDTH_WORLD / 2 - (VR_CARD_CLOSE.marginPx + VR_CARD_CLOSE.sizePx / 2) * VR_CARD_PX_SCALE,
  VR_CARD_HEIGHT_WORLD / 2 - (VR_CARD_CLOSE.marginPx + VR_CARD_CLOSE.sizePx / 2) * VR_CARD_PX_SCALE,
  0.01,
);

let vrRT_L: THREE.WebGLRenderTarget | null = null;
let vrRT_R: THREE.WebGLRenderTarget | null = null;
let vrEyeL: THREE.PerspectiveCamera | null = null;
let vrEyeR: THREE.PerspectiveCamera | null = null;
let vrDistortionScene: THREE.Scene | null = null;
let vrDistortionCam: THREE.Camera | null = null;
let vrDistortionMat: THREE.ShaderMaterial | null = null;
let vrHudScene: THREE.Scene | null = null;
let vrHudRig: THREE.Group | null = null;
let vrCardGroup: THREE.Group | null = null;
let vrInfoMesh: THREE.Mesh | null = null;
let vrInfoCanvas: HTMLCanvasElement | null = null;
let vrInfoTexture: THREE.CanvasTexture | null = null;
let vrCloseButton: THREE.Mesh | null = null;
let vrCloseUniforms: {
  uHover: { value: number };
  uProgress: { value: number };
  uAccent: { value: THREE.Color };
} | null = null;
let vrInfoKey = '';
let vrInfoPaintAt = 0;
let vrReticleUniforms: { uProgress: { value: number }; uHover: { value: number }; uColor: { value: THREE.Color } } | null = null;
let vrLabelGroup: THREE.Group | null = null;
let vrLabels: VrLabelEntry[] = [];
let vrLabelById = new Map<string, VrLabelEntry>();
let vrExtraLabel: VrLabelEntry | null = null;
let vrExtraForId: string | null = null;
let vrTargetsW = 0;
let vrTargetsH = 0;
let vrEyeAspect = 1;
let vrTrackingReported = false;

const vrState = {
  needsSnap: true,
  tracking: false,
  gazeId: null as string | null,
  dwellStart: 0,
  dwellFiredId: null as string | null,
  closeGazed: false,
  closeDwellStart: 0,
  closeDwellFired: false,
  lastTriggerNonce: 0,
};

// Pointer handling
const pointers = new Map<number, { x: number; y: number }>();
let dragging = false;
let dragMoved = false;
let dragStartX = 0;
let dragStartY = 0;
let lastX = 0;
let lastY = 0;
let lastMoveT = 0;
let pinchActive = false;
let pinchStartDist = 0;
let pinchStartFov = 66;

// Reusable objects
const _v = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qInv = new THREE.Quaternion();
const _basis = new THREE.Matrix4();
const _bx = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();
const _qTarget = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _vrCamInv = new THREE.Quaternion();
const _vrTrackRaw = new THREE.Quaternion();
const _vrFwd = new THREE.Vector3();
const _vrUp = new THREE.Vector3();
const _vrRight = new THREE.Vector3();
const _vrA = new THREE.Vector3();
const _vrB = new THREE.Vector3();
const _vrCardCamPos = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function buildScene() {
  if (!wrapEl.value || !labelEl.value) return;
  const wrap = wrapEl.value;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(66, 1, 0.05, 500);
  camera.position.set(0, 0, 0);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x02030a, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'sky-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  wrap.insertBefore(renderer.domElement, labelEl.value);

  labelLayer = new LabelLayer(labelEl.value, {
    onSelect: (id) => store.selectObject(id),
    onActivate: (id) => store.selectObject(id, { fly: true }),
  });
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (!disposed) labelLayer.invalidateSizes();
    });
  }

  // ---- Sky rig (EQJ local coordinates mapped to horizon world) ----
  skyRig = new THREE.Group();
  skyRig.matrixAutoUpdate = false;
  scene.add(skyRig);

  const fallbackTex = new THREE.DataTexture(new Uint8Array([4, 6, 14, 255]), 1, 1);
  fallbackTex.needsUpdate = true;
  skyUniforms = { uMap: { value: fallbackTex } };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(createSkyGeometry(100), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -100;
  skyRig.add(skyMesh);
  skyMeshRef = skyMesh;

  // Real NASA Deep Star Maps 2020 (Gaia DR2 + Hipparcos-2 / Tycho-2).
  // Pick a resolution that balances sharpness when zoomed with GPU memory limits on phones.
  const texLoader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const maxTex = renderer.capabilities.maxTextureSize;
  const isPhoneLike =
    window.matchMedia('(max-width: 760px)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const skyTextureUrl = publicAsset(
    maxTex < 6144 ? '/textures/starmap_4k.jpg' : isPhoneLike ? '/textures/starmap_6k.jpg' : '/textures/starmap_8k.jpg',
  );
  texLoader
    .loadAsync(skyTextureUrl)
    .then((tex) => {
      if (disposed) return;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(16, maxAniso);
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      skyUniforms.uMap.value = tex;
      ready.value = true;
    })
    .catch(() => {
      /* keep dark starry fallback */
      ready.value = true;
    });
  // Never keep the canvas hidden for long on a slow connection; stars and labels render without the map.
  window.setTimeout(() => {
    if (!disposed) ready.value = true;
  }, 3200);

  // Star sparkle overlay (Hipparcos/HYG stars to mag 6.0)
  starUniforms = {
    uPixelRatio: { value: pixelRatio },
    uFov: { value: 66 },
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const starPoints = new THREE.Points(buildStarGeometry(99), starMat);
  starPoints.frustumCulled = false;
  starPoints.renderOrder = 1;
  skyRig.add(starPoints);
  starPointsRef = starPoints;

  // Constellation figures
  constellationLines = new THREE.LineSegments(
    buildConstellationGeometry(96),
    new THREE.LineBasicMaterial({
      color: 0x9bb5e8,
      transparent: true,
      opacity: 0.21,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  constellationLines.frustumCulled = false;
  constellationLines.renderOrder = 1;
  skyRig.add(constellationLines);

  // Ecliptic
  eclipticLine = new THREE.Line(
    buildEclipticGeometry(97),
    new THREE.LineDashedMaterial({
      color: 0xe3c18a,
      transparent: true,
      opacity: 0.28,
      dashSize: 0.75,
      gapSize: 0.6,
      depthWrite: false,
    }),
  );
  eclipticLine.computeLineDistances();
  eclipticLine.frustumCulled = false;
  eclipticLine.renderOrder = 1;
  skyRig.add(eclipticLine);

  // The sky is a full 360° sphere: no opaque ground dome occludes the lower hemisphere.
  // The horizon ring + compass marks still anchor the observer's local horizon.

  // Horizon ring
  const ringPts: number[] = [];
  const ringR = 89.3;
  const ringY = 0.16;
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * Math.PI * 2;
    ringPts.push(Math.sin(a) * Math.sqrt(Math.max(ringR * ringR - ringY * ringY, 0)), ringY, -Math.cos(a) * Math.sqrt(Math.max(ringR * ringR - ringY * ringY, 0)));
  }
  const horizonGeo = new THREE.BufferGeometry();
  horizonGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3));
  horizonRing = new THREE.LineLoop(
    horizonGeo,
    new THREE.LineBasicMaterial({
      color: 0xb2c7ee,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  horizonRing.renderOrder = 2;
  scene.add(horizonRing);

  // Horizon coordinate grid (optional)
  gridLines = new THREE.LineSegments(
    buildGridGeometry(91.5),
    new THREE.LineBasicMaterial({
      color: 0x97b2e2,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  gridLines.frustumCulled = false;
  gridLines.visible = state.layers.grid;
  gridLines.renderOrder = 0;
  scene.add(gridLines);

  // ---- Live satellite markers ----
  const maxSats = 700;
  satPositions = new Float32Array(maxSats * 3);
  const satGeo = new THREE.BufferGeometry();
  satGeo.setAttribute('position', new THREE.BufferAttribute(satPositions, 3));
  satGeo.setDrawRange(0, 0);
  satUniforms = {
    uPixelRatio: { value: pixelRatio },
    uColor: { value: new THREE.Color('#ffc36a') },
  };
  const satMat = new THREE.ShaderMaterial({
    uniforms: satUniforms,
    vertexShader: SAT_VERTEX,
    fragmentShader: SAT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  satPoints = new THREE.Points(satGeo, satMat);
  satPoints.frustumCulled = false;
  satPoints.renderOrder = 3;
  scene.add(satPoints);

  // Selected satellite sky-track trail
  orbitPositions = new Float32Array(300 * 3);
  const orbitGeo = new THREE.BufferGeometry();
  orbitGeo.setAttribute('position', new THREE.BufferAttribute(orbitPositions, 3));
  orbitGeo.setDrawRange(0, 0);
  orbitLine = new THREE.Line(
    orbitGeo,
    new THREE.LineBasicMaterial({
      color: 0xffc36a,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  orbitLine.frustumCulled = false;
  orbitLine.visible = false;
  orbitLine.renderOrder = 2;
  scene.add(orbitLine);

  // Selected planet / Moon orbit, drawn in EQJ sky-rig coordinates so it turns with the stars.
  solarOrbitPositions = new Float32Array(SOLAR_ORBIT_SEGMENTS * 3);
  const solarOrbitGeo = new THREE.BufferGeometry();
  solarOrbitGeo.setAttribute('position', new THREE.BufferAttribute(solarOrbitPositions, 3));
  solarOrbitGeo.setDrawRange(0, 0);
  solarOrbitLine = new THREE.LineLoop(
    solarOrbitGeo,
    new THREE.LineBasicMaterial({
      color: 0xf6c177,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  solarOrbitLine.frustumCulled = false;
  solarOrbitLine.visible = false;
  solarOrbitLine.renderOrder = 2;
  skyRig.add(solarOrbitLine);

  // ---- Solar System bodies ----
  sharedSphereGeo = new THREE.SphereGeometry(1, 64, 48);
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  const ringGeo = new THREE.PlaneGeometry(1, 1);
  const sunTexColor = new THREE.Color('#ffd08a');
  for (const def of Object.values(BODY_BY_ID)) {
    const root = new THREE.Group();
    root.position.set(0, 0, BODY_DISTANCE);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null },
        uHasMap: { value: 0 },
        uColor: { value: new THREE.Color(def.color) },
        uLightDir: { value: new THREE.Vector3(0, 0, 1) },
        uAmbient: { value: def.key === 'sun' ? 0.0 : 0.022 },
        uEmissive: { value: def.key === 'sun' ? 1.0 : 0.0 },
        uGain: { value: BODY_GAIN[def.key] ?? 1.04 },
      },
      vertexShader: BODY_VERTEX,
      fragmentShader: BODY_FRAGMENT,
    });
    const sphere = new THREE.Mesh(sharedSphereGeo, material);
    sphere.frustumCulled = false;
    sphere.renderOrder = 2;
    root.add(sphere);

    const unit: BodyUnit = { def, root, sphere, material };

    // Saturn's rings (radial strip texture mapped from UV radius)
    if (def.ring) {
      const ringMaterial = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: null } },
        vertexShader: RING_VERTEX,
        fragmentShader: RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMaterial);
      ring.frustumCulled = false;
      ring.renderOrder = 3;
      root.add(ring);
      unit.ring = ring;
      unit.ringMaterial = ringMaterial;
    }

    // Sun corona / glow
    if (def.key === 'sun') {
      const makeGlow = (intensity: number) => {
        const m = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: sunTexColor.clone() }, uIntensity: { value: intensity } },
          vertexShader: GLOW_VERTEX,
          fragmentShader: GLOW_FRAGMENT,
          transparent: true,
          depthWrite: false,
          depthTest: true,
          blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(glowGeo, m);
        mesh.frustumCulled = false;
        mesh.renderOrder = 4;
        root.add(mesh);
        return { mesh, m };
      };
      const a = makeGlow(0.95);
      const b = makeGlow(0.34);
      unit.glowA = a.mesh;
      unit.glowMatA = a.m;
      unit.glowB = b.mesh;
      unit.glowMatB = b.m;
    }

    scene.add(root);
    bodyUnits.push(unit);
  }

  // ---- Textures for Solar System bodies ----
  const assignTexture = (key: string, tex: THREE.Texture) => {
    for (const unit of bodyUnits) {
      if (unit.def.texture === key) {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAniso);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        unit.material.uniforms.uMap.value = tex;
        unit.material.uniforms.uHasMap.value = 1;
      }
    }
  };
  for (const [key, url] of Object.entries(TEXTURE_URLS)) {
    if (key === 'saturnRing') {
      texLoader
        .loadAsync(url)
        .then((tex) => {
          if (disposed) return;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.colorSpace = THREE.NoColorSpace;
          for (const unit of bodyUnits) {
            if (unit.ringMaterial) unit.ringMaterial.uniforms.uMap.value = tex;
          }
        })
        .catch(() => {});
      continue;
    }
    texLoader
      .loadAsync(url)
      .then((tex) => {
        if (!disposed) assignTexture(key, tex);
      })
      .catch(() => {
        /* flat fallback colour stays */
      });
  }

  // ---- Initial camera framing (cinematic intro) ----
  refreshIntroBase();
  view.az = introBase.az;
  view.alt = introBase.alt;
  view.fov = 66;
  view.fovTarget = 66;
}

function refreshIntroBase() {
  const scenic = store.pickScenicDirection();
  introBase = { az: norm360(scenic.az - 15), alt: clamp(scenic.alt + 3, 14, 64) };
}

// ---------------------------------------------------------------------------
// Watchers & sync
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// VR / Cardboard stereo pipeline
// ---------------------------------------------------------------------------

function isVrLabelCandidate(o: SkyObject): boolean {
  if (o.group === 'solar') return true;
  if (o.group === 'star') return o.priority >= 66;
  if (o.group === 'deepsky') return !!(o.meta?.dso?.featured || o.priority >= 78);
  if (o.group === 'smallbody') return true;
  if (o.group === 'satellite') return o.minFov === 0;
  if (o.group === 'constellation') return !!o.meta?.constellation && o.meta.constellation.rank <= 1;
  return false;
}

function createVrLabelEntry(obj: SkyObject, visual?: VrLabelVisual): VrLabelEntry {
  const v = visual ?? makeVrLabelVisual(obj);
  const material = new THREE.SpriteMaterial({
    map: v.texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.visible = false;
  sprite.frustumCulled = false;
  sprite.renderOrder = 6;
  vrLabelGroup?.add(sprite);
  return {
    id: obj.id,
    kind: obj.labelMode,
    priority: obj.priority,
    visual: v,
    sprite,
    material,
    isConstellation: obj.labelMode === 'constellation',
  };
}

function disposeVrLabelEntry(entry: VrLabelEntry) {
  vrLabelGroup?.remove(entry.sprite);
  entry.material.dispose();
  entry.visual.texture.dispose();
}

function buildVrLabels() {
  if (!scene) return;
  vrLabelGroup = new THREE.Group();
  vrLabelGroup.name = 'vr-labels';
  scene.add(vrLabelGroup);
  vrLabels = [];
  vrLabelById.clear();
  vrExtraLabel = null;
  vrExtraForId = null;
  for (const obj of store.objects.value) {
    if (!isVrLabelCandidate(obj)) continue;
    const entry = createVrLabelEntry(obj);
    vrLabels.push(entry);
    vrLabelById.set(entry.id, entry);
  }
  vrLabels.sort((a, b) => b.priority - a.priority);
}

function ensureVrResources() {
  if (!renderer || !scene) return;

  if (!vrLabelGroup) buildVrLabels();

  if (!vrRT_L) {
    const opts: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    };
    vrRT_L = new THREE.WebGLRenderTarget(2, 2, opts);
    vrRT_R = new THREE.WebGLRenderTarget(2, 2, opts);
    vrTargetsW = 0;
    vrTargetsH = 0;
  }

  if (!vrEyeL) {
    vrEyeL = new THREE.PerspectiveCamera(90, 1, 0.05, 500);
    vrEyeR = new THREE.PerspectiveCamera(90, 1, 0.05, 500);
  }

  if (!vrDistortionScene) {
    vrDistortionMat = new THREE.ShaderMaterial({
      uniforms: {
        uTexL: { value: null },
        uTexR: { value: null },
        uAspect: { value: 1 },
        uK1: { value: 0.2 },
        uK2: { value: 0.14 },
        uLensOffset: { value: 0 },
        uVignette: { value: 1 },
        uGap: { value: 0.0016 },
      },
      vertexShader: DISTORTION_VERTEX,
      fragmentShader: DISTORTION_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    vrDistortionScene = new THREE.Scene();
    vrDistortionCam = new THREE.Camera();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), vrDistortionMat);
    quad.frustumCulled = false;
    vrDistortionScene.add(quad);
  }

  if (!vrHudScene) {
    vrHudScene = new THREE.Scene();
    vrHudRig = new THREE.Group();
    vrHudScene.add(vrHudRig);

    const reticleMat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uHover: { value: 0 },
        uColor: { value: new THREE.Color('#ffc878') },
      },
      vertexShader: RETICLE_VERTEX,
      fragmentShader: RETICLE_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    vrReticleUniforms = reticleMat.uniforms as unknown as {
      uProgress: { value: number };
      uHover: { value: number };
      uColor: { value: THREE.Color };
    };
    const reticle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), reticleMat);
    reticle.position.set(0, 0, -1.7);
    reticle.scale.set(0.15, 0.15, 1);
    reticle.renderOrder = 21;
    reticle.frustumCulled = false;
    vrHudRig.add(reticle);
  }

  if (!vrCardGroup) {
    // Object-anchored info card + close button live in the sky scene so they stay fixed to the
    // selected object in both stereo eyes instead of following the viewer's head.
    vrCardGroup = new THREE.Group();
    vrCardGroup.name = 'vr-info-card';
    vrCardGroup.visible = false;
    scene.add(vrCardGroup);

    vrInfoCanvas = document.createElement('canvas');
    vrInfoCanvas.width = VR_CARD_CANVAS.width;
    vrInfoCanvas.height = VR_CARD_CANVAS.height;
    vrInfoTexture = new THREE.CanvasTexture(vrInfoCanvas);
    vrInfoTexture.colorSpace = THREE.SRGBColorSpace;
    vrInfoTexture.minFilter = THREE.LinearFilter;
    vrInfoTexture.magFilter = THREE.LinearFilter;
    vrInfoTexture.generateMipmaps = false;
    const infoMat = new THREE.MeshBasicMaterial({
      map: vrInfoTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    vrInfoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), infoMat);
    vrInfoMesh.scale.set(VR_CARD_WIDTH_WORLD, VR_CARD_HEIGHT_WORLD, 1);
    vrInfoMesh.renderOrder = 20;
    vrInfoMesh.frustumCulled = false;
    vrCardGroup.add(vrInfoMesh);

    const closeMat = new THREE.ShaderMaterial({
      uniforms: {
        uHover: { value: 0 },
        uProgress: { value: 0 },
        uAccent: { value: new THREE.Color('#ffc878') },
      },
      vertexShader: RETICLE_VERTEX,
      fragmentShader: CLOSE_BUTTON_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    vrCloseUniforms = closeMat.uniforms as {
      uHover: { value: number };
      uProgress: { value: number };
      uAccent: { value: THREE.Color };
    };
    vrCloseButton = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), closeMat);
    vrCloseButton.position.copy(vrCloseLocalPos);
    vrCloseButton.scale.setScalar(VR_CARD_CLOSE_SIZE_WORLD);
    vrCloseButton.renderOrder = 21;
    vrCloseButton.frustumCulled = false;
    vrCardGroup.add(vrCloseButton);
  }

  resizeVrTargets();
  vrInfoKey = '';
  if (vrCardGroup) vrCardGroup.visible = false;
}

function disposeVrResources() {
  for (const e of vrLabels) disposeVrLabelEntry(e);
  vrLabels = [];
  vrLabelById.clear();
  if (vrExtraLabel) {
    disposeVrLabelEntry(vrExtraLabel);
    vrExtraLabel = null;
    vrExtraForId = null;
  }
  if (vrLabelGroup && scene) {
    scene.remove(vrLabelGroup);
  }
  vrLabelGroup = null;

  vrRT_L?.dispose();
  vrRT_R?.dispose();
  vrRT_L = null;
  vrRT_R = null;
  vrTargetsW = 0;
  vrTargetsH = 0;
  vrEyeL = null;
  vrEyeR = null;

  if (vrDistortionScene) {
    vrDistortionScene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose();
    });
  }
  vrDistortionScene = null;
  vrDistortionCam = null;
  vrDistortionMat = null;

  if (vrHudScene) {
    vrHudScene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose();
    });
  }
  if (vrCardGroup) {
    vrCardGroup.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose();
    });
    scene?.remove(vrCardGroup);
  }
  vrInfoTexture?.dispose();
  vrInfoTexture = null;
  vrInfoCanvas = null;
  vrInfoMesh = null;
  vrCloseButton = null;
  vrCloseUniforms = null;
  vrCardGroup = null;
  vrHudScene = null;
  vrHudRig = null;
  vrReticleUniforms = null;
  vrInfoKey = '';
  vrInfoPaintAt = 0;
  vrState.gazeId = null;
  vrState.dwellFiredId = null;
  vrState.dwellStart = 0;
  vrState.closeGazed = false;
  vrState.closeDwellFired = false;
  vrState.closeDwellStart = 0;
}

/** Horizontal lens-centre offset from the middle of each half-screen, in NDC [-1, 1]. */
function vrLensOffset(): number {
  const width = state.vrSettings.screenWidthMm;
  const ild = state.vrSettings.ipdMm;
  if (!(width > 0) || !(ild > 0)) return 0;
  // Physical lens centres are inter-lens distance apart, while the split screen halves are
  // physically wider (screen width / 2 apart). Normalised to half-width and mapped to NDC.
  return clamp(1 - (2 * ild) / width, -0.6, 0.85);
}

/**
 * Configure one eye camera. The projection principal point is shifted horizontally so the view
 * straight ahead lands on the viewer's lens optical centre (inward for the left eye, mirrored for
 * the right) rather than the centre of each screen half.
 */
function applyVrEyeProjection(cam: THREE.PerspectiveCamera, side: number) {
  cam.fov = clamp(state.vrSettings.fovDeg, 40, 115);
  cam.aspect = vrEyeAspect;
  cam.near = 0.05;
  cam.far = 500;
  cam.updateProjectionMatrix();
  const lensOffset = vrLensOffset();
  // side = -1 for left, +1 for right; lens centre is -side * offset; clip-space shift is the negative.
  cam.projectionMatrix.elements[8] = side * lensOffset;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

function resizeVrTargets() {
  if (!renderer || !vrRT_L || !vrRT_R) return;
  const bw = Math.max(2, renderer.domElement.width);
  const bh = Math.max(2, renderer.domElement.height);
  const ew = Math.max(2, Math.floor(bw / 2));
  const eh = Math.max(2, bh);
  if (ew !== vrTargetsW || eh !== vrTargetsH) {
    vrRT_L.setSize(ew, eh);
    vrRT_R.setSize(ew, eh);
    vrTargetsW = ew;
    vrTargetsH = eh;
  }
  vrEyeAspect = ew / eh;
  if (vrEyeL) applyVrEyeProjection(vrEyeL, -1);
  if (vrEyeR) applyVrEyeProjection(vrEyeR, 1);
}

function enterVRLocal() {
  if (!renderer) return;
  ensureVrResources();
  vrState.needsSnap = true;
  vrState.tracking = false;
  vrState.gazeId = null;
  vrState.dwellFiredId = null;
  vrState.dwellStart = 0;
  vrState.closeGazed = false;
  vrState.closeDwellFired = false;
  vrState.closeDwellStart = 0;
  vrState.lastTriggerNonce = state.vrTriggerNonce;
  vrTrackingReported = false;
  fly = null;
  dragging = false;
  pinchActive = false;
  pointers.clear();
  view.velAz = 0;
  view.velAlt = 0;
  resize();
  // Immediately clear the DOM label overlay while VR stereo is active.
  labelLayer.update(camera, width, height, false, state.labelsVisible, state.selectedId);
}

function exitVRLocal() {
  disposeVrResources();
  if (renderer) {
    renderer.setRenderTarget(null);
    renderer.autoClear = true;
  }
  vrState.tracking = false;
  store.reportVrTracking(false);
  vrTrackingReported = false;
  resize();
  if (state.mode === 'manual') {
    syncViewFromCamera();
  } else {
    sensorNeedsSnap = false;
  }
  syncLabelsAndSky();
}

function readTrackingTarget(maxAgeMs = 900): boolean {
  const native = getNativeOrientation(maxAgeMs);
  if (native) {
    nativeQuaternionToCamera(native.x, native.y, native.z, native.w, _qTarget);
    return true;
  }
  const sample = orientationTracker.latest;
  if (sample && performance.now() - sample.at < Math.max(maxAgeMs, 1500)) {
    const q = orientationSampleToQuaternion(sample, getScreenAngle());
    _qTarget.set(q[0], q[1], q[2], q[3]);
    return true;
  }
  return false;
}

function updateVrLabels(cameraQ: THREE.Quaternion, nowMs: number) {
  void nowMs;
  if (!vrLabelGroup) return;
  const map = store.objectMap.value;
  const selectedId = state.selectedId;

  // Keep a dedicated sprite for an arbitrary selected object (e.g. a faint star/satellite not in the base set).
  if (selectedId && !vrLabelById.has(selectedId)) {
    const sel = map.get(selectedId);
    if (sel) {
      if (vrExtraForId !== selectedId) {
        if (vrExtraLabel) disposeVrLabelEntry(vrExtraLabel);
        vrExtraLabel = createVrLabelEntry(sel);
        vrExtraForId = selectedId;
      }
    }
  } else if (vrExtraLabel) {
    disposeVrLabelEntry(vrExtraLabel);
    vrExtraLabel = null;
    vrExtraForId = null;
  }

  const fov = clamp(state.vrSettings.fovDeg, 40, 115);
  const tanV = Math.tan((fov * D2R) / 2);
  const tanH = tanV * vrEyeAspect;
  _vrCamInv.copy(cameraQ).invert();
  _vrFwd.set(0, 0, -1).applyQuaternion(cameraQ);
  _vrUp.set(0, 1, 0).applyQuaternion(cameraQ);

  const extra = vrExtraLabel;
  const selectedEntry = (selectedId ? vrLabelById.get(selectedId) : undefined) ?? (extra && extra.id === selectedId ? extra : null);
  const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const maxLabels = 15;
  let count = 0;

  const tryPlace = (e: VrLabelEntry, isSelected: boolean) => {
    const obj = map.get(e.id);
    const sprite = e.sprite;
    if (!obj || (obj.layer && !state.layers[obj.layer])) {
      sprite.visible = false;
      return;
    }
    _vrA.set(obj.dir[0], obj.dir[1], obj.dir[2]);
    let lift = 0;
    if (e.kind === 'body') {
      const rad = bodyRadii.get(e.id) ?? 0;
      lift = Math.atan2(rad, BODY_DISTANCE) + ((e.visual.heightDeg * D2R) / 2) + 0.006;
    } else if (!e.isConstellation) {
      lift = ((e.visual.heightDeg * D2R) / 2) + 0.005;
    }
    const cosL = Math.cos(lift);
    const sinL = Math.sin(lift);
    _vrA.multiplyScalar(cosL).addScaledVector(_vrUp, sinL);
    _vrB.copy(_vrA).applyQuaternion(_vrCamInv);
    const z = -_vrB.z;
    if (z <= 0.08) {
      sprite.visible = false;
      return;
    }
    const hAng = e.visual.heightDeg * D2R;
    const ndcX = _vrB.x / z / tanH;
    const ndcY = _vrB.y / z / tanV;
    const hNdc = hAng / tanV;
    const wNdc = (hAng * e.visual.aspect) / tanH;
    // Slightly inflated footprint: sprites stretch under off-axis perspective / lens pre-warp near the edges.
    const rect = {
      x0: ndcX - wNdc * 0.58,
      x1: ndcX + wNdc * 0.58,
      y0: ndcY - hNdc * 0.56,
      y1: ndcY + hNdc * 0.58,
    };
    const m = 0.025;
    const inside = rect.x0 >= -1 + m && rect.x1 <= 1 - m && rect.y0 >= -1 + m && rect.y1 <= 1 - m;
    const allowOutside = isSelected && rect.x0 >= -1.1 && rect.x1 <= 1.1 && rect.y0 >= -1.05 && rect.y1 <= 1.05;
    if (!inside && !allowOutside) {
      sprite.visible = false;
      return;
    }
    if (!isSelected) {
      if (count >= maxLabels) {
        sprite.visible = false;
        return;
      }
      for (const r of placed) {
        if (rect.x0 < r.x1 + 0.012 && rect.x1 + 0.012 > r.x0 && rect.y0 < r.y1 + 0.03 && rect.y1 + 0.03 > r.y0) {
          sprite.visible = false;
          return;
        }
      }
    }
    placed.push(rect);
    count++;
    sprite.visible = true;
    const worldH = 2 * VR_LABEL_RADIUS * Math.tan(hAng / 2);
    sprite.position.set(_vrA.x * VR_LABEL_RADIUS, _vrA.y * VR_LABEL_RADIUS, _vrA.z * VR_LABEL_RADIUS);
    sprite.scale.set(worldH * e.visual.aspect, worldH, 1);
    if (isSelected) e.material.color.setRGB(1.0, 0.94, 0.84);
    else e.material.color.setRGB(1, 1, 1);
  };

  if (selectedEntry) tryPlace(selectedEntry, true);
  for (const e of vrLabels) {
    if (e === selectedEntry) continue;
    tryPlace(e, false);
  }
  if (extra && extra !== selectedEntry) tryPlace(extra, false);
}

/** True when the reticle is over the card's close button (card-local screen-space hit test). */
function isVrCloseGazed(): boolean {
  if (!vrCardGroup?.visible || !vrCloseButton) return false;
  if (_vrCardCamPos.z > -1) return false;
  const dx = _vrCardCamPos.x + vrCloseLocalPos.x;
  const dy = _vrCardCamPos.y + vrCloseLocalPos.y;
  return Math.hypot(dx, dy) <= VR_CARD_CLOSE_HIT_WORLD;
}

/** True when the reticle is over the info card body, blocking label selection behind it. */
function isVrCardGazed(): boolean {
  if (!vrCardGroup?.visible) return false;
  if (_vrCardCamPos.z > -1) return false;
  return (
    Math.abs(_vrCardCamPos.x) <= VR_CARD_WIDTH_WORLD / 2 &&
    Math.abs(_vrCardCamPos.y) <= VR_CARD_HEIGHT_WORLD / 2
  );
}

function findVrGazeTarget(): VrLabelEntry | null {
  if (isVrCloseGazed() || isVrCardGazed()) return null;
  const map = store.objectMap.value;
  _vrFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
  let best: VrLabelEntry | null = null;
  let bestScore = Infinity;
  const test = (e: VrLabelEntry) => {
    if (e.kind === 'constellation') return;
    const o = map.get(e.id);
    if (!o) return;
    if (o.layer && !state.layers[o.layer]) return;
    const dot = clamp(o.dir[0] * _vrFwd.x + o.dir[1] * _vrFwd.y + o.dir[2] * _vrFwd.z, -1, 1);
    const ang = Math.acos(dot);
    let tol = 2.6 * D2R;
    if (e.kind === 'body') {
      const rad = bodyRadii.get(e.id) ?? 0;
      tol = Math.atan2(rad, BODY_DISTANCE) + 1.25 * D2R;
    } else if (e.kind === 'dso' || e.kind === 'small') {
      tol = 2.2 * D2R;
    }
    if (ang <= tol) {
      const score = ang / tol - e.priority * 0.00001;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
  };
  for (const e of vrLabels) test(e);
  if (vrExtraLabel) test(vrExtraLabel);
  return best;
}

function closeVrCard() {
  if (vrCardGroup) vrCardGroup.visible = false;
  vrState.closeGazed = false;
  vrState.closeDwellFired = false;
  vrState.closeDwellStart = 0;
  vrState.gazeId = null;
  vrState.dwellFiredId = null;
  store.closePanel();
  nativeCall('haptic');
}

function handleVrTapSelect() {
  if (!state.vrActive) return;
  const now = performance.now();
  if (isVrCloseGazed() || isVrCardGazed()) {
    vrState.dwellStart = now;
    closeVrCard();
    return;
  }
  const target = findVrGazeTarget();
  const id = target?.id ?? vrState.gazeId;
  if (!id) return;
  vrState.gazeId = id;
  vrState.dwellStart = now;
  vrState.dwellFiredId = id;
  if (state.selectedId !== id) {
    store.selectObject(id);
    nativeCall('haptic');
  }
}

function updateVrGaze(nowMs: number) {
  if (state.vrTriggerNonce !== vrState.lastTriggerNonce) {
    vrState.lastTriggerNonce = state.vrTriggerNonce;
    handleVrTapSelect();
  }

  const closeHover = isVrCloseGazed();
  let closeProgress = 0;
  if (closeHover) {
    if (!vrState.closeGazed) {
      vrState.closeGazed = true;
      vrState.closeDwellStart = nowMs;
      vrState.closeDwellFired = false;
    }
    if (vrState.gazeId !== null) {
      vrState.gazeId = null;
      vrState.dwellFiredId = null;
      vrState.dwellStart = nowMs;
    }
    if (vrState.closeDwellFired) {
      closeProgress = 1;
    } else {
      closeProgress = clamp((nowMs - vrState.closeDwellStart) / VR_DWELL_MS, 0, 1);
      if (closeProgress >= 1) {
        vrState.closeDwellFired = true;
        closeVrCard();
      }
    }
  } else if (vrState.closeGazed) {
    vrState.closeGazed = false;
    vrState.closeDwellFired = false;
    vrState.closeDwellStart = 0;
  }

  if (vrCloseUniforms) {
    vrCloseUniforms.uHover.value = closeHover ? 1 : 0;
    vrCloseUniforms.uProgress.value = closeProgress;
  }
  if (closeHover) {
    if (vrReticleUniforms) {
      vrReticleUniforms.uHover.value = 1;
      vrReticleUniforms.uProgress.value = closeProgress;
    }
    return;
  }

  const target = findVrGazeTarget();
  const id = target?.id ?? null;
  if (id !== vrState.gazeId) {
    vrState.gazeId = id;
    vrState.dwellStart = nowMs;
    vrState.dwellFiredId = null;
  }
  let progress = 0;
  if (id) {
    if (vrState.dwellFiredId === id) {
      progress = 1;
    } else {
      progress = clamp((nowMs - vrState.dwellStart) / VR_DWELL_MS, 0, 1);
      if (progress >= 1) {
        vrState.dwellFiredId = id;
        store.selectObject(id);
        nativeCall('haptic');
      }
    }
  }
  if (vrReticleUniforms) {
    vrReticleUniforms.uHover.value = id ? 1 : 0;
    vrReticleUniforms.uProgress.value = progress;
  }
}

function updateVrInfo(nowMs: number) {
  if (!vrCardGroup || !vrInfoMesh || !vrInfoCanvas || !vrInfoTexture) return;
  const sel = store.selectedObject.value;
  if (!sel) {
    vrCardGroup.visible = false;
    vrInfoKey = '';
    return;
  }

  // Anchor the card on the sky sphere just below the selected object (in fixed horizon-up
  // coordinates, independent of head orientation) and billboard it to the viewer.
  _vrA.set(sel.dir[0], sel.dir[1], sel.dir[2]).normalize();
  _vrUp.set(0, 1, 0);
  _vrB.copy(_vrUp).addScaledVector(_vrA, -_vrUp.dot(_vrA));
  if (_vrB.lengthSq() < 1e-4) {
    // Object at the zenith or nadir: pick a fixed tangent direction in the sky.
    _vrB.set(0, 0, -1).addScaledVector(_vrA, _vrA.z);
  }
  _vrB.normalize();
  const theta = VR_CARD_CENTER_OFFSET_DEG * D2R;
  _vrA.multiplyScalar(Math.cos(theta)).addScaledVector(_vrB, -Math.sin(theta)).normalize();
  vrCardGroup.position.copy(_vrA).multiplyScalar(VR_CARD_RADIUS);
  vrCardGroup.quaternion.copy(camera.quaternion);
  vrCardGroup.visible = true;
  vrCardGroup.updateMatrixWorld(true);
  _vrCamInv.copy(camera.quaternion).invert();
  _vrCardCamPos.copy(vrCardGroup.position).sub(camera.position).applyQuaternion(_vrCamInv);

  const key = `${sel.id}|${sel.alt.toFixed(1)}|${sel.az.toFixed(0)}|${sel.mag?.toFixed(2) ?? ''}|${sel.distanceAu?.toFixed(2) ?? ''}|${sel.meta?.phaseName ?? ''}`;
  if (key !== vrInfoKey || nowMs - vrInfoPaintAt > 3500) {
    vrInfoKey = key;
    vrInfoPaintAt = nowMs;
    paintVrInfoCard(vrInfoCanvas, getVrCardData(sel));
    vrInfoTexture.needsUpdate = true;
  }
}

function renderVrFrame() {
  if (
    !renderer ||
    !camera ||
    !vrRT_L ||
    !vrRT_R ||
    !vrEyeL ||
    !vrEyeR ||
    !vrDistortionScene ||
    !vrDistortionCam ||
    !vrDistortionMat
  ) {
    return;
  }
  const ipd = state.vrSettings.ipdMm / 1000;
  _vrRight.set(1, 0, 0).applyQuaternion(camera.quaternion);

  for (const [eyeCam, side] of [
    [vrEyeL, -1],
    [vrEyeR, 1],
  ] as [THREE.PerspectiveCamera, number][]) {
    applyVrEyeProjection(eyeCam, side);
    eyeCam.position.copy(camera.position).addScaledVector(_vrRight, (side * ipd) / 2);
    eyeCam.quaternion.copy(camera.quaternion);
    eyeCam.updateMatrixWorld(true);
  }

  renderer.autoClear = false;
  renderer.setClearColor(state.arActive ? 0x000000 : 0x02030a, 1);

  const drawEye = (target: THREE.WebGLRenderTarget, eyeCam: THREE.PerspectiveCamera, eyeLensCenter: number) => {
    renderer!.setRenderTarget(target);
    renderer!.clear(true, true, true);
    if (state.arActive && arScene && arCamera && arPlane) {
      // Pass the live rear-camera feed through into each eye before the sky overlay, so it gets
      // the same Cardboard lens pre-distortion and stereo viewport as the rest of the scene.
      updateArLayout(vrEyeAspect, eyeLensCenter);
      renderer!.render(arScene, arCamera);
      renderer!.clearDepth();
    }
    renderer!.render(scene, eyeCam);
    if (vrHudScene && vrHudRig) {
      vrHudRig.position.copy(eyeCam.position);
      vrHudRig.quaternion.copy(eyeCam.quaternion);
      vrHudRig.updateMatrixWorld(true);
      renderer!.clearDepth();
      renderer!.render(vrHudScene, eyeCam);
    }
  };
  const lensOffset = vrLensOffset();
  drawEye(vrRT_L, vrEyeL, lensOffset);
  drawEye(vrRT_R, vrEyeR, -lensOffset);

  renderer.setRenderTarget(null);
  renderer.clear(true, true, true);

  const u = vrDistortionMat.uniforms;
  u.uTexL.value = vrRT_L.texture;
  u.uTexR.value = vrRT_R.texture;
  u.uAspect.value = vrEyeAspect;
  const d = clamp(state.vrSettings.distortion, 0, 0.9);
  // Google Cardboard v2 viewer profile ratio (k1 ≈ 0.34, k2 ≈ 0.55 at 100%).
  u.uK1.value = d * 0.34;
  u.uK2.value = d * 0.55;
  u.uLensOffset.value = vrLensOffset();
  u.uVignette.value = 1;
  u.uGap.value = 0.0016;
  renderer.render(vrDistortionScene, vrDistortionCam);
  renderer.autoClear = true;
}

function syncLabelsAndSky() {
  if (!labelLayer) return;
  const objs = store.objects.value;
  if (!state.vrActive) {
    labelLayer.sync(objs, state.layers, state.labelsVisible, state.selectedId);
  }
  updateSatellitePoints(objs);
  applySkyBasis();
}

function applySkyBasis() {
  const rot = store.rotationNow();
  if (!rot || !skyRig) return;
  const basis = skyBasis(rot);
  _basis.makeBasis(
    _bx.set(basis.x[0], basis.x[1], basis.x[2]),
    _by.set(basis.y[0], basis.y[1], basis.y[2]),
    _bz.set(basis.z[0], basis.z[1], basis.z[2]),
  );
  skyRig.matrix.copy(_basis);
  skyRig.matrixWorldNeedsUpdate = true;
}

function updateSatellitePoints(objs: typeof store.objects.value) {
  if (!satPoints) return;
  let count = 0;
  const max = satPositions.length / 3;
  for (const o of objs) {
    if (o.group !== 'satellite') continue;
    if (count >= max) break;
    satPositions[count * 3] = o.dir[0] * SAT_DISTANCE;
    satPositions[count * 3 + 1] = o.dir[1] * SAT_DISTANCE;
    satPositions[count * 3 + 2] = o.dir[2] * SAT_DISTANCE;
    count++;
  }
  const attr = satPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.needsUpdate = true;
  satPoints.geometry.setDrawRange(0, count);
  satPoints.visible = state.layers.satellites && count > 0;
}

function updateOrbitTrail() {
  if (!orbitLine) return;
  const sel = store.selectedObject.value;
  const satInfo = sel?.group === 'satellite' ? sel.meta?.satellite : undefined;
  if (!sel || !satInfo || !state.layers.satellites) {
    orbitLine.visible = false;
    lastTrailKey = '';
    return;
  }
  const key = `${satInfo.noradId}`;
  const now = performance.now();
  if (key === lastTrailKey && now - trailTimer < 350) {
    orbitLine.visible = true;
    return;
  }
  lastTrailKey = key;
  trailTimer = now;
  const sat = store.satCatalog.value.find((s) => s.noradId === satInfo.noradId);
  if (!sat) {
    orbitLine.visible = false;
    return;
  }
  const gd = makeObserverGd(state.location.lat, state.location.lon, state.location.elevation || 0);
  const track = computeOrbitTrack(sat, gd, new Date(), 22, 70, 40);
  const max = orbitPositions.length / 3;
  const count = Math.min(track.length, max);
  for (let i = 0; i < count; i++) {
    const p = track[i];
    orbitPositions[i * 3] = p.dir[0] * TRAIL_DISTANCE;
    orbitPositions[i * 3 + 1] = p.dir[1] * TRAIL_DISTANCE;
    orbitPositions[i * 3 + 2] = p.dir[2] * TRAIL_DISTANCE;
  }
  const attr = orbitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.needsUpdate = true;
  orbitLine.geometry.setDrawRange(0, count);
  orbitLine.visible = count > 1 && state.phase === 'sky';
}

function updateSolarOrbit() {
  if (!solarOrbitLine) return;
  const sel = store.selectedObject.value;
  if (!sel || sel.group !== 'solar' || sel.id === 'sun' || state.phase !== 'sky') {
    solarOrbitLine.visible = false;
    solarOrbitKey = '';
    return;
  }
  const loc = state.location;
  // Orbit shape and observer parallax change slowly; refresh at most every 10 minutes.
  const timeBucket = Math.floor(Date.now() / 600000);
  const key = `${sel.id}|${loc.lat.toFixed(2)}|${loc.lon.toFixed(2)}|${timeBucket}`;
  if (key === solarOrbitKey) {
    solarOrbitLine.visible = true;
    return;
  }
  solarOrbitKey = key;
  const points = computeSolarOrbitEqj(sel.id, new Date(), makeObserver(loc), SOLAR_ORBIT_SEGMENTS);
  const max = solarOrbitPositions.length / 3;
  const count = Math.min(points.length, max);
  for (let i = 0; i < count; i++) {
    const p = points[i];
    solarOrbitPositions[i * 3] = p[0] * SOLAR_ORBIT_RADIUS;
    solarOrbitPositions[i * 3 + 1] = p[1] * SOLAR_ORBIT_RADIUS;
    solarOrbitPositions[i * 3 + 2] = p[2] * SOLAR_ORBIT_RADIUS;
  }
  const attr = solarOrbitLine.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.needsUpdate = true;
  solarOrbitLine.geometry.setDrawRange(0, count);
  (solarOrbitLine.material as THREE.LineBasicMaterial).color.set(sel.color || '#f6c177');
  solarOrbitLine.visible = count > 2;
}

function ensureAllSolarOrbits() {
  if (solarOrbitsGroup || !skyRig) return;
  solarOrbitsGroup = new THREE.Group();
  solarOrbitsGroup.name = 'solar-orbits';
  solarOrbitsGroup.visible = false;
  skyRig.add(solarOrbitsGroup);
  for (const def of Object.values(BODY_BY_ID)) {
    if (def.key === 'sun') continue;
    const positions = new Float32Array(ALL_SOLAR_ORBIT_SEGMENTS * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({
      color: new THREE.Color(def.color),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.LineLoop(geometry, material);
    line.frustumCulled = false;
    line.visible = false;
    line.renderOrder = 1;
    solarOrbitsGroup.add(line);
    solarOrbitLines.push({ id: def.id, line, positions });
  }
}

function updateAllSolarOrbits() {
  if (!state.layers.orbits || state.phase !== 'sky') {
    if (solarOrbitsGroup) solarOrbitsGroup.visible = false;
    return;
  }
  ensureAllSolarOrbits();
  if (!solarOrbitsGroup) return;
  const loc = state.location;
  const timeBucket = Math.floor(Date.now() / 600000);
  const key = `${loc.lat.toFixed(2)}|${loc.lon.toFixed(2)}|${timeBucket}`;
  if (key === allSolarOrbitsKey) {
    solarOrbitsGroup.visible = true;
    return;
  }
  allSolarOrbitsKey = key;
  const observer = makeObserver(loc);
  const now = new Date();
  for (const item of solarOrbitLines) {
    const points = computeSolarOrbitEqj(item.id, now, observer, ALL_SOLAR_ORBIT_SEGMENTS);
    const max = item.positions.length / 3;
    const count = Math.min(points.length, max);
    for (let i = 0; i < count; i++) {
      const p = points[i];
      item.positions[i * 3] = p[0] * SOLAR_ORBIT_RADIUS;
      item.positions[i * 3 + 1] = p[1] * SOLAR_ORBIT_RADIUS;
      item.positions[i * 3 + 2] = p[2] * SOLAR_ORBIT_RADIUS;
    }
    const attr = item.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    item.line.geometry.setDrawRange(0, count);
    item.line.visible = count > 2;
  }
  solarOrbitsGroup.visible = true;
}

function ensureAsteroidBelt() {
  if (asteroidBeltMesh || !skyRig) return;
  const geometry = buildLowPolyAsteroidGeometry();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  asteroidBeltMesh = new THREE.InstancedMesh(geometry, material, ASTEROID_BELT_COUNT);
  asteroidBeltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  asteroidBeltMesh.frustumCulled = false;
  asteroidBeltMesh.visible = false;
  asteroidBeltMesh.renderOrder = 1;
  skyRig.add(asteroidBeltMesh);
}

function updateAsteroidBelt() {
  if (!skyRig) return;
  if (!state.layers.asteroidBelt || state.phase !== 'sky') {
    if (asteroidBeltMesh) asteroidBeltMesh.visible = false;
    return;
  }
  ensureAsteroidBelt();
  if (!asteroidBeltMesh) return;
  const timeBucket = Math.floor(Date.now() / 600000);
  const key = `${timeBucket}`;
  if (key === asteroidBeltKey) {
    asteroidBeltMesh.visible = true;
    return;
  }
  asteroidBeltKey = key;
  const bodies = computeAsteroidBelt(new Date(), ASTEROID_BELT_COUNT);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const count = Math.min(bodies.length, ASTEROID_BELT_COUNT);
  for (let i = 0; i < count; i++) {
    const body = bodies[i];
    const h0 = hashUnit(i * 11.3 + 1.7);
    const h1 = hashUnit(i * 7.9 + 4.1);
    const h2 = hashUnit(i * 5.7 + 9.2);
    const h3 = hashUnit(i * 3.1 + 2.4);
    const h4 = hashUnit(i * 13.7 + 6.8);
    const h5 = hashUnit(i * 17.1 + 8.3);
    const radius = 97.0 + h0 * 1.9;
    dummy.position.set(body.dir[0] * radius, body.dir[1] * radius, body.dir[2] * radius);
    dummy.rotation.set(h1 * Math.PI * 2, h2 * Math.PI * 2, h3 * Math.PI * 2);
    const angularDeg = 0.26 + Math.pow(h4, 2.2) * 0.85;
    const diameter = 2 * radius * Math.tan((angularDeg * D2R) / 2);
    const s = diameter / 2;
    dummy.scale.set(
      s * (0.72 + h5 * 0.55),
      s * (0.62 + hashUnit(i * 19.3 + 3.9) * 0.55),
      s * (0.72 + hashUnit(i * 23.9 + 7.1) * 0.55),
    );
    dummy.updateMatrix();
    asteroidBeltMesh.setMatrixAt(i, dummy.matrix);
    const palette =
      ASTEROID_BELT_COLORS[Math.floor(hashUnit(i * 29.3 + 1.1) * ASTEROID_BELT_COLORS.length) % ASTEROID_BELT_COLORS.length];
    color.set(palette);
    color.multiplyScalar(0.78 + hashUnit(i * 31.7 + 5.3) * 0.36);
    asteroidBeltMesh.setColorAt(i, color);
  }
  asteroidBeltMesh.count = count;
  asteroidBeltMesh.instanceMatrix.needsUpdate = true;
  if (asteroidBeltMesh.instanceColor) asteroidBeltMesh.instanceColor.needsUpdate = true;
  asteroidBeltMesh.visible = true;
}

// ---------------------------------------------------------------------------
// Camera helpers
// ---------------------------------------------------------------------------

/** On phones, lift the target object into the upper third so it stays visible above the bottom sheet. */
function objectViewAlt(objAlt: number, fov: number): number {
  const offset = width <= 760 ? 0.2 * fov : 0;
  return clamp(objAlt - offset, MIN_ALT, MAX_ALT);
}

function syncViewFromCamera() {
  camera.getWorldDirection(_fwd);
  const az = norm360(Math.atan2(_fwd.x, -_fwd.z) * R2D);
  const alt = clamp(Math.asin(clamp(_fwd.y, -1, 1)) * R2D, MIN_ALT, MAX_ALT);
  view.az = az;
  view.alt = alt;
  view.velAz = 0;
  view.velAlt = 0;
}

function setManualCamera(dt: number, nowMs: number) {
  if (state.phase === 'intro') {
    const t = (nowMs - startTime) / 1000;
    view.az = norm360(introBase.az + Math.sin(t * 0.042 + 0.5) * 11);
    view.alt = clamp(introBase.alt + Math.sin(t * 0.029) * 2.2, 6, 86);
    view.velAz = 0;
    view.velAlt = 0;
    fly = null;
  } else if (fly) {
    const p = clamp((nowMs - fly.t0) / Math.max(fly.dur, 1), 0, 1);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    view.az = norm360(fly.az0 + fly.dAz * e);
    view.alt = fly.alt0 + (fly.alt1 - fly.alt0) * e;
    if (p >= 1) fly = null;
  } else if (state.follow) {
    const sel = store.selectedObject.value;
    if (sel) {
      const k = 1 - Math.exp(-dt * 7.2);
      const followAlt = objectViewAlt(clamp(sel.alt, MIN_ALT, MAX_ALT), view.fovTarget);
      view.az = norm360(view.az + shortestAngle(view.az, sel.az) * k);
      view.alt += (followAlt - view.alt) * k;
    }
  } else if (!dragging && !pinchActive) {
    if (Math.abs(view.velAz) > 0.02 || Math.abs(view.velAlt) > 0.02) {
      view.az = norm360(view.az + view.velAz * dt);
      view.alt = clamp(view.alt + view.velAlt * dt, MIN_ALT, MAX_ALT);
      const decay = Math.exp(-dt * 5.2);
      view.velAz *= decay;
      view.velAlt *= decay;
    }
  }

  _euler.set(view.alt * D2R, -view.az * D2R, 0, 'YXZ');
  camera.quaternion.setFromEuler(_euler);
}

function updateCamera(dt: number, nowMs: number) {
  // A display rotation (2D orientation change or entering/leaving forced VR landscape) changes the
  // screen-angle roll in the tracking quaternion: snap instead of slerping through a diagonal horizon.
  const screenAngle = getScreenAngle();
  if (screenAngle !== lastScreenAngle) {
    lastScreenAngle = screenAngle;
    vrState.needsSnap = true;
    sensorNeedsSnap = true;
  }

  if (state.vrActive) {
    const tracked = readTrackingTarget(1400);
    vrState.tracking = tracked;
    if (tracked) {
      if (vrState.needsSnap) {
        camera.quaternion.copy(_qTarget);
        vrState.needsSnap = false;
        sensorNeedsSnap = false;
      } else {
        camera.quaternion.slerp(_qTarget, 1 - Math.exp(-dt * 18));
      }
    } else {
      vrState.needsSnap = true;
      // No motion input available: keep VR usable for desktop preview / swipe fallback.
      _euler.set(view.alt * D2R, -view.az * D2R, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);
    }
    if (vrTrackingReported !== tracked) {
      vrTrackingReported = tracked;
      store.reportVrTracking(tracked);
    }
    camera.fov = clamp(state.vrSettings.fovDeg, 40, 115);
    camera.aspect = vrEyeAspect > 0 ? vrEyeAspect : width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return;
  }

  const tracked = readTrackingTarget(state.arActive ? 1400 : 900);
  if ((state.arActive || state.mode === 'motion') && tracked) {
    if (sensorNeedsSnap) {
      camera.quaternion.copy(_qTarget);
      sensorNeedsSnap = false;
    } else {
      camera.quaternion.slerp(_qTarget, 1 - Math.exp(-dt * (state.arActive ? 22 : 16)));
    }
    fly = null;
  } else if (state.mode === 'motion') {
    // Motion mode requested but no sample yet — hold smooth manual fallback.
    _euler.set(view.alt * D2R, -view.az * D2R, 0, 'YXZ');
    camera.quaternion.setFromEuler(_euler);
  } else {
    setManualCamera(dt, nowMs);
  }

  // In AR, project the sky with exactly the visible field of view of the rear camera feed so
  // objects stay on top of the real Sun/Moon/planets through the pass-through image.
  if (state.arActive) {
    const arFov = arCameraVerticalFovDeg();
    if (Math.abs(camera.fov - arFov) > 0.0005) {
      camera.fov = arFov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld(true);
    return;
  }

  // Smooth zoom (manual and motion modes)
  const fovK = 1 - Math.exp(-dt * 14);
  view.fov += (clamp(view.fovTarget, 1.5, 96) - view.fov) * fovK;
  if (Math.abs(view.fov - view.fovTarget) < 0.002) view.fov = view.fovTarget;
  if (Math.abs(camera.fov - view.fov) > 0.0005) {
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld(true);
}

// ---------------------------------------------------------------------------
// Per-frame scene updates
// ---------------------------------------------------------------------------

function updateBodies(vrMode = false) {
  const scale = vrMode ? VR_BODY_SCALE : bodyVisualScale(camera.fov);
  const rot = store.rotationNow();
  if (rot) {
    const basis = skyBasis(rot);
    _basis.makeBasis(
      _bx.set(basis.x[0], basis.x[1], basis.x[2]),
      _by.set(basis.z[0], basis.z[1], basis.z[2]),
      _bz.set(-basis.y[0], -basis.y[1], -basis.y[2]),
    );
  }
  const map = store.objectMap.value;
  const sunObj = map.get('sun');

  for (const unit of bodyUnits) {
    const obj = map.get(unit.def.id);
    if (!obj) {
      unit.root.visible = false;
      continue;
    }
    const ang = obj.angularDiameter ?? 0.01;
    const base = Math.max(ang * 1.25, unit.def.minDiameterDeg * scale);
    const hFov = 2 * Math.atan(Math.tan((camera.fov * D2R) / 2) * camera.aspect) * R2D;
    const widthCap = unit.def.ring ? hFov * 0.42 : hFov * 0.6;
    const minFloor = ang * 1.25;
    const diameter = Math.min(base, Math.max(Math.min(camera.fov * 0.64, widthCap), minFloor));
    const radius = BODY_DISTANCE * Math.tan((diameter * D2R) / 2);
    bodyRadii.set(unit.def.id, radius);
    unit.root.visible = true;
    unit.root.position.set(obj.dir[0] * BODY_DISTANCE, obj.dir[1] * BODY_DISTANCE, obj.dir[2] * BODY_DISTANCE);
    unit.sphere.scale.setScalar(Math.max(radius, 0.0001));
    unit.sphere.quaternion.setFromRotationMatrix(_basis);

    // Phase lighting: direction from body toward the Sun in world space
    if (unit.def.key !== 'sun' && sunObj) {
      const b = obj.dir;
      const s = sunObj.dir;
      const alpha = (obj.phaseAngle ?? 0) * D2R;
      const dot = b[0] * s[0] + b[1] * s[1] + b[2] * s[2];
      let tx = s[0] - b[0] * dot;
      let ty = s[1] - b[1] * dot;
      let tz = s[2] - b[2] * dot;
      const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-6) {
        tx /= tl;
        ty /= tl;
        tz /= tl;
      } else {
        tx = 0;
        ty = 0;
        tz = 0;
      }
      const ca = Math.cos(alpha);
      const sa = Math.sin(alpha);
      let lx = -b[0] * ca + tx * sa;
      let ly = -b[1] * ca + ty * sa;
      let lz = -b[2] * ca + tz * sa;
      const ll = Math.hypot(lx, ly, lz) || 1;
      unit.material.uniforms.uLightDir.value.set(lx / ll, ly / ll, lz / ll);
    }

    if (unit.ring) {
      const tilt = Math.abs(Math.sin((obj.ringTilt ?? 15) * D2R));
      const minor = clamp(tilt, 0.035, 1);
      const outer = 2.32 * radius;
      unit.ring.quaternion.copy(camera.quaternion);
      unit.ring.scale.set(outer * 2, outer * 2 * minor, 1);
    }

    if (unit.glowA && unit.glowB) {
      const altFade = clamp((obj.alt + 1.5) / 9, 0.18, 1);
      const intensity = Math.pow(clamp(55 / Math.max(camera.fov, 6), 0.7, 4.2), 0.35);
      unit.glowA.quaternion.copy(camera.quaternion);
      unit.glowB.quaternion.copy(camera.quaternion);
      unit.glowA.scale.setScalar(radius * 7.0 * Math.max(1, intensity * 0.45));
      unit.glowB.scale.setScalar(radius * 22.0 * Math.max(1, intensity * 0.45));
      if (unit.glowMatA) unit.glowMatA.uniforms.uIntensity.value = 0.95 * altFade * intensity;
      if (unit.glowMatB) unit.glowMatB.uniforms.uIntensity.value = 0.35 * altFade * intensity;
    }
  }
}

function updateHud(nowMs: number) {
  if (nowMs - hudTimer < 90) return;
  hudTimer = nowMs;
  camera.getWorldDirection(_fwd);
  const az = norm360(Math.atan2(_fwd.x, -_fwd.z) * R2D);
  const alt = Math.asin(clamp(_fwd.y, -1, 1)) * R2D;
  store.reportHud(az, alt, camera.fov);
}

function animate(nowMs: number) {
  if (disposed) return;
  raf = requestAnimationFrame(animate);
  const dt = Math.min(Math.max((nowMs - (lastFrame || nowMs)) / 1000, 0.001), 0.05);
  lastFrame = nowMs;
  if (!renderer || !camera) return;

  // Update camera
  updateCamera(dt, nowMs);

  // Layer visibility
  constellationLines.visible = state.layers.constellations;
  eclipticLine.visible = state.layers.ecliptic;
  gridLines.visible = state.layers.grid;
  satPoints.visible = state.layers.satellites && satPoints.geometry.drawRange.count > 0;

  // Uniforms affected by zoom
  starUniforms.uFov.value = camera.fov;
  starUniforms.uPixelRatio.value = pixelRatio;
  satUniforms.uPixelRatio.value = pixelRatio;

  updateBodies(state.vrActive);
  updateOrbitTrail();
  updateSolarOrbit();
  updateAllSolarOrbits();
  updateAsteroidBelt();

  // AR passthrough: hide the opaque star map / star points and draw the live camera feed first,
  // then the full 3D sky overlay (bodies, satellites, constellation lines, labels) on top.
  // This applies both in normal view and inside VR (the camera is rendered per eye in renderVrFrame).
  const arActive = state.arActive && !!arScene && !!arCamera && !!arPlane;
  if (skyMeshRef) skyMeshRef.visible = !arActive;
  if (starPointsRef) starPointsRef.visible = !arActive;

  if (state.vrActive) {
    // Stereo Cardboard path: labels + gaze HUD live in the 3D scene so both eyes get lens distortion.
    updateVrLabels(camera.quaternion, nowMs);
    updateVrInfo(nowMs);
    updateVrGaze(nowMs);
    renderVrFrame();
  } else if (arActive) {
    updateArLayout();
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(arScene!, arCamera!);
    renderer.clearDepth();
    renderer.render(scene, camera);
    renderer.autoClear = true;

    labelLayer.update(
      camera,
      width,
      height,
      state.phase === 'sky',
      state.labelsVisible,
      state.selectedId,
    );
    updateHud(nowMs);
  } else {
    renderer.autoClear = true;
    renderer.render(scene, camera);

    labelLayer.update(
      camera,
      width,
      height,
      state.phase === 'sky',
      state.labelsVisible,
      state.selectedId,
    );
    updateHud(nowMs);
  }
}

// ---------------------------------------------------------------------------
// AR camera passthrough
// ---------------------------------------------------------------------------

function disposeArResources() {
  arVideoTexture?.dispose();
  if (arPlane) {
    arPlane.geometry.dispose();
    const mat = arPlane.material as THREE.Material | THREE.Material[];
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat.dispose();
  }
  arPlane = null;
  arScene = null;
  arCamera = null;
  arVideoTexture = null;
  arVideo = null;
}

/**
 * Vertical FOV that matches the rear-camera feed as it is displayed with object-fit: cover.
 * Phone rear cameras have roughly a 66° field of view along the sensor's long side; the short
 * side is cropped by cover when the display is narrower/taller. Keep the long side fixed so the
 * sky overlay aligns with the camera in both portrait and landscape.
 */
function arCameraVerticalFovDeg(): number {
  const aspect = width / Math.max(height, 1);
  const vw = arVideo?.videoWidth || 0;
  const vh = arVideo?.videoHeight || 0;
  const longFovRad = 66 * D2R;
  if (!(vw > 0 && vh > 0)) return 66;
  const vAspect = vw / vh;
  const longTan = Math.tan(longFovRad / 2);
  let fullTanV: number;
  if (vAspect >= 1) {
    fullTanV = longTan / vAspect;
  } else {
    fullTanV = longTan;
  }
  const visibleV = vAspect > aspect ? 1 : vAspect / aspect;
  return clamp(2 * Math.atan(fullTanV * visibleV) * R2D, 1.5, 120);
}

function updateArLayout(viewportAspect?: number, lensCenter = 0) {
  if (!arPlane || !arCamera) return;
  const aspect = viewportAspect ?? width / Math.max(height, 1);
  arCamera.left = -aspect;
  arCamera.right = aspect;
  arCamera.top = 1;
  arCamera.bottom = -1;
  arCamera.updateProjectionMatrix();
  const vw = arVideo?.videoWidth || 0;
  const vh = arVideo?.videoHeight || 0;
  const vAspect = vw > 0 && vh > 0 ? vw / vh : aspect;
  // object-fit: cover inside the orthographic viewport (2*aspect wide, 2 tall).
  let coverW: number;
  let coverH: number;
  if (vAspect > aspect) {
    coverW = 2 * vAspect;
    coverH = 2;
  } else {
    coverW = 2 * aspect;
    coverH = (2 * aspect) / Math.max(vAspect, 0.01);
  }
  // In VR, keep the video's optical centre on the eye's lens axis while still covering the
  // whole source viewport (scale up slightly so there is no gap on the outer edge).
  const shift = lensCenter * aspect;
  const neededW = 2 * (aspect + Math.abs(shift));
  const coverScale = Math.max(1, neededW / Math.max(coverW, 0.001));
  arPlane.scale.set(coverW * coverScale, coverH * coverScale, 1);
  arPlane.position.x = shift;
}

function setupArResources() {
  const video = store.getArVideoElement();
  if (!video) return;
  disposeArResources();
  arVideo = video;
  arVideoTexture = new THREE.VideoTexture(video);
  arVideoTexture.colorSpace = THREE.SRGBColorSpace;
  arVideoTexture.minFilter = THREE.LinearFilter;
  arVideoTexture.magFilter = THREE.LinearFilter;
  arVideoTexture.generateMipmaps = false;
  arScene = new THREE.Scene();
  arCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = new THREE.MeshBasicMaterial({
    map: arVideoTexture,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  arPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  arPlane.frustumCulled = false;
  arScene.add(arPlane);
  updateArLayout();
}

// ---------------------------------------------------------------------------
// Sizing, pointer & keyboard input
// ---------------------------------------------------------------------------

function resize() {
  const wrap = wrapEl.value;
  if (!wrap || !renderer) return;
  width = Math.max(wrap.clientWidth || window.innerWidth, 1);
  height = Math.max(wrap.clientHeight || window.innerHeight, 1);
  // VR splits the canvas between two eyes, so preserve native high-DPI resolution for sharp
  // labels, cards and stars; normal view stays capped at 2x for performance.
  pixelRatio = Math.min(window.devicePixelRatio || 1, state.vrActive ? 3 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  if (state.vrActive) {
    resizeVrTargets();
    camera.aspect = vrEyeAspect > 0 ? vrEyeAspect : width / height;
    camera.fov = clamp(state.vrSettings.fovDeg, 40, 115);
  } else {
    camera.aspect = width / height;
  }
  camera.updateProjectionMatrix();
  updateArLayout();
}

function twoPointerDistance() {
  const pts = [...pointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

function pointerPos(e: PointerEvent) {
  const rect = wrapEl.value!.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function onPointerDown(e: PointerEvent) {
  if (state.phase !== 'sky') return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const pos = pointerPos(e);
  pointers.set(e.pointerId, pos);
  try {
    wrapEl.value?.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  if (pointers.size === 1) {
    if (state.mode === 'manual' || (state.vrActive && !vrState.tracking)) {
      fly = null;
      dragging = true;
      dragMoved = false;
      dragStartX = pos.x;
      dragStartY = pos.y;
      lastX = pos.x;
      lastY = pos.y;
      lastMoveT = performance.now();
      view.velAz = 0;
      view.velAlt = 0;
    }
  } else if (pointers.size === 2 && state.mode === 'manual' && !state.vrActive) {
    dragging = false;
    pinchActive = true;
    pinchStartDist = twoPointerDistance();
    pinchStartFov = view.fovTarget;
    fly = null;
  }
}

function onPointerMove(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return;
  const pos = pointerPos(e);
  pointers.set(e.pointerId, pos);

  if (pointers.size === 2 && pinchActive && state.mode === 'manual' && !state.vrActive) {
    const d = twoPointerDistance();
    if (pinchStartDist > 8 && d > 8) {
      view.fovTarget = clamp((pinchStartFov * pinchStartDist) / d, 1.5, 96);
    }
    return;
  }

  if (!dragging || !(state.mode === 'manual' || (state.vrActive && !vrState.tracking))) return;
  const dx = pos.x - lastX;
  const dy = pos.y - lastY;
  if (Math.abs(pos.x - dragStartX) + Math.abs(pos.y - dragStartY) > 6) dragMoved = true;
  const nowMs = performance.now();
  const dtE = Math.max((nowMs - lastMoveT) / 1000, 0.008);
  lastX = pos.x;
  lastY = pos.y;
  lastMoveT = nowMs;

  const aspect = state.vrActive ? vrEyeAspect : width / Math.max(height, 1);
  const dragWidth = state.vrActive ? width / 2 : width;
  const hFovDeg = 2 * Math.atan(Math.tan((camera.fov * D2R) / 2) * aspect) * R2D;
  const degPerPxX = hFovDeg / Math.max(dragWidth, 1);
  const degPerPxY = camera.fov / height;
  const dAz = -dx * degPerPxX;
  const dAlt = dy * degPerPxY;
  view.az = norm360(view.az + dAz);
  view.alt = clamp(view.alt + dAlt, MIN_ALT, MAX_ALT);
  view.velAz = clamp(view.velAz * 0.62 + (dAz / dtE) * 0.38, -260, 260);
  view.velAlt = clamp(view.velAlt * 0.62 + ((dAlt * 0.7) / dtE) * 0.38, -160, 160);
  if (state.follow) store.notifyUserPan();
}

function onPointerUp(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return;
  const pos = pointerPos(e);
  pointers.delete(e.pointerId);
  try {
    wrapEl.value?.releasePointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  if (pointers.size < 2) pinchActive = false;

  if (pointers.size === 1) {
    // Continuation after pinch: keep panning with the remaining finger.
    const p = [...pointers.values()][0];
    lastX = p.x;
    lastY = p.y;
    lastMoveT = performance.now();
    if (state.mode === 'manual' || (state.vrActive && !vrState.tracking)) {
      dragging = true;
      dragMoved = true;
      view.velAz = 0;
      view.velAlt = 0;
    }
    return;
  }
  if (pointers.size > 0) return;

  const wasDragging = dragging;
  const didMove = dragMoved;
  dragging = false;
  if (!wasDragging) {
    // motion-mode or VR tap
    if (state.vrActive) handleVrTapSelect();
    else handleCanvasTap(pos.x, pos.y);
    return;
  }
  if (!didMove) {
    view.velAz = 0;
    view.velAlt = 0;
    if (state.vrActive) handleVrTapSelect();
    else handleCanvasTap(pos.x, pos.y);
    return;
  }
  if (performance.now() - lastMoveT > 110) {
    view.velAz = 0;
    view.velAlt = 0;
  }
}

function onPointerCancel(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchActive = false;
  if (pointers.size === 0) {
    dragging = false;
    view.velAz = 0;
    view.velAlt = 0;
  }
}

function screenDir(clientX: number, clientY: number): [number, number, number] {
  const rect = wrapEl.value!.getBoundingClientRect();
  const nx = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
  const ny = -(((clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
  _v.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
  return [_v.x, _v.y, _v.z];
}

function nearestObjectAt(clientX: number, clientY: number) {
  const clickDir = screenDir(clientX, clientY);
  const halfFov = (camera.fov * D2R) / 2;
  const pxPerRad = height / (2 * Math.tan(halfFov));
  const baseTolPx = 24;
  const baseTolDeg = (baseTolPx / pxPerRad) * R2D;
  let best: { obj: (typeof store.objects.value)[number]; score: number } | null = null;
  for (const o of store.objects.value) {
    if (o.group === 'constellation') continue;
    if (o.layer && !state.layers[o.layer]) continue;
    const ang = angleBetween(clickDir, o.dir);
    let tol = baseTolDeg;
    if (o.group === 'solar') {
      const radPx = Math.tan(((o.displayDiameter ?? 0.4) * D2R) / 2) * pxPerRad;
      tol = Math.max(tol, ((radPx + 10) / pxPerRad) * R2D);
    }
    if (ang > tol) continue;
    const score = ang / Math.max(tol, 1e-5) - o.priority * 0.0006;
    if (!best || score < best.score) best = { obj: o, score };
  }
  return best?.obj ?? null;
}

function handleCanvasTap(x: number, y: number) {
  if (state.phase !== 'sky') return;
  const hit = nearestObjectAt(x, y);
  if (hit) store.selectObject(hit.id);
}

function onDoubleClick(e: MouseEvent) {
  if (state.phase !== 'sky' || state.vrActive) return;
  const hit = nearestObjectAt(e.clientX, e.clientY);
  if (hit) store.selectObject(hit.id, { fly: true });
}

function onWheel(e: WheelEvent) {
  if (state.phase !== 'sky') return;
  e.preventDefault();
  if (state.vrActive) return;
  if (state.searchOpen || state.locationOpen || state.aboutOpen) return;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 240 : 1;
  const delta = clamp(e.deltaY * unit, -180, 180);
  fly = null;
  view.fovTarget = clamp(view.fovTarget * Math.exp(delta * 0.00125), 1.5, 96);
}

function onKeyDown(e: KeyboardEvent) {
  if (state.phase !== 'sky') return;
  if (state.searchOpen || state.locationOpen || state.aboutOpen) return;
  const el = e.target as HTMLElement | null;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (
    (state.mode === 'manual' || (state.vrActive && !vrState.tracking)) &&
    ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
  ) {
    e.preventDefault();
    fly = null;
    view.velAz = 0;
    view.velAlt = 0;
    const step = state.vrActive ? 4 : 5;
    if (e.key === 'ArrowLeft') view.az = norm360(view.az - step);
    if (e.key === 'ArrowRight') view.az = norm360(view.az + step);
    if (e.key === 'ArrowUp') view.alt = clamp(view.alt + step, MIN_ALT, MAX_ALT);
    if (e.key === 'ArrowDown') view.alt = clamp(view.alt - step, MIN_ALT, MAX_ALT);
    if (state.follow) store.notifyUserPan();
    return;
  }
  if (state.vrActive) return;
  if (e.key === '+' || e.key === '=') {
    e.preventDefault();
    store.requestZoom(0.86);
  } else if (e.key === '-' || e.key === '_') {
    e.preventDefault();
    store.requestZoom(1 / 0.86);
  } else if (e.key === '0') {
    view.fovTarget = 66;
  }
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

onMounted(() => {
  if (!wrapEl.value || !labelEl.value) return;
  width = wrapEl.value.clientWidth || window.innerWidth;
  height = wrapEl.value.clientHeight || window.innerHeight;
  startTime = performance.now();
  lastFrame = startTime;

  try {
    buildScene();
  } catch (err) {
    console.error('Open Sky could not initialise WebGL', err);
    ready.value = true;
    store.toast('3D sky rendering needs WebGL 2, which this browser could not start.', 'warn', 8000);
    return;
  }
  resize();
  syncLabelsAndSky();

  // Watchers (order matters: mode transitions are processed before fly requests)
  stopWatchers.push(
    watch(
      () => state.mode,
      (m, old) => {
        if (m === 'manual' && old === 'motion') {
          syncViewFromCamera();
          dragMoved = false;
        } else if (m === 'motion') {
          fly = null;
          sensorNeedsSnap = true;
          view.velAz = 0;
          view.velAlt = 0;
          dragging = false;
        }
      },
    ),
  );

  stopWatchers.push(
    watch(
      store.flyRequest,
      (req) => {
        if (!req) return;
        if (state.mode === 'motion') {
          // Called from a search/centre action: switch to manual and fly there.
          state.mode = 'manual';
          syncViewFromCamera();
        }
        dragging = false;
        pinchActive = false;
        view.velAz = 0;
        view.velAlt = 0;
        fly = {
          t0: performance.now(),
          dur: Math.max(req.duration, 200),
          az0: view.az,
          dAz: shortestAngle(view.az, req.az),
          alt0: view.alt,
          alt1: objectViewAlt(req.alt, req.fov),
        };
        view.fovTarget = clamp(req.fov, 1.5, 96);
      },
    ),
  );

  stopWatchers.push(
    watch(
      () => state.zoomNonce,
      () => {
        const f = store.consumeZoom();
        if (!f || f === 1) return;
        view.fovTarget = clamp(view.fovTarget * f, 1.5, 96);
      },
    ),
  );

  // While the intro / permission flow is still on screen, re-aim the cinematic framing
  // whenever a more accurate observer location arrives (network estimate or GPS).
  stopWatchers.push(
    watch(
      [() => state.location.lat, () => state.location.lon, () => state.location.source],
      () => {
        // Wait one frame so the store has recomputed positions for the new observer.
        requestAnimationFrame(() => {
          if (state.phase === 'intro' && !disposed) refreshIntroBase();
        });
      },
    ),
  );

  stopWatchers.push(
    watch(
      () => state.phase,
      (phase) => {
        if (phase === 'sky') {
          // Freeze the cinematic drift where it is; if motion mode, snap to sensors.
          if (state.mode === 'motion') {
            sensorNeedsSnap = true;
          }
          dragging = false;
          view.velAz = 0;
          view.velAlt = 0;
          labelLayer.invalidateSizes();
        }
      },
    ),
  );

  stopWatchers.push(
    watch(
      () => state.vrActive,
      (active) => {
        if (active) enterVRLocal();
        else exitVRLocal();
      },
    ),
  );

  stopWatchers.push(
    watch(
      () => state.arActive,
      (active) => {
        if (active) {
          setupArResources();
          // Snap the sky to the current sensor orientation when AR starts instead of sliding in.
          sensorNeedsSnap = true;
        } else {
          disposeArResources();
        }
      },
    ),
  );

  stopWatchers.push(
    watch(
      [
        store.objects,
        () => state.phase,
        () => state.labelsVisible,
        () => state.selectedId,
        () => state.layers.starLabels,
        () => state.layers.constellations,
        () => state.layers.deepSky,
        () => state.layers.satellites,
        () => state.layers.smallBodies,
      ],
      () => {
        syncLabelsAndSky();
      },
    ),
  );

  // DOM listeners
  const wrap = wrapEl.value;
  wrap.addEventListener('pointerdown', onPointerDown);
  wrap.addEventListener('pointermove', onPointerMove);
  wrap.addEventListener('pointerup', onPointerUp);
  wrap.addEventListener('pointercancel', onPointerCancel);
  wrap.addEventListener('dblclick', onDoubleClick);
  wrap.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);

  const ro = new ResizeObserver(() => resize());
  ro.observe(wrap);
  window.addEventListener('resize', resize);

  raf = requestAnimationFrame(animate);

  // Cleanup handlers stored on closure
  cleanup = () => {
    ro.disconnect();
    window.removeEventListener('resize', resize);
  };
});

let cleanup: (() => void) | null = null;

onBeforeUnmount(() => {
  disposed = true;
  cancelAnimationFrame(raf);
  cleanup?.();
  for (const stop of stopWatchers) stop();
  stopWatchers = [];
  const wrap = wrapEl.value;
  if (wrap) {
    wrap.removeEventListener('pointerdown', onPointerDown);
    wrap.removeEventListener('pointermove', onPointerMove);
    wrap.removeEventListener('pointerup', onPointerUp);
    wrap.removeEventListener('pointercancel', onPointerCancel);
    wrap.removeEventListener('dblclick', onDoubleClick);
    wrap.removeEventListener('wheel', onWheel);
  }
  window.removeEventListener('keydown', onKeyDown);
  disposeArResources();
  store.exitAR();
  if (vrLabels.length || vrLabelGroup || vrRT_L) {
    disposeVrResources();
  }
  if (renderer) {
    renderer.dispose();
    renderer.domElement.remove();
    renderer = null;
  }
  scene?.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat?.dispose();
  });
  sharedSphereGeo?.dispose();
});
</script>

<style scoped>
.sky-stage {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #02030a;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}
.sky-stage :deep(.sky-canvas) {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  z-index: 1;
  opacity: 0;
  transition: opacity 1.3s ease;
}
.sky-stage.is-ready :deep(.sky-canvas) {
  opacity: 1;
}
.sky-stage :deep(.sky-label-layer) {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  overflow: hidden;
  font-family: var(--font-sans);
  opacity: 0;
  transition: opacity 0.8s ease 0.25s;
}
.sky-stage.is-ready :deep(.sky-label-layer) {
  opacity: 1;
}
.sky-stage::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  background:
    radial-gradient(ellipse 78% 74% at 50% 48%, transparent 52%, rgba(2, 3, 9, 0.42) 100%),
    linear-gradient(180deg, rgba(2, 3, 9, 0.34) 0%, transparent 15%, transparent 80%, rgba(2, 3, 9, 0.5) 100%);
}
.sky-stage.is-ar {
  background: #000;
}
.sky-stage.is-ar::after {
  display: none;
}
</style>
