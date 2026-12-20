<template>
  <aside class="layers-panel" role="dialog" aria-label="Layers and live data" @click.stop>
    <header class="layers-panel__head">
      <div>
        <p class="eyebrow">Sky controls</p>
        <h3>Layers &amp; live data</h3>
      </div>
      <button class="close-btn" type="button" aria-label="Close layers panel" @click="store.toggleLayersPanel()">
        <X :size="16" :stroke-width="1.8" />
      </button>
    </header>

    <div class="layer-list">
      <button
        v-for="l in layerDefs"
        :key="l.key"
        class="layer-row"
        :class="{ 'is-on': state.layers[l.key] }"
        type="button"
        role="switch"
        :aria-checked="state.layers[l.key]"
        @click="store.toggleLayer(l.key)"
      >
        <span class="layer-row__icon">
          <component :is="l.icon" :size="16" :stroke-width="1.65" />
        </span>
        <span class="layer-row__copy">
          <strong>{{ l.title }}</strong>
          <small>{{ l.desc }}</small>
        </span>
        <span class="switch" :class="{ 'is-on': state.layers[l.key] }" aria-hidden="true"><i></i></span>
      </button>
    </div>

    <div class="feeds">
      <div class="feeds__head">
        <span class="eyebrow">Live feeds</span>
        <button
          class="refresh-btn"
          type="button"
          :disabled="busy"
          aria-label="Refresh live feeds"
          title="Refresh JPL Horizons &amp; CelesTrak"
          @click="store.refreshData()"
        >
          <RotateCw :size="12" :stroke-width="1.9" :class="{ 'is-spinning': busy }" />
          <span>{{ busy ? 'Syncing' : 'Refresh' }}</span>
        </button>
      </div>

      <div class="feed-row">
        <span class="feed-dot feed-dot--ok"></span>
        <div class="feed-row__copy">
          <strong>Solar System</strong>
          <small>Sun, Moon, planets &amp; Pluto · VSOP87 / ELP-2000 live</small>
        </div>
      </div>
      <div class="feed-row">
        <span class="feed-dot" :class="horizonsDot"></span>
        <div class="feed-row__copy">
          <strong>JPL Horizons</strong>
          <small>{{ horizonsLabel }}</small>
        </div>
      </div>
      <div class="feed-row">
        <span class="feed-dot" :class="satDot"></span>
        <div class="feed-row__copy">
          <strong>CelesTrak · SGP4</strong>
          <small>{{ satLabel }}</small>
        </div>
      </div>
    </div>

    <footer class="layers-panel__foot">
      <Clock :size="11" :stroke-width="1.8" />
      <span>Positions refresh continuously for {{ state.location.name }}</span>
    </footer>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  Clock,
  Hexagon,
  Orbit,
  RefreshCw,
  RotateCw,
  Route,
  Satellite,
  Sparkles,
  Star,
  Waypoints,
  X,
} from 'lucide-vue-next';
import type { LayerKey } from '../types';
import { useSky } from '../store/sky';

const store = useSky();
const { state } = store;

const layerDefs: { key: LayerKey; title: string; desc: string; icon: unknown }[] = [
  { key: 'starLabels', title: 'Star names', desc: 'Labels for 337 named stars', icon: Star },
  { key: 'constellations', title: 'Constellations', desc: 'Figures and names of the 88 IAU constellations', icon: Waypoints },
  { key: 'deepSky', title: 'Deep-sky objects', desc: 'Messier galaxies, nebulae and clusters', icon: Sparkles },
  { key: 'satellites', title: 'Satellites', desc: 'ISS, Hubble and 250+ tracked objects in real time', icon: Satellite },
  { key: 'smallBodies', title: 'Asteroids', desc: 'Ceres, Vesta and near-Earth objects via JPL Horizons', icon: Orbit },
  { key: 'orbits', title: 'Solar System orbits', desc: 'Mercury to Neptune, Pluto and the Moon', icon: Orbit },
  { key: 'asteroidBelt', title: 'Asteroid belt', desc: 'Low-poly 3D rocks between Mars and Jupiter', icon: Hexagon },
  { key: 'ecliptic', title: 'Ecliptic', desc: "The Sun's annual path across the sky", icon: Route },
  { key: 'grid', title: 'Altitude grid', desc: 'Horizon coordinates every 15°', icon: Waypoints },
];

const busy = computed(
  () => state.dataStatus.horizons === 'loading' || state.dataStatus.satellites === 'loading',
);

const horizonsDot = computed(() => {
  switch (state.dataStatus.horizons) {
    case 'live':
    case 'cached':
      return 'feed-dot--ok';
    case 'loading':
      return 'feed-dot--load';
    case 'partial':
    case 'fallback':
      return 'feed-dot--warn';
    default:
      return 'feed-dot--mute';
  }
});

const horizonsLabel = computed(() => {
  const d = state.dataStatus;
  switch (d.horizons) {
    case 'loading':
      return d.horizonsCount > 0
        ? `Fetching live positions… ${d.horizonsCount}/${d.horizonsTotal}`
        : 'Contacting JPL Horizons for asteroids & moons…';
    case 'live':
      return `${d.horizonsCount} of ${d.horizonsTotal} live positions · 6 asteroids + 4 moons`;
    case 'cached':
      return `${d.horizonsCount} of ${d.horizonsTotal} positions · fresh cache (< 3 h)`;
    case 'partial':
      return `${d.horizonsCount}/${d.horizonsTotal} live · remaining use Keplerian fallback`;
    case 'fallback':
      return 'Unreachable — asteroids shown with Keplerian fallback';
    default:
      return 'Waiting for observer location';
  }
});

const satDot = computed(() => {
  switch (state.dataStatus.satellites) {
    case 'live':
    case 'cached':
      return 'feed-dot--ok';
    case 'loading':
      return 'feed-dot--load';
    case 'stale':
    case 'snapshot':
      return 'feed-dot--warn';
    case 'empty':
      return 'feed-dot--warn';
    default:
      return 'feed-dot--mute';
  }
});

const satLabel = computed(() => {
  const d = state.dataStatus;
  switch (d.satellites) {
    case 'loading':
      return 'Fetching latest two-line elements from CelesTrak…';
    case 'live':
      return `${d.satCount} objects · live TLEs from CelesTrak`;
    case 'cached':
      return `${d.satCount} objects · cached TLEs from CelesTrak`;
    case 'stale':
      return `${d.satCount} objects · saved TLE cache`;
    case 'snapshot':
      return `${d.satCount} objects · bundled offline snapshot`;
    case 'empty':
      return 'Live TLE feed unavailable';
    default:
      return 'Waiting for catalogue';
  }
});
</script>

<style scoped>
.layers-panel {
  position: fixed;
  top: calc(64px + env(safe-area-inset-top, 0px));
  right: clamp(12px, 2.2vw, 28px);
  z-index: 60;
  width: min(364px, calc(100vw - 24px));
  max-height: calc(100vh - 90px - env(safe-area-inset-top, 0px));
  overflow-y: auto;
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: linear-gradient(165deg, rgba(13, 19, 34, 0.93), rgba(6, 9, 18, 0.94));
  backdrop-filter: blur(26px) saturate(1.2);
  -webkit-backdrop-filter: blur(26px) saturate(1.2);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  padding: 18px 14px 12px;
  animation: pop-in 0.22s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
}
.layers-panel__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 0 6px 12px;
}
.layers-panel__head .eyebrow {
  margin: 0 0 5px;
  color: var(--amber);
}
.layers-panel__head h3 {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 28px;
  line-height: 1;
  letter-spacing: -0.01em;
  color: #f4f0e6;
}
.close-btn {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
  color: #aab6cc;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}
.close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.layer-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.layer-row {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  padding: 9px 8px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.16s ease;
}
.layer-row:hover {
  background: rgba(255, 255, 255, 0.045);
}
.layer-row__icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.035);
  color: #7f8ca6;
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}
.layer-row.is-on .layer-row__icon {
  color: var(--amber);
  border-color: rgba(246, 193, 119, 0.22);
  background: rgba(246, 193, 119, 0.08);
}
.layer-row__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
}
.layer-row__copy strong {
  font-size: 12.5px;
  font-weight: 620;
  letter-spacing: 0.005em;
  color: #d8dfec;
  transition: color 0.2s ease;
}
.layer-row.is-on .layer-row__copy strong {
  color: #f4f0e6;
}
.layer-row__copy small {
  font-size: 10.5px;
  line-height: 1.4;
  color: #76839d;
}
.switch {
  flex: none;
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.05);
  transition: background 0.22s ease, border-color 0.22s ease;
}
.switch i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #8d99b0;
  transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), background 0.22s ease;
}
.switch.is-on {
  background: rgba(246, 193, 119, 0.24);
  border-color: rgba(246, 193, 119, 0.48);
}
.switch.is-on i {
  transform: translateX(14px);
  background: var(--amber-bright);
  box-shadow: 0 0 10px rgba(246, 193, 119, 0.45);
}

.feeds {
  margin-top: 12px;
  padding: 12px 8px 4px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.feeds__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2px;
}
.feeds__head .eyebrow {
  color: #8c98b2;
}
.refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.035);
  color: #b7c2d8;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}
.refresh-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.09);
  color: #fff;
}
.refresh-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}
.refresh-btn .is-spinning {
  animation: spin 1s linear infinite;
}
.feed-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
}
.feed-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-top: 5px;
  border-radius: 50%;
  background: #6f7b93;
}
.feed-dot--ok {
  background: #93e3a6;
  box-shadow: 0 0 8px rgba(147, 227, 166, 0.65);
}
.feed-dot--load {
  background: var(--amber);
  box-shadow: 0 0 8px rgba(246, 193, 119, 0.65);
  animation: blink 1.1s ease-in-out infinite;
}
.feed-dot--warn {
  background: #f4a261;
  box-shadow: 0 0 8px rgba(244, 162, 97, 0.5);
}
.feed-dot--mute {
  background: #5d6980;
}
.feed-row__copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.feed-row__copy strong {
  font-size: 11.5px;
  font-weight: 620;
  color: #d7deeb;
  letter-spacing: 0.01em;
}
.feed-row__copy small {
  font-size: 10.5px;
  line-height: 1.45;
  color: #7986a0;
}

.layers-panel__foot {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  padding: 10px 8px 2px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #65718a;
}
.layers-panel__foot svg {
  color: var(--amber);
  flex: none;
}

@keyframes pop-in {
  from {
    opacity: 0;
    transform: translateY(-8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes blink {
  0%,
  100% {
    opacity: 0.45;
  }
  50% {
    opacity: 1;
  }
}
@media (max-width: 760px) {
  .layers-panel {
    top: calc(100px + env(safe-area-inset-top, 0px));
    right: 10px;
    width: min(350px, calc(100vw - 20px));
    max-height: calc(100dvh - 170px);
  }
}
</style>
