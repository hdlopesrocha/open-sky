<template>
  <div class="app-shell">
    <SkyCanvas />

    <Transition name="intro-fade">
      <Onboarding v-if="state.phase !== 'sky'" />
    </Transition>

    <template v-if="state.phase === 'sky' && !state.vrActive">
      <TopBar />
      <CompassRibbon />

      <div class="hud-corner hud-corner--left" aria-hidden="true">
        <div class="hud-metric">
          <span>AZ</span>
          <b>{{ formatAz(state.hudAz) }}</b>
        </div>
        <div class="hud-metric">
          <span>ALT</span>
          <b>{{ formatAlt(state.hudAlt) }}</b>
        </div>
        <div class="hud-metric">
          <span>FOV</span>
          <b>{{ Math.round(state.fov) }}°</b>
        </div>
      </div>

      <div class="hud-corner hud-corner--right" aria-hidden="true">
        <div class="hud-status">
          <i class="s-dot" :class="horizonsDot"></i>
          <span>JPL Horizons</span>
          <b>{{ horizonsShort }}</b>
        </div>
        <span class="hud-sep"></span>
        <div class="hud-status">
          <i class="s-dot" :class="satDot"></i>
          <span>CelesTrak</span>
          <b>{{ satShort }}</b>
        </div>
      </div>

      <div v-if="state.layersOpen" class="panel-scrim" aria-hidden="true" @click="state.layersOpen = false"></div>
      <LayersPanel v-if="state.layersOpen" />

      <ObjectPanel v-if="!state.layersOpen" />
      <BottomDock />

      <SearchPalette v-if="state.searchOpen" />
      <LocationModal v-if="state.locationOpen" />
      <AboutModal v-if="state.aboutOpen" />
    </template>

    <VrOverlay v-if="state.phase === 'sky' && state.vrActive" />

    <ToastStack />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import SkyCanvas from './components/SkyCanvas.vue';
import Onboarding from './components/Onboarding.vue';
import TopBar from './components/TopBar.vue';
import CompassRibbon from './components/CompassRibbon.vue';
import BottomDock from './components/BottomDock.vue';
import LayersPanel from './components/LayersPanel.vue';
import ObjectPanel from './components/ObjectPanel.vue';
import SearchPalette from './components/SearchPalette.vue';
import LocationModal from './components/LocationModal.vue';
import AboutModal from './components/AboutModal.vue';
import ToastStack from './components/ToastStack.vue';
import VrOverlay from './components/VrOverlay.vue';
import { useSky } from './store/sky';
import { formatAlt, formatAz } from './lib/format';
import { hasNativeBridge, setupNativeBridge } from './lib/nativeBridge';

const store = useSky();
const { state } = store;

store.initStore();
setupNativeBridge({
  onEnterVR: () => {
    if (state.phase === 'sky') store.enterVR();
  },
  onExitVR: () => store.exitVR(),
  onTrigger: () => store.triggerVR(),
  onBack: () => {
    if (state.vrActive) {
      if (state.selectedId) {
        store.closePanel();
        return true;
      }
      store.exitVR();
      return true;
    }
    if (state.phase !== 'sky') return false;
    if (state.searchOpen) {
      store.closeSearch();
      return true;
    }
    if (state.locationOpen) {
      store.closeLocation();
      return true;
    }
    if (state.aboutOpen) {
      store.closeAbout();
      return true;
    }
    if (state.layersOpen) {
      store.toggleLayersPanel();
      return true;
    }
    if (state.selectedId) {
      store.closePanel();
      return true;
    }
    return false;
  },
});
state.isNativeApp = hasNativeBridge();

if (import.meta.env.DEV) {
  (window as unknown as { __skyStore?: unknown }).__skyStore = store;
}

const horizonsShort = computed(() => {
  switch (state.dataStatus.horizons) {
    case 'live':
      return 'Live';
    case 'cached':
      return 'Cached';
    case 'loading':
      return 'Syncing';
    case 'partial':
      return 'Partial';
    case 'fallback':
      return 'Fallback';
    default:
      return 'Idle';
  }
});
const horizonsDot = computed(() => {
  switch (state.dataStatus.horizons) {
    case 'live':
    case 'cached':
      return 's-dot--ok';
    case 'loading':
      return 's-dot--load';
    case 'partial':
    case 'fallback':
      return 's-dot--warn';
    default:
      return 's-dot--mute';
  }
});
const satShort = computed(() => {
  switch (state.dataStatus.satellites) {
    case 'live':
      return `${state.dataStatus.satCount} tracked`;
    case 'cached':
      return `${state.dataStatus.satCount} cached`;
    case 'loading':
      return 'Syncing';
    case 'stale':
    case 'snapshot':
      return `${state.dataStatus.satCount} offline`;
    case 'empty':
      return 'Offline';
    default:
      return 'Idle';
  }
});
const satDot = computed(() => {
  switch (state.dataStatus.satellites) {
    case 'live':
    case 'cached':
      return 's-dot--ok';
    case 'loading':
      return 's-dot--load';
    case 'stale':
    case 'snapshot':
    case 'empty':
      return 's-dot--warn';
    default:
      return 's-dot--mute';
  }
});

function onGlobalKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  const typing =
    !!el &&
    (el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable);

  if (e.key === 'Escape' && state.vrActive) {
    e.preventDefault();
    if (state.selectedId) store.closePanel();
    else store.exitVR();
    return;
  }
  const isSearchShortcut =
    !state.vrActive &&
    ((e.key === '/' && !typing) ||
      ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'));
  if (
    isSearchShortcut &&
    state.phase === 'sky' &&
    (state.searchOpen || (!state.locationOpen && !state.aboutOpen))
  ) {
    e.preventDefault();
    if (state.searchOpen) store.closeSearch();
    else store.openSearch();
    return;
  }
  if (e.key === 'Escape') {
    if (state.searchOpen) store.closeSearch();
    else if (state.locationOpen) store.closeLocation();
    else if (state.aboutOpen) store.closeAbout();
    else if (state.layersOpen) store.toggleLayersPanel();
    else if (state.selectedId) store.closePanel();
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKey);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKey);
});
</script>

<style scoped>
.app-shell {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 100dvh;
  overflow: hidden;
  background: #02030a;
}
.intro-fade-leave-active {
  transition: opacity 0.55s ease, transform 0.55s ease;
  pointer-events: none;
}
.intro-fade-leave-to {
  opacity: 0;
}

.hud-corner {
  position: fixed;
  bottom: calc(28px + env(safe-area-inset-bottom, 0px));
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 12px;
  pointer-events: none;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #8d9ab4;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.9);
  animation: hud-in 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both 0.3s;
}
.hud-corner--left {
  left: clamp(16px, 2.4vw, 30px);
}
.hud-corner--right {
  right: clamp(16px, 2.4vw, 30px);
}
.hud-metric {
  display: flex;
  align-items: baseline;
  gap: 5px;
  white-space: nowrap;
}
.hud-metric span {
  color: #66738d;
  font-size: 7.5px;
}
.hud-metric b {
  font-weight: 500;
  color: #cfd7e7;
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
}
.hud-metric + .hud-metric {
  padding-left: 12px;
  border-left: 1px solid rgba(255, 255, 255, 0.11);
}
.hud-status {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.hud-status span {
  color: #74819b;
  font-size: 7.5px;
}
.hud-status b {
  font-weight: 500;
  color: #c5cfe2;
  letter-spacing: 0.06em;
}
.hud-sep {
  width: 1px;
  height: 10px;
  background: rgba(255, 255, 255, 0.11);
}
.s-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #68748d;
  flex: none;
}
.s-dot--ok {
  background: #93e3a6;
  box-shadow: 0 0 7px rgba(147, 227, 166, 0.65);
}
.s-dot--load {
  background: var(--amber);
  box-shadow: 0 0 7px rgba(246, 193, 119, 0.65);
  animation: blink-dot 1.1s ease-in-out infinite;
}
.s-dot--warn {
  background: #f4a261;
  box-shadow: 0 0 7px rgba(244, 162, 97, 0.5);
}
.s-dot--mute {
  background: #5c6880;
}

.panel-scrim {
  position: fixed;
  inset: 0;
  z-index: 55;
  background: rgba(2, 4, 9, 0.12);
}

@keyframes hud-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes blink-dot {
  0%,
  100% {
    opacity: 0.4;
  }
  50% {
    opacity: 1;
  }
}
@media (max-width: 1180px) {
  .hud-corner {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .hud-corner {
    animation: none;
  }
}
</style>
