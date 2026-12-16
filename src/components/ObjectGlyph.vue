<template>
  <div
    class="glyph"
    :class="[`glyph--${size}`, ...classes]"
    :style="{ '--g-color': color }"
    aria-hidden="true"
  >
    <!-- Solar System bodies: real texture in a circular lens -->
    <template v-if="bodyDef">
      <span v-if="bodyDef.ring" class="glyph__ring glyph__ring--back"></span>
      <span class="glyph__disc">
        <img v-if="textureUrl" :src="textureUrl" alt="" draggable="false" />
        <span class="glyph__shade"></span>
      </span>
      <span v-if="bodyDef.ring" class="glyph__ring glyph__ring--front"></span>
    </template>

    <!-- Star: glowing coloured point -->
    <template v-else-if="object.group === 'star'">
      <span class="glyph__star"></span>
    </template>

    <!-- Deep-sky objects: CSS artwork by type -->
    <template v-else-if="object.group === 'deepsky'">
      <span v-if="object.kind === 'galaxy'" class="glyph__galaxy"><i></i></span>
      <span v-else-if="object.kind === 'nebula'" class="glyph__nebula"><i></i></span>
      <span v-else-if="object.kind === 'cluster'" class="glyph__cluster"><i></i></span>
      <span v-else class="glyph__dso-generic"><i></i></span>
    </template>

    <!-- Asteroids: rocky irregular world -->
    <template v-else-if="object.group === 'smallbody'">
      <span class="glyph__rock"></span>
    </template>

    <!-- Satellites: line art -->
    <template v-else-if="object.group === 'satellite'">
      <svg class="glyph__sat" viewBox="0 0 64 64" fill="none">
        <ellipse cx="32" cy="32" rx="27" ry="12" transform="rotate(-28 32 32)" stroke="currentColor" stroke-opacity=".28" stroke-width="1" stroke-dasharray="2 4" />
        <rect x="25" y="25" width="14" height="14" rx="2.5" fill="currentColor" fill-opacity=".9" />
        <path d="M25 28.5 13 25v13l12-3.5M39 28.5 51 25v13l-12-3.5" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" />
        <path d="M22 25 18 20M42 39l4 5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        <circle cx="32" cy="32" r="2.3" fill="#fff7e8" />
      </svg>
    </template>

    <!-- Constellations: star pattern -->
    <template v-else-if="object.group === 'constellation'">
      <svg class="glyph__con" viewBox="0 0 80 80" fill="none">
        <polyline :points="conPoints" stroke="currentColor" stroke-opacity=".45" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round" />
        <circle v-for="(p, i) in conStars" :key="i" :cx="p[0]" :cy="p[1]" :r="p[2]" fill="#f4f1e8" :fill-opacity="p[3]" />
      </svg>
      <span class="glyph__con-abbr">{{ conAbbr }}</span>
    </template>

    <template v-else>
      <span class="glyph__dso-generic"><i></i></span>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { SkyObject } from '../types';
import { BODY_BY_ID, TEXTURE_URLS } from '../data/bodies';

const props = withDefaults(
  defineProps<{
    object: SkyObject;
    size?: 'xs' | 'sm' | 'md' | 'lg';
  }>(),
  { size: 'md' },
);

const bodyDef = computed(() => (props.object.group === 'solar' ? BODY_BY_ID[props.object.id] ?? null : null));
const textureUrl = computed(() => {
  const def = bodyDef.value;
  if (!def) return null;
  return TEXTURE_URLS[def.texture] || null;
});
const color = computed(() => {
  if (bodyDef.value) return bodyDef.value.color;
  return props.object.color || '#f6c177';
});

const classes = computed(() => {
  const o = props.object;
  const out: string[] = [`glyph--${o.group}`, `glyph--kind-${o.kind}`];
  if (bodyDef.value) out.push(`glyph--body-${bodyDef.value.key}`);
  if (o.group === 'satellite') out.push('glyph--asset');
  return out;
});

const conAbbr = computed(() => props.object.meta?.constellation?.abbr || props.object.name.slice(0, 3).toUpperCase());

// Deterministic star pattern from the constellation name; decorative only.
const conStars = computed(() => {
  const name = props.object.meta?.constellation?.abbr || props.object.name;
  let seed = 7;
  for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) % 100000;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const pts: [number, number, number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const x = 14 + Math.round(rand() * 50);
    const y = 14 + Math.round(rand() * 48);
    const big = rand() > 0.68;
    pts.push([x, y, big ? 2.2 : 1.5, big ? 0.95 : 0.72]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  return pts;
});
const conPoints = computed(() => conStars.value.map((p) => `${p[0]},${p[1]}`).join(' '));
</script>

<style scoped>
.glyph {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  --g-color: #f6c177;
}
.glyph--lg {
  width: 94px;
  height: 94px;
}
.glyph--md {
  width: 60px;
  height: 60px;
}
.glyph--sm {
  width: 40px;
  height: 40px;
}
.glyph--xs {
  width: 28px;
  height: 28px;
}

/* --- Body lens --- */
.glyph--solar {
  background: radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--g-color) 24%, transparent), transparent 68%);
}
.glyph__disc {
  position: relative;
  width: 78%;
  height: 78%;
  border-radius: 50%;
  overflow: hidden;
  z-index: 1;
  background: radial-gradient(circle at 34% 30%, #fff, var(--g-color) 55%, #2b2118 100%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.16),
    0 8px 28px rgba(0, 0, 0, 0.55),
    0 0 26px color-mix(in srgb, var(--g-color) 30%, transparent);
}
.glyph__disc img {
  position: absolute;
  top: 50%;
  left: -34%;
  width: 168%;
  height: auto;
  transform: translateY(-50%);
  pointer-events: none;
  user-select: none;
}
.glyph__shade {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background:
    radial-gradient(circle at 30% 26%, rgba(255, 255, 255, 0.26), transparent 34%),
    radial-gradient(circle at 72% 74%, rgba(0, 0, 0, 0.62), transparent 64%);
  box-shadow: inset -10px -12px 22px rgba(0, 0, 0, 0.5);
}
.glyph__ring {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 154%;
  height: 40%;
  border-radius: 50%;
  border: 1.5px solid rgba(236, 217, 170, 0.72);
  box-shadow: 0 0 0 2px rgba(236, 217, 170, 0.12), 0 0 14px rgba(236, 217, 170, 0.18);
  transform: translate(-50%, -50%) rotate(-20deg);
}
.glyph__ring--back {
  z-index: 0;
}
.glyph__ring--front {
  z-index: 2;
  clip-path: inset(50% 0 0 0);
}
.glyph--body-sun .glyph__disc {
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.3),
    0 0 30px rgba(255, 190, 100, 0.75),
    0 0 70px rgba(255, 160, 70, 0.4);
  width: 82%;
  height: 82%;
}

/* --- Star --- */
.glyph--star {
  background: radial-gradient(circle at 50% 50%, rgba(22, 30, 54, 0.9), rgba(6, 9, 18, 0.55) 68%, transparent 72%);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
}
.glyph__star {
  position: relative;
  width: 44%;
  height: 44%;
  border-radius: 50%;
  background: radial-gradient(circle at 42% 38%, #fff 0%, color-mix(in srgb, var(--g-color) 50%, white 50%) 28%, var(--g-color) 54%, color-mix(in srgb, var(--g-color) 35%, transparent) 78%, transparent 100%);
  box-shadow: 0 0 16px var(--g-color), 0 0 36px color-mix(in srgb, var(--g-color) 55%, transparent);
}
.glyph__star::before,
.glyph__star::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--g-color) 70%, white 30%), transparent);
  opacity: 0.8;
  transform: translate(-50%, -50%);
}
.glyph__star::before {
  width: 210%;
  height: 1px;
}
.glyph__star::after {
  width: 1px;
  height: 210%;
  background: linear-gradient(180deg, transparent, color-mix(in srgb, var(--g-color) 70%, white 30%), transparent);
}

/* --- Galaxy --- */
.glyph--kind-galaxy {
  background: radial-gradient(circle at 50% 50%, rgba(26, 20, 48, 0.65), rgba(6, 9, 18, 0.15) 65%, transparent 72%);
}
.glyph__galaxy {
  position: relative;
  width: 100%;
  height: 100%;
  display: block;
  transform: rotate(-24deg) scaleY(0.66);
  border-radius: 50%;
  background:
    conic-gradient(
      from 15deg at 50% 50%,
      transparent 0deg 12deg,
      rgba(208, 178, 255, 0.55) 22deg,
      rgba(208, 178, 255, 0.08) 34deg,
      transparent 40deg 58deg,
      rgba(208, 178, 255, 0.42) 68deg,
      rgba(208, 178, 255, 0.06) 80deg,
      transparent 86deg 104deg,
      rgba(208, 178, 255, 0.52) 114deg,
      rgba(208, 178, 255, 0.08) 126deg,
      transparent 132deg 150deg,
      rgba(208, 178, 255, 0.4) 160deg,
      rgba(208, 178, 255, 0.06) 172deg,
      transparent 178deg 196deg,
      rgba(208, 178, 255, 0.54) 206deg,
      rgba(208, 178, 255, 0.08) 218deg,
      transparent 224deg 242deg,
      rgba(208, 178, 255, 0.42) 252deg,
      rgba(208, 178, 255, 0.06) 264deg,
      transparent 270deg 288deg,
      rgba(208, 178, 255, 0.5) 298deg,
      rgba(208, 178, 255, 0.08) 310deg,
      transparent 316deg 334deg,
      rgba(208, 178, 255, 0.36) 344deg,
      transparent 356deg 360deg
    );
  -webkit-mask-image: radial-gradient(ellipse at center, #000 0 40%, rgba(0, 0, 0, 0.55) 58%, transparent 72%);
  mask-image: radial-gradient(ellipse at center, #000 0 40%, rgba(0, 0, 0, 0.55) 58%, transparent 72%);
  filter: blur(0.5px);
}
.glyph__galaxy i {
  position: absolute;
  inset: 38% 30%;
  border-radius: 50%;
  background: radial-gradient(ellipse at 50% 50%, #fffaf0 0 10%, rgba(255, 214, 164, 0.95) 34%, rgba(255, 185, 130, 0.38) 64%, transparent 100%);
  filter: blur(1.4px);
}

/* --- Nebula --- */
.glyph--kind-nebula {
  background: radial-gradient(circle at 50% 50%, rgba(24, 22, 46, 0.55), transparent 70%);
}
.glyph__nebula {
  position: relative;
  width: 92%;
  height: 92%;
  border-radius: 50%;
  overflow: hidden;
  background:
    radial-gradient(ellipse 38% 30% at 38% 42%, rgba(255, 150, 190, 0.82), transparent 70%),
    radial-gradient(ellipse 34% 42% at 66% 58%, rgba(162, 155, 255, 0.78), transparent 70%),
    radial-gradient(ellipse 30% 22% at 52% 34%, rgba(125, 205, 255, 0.6), transparent 72%),
    radial-gradient(circle at 54% 50%, rgba(255, 235, 220, 0.65) 0, transparent 22%);
  filter: blur(1.2px) saturate(1.15);
}
.glyph__nebula i {
  position: absolute;
  inset: 18%;
  background:
    radial-gradient(circle at 32% 38%, #fff 0 1.5%, transparent 3%),
    radial-gradient(circle at 47% 55%, #fff 0 1.2%, transparent 2.6%),
    radial-gradient(circle at 62% 42%, #fff 0 1.4%, transparent 3%),
    radial-gradient(circle at 57% 66%, #fff 0 1%, transparent 2.2%),
    radial-gradient(circle at 41% 30%, #fff 0 1%, transparent 2.2%);
  opacity: 0.9;
}

/* --- Cluster --- */
.glyph--kind-cluster {
  background: radial-gradient(circle at 50% 50%, rgba(16, 34, 38, 0.7), rgba(6, 9, 18, 0.1) 70%, transparent 76%);
}
.glyph__cluster {
  width: 88%;
  height: 88%;
  border-radius: 50%;
  background:
    radial-gradient(circle at 50% 50%, rgba(140, 235, 214, 0.22), transparent 55%),
    radial-gradient(circle at 28% 34%, #fff 0 2.6%, transparent 5%),
    radial-gradient(circle at 42% 22%, #eafff9 0 2%, transparent 4%),
    radial-gradient(circle at 56% 30%, #fff 0 2.8%, transparent 5.2%),
    radial-gradient(circle at 68% 42%, #d8fff4 0 2%, transparent 4.2%),
    radial-gradient(circle at 38% 48%, #fff 0 3.2%, transparent 5.6%),
    radial-gradient(circle at 52% 52%, #fff 0 2.4%, transparent 4.8%),
    radial-gradient(circle at 64% 60%, #f2fffb 0 2.2%, transparent 4.4%),
    radial-gradient(circle at 30% 62%, #d8fff4 0 1.8%, transparent 4%),
    radial-gradient(circle at 44% 72%, #fff 0 2.6%, transparent 5%),
    radial-gradient(circle at 58% 76%, #eafff9 0 1.8%, transparent 4%),
    radial-gradient(circle at 74% 70%, #d8fff4 0 1.6%, transparent 3.8%),
    radial-gradient(circle at 22% 50%, #fff 0 1.4%, transparent 3.4%),
    radial-gradient(circle at 78% 54%, #fff 0 1.6%, transparent 3.6%),
    radial-gradient(circle at 48% 38%, #fff 0 1.6%, transparent 3.6%);
}

/* --- Generic DSO --- */
.glyph__dso-generic {
  width: 62%;
  height: 62%;
  border-radius: 50%;
  border: 1.5px dashed var(--g-color);
  display: grid;
  place-items: center;
  opacity: 0.85;
}
.glyph__dso-generic i {
  width: 24%;
  height: 24%;
  border-radius: 50%;
  background: var(--g-color);
  box-shadow: 0 0 14px var(--g-color);
}

/* --- Asteroid --- */
.glyph--smallbody {
  background: radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--g-color) 16%, transparent), transparent 68%);
}
.glyph__rock {
  position: relative;
  width: 64%;
  height: 64%;
  border-radius: 57% 43% 52% 48% / 46% 55% 45% 54%;
  background:
    radial-gradient(circle at 28% 34%, rgba(255, 240, 218, 0.85), transparent 26%),
    radial-gradient(circle at 68% 62%, rgba(36, 28, 22, 0.55) 0 10%, transparent 11%),
    radial-gradient(circle at 42% 72%, rgba(36, 28, 22, 0.45) 0 7%, transparent 8%),
    radial-gradient(circle at 35% 30%, #fff5e4, var(--g-color) 46%, #3e332a 100%);
  box-shadow: inset -9px -8px 15px rgba(0, 0, 0, 0.55), 0 0 26px color-mix(in srgb, var(--g-color) 28%, transparent);
  transform: rotate(-16deg);
}

/* --- Satellite --- */
.glyph--satellite {
  background: radial-gradient(circle at 50% 50%, rgba(44, 34, 18, 0.72), rgba(6, 9, 18, 0.25) 70%, transparent 76%);
  color: var(--amber-bright);
}
.glyph__sat {
  width: 72%;
  height: 72%;
}

/* --- Constellation --- */
.glyph--constellation {
  background: radial-gradient(circle at 50% 50%, rgba(36, 52, 92, 0.6), rgba(6, 9, 18, 0.15) 70%, transparent 78%);
}
.glyph__con {
  width: 84%;
  height: 84%;
}
.glyph__con-abbr {
  position: absolute;
  right: -2px;
  bottom: -4px;
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 26px;
  line-height: 1;
  color: rgba(190, 208, 244, 0.5);
}
</style>
