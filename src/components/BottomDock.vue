<template>
  <div class="dock-wrap">
    <div class="dock" role="toolbar" aria-label="Sky controls">
      <div class="dock__modes" role="group" aria-label="Look mode">
        <button
          class="mode-btn"
          :class="{ 'is-active': state.mode === 'motion' }"
          type="button"
          :disabled="state.motionStatus === 'requesting'"
          :title="motionTitle"
          aria-label="Motion tracking with gyroscope and compass"
          @click="store.tryEnableMotion()"
        >
          <span v-if="state.motionStatus === 'requesting'" class="mini-spinner" aria-hidden="true"></span>
          <Smartphone v-else :size="15" :stroke-width="1.8" />
          <span>Motion</span>
        </button>
        <button
          class="mode-btn"
          :class="{ 'is-active': state.mode === 'manual' }"
          type="button"
          title="Drag or swipe to look around"
          aria-label="Swipe to look around"
          @click="store.setManualMode()"
        >
          <Hand :size="15" :stroke-width="1.8" />
          <span>Swipe</span>
        </button>
      </div>

      <span class="dock__rule" aria-hidden="true"></span>

      <div class="dock__zoom" role="group" aria-label="Field of view">
        <button class="dock__step" type="button" aria-label="Zoom out" title="Zoom out ( − )" @click="store.requestZoom(1.22)">
          <Minus :size="15" :stroke-width="2" />
        </button>
        <button class="dock__fov" type="button" title="Reset field of view ( 0 )" @click="resetFov">
          <span class="dock__fov-value">{{ fovLabel }}</span>
          <span class="dock__fov-label">FOV</span>
        </button>
        <button class="dock__step" type="button" aria-label="Zoom in" title="Zoom in ( + )" @click="store.requestZoom(0.82)">
          <Plus :size="15" :stroke-width="2" />
        </button>
      </div>

      <span class="dock__rule" aria-hidden="true"></span>

      <button
        class="dock__labels"
        :class="{ 'is-on': state.labelsVisible }"
        type="button"
        :aria-pressed="state.labelsVisible"
        title="Toggle sky labels"
        aria-label="Toggle sky labels"
        @click="store.toggleLabels()"
      >
        <Tag :size="15" :stroke-width="1.8" />
        <span>Labels</span>
      </button>

      <span class="dock__rule" aria-hidden="true"></span>

      <button
        class="dock__ar"
        :class="{ 'is-on': state.arActive, 'is-busy': state.arStatus === 'requesting' }"
        type="button"
        :aria-pressed="state.arActive"
        :aria-label="state.arActive ? 'Exit AR camera passthrough' : 'Enter AR camera passthrough'"
        :title="arTitle"
        @click="store.toggleAR()"
      >
        <span v-if="state.arStatus === 'requesting'" class="mini-spinner" aria-hidden="true"></span>
        <Camera v-else :size="16" :stroke-width="1.8" />
        <span>AR</span>
      </button>

      <button
        class="dock__vr"
        type="button"
        title="Enter Cardboard VR (stereo headset mode)"
        aria-label="Enter VR mode"
        @click="store.enterVR()"
      >
        <Glasses :size="16" :stroke-width="1.8" />
        <span>VR</span>
      </button>
    </div>
    <p class="dock__hint">{{ hint }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Camera, Glasses, Hand, Minus, Plus, Smartphone, Tag } from 'lucide-vue-next';
import { useSky } from '../store/sky';

const store = useSky();
const { state } = store;

const fovLabel = computed(() => `${Math.round(state.fov)}°`);

const motionTitle = computed(() => {
  if (state.mode === 'motion') return 'Gyroscope & compass tracking is active';
  if (state.motionStatus === 'denied') return 'Motion permission was denied — click to try again';
  if (state.motionStatus === 'no-events') return 'No gyroscope data detected — click to retry';
  if (state.motionStatus === 'insecure') return 'Motion tracking needs HTTPS';
  if (state.motionStatus === 'unsupported') return 'This device has no motion sensors';
  return 'Use gyroscope & compass to look around';
});

const arTitle = computed(() => {
  if (state.arActive) return 'AR camera passthrough is on — tap to exit AR';
  if (state.arStatus === 'requesting') return 'Requesting camera access…';
  if (state.arStatus === 'denied') return 'Camera permission was denied — tap to try again';
  if (state.arStatus === 'insecure') return 'AR camera needs HTTPS — open the app over HTTPS';
  if (state.arStatus === 'unsupported') return 'No usable camera found — tap to retry';
  if (state.arStatus === 'error') return 'Camera unavailable — tap to retry';
  return 'Overlay the live sky on the rear camera feed (AR passthrough)';
});

const hint = computed(() => {
  if (state.arActive) {
    return state.mode === 'motion'
      ? 'AR passthrough · point your phone at the sky'
      : 'AR passthrough · drag to look around · tap an object';
  }
  if (state.mode === 'motion') return 'Point your phone at the sky · pinch or scroll to zoom';
  return 'Drag to look around · pinch or scroll to zoom · tap an object';
});

function resetFov() {
  if (state.fov > 0.5) store.requestZoom(66 / Math.max(state.fov, 1));
}
</script>

<style scoped>
.dock-wrap {
  position: fixed;
  left: 50%;
  bottom: calc(20px + env(safe-area-inset-bottom, 0px));
  z-index: 50;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  pointer-events: none;
  animation: dock-in 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both 0.15s;
}
.dock {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 54px;
  padding: 6px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: rgba(8, 12, 22, 0.68);
  backdrop-filter: blur(22px) saturate(1.3);
  -webkit-backdrop-filter: blur(22px) saturate(1.3);
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  pointer-events: auto;
}
.dock__modes {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.045);
}
.mode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 36px;
  padding: 0 15px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #9ba7bf;
  font-size: 11.5px;
  font-weight: 620;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
  white-space: nowrap;
}
.mode-btn:hover:not(:disabled) {
  color: #f2eee5;
}
.mode-btn.is-active {
  color: #1a1206;
  background: linear-gradient(180deg, #ffd798, #f3bc6c);
  box-shadow: 0 4px 16px rgba(246, 193, 119, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.45);
}
.mode-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}
.mini-spinner {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 1.5px solid rgba(246, 193, 119, 0.28);
  border-top-color: var(--amber);
  animation: spin 0.8s linear infinite;
}
.dock__rule {
  width: 1px;
  height: 22px;
  background: rgba(255, 255, 255, 0.1);
  margin: 0 2px;
}
.dock__zoom {
  display: flex;
  align-items: center;
  gap: 1px;
}
.dock__step {
  width: 32px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #b7c2d8;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}
.dock__step:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}
.dock__fov {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  width: 52px;
  height: 38px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: #f0ede4;
  cursor: pointer;
  transition: background 0.18s ease;
}
.dock__fov:hover {
  background: rgba(255, 255, 255, 0.06);
}
.dock__fov-value {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 550;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.dock__fov-label {
  font-family: var(--font-mono);
  font-size: 7px;
  letter-spacing: 0.16em;
  color: #7c88a2;
  line-height: 1;
}
.dock__labels {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #9ba7bf;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
  white-space: nowrap;
}
.dock__labels:hover {
  color: #f2eee5;
  background: rgba(255, 255, 255, 0.06);
}
.dock__labels.is-on {
  color: var(--amber-bright);
  background: rgba(246, 193, 119, 0.1);
}
.dock__vr,
.dock__ar {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 15px;
  border-radius: 999px;
  border: 1px solid rgba(246, 193, 119, 0.42);
  background: linear-gradient(180deg, rgba(246, 193, 119, 0.17), rgba(246, 193, 119, 0.08));
  color: var(--amber-bright);
  font-size: 11.5px;
  font-weight: 720;
  letter-spacing: 0.08em;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 0 20px rgba(246, 193, 119, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}
.dock__vr:hover {
  background: linear-gradient(180deg, #ffd99f, #f4bc6a);
  border-color: rgba(255, 222, 172, 0.85);
  color: #1b1206;
  box-shadow: 0 6px 22px rgba(246, 193, 119, 0.32);
}
.dock__ar {
  border-color: rgba(143, 210, 255, 0.36);
  background: linear-gradient(180deg, rgba(143, 210, 255, 0.14), rgba(143, 210, 255, 0.06));
  color: #bfe3ff;
  box-shadow: 0 0 20px rgba(126, 200, 255, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.dock__ar:hover {
  background: linear-gradient(180deg, #c9e9ff, #8fcdf5);
  border-color: rgba(210, 238, 255, 0.9);
  color: #071522;
  box-shadow: 0 6px 22px rgba(126, 200, 255, 0.34);
}
.dock__ar.is-on {
  background: linear-gradient(180deg, #c9e9ff, #8fcdf5);
  border-color: rgba(210, 238, 255, 0.9);
  color: #071522;
  box-shadow: 0 4px 20px rgba(126, 200, 255, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.dock__ar.is-busy {
  opacity: 0.8;
  cursor: wait;
}
.dock__hint {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(157, 171, 198, 0.62);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
  white-space: nowrap;
}

@keyframes dock-in {
  from {
    opacity: 0;
    transform: translate(-50%, 12px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0);
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 640px) {
  .dock-wrap {
    bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    width: calc(100vw - 20px);
    gap: 0;
  }
  .dock {
    width: 100%;
    height: 50px;
    padding: 5px;
    justify-content: space-between;
    gap: 2px;
  }
  .mode-btn {
    height: 34px;
    padding: 0 10px;
    font-size: 11px;
    gap: 6px;
  }
  .mode-btn > span:not(.mini-spinner) {
    display: none;
  }
  .dock__rule {
    height: 18px;
    margin: 0;
  }
  .dock__step {
    width: 28px;
    height: 34px;
  }
  .dock__fov {
    width: 42px;
    height: 34px;
  }
  .dock__labels {
    padding: 0 10px;
    height: 34px;
    font-size: 11px;
  }
  .dock__labels > span {
    display: none;
  }
  .dock__vr,
  .dock__ar {
    height: 34px;
    padding: 0 11px;
    gap: 5px;
    font-size: 11px;
  }
  .dock__hint {
    display: none;
  }
}
@media (max-width: 350px) {
  .mode-btn {
    padding: 0 8px;
  }
  .dock__step {
    width: 25px;
  }
  .dock__fov {
    width: 38px;
  }
  .dock__labels {
    padding: 0 8px;
  }
  .dock__vr,
  .dock__ar {
    padding: 0 9px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dock-wrap {
    animation: none;
  }
}
</style>
