<template>
  <header class="topbar">
    <div class="topbar__left">
      <BrandMark />
      <span class="topbar__rule" aria-hidden="true"></span>
      <button
        class="loc-chip"
        type="button"
        :title="`Sky computed for ${state.location.name}. Click to change location.`"
        @click="store.openLocation()"
      >
        <MapPin :size="13" :stroke-width="1.9" class="loc-chip__pin" />
        <span class="loc-chip__name">{{ state.location.name }}</span>
        <span v-if="state.location.country" class="loc-chip__country">{{ state.location.country }}</span>
        <span class="loc-chip__badge" :class="`loc-chip__badge--${state.location.source}`">
          <i></i>{{ sourceLabel }}
        </span>
      </button>
    </div>

    <div class="topbar__right">
      <div class="time-chip" :title="`${localZone} · live`">
        <span class="time-chip__live"><i class="live-dot"></i>LIVE</span>
        <span class="time-chip__clock">{{ clock }}</span>
        <span class="time-chip__date">{{ dateShort }}</span>
      </div>
      <button class="icon-btn" type="button" aria-label="Search the sky" title="Search the sky ( / )" @click="store.openSearch()">
        <Search :size="17" :stroke-width="1.7" />
        <kbd>/</kbd>
      </button>
      <button
        class="icon-btn"
        :class="{ 'is-active': state.layersOpen }"
        type="button"
        aria-label="Layers and live data"
        title="Layers & live data"
        @click="store.toggleLayersPanel()"
      >
        <Layers :size="17" :stroke-width="1.7" />
      </button>
      <a
        class="icon-btn topbar__android"
        :href="ANDROID_APK_URL"
        target="_blank"
        rel="noopener"
        aria-label="Download Open Sky VR for Android"
        title="Download the Android app (APK)"
      >
        <Download :size="17" :stroke-width="1.7" />
      </a>
      <button class="icon-btn" type="button" aria-label="About Open Sky and data sources" title="About & data sources" @click="store.openAbout()">
        <Info :size="17" :stroke-width="1.7" />
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Download, Info, Layers, MapPin, Search } from 'lucide-vue-next';
import BrandMark from './BrandMark.vue';
import { useSky } from '../store/sky';
import { ANDROID_APK_URL } from '../lib/appLinks';
import { formatClock, formatDateShort, formatTimeZoneAbbr } from '../lib/format';

const store = useSky();
const { state } = store;

const clock = computed(() => formatClock(state.now, state.location.timezone, true));
const dateShort = computed(() => formatDateShort(state.now, state.location.timezone));
const localZone = computed(() => formatTimeZoneAbbr(state.now, state.location.timezone));

const sourceLabel = computed(() => {
  switch (state.location.source) {
    case 'gps':
      return 'GPS';
    case 'approx':
      return 'Approx';
    case 'manual':
      return 'Set';
    default:
      return 'Default';
  }
});
</script>

<style scoped>
.topbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: calc(14px + env(safe-area-inset-top, 0px)) clamp(14px, 2.2vw, 28px) 10px;
  pointer-events: none;
  animation: topbar-in 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.topbar::before {
  content: '';
  position: absolute;
  inset: 0 0 -28px 0;
  z-index: -1;
  background: linear-gradient(180deg, rgba(2, 4, 10, 0.74) 0%, rgba(2, 4, 10, 0.32) 58%, transparent 100%);
  pointer-events: none;
}
.topbar__left,
.topbar__right {
  display: flex;
  align-items: center;
  gap: 12px;
  pointer-events: auto;
  min-width: 0;
}
.topbar__rule {
  width: 1px;
  height: 22px;
  background: rgba(255, 255, 255, 0.13);
  flex: none;
}

.loc-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  height: 36px;
  padding: 0 8px 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(8, 12, 22, 0.52);
  backdrop-filter: blur(16px) saturate(1.25);
  -webkit-backdrop-filter: blur(16px) saturate(1.25);
  color: #e6e9f2;
  font-size: 12px;
  font-weight: 560;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;
  max-width: min(380px, 46vw);
}
.loc-chip:hover {
  border-color: rgba(255, 255, 255, 0.22);
  background: rgba(13, 19, 34, 0.72);
}
.loc-chip__pin {
  color: var(--amber);
  flex: none;
}
.loc-chip__name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: 0.005em;
}
.loc-chip__country {
  color: #8f9bb4;
  font-weight: 450;
  white-space: nowrap;
}
.loc-chip__badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: 2px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 8px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
  background: rgba(255, 255, 255, 0.06);
  color: #98a5bf;
}
.loc-chip__badge i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 8px currentColor;
}
.loc-chip__badge--gps {
  color: #9fe3ae;
  background: rgba(159, 227, 174, 0.09);
}
.loc-chip__badge--approx {
  color: var(--amber);
  background: rgba(246, 193, 119, 0.1);
}
.loc-chip__badge--manual {
  color: var(--ice);
  background: rgba(169, 199, 255, 0.1);
}

.time-chip {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.085);
  background: rgba(8, 12, 22, 0.48);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  font-family: var(--font-mono);
  white-space: nowrap;
}
.time-chip__live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.16em;
  color: #9fe3ae;
}
.time-chip__clock {
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: #edece6;
  font-variant-numeric: tabular-nums;
}
.time-chip__date {
  font-size: 9px;
  letter-spacing: 0.1em;
  color: #8491aa;
  padding-left: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.1);
}

.icon-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(8, 12, 22, 0.5);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: #d6dcea;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
}
.icon-btn:hover {
  background: rgba(20, 28, 48, 0.78);
  border-color: rgba(255, 255, 255, 0.22);
  color: #fff;
}
.icon-btn:active {
  transform: scale(0.95);
}
.icon-btn.is-active {
  border-color: rgba(246, 193, 119, 0.5);
  color: var(--amber-bright);
  background: rgba(246, 193, 119, 0.1);
}
.icon-btn kbd {
  display: none;
  font-family: var(--font-mono);
  font-size: 9px;
  color: #7e8aa3;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 4px;
  padding: 1px 4px;
  margin-left: 1px;
}
.icon-btn:first-of-type {
  width: auto;
  padding: 0 10px;
  border-radius: 999px;
  gap: 7px;
}
.icon-btn:first-of-type kbd {
  display: inline-block;
}

.topbar__android {
  display: none;
  text-decoration: none;
}
@media (min-width: 901px) {
  .topbar__android {
    display: inline-flex;
  }
}

@keyframes topbar-in {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 900px) {
  .time-chip__date,
  .loc-chip__country {
    display: none;
  }
  .loc-chip {
    max-width: 42vw;
  }
}
@media (max-width: 640px) {
  .topbar {
    gap: 8px;
    padding-left: 12px;
    padding-right: 12px;
  }
  .topbar__left {
    gap: 8px;
  }
  .topbar__rule {
    display: none;
  }
  .topbar :deep(.brand__text) {
    display: none;
  }
  .topbar :deep(.brand__mark) {
    width: 27px;
    height: 27px;
  }
  .topbar__right {
    gap: 6px;
  }
  .time-chip {
    height: 32px;
    padding: 0 10px;
    gap: 7px;
  }
  .time-chip__live {
    display: none;
  }
  .time-chip__clock {
    font-size: 11px;
  }
  .loc-chip {
    height: 32px;
    padding: 0 6px 0 9px;
    font-size: 11px;
    max-width: 46vw;
    gap: 5px;
  }
  .loc-chip__badge {
    height: 19px;
    padding: 0 6px;
    font-size: 7px;
  }
  .icon-btn {
    width: 32px;
    height: 32px;
  }
  .icon-btn:first-of-type {
    padding: 0 8px;
  }
  .icon-btn:first-of-type kbd {
    display: none;
  }
  .icon-btn:first-of-type {
    width: 32px;
    padding: 0;
  }
}
@media (max-width: 420px) {
  .loc-chip__name {
    max-width: 66px;
  }
  .loc-chip__badge {
    display: none;
  }
  .loc-chip {
    padding-right: 10px;
  }
  .topbar__left {
    gap: 6px;
  }
}
</style>
