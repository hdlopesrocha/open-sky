<template>
  <div class="vr-overlay" :class="{ 'is-idle': idle }" @pointermove="wake" @pointerdown="wake">
    <header class="vr-bar">
      <div class="vr-bar__brand">
        <span class="vr-bar__mark"><Glasses :size="16" :stroke-width="1.8" /></span>
        <div class="vr-bar__name">
          <strong>Open Sky <em>VR</em></strong>
          <span>{{ state.arActive ? 'Cardboard stereo · AR passthrough' : 'Cardboard stereo · side-by-side' }}</span>
        </div>
      </div>

      <div class="vr-bar__status" :class="{ 'is-live': state.vrTracking }">
        <span class="vr-bar__dot"></span>
        <span>{{ state.vrTracking ? 'Gyroscope + compass tracking' : 'No motion data · drag / arrow keys to look' }}</span>
      </div>

      <div class="vr-bar__actions">
        <button
          class="vr-btn vr-btn--ar"
          :class="{ 'is-on': state.arActive, 'is-busy': state.arStatus === 'requesting' }"
          type="button"
          :aria-pressed="state.arActive"
          :aria-label="state.arActive ? 'Exit AR camera passthrough' : 'Enter AR camera passthrough'"
          :title="arTitle"
          @click="store.toggleAR()"
        >
          <span v-if="state.arStatus === 'requesting'" class="mini-spinner" aria-hidden="true"></span>
          <Camera v-else :size="15" :stroke-width="1.8" />
          <span>{{ state.arActive ? 'AR on' : 'AR' }}</span>
        </button>
        <button
          class="vr-btn"
          :class="{ 'is-on': settingsOpen }"
          type="button"
          aria-label="VR viewer settings"
          title="Viewer calibration"
          @click="settingsOpen = !settingsOpen"
        >
          <SlidersHorizontal :size="15" :stroke-width="1.8" />
          <span>Calibrate</span>
        </button>
        <button class="vr-btn vr-btn--exit" type="button" aria-label="Exit VR mode" title="Exit VR (Esc / Back)" @click="store.exitVR()">
          <LogOut :size="15" :stroke-width="1.9" />
          <span>Exit VR</span>
        </button>
      </div>
    </header>

    <Transition name="vr-panel">
      <aside v-if="settingsOpen" class="vr-settings" aria-label="Cardboard viewer calibration">
        <div class="vr-settings__head">
          <div>
            <p class="eyebrow">Cardboard calibration</p>
            <h3>Fit the lenses to your viewer</h3>
          </div>
          <button class="vr-settings__close" type="button" aria-label="Close VR settings" @click="settingsOpen = false">
            <X :size="15" :stroke-width="1.8" />
          </button>
        </div>

        <label class="vr-range">
          <span class="vr-range__top"><span>Eye spacing (IPD)</span><b>{{ state.vrSettings.ipdMm.toFixed(1) }} mm</b></span>
          <input
            type="range"
            min="52"
            max="76"
            step="0.5"
            :value="state.vrSettings.ipdMm"
            @input="onSetting('ipdMm', $event)"
          />
        </label>
        <label class="vr-range">
          <span class="vr-range__top"><span>Eye field of view</span><b>{{ Math.round(state.vrSettings.fovDeg) }}°</b></span>
          <input
            type="range"
            min="65"
            max="105"
            step="1"
            :value="state.vrSettings.fovDeg"
            @input="onSetting('fovDeg', $event)"
          />
        </label>
        <label class="vr-range">
          <span class="vr-range__top"><span>Lens distortion</span><b>{{ Math.round(state.vrSettings.distortion * 100) }}%</b></span>
          <input
            type="range"
            min="0"
            max="0.9"
            step="0.02"
            :value="state.vrSettings.distortion"
            @input="onSetting('distortion', $event)"
          />
        </label>
        <label class="vr-range">
          <span class="vr-range__top"><span>Phone screen width</span><b>{{ Math.round(state.vrSettings.screenWidthMm) }} mm</b></span>
          <input
            type="range"
            min="100"
            max="200"
            step="1"
            :value="state.vrSettings.screenWidthMm"
            @input="onSetting('screenWidthMm', $event)"
          />
        </label>

        <div class="vr-settings__foot">
          <p>Typical Cardboard v2 viewers use ~64 mm lens spacing and 90–100° lenses. Tune screen width until each eye sees one crisp image, and distortion until stars stay sharp toward the edges.</p>
          <button class="vr-reset" type="button" @click="store.resetVrSettings()">
            <RotateCcw :size="12" :stroke-width="1.9" />
            Reset
          </button>
        </div>
      </aside>
    </Transition>

    <div v-if="portrait" class="vr-rotate" role="status">
      <Smartphone :size="16" :stroke-width="1.8" />
      <span>Rotate your phone to landscape for Cardboard VR</span>
    </div>

    <footer class="vr-hint">
      <span class="vr-hint__item"><i class="vr-hint__dot"></i> Look at a label or card × for ~1 s</span>
      <span class="vr-hint__sep"></span>
      <span class="vr-hint__item">Tap screen / viewer button = select / close card</span>
      <span class="vr-hint__sep"></span>
      <span class="vr-hint__item">Back or Esc = close card / exit VR</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Camera, Glasses, LogOut, RotateCcw, SlidersHorizontal, Smartphone, X } from 'lucide-vue-next';
import { useSky } from '../store/sky';
import type { VrSettings } from '../types';

const store = useSky();
const { state } = store;

const arTitle = computed(() => {
  if (state.arActive) return 'AR camera passthrough is on in VR — tap to exit AR';
  if (state.arStatus === 'requesting') return 'Requesting camera access…';
  if (state.arStatus === 'denied') return 'Camera permission was denied — tap to try again';
  if (state.arStatus === 'insecure') return 'AR camera needs HTTPS — open the app over HTTPS';
  if (state.arStatus === 'unsupported') return 'No usable camera found — tap to retry';
  if (state.arStatus === 'error') return 'Camera unavailable — tap to retry';
  return 'Pass the live rear-camera feed through behind the sky in both eyes';
});

const settingsOpen = ref(false);
const idle = ref(false);
const portrait = ref(false);
let idleTimer: number | null = null;

function updateOrientation() {
  portrait.value = window.innerHeight > window.innerWidth * 1.08;
}

function wake() {
  idle.value = false;
  if (idleTimer) window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (!settingsOpen.value) idle.value = true;
  }, 6500);
}

function onSetting(key: keyof VrSettings, e: Event) {
  const el = e.target as HTMLInputElement;
  store.updateVrSetting(key, Number(el.value));
  wake();
}

onMounted(() => {
  wake();
  updateOrientation();
  window.addEventListener('pointerdown', wake, { passive: true });
  window.addEventListener('resize', updateOrientation);
  window.addEventListener('orientationchange', updateOrientation);
});
onBeforeUnmount(() => {
  if (idleTimer) window.clearTimeout(idleTimer);
  window.removeEventListener('pointerdown', wake);
  window.removeEventListener('resize', updateOrientation);
  window.removeEventListener('orientationchange', updateOrientation);
});
</script>

<style scoped>
.vr-overlay {
  position: fixed;
  inset: 0;
  z-index: 95;
  pointer-events: none;
  color: var(--paper);
  transition: opacity 0.5s ease;
}
.vr-overlay.is-idle .vr-bar,
.vr-overlay.is-idle .vr-hint {
  opacity: 0;
  pointer-events: none;
}
.vr-bar {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 14px;
  max-width: calc(100vw - 24px);
  padding: 7px 8px 7px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: rgba(7, 11, 21, 0.72);
  backdrop-filter: blur(20px) saturate(1.25);
  -webkit-backdrop-filter: blur(20px) saturate(1.25);
  box-shadow: 0 16px 44px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  pointer-events: auto;
  transition: opacity 0.4s ease;
  white-space: nowrap;
}
.vr-bar__brand {
  display: flex;
  align-items: center;
  gap: 9px;
}
.vr-bar__mark {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: linear-gradient(180deg, #ffd99f, #f4bc6a);
  color: #1b1206;
  box-shadow: 0 4px 16px rgba(246, 193, 119, 0.35);
}
.vr-bar__name {
  display: flex;
  flex-direction: column;
  line-height: 1.12;
}
.vr-bar__name strong {
  font-size: 11.5px;
  font-weight: 720;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: #f4f0e6;
}
.vr-bar__name em {
  font-family: var(--font-serif);
  font-size: 16px;
  font-weight: 400;
  letter-spacing: 0.01em;
  color: var(--amber-bright);
  margin-left: 2px;
}
.vr-bar__name span {
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #73809a;
}
.vr-bar__status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.035);
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #95a2bb;
}
.vr-bar__dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--amber);
  box-shadow: 0 0 7px rgba(246, 193, 119, 0.7);
}
.vr-bar__status.is-live {
  color: #a7dcb5;
  border-color: rgba(147, 227, 166, 0.2);
  background: rgba(147, 227, 166, 0.07);
}
.vr-bar__status.is-live .vr-bar__dot {
  background: #93e3a6;
  box-shadow: 0 0 7px rgba(147, 227, 166, 0.75);
}
.vr-bar__actions {
  display: flex;
  align-items: center;
  gap: 5px;
}
.vr-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: #c4cee0;
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 620;
  letter-spacing: 0.01em;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}
.vr-btn:hover,
.vr-btn.is-on {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.12);
  color: #fff;
}
.vr-btn--ar {
  border-color: rgba(143, 210, 255, 0.22);
  background: rgba(143, 210, 255, 0.07);
  color: #bfe3ff;
}
.vr-btn--ar:hover,
.vr-btn--ar.is-on {
  background: linear-gradient(180deg, #c9e9ff, #8fcdf5);
  border-color: rgba(210, 238, 255, 0.9);
  color: #071522;
}
.vr-btn--ar.is-busy {
  opacity: 0.75;
  cursor: wait;
}
.vr-btn--exit {
  background: rgba(246, 193, 119, 0.12);
  border-color: rgba(246, 193, 119, 0.28);
  color: var(--amber-bright);
}
.vr-btn--exit:hover {
  background: rgba(246, 193, 119, 0.22);
  border-color: rgba(246, 193, 119, 0.5);
  color: #fff2dc;
}

.mini-spinner {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 1.5px solid rgba(143, 210, 255, 0.28);
  border-top-color: #bfe3ff;
  animation: spin 0.8s linear infinite;
}

.vr-settings {
  position: absolute;
  top: calc(64px + env(safe-area-inset-top, 0px));
  right: clamp(12px, 2.2vw, 28px);
  width: min(334px, calc(100vw - 24px));
  padding: 16px 16px 14px;
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: linear-gradient(168deg, rgba(14, 20, 37, 0.95), rgba(6, 9, 18, 0.96));
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  pointer-events: auto;
}
.vr-settings__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.vr-settings__head .eyebrow {
  margin: 0 0 5px;
  color: var(--amber);
}
.vr-settings__head h3 {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 25px;
  line-height: 1.02;
  color: #f4f0e6;
}
.vr-settings__close {
  flex: none;
  display: grid;
  place-items: center;
  width: 27px;
  height: 27px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
  color: #aab6cc;
  cursor: pointer;
}
.vr-range {
  display: block;
  margin-bottom: 11px;
}
.vr-range__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 5px;
  font-size: 11.5px;
  font-weight: 550;
  color: #c5cede;
}
.vr-range__top b {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  color: var(--amber);
}
.vr-range input[type='range'] {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 20px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}
.vr-range input[type='range']::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
}
.vr-range input[type='range']::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 15px;
  height: 15px;
  margin-top: -6px;
  border-radius: 50%;
  background: var(--amber-bright);
  border: 2px solid #17110a;
  box-shadow: 0 0 10px rgba(246, 193, 119, 0.45);
}
.vr-range input[type='range']::-moz-range-track {
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
}
.vr-range input[type='range']::-moz-range-thumb {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--amber-bright);
  border: 2px solid #17110a;
}
.vr-settings__foot {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-top: 4px;
  padding-top: 11px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}
.vr-settings__foot p {
  margin: 0;
  font-size: 10px;
  line-height: 1.5;
  color: #77849d;
}
.vr-reset {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: rgba(255, 255, 255, 0.035);
  color: #aeb9cd;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
.vr-reset:hover {
  background: rgba(255, 255, 255, 0.09);
  color: #fff;
}

.vr-hint {
  position: absolute;
  left: 50%;
  bottom: calc(14px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: calc(100vw - 20px);
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: rgba(7, 11, 21, 0.6);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.075em;
  text-transform: uppercase;
  color: #8c99b3;
  white-space: nowrap;
  transition: opacity 0.4s ease;
  overflow: hidden;
  text-overflow: ellipsis;
}
.vr-rotate {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100vw - 32px);
  padding: 12px 18px;
  border-radius: 999px;
  border: 1px solid rgba(246, 193, 119, 0.36);
  background: rgba(8, 12, 23, 0.9);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
  color: var(--amber-bright);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  text-align: center;
  pointer-events: none;
  z-index: 5;
}
.vr-hint__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.vr-hint__dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--amber);
  box-shadow: 0 0 6px rgba(246, 193, 119, 0.65);
}
.vr-hint__sep {
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #71809b;
  flex: none;
}

.vr-panel-enter-active,
.vr-panel-leave-active {
  transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.vr-panel-enter-from,
.vr-panel-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.985);
}

@media (max-height: 500px) {
  .vr-settings {
    top: calc(48px + env(safe-area-inset-top, 0px));
    right: 10px;
    width: min(310px, calc(100vw - 20px));
    max-height: calc(100dvh - 58px - env(safe-area-inset-top, 0px));
    overflow-y: auto;
    padding: 11px 14px 10px;
    border-radius: 16px;
  }
  .vr-settings__head {
    margin-bottom: 6px;
  }
  .vr-settings__head .eyebrow {
    margin-bottom: 2px;
    font-size: 8px;
  }
  .vr-settings__head h3 {
    font-size: 20px;
  }
  .vr-range {
    margin-bottom: 4px;
  }
  .vr-range__top {
    margin-bottom: 1px;
    font-size: 10.5px;
  }
  .vr-settings__foot {
    padding-top: 7px;
    margin-top: 0;
    justify-content: flex-end;
  }
  .vr-settings__foot p {
    display: none;
  }
}
@media (max-width: 760px) {
  .vr-bar {
    gap: 6px;
    padding: 5px 6px 5px 7px;
  }
  .vr-bar__status {
    display: none;
  }
  .vr-bar__name span {
    display: none;
  }
  .vr-btn {
    padding: 0 10px;
    height: 30px;
    font-size: 10.5px;
  }
  .vr-btn span {
    display: none;
  }
  .vr-btn--exit span {
    display: inline;
  }
  .vr-hint {
    font-size: 7.5px;
    gap: 7px;
    padding: 6px 10px;
  }
  .vr-hint__sep,
  .vr-hint__item:nth-of-type(n + 3) {
    display: none;
  }
  .vr-settings {
    top: calc(56px + env(safe-area-inset-top, 0px));
  }
}
@media (max-width: 430px) {
  .vr-hint {
    display: none;
  }
}
</style>
