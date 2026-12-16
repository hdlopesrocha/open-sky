<template>
  <div class="compass" role="img" :aria-label="`Facing ${headingName}, bearing ${bearing} degrees, altitude ${altText}`">
    <div class="compass__strip">
      <div class="compass__caret" aria-hidden="true"></div>
      <div class="compass__ticks" aria-hidden="true">
        <span
          v-for="t in ticks"
          :key="t.deg"
          class="compass__tick"
          :class="{ 'is-major': t.major, 'is-mid': t.mid }"
          :style="{ left: `${t.left}%`, opacity: t.opacity }"
        >
          <i></i>
          <b v-if="t.label">{{ t.label }}</b>
        </span>
      </div>
    </div>
    <span class="compass__divider" aria-hidden="true"></span>
    <div class="compass__readout">
      <span class="compass__bearing"><b>{{ headingName }}</b> {{ bearing }}°</span>
      <span class="compass__alt">ALT {{ altText }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSky } from '../store/sky';
import { shortestAngle } from '../lib/astro';
import { compassPoint, padDeg, signDeg } from '../lib/format';

const store = useSky();
const { state } = store;

const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const SPAN = 70; // degrees visible on each side of centre

const ticks = computed(() => {
  const heading = state.hudAz;
  const out: { deg: number; left: number; opacity: number; label: string; major: boolean; mid: boolean }[] = [];
  for (let i = 0; i < 32; i++) {
    const deg = i * 11.25;
    const rel = shortestAngle(heading, deg);
    if (Math.abs(rel) > SPAN) continue;
    const isMajor = i % 4 === 0;
    const isMid = i % 2 === 0;
    const norm = Math.abs(rel) / SPAN;
    out.push({
      deg,
      left: 50 + (rel / SPAN) * 50,
      opacity: Math.max(0.15, Math.pow(Math.cos(norm * Math.PI * 0.5), 1.2)),
      label: isMajor ? NAMES[i / 4] : '',
      major: isMajor,
      mid: isMid,
    });
  }
  return out;
});

const headingName = computed(() => compassPoint(state.hudAz));
const bearing = computed(() => padDeg(state.hudAz));
const altText = computed(() => signDeg(state.hudAlt));
</script>

<style scoped>
.compass {
  position: fixed;
  top: calc(64px + env(safe-area-inset-top, 0px));
  left: 50%;
  z-index: 45;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 14px;
  height: 42px;
  padding: 0 16px 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.095);
  background: rgba(7, 11, 21, 0.56);
  backdrop-filter: blur(18px) saturate(1.25);
  -webkit-backdrop-filter: blur(18px) saturate(1.25);
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.05);
  pointer-events: none;
  animation: compass-in 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both 0.1s;
}
.compass__strip {
  position: relative;
  width: clamp(190px, 24vw, 272px);
  height: 100%;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 16%, #000 84%, transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0%, #000 16%, #000 84%, transparent 100%);
}
.compass__ticks {
  position: absolute;
  inset: 0;
}
.compass__tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  transform: translateX(-50%);
  will-change: left, opacity;
}
.compass__tick i {
  display: block;
  width: 1px;
  height: 5px;
  margin-top: 3px;
  background: rgba(203, 215, 238, 0.55);
}
.compass__tick.is-mid i {
  height: 8px;
  background: rgba(203, 215, 238, 0.65);
}
.compass__tick.is-major i {
  height: 0;
}
.compass__tick b {
  position: absolute;
  top: 7px;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: #a9b8d4;
}
.compass__tick.is-major b {
  top: 6px;
  font-size: 10px;
  font-weight: 650;
  letter-spacing: 0.04em;
  color: #f1ede3;
}
.compass__tick.is-major:first-child b,
.compass__tick.is-major b {
  text-shadow: 0 0 12px rgba(255, 255, 255, 0.25);
}
.compass__caret {
  position: absolute;
  left: 50%;
  bottom: 0;
  z-index: 2;
  width: 0;
  height: 0;
  transform: translateX(-50%);
  border-left: 4px solid transparent;
  border-right: 4px solid transparent;
  border-bottom: 5px solid var(--amber);
  filter: drop-shadow(0 0 5px rgba(246, 193, 119, 0.7));
}
.compass__divider {
  width: 1px;
  height: 18px;
  background: rgba(255, 255, 255, 0.12);
  flex: none;
}
.compass__readout {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.07em;
  color: #9ba8c1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.compass__bearing b {
  color: var(--amber);
  font-weight: 650;
  letter-spacing: 0.04em;
}
.compass__alt {
  color: #8b98b1;
}

@keyframes compass-in {
  from {
    opacity: 0;
    transform: translate(-50%, -8px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0);
  }
}

@media (max-width: 760px) {
  .compass {
    top: calc(58px + env(safe-area-inset-top, 0px));
    height: 36px;
    gap: 10px;
    padding: 0 12px 0 8px;
    max-width: calc(100vw - 24px);
  }
  .compass__strip {
    width: clamp(150px, 44vw, 210px);
  }
  .compass__tick b {
    top: 5px;
    font-size: 8px;
  }
  .compass__tick.is-major b {
    top: 4px;
    font-size: 9px;
  }
  .compass__readout {
    font-size: 9px;
    gap: 7px;
  }
  .compass__alt {
    display: none;
  }
  .compass__divider {
    height: 15px;
  }
}
@media (max-width: 380px) {
  .compass__strip {
    width: 150px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .compass {
    animation: none;
  }
}
</style>
