<template>
  <div class="modal-backdrop" @mousedown.self="store.closeAbout()">
    <section class="about-modal" role="dialog" aria-modal="true" aria-label="About Open Sky and data sources" @mousedown.stop>
      <header class="about__head">
        <div>
          <p class="eyebrow">Field guide &amp; data sources</p>
          <h2>The sky, and how we draw it.</h2>
        </div>
        <button class="close-btn" type="button" aria-label="Close guide" @click="store.closeAbout()">
          <X :size="16" :stroke-width="1.8" />
        </button>
      </header>

      <div class="about__body">
        <section class="about__section">
          <h3 class="about__h3"><span class="about__h3-num">01</span> Exploring the sky</h3>
          <div class="guide-grid">
            <div class="guide">
              <span class="guide__icon"><Hand :size="16" :stroke-width="1.7" /></span>
              <div><strong>Drag or swipe</strong><p>Look around in any direction. The view carries a little momentum on release.</p></div>
            </div>
            <div class="guide">
              <span class="guide__icon"><ZoomIn :size="16" :stroke-width="1.7" /></span>
              <div><strong>Pinch or scroll</strong><p>Zoom from a 96° wide field down to a telescopic 1.5° for the Moon and planets.</p></div>
            </div>
            <div class="guide">
              <span class="guide__icon"><MousePointer2 :size="16" :stroke-width="1.7" /></span>
              <div><strong>Tap &amp; double-tap</strong><p>Tap any object or label for live details; double-tap (or double-click) to fly straight to it.</p></div>
            </div>
            <div class="guide">
              <span class="guide__icon"><Compass :size="16" :stroke-width="1.7" /></span>
              <div><strong>Motion tracking</strong><p>On a phone, Motion uses the gyroscope and compass so the sky matches where you physically point.</p></div>
            </div>
            <div class="guide">
              <span class="guide__icon"><Search :size="16" :stroke-width="1.7" /></span>
              <div><strong>Search</strong><p>Press <kbd>/</kbd> or click the search button to find planets, stars, galaxies, moons or satellites.</p></div>
            </div>
            <div class="guide">
              <span class="guide__icon"><Keyboard :size="16" :stroke-width="1.7" /></span>
              <div><strong>Keyboard</strong><p><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> pan, <kbd>+</kbd><kbd>−</kbd> zoom, <kbd>0</kbd> resets the field of view.</p></div>
            </div>
            <div class="guide guide--wide">
              <span class="guide__icon"><Glasses :size="16" :stroke-width="1.7" /></span>
              <div>
                <strong>Cardboard VR</strong>
                <p>
                  Tap <b>VR</b> in the dock for side-by-side stereo with Cardboard lens pre-distortion.
                  Tap <b>AR</b> in the VR bar to pass the rear camera feed through behind the sky in both eyes.
                  Look at a label for about a second (or tap the screen / viewer button) to select it and
                  show its orbit path and info card fixed to the object; stare at the card ×, tap the card,
                  or press <kbd>Back</kbd>/<kbd>Esc</kbd> to close it, then <kbd>Back</kbd>/<kbd>Esc</kbd> again to
                  exit VR. Gyro + compass drives the view when available; otherwise drag or arrow keys pan.
                  Calibrate IPD, lens FOV, distortion and screen width in the overlay. The Android APK adds
                  native rotation-vector sensors and an immersive landscape activity.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section class="about__section">
          <h3 class="about__h3"><span class="about__h3-num">02</span> Real data, live</h3>
          <div class="sources">
            <div class="source">
              <div class="source__top">
                <strong><Star :size="13" :stroke-width="1.8" /> NASA Deep Star Maps 2020</strong>
                <span class="chip chip--ok">360° background</span>
              </div>
              <p>
                A real all-sky equirectangular map plotted from 1.7 billion Gaia DR2 stars plus Hipparcos-2,
                Tycho-2 and bright-star catalogues, rendered at up to 8192 × 4096 and centred on 0h right ascension. The sky sphere is rotated
                every frame for your latitude, longitude and sidereal time.
                <a href="https://svs.gsfc.nasa.gov/4851" target="_blank" rel="noopener">NASA SVS <ExternalLink :size="10" /></a>
              </p>
            </div>
            <div class="source">
              <div class="source__top">
                <strong><Orbit :size="13" :stroke-width="1.8" /> Sun, Moon &amp; planets</strong>
                <span class="chip chip--ok">Live · on device</span>
              </div>
              <p>
                Topocentric positions, magnitudes, phases and angular sizes for the Sun, Moon, Mercury
                through Neptune and Pluto are computed on your device with Astronomical Engine
                (VSOP87 and ELP-2000 series), including light-time, aberration and horizon refraction.
                Planet discs use NASA-derived textures from Solar System Scope (CC BY 4.0); Pluto uses
                NASA/JHUAPL/SwRI’s New Horizons global color mosaic (public domain).
                <a href="https://github.com/cosinekitty/astronomy" target="_blank" rel="noopener">Astronomical Engine <ExternalLink :size="10" /></a>
              </p>
            </div>
            <div class="source">
              <div class="source__top">
                <strong><Database :size="13" :stroke-width="1.8" /> Asteroids &amp; planetary moons</strong>
                <span class="chip" :class="horizonsChip.tone">{{ horizonsChip.text }}</span>
              </div>
              <p>
                Ceres, Vesta, Pallas, Juno, Psyche and Eros — plus Titan, Enceladus, Triton and Charon —
                are requested live from NASA JPL’s Horizons system for your observer site. Results are
                cached for three hours. If Horizons cannot be reached, asteroids fall back to Keplerian
                orbits and are clearly marked as approximate. Jupiter’s four Galilean moons are computed
                locally from Astronomical Engine.
                <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">JPL Horizons <ExternalLink :size="10" /></a>
              </p>
            </div>
            <div class="source">
              <div class="source__top">
                <strong><Satellite :size="13" :stroke-width="1.8" /> Orbiting satellites</strong>
                <span class="chip" :class="satChip.tone">{{ satChip.text }}</span>
              </div>
              <p>
                Two-line elements for space stations, the brightest satellites, science and weather
                spacecraft come from CelesTrak’s GP data. Each object is propagated with SGP4 for your
                exact coordinates every 125 ms. When offline, a bundled TLE snapshot is used and labelled
                accordingly.
                <a href="https://celestrak.org/" target="_blank" rel="noopener">CelesTrak <ExternalLink :size="10" /></a>
              </p>
            </div>
            <div class="source">
              <div class="source__top">
                <strong><Sparkles :size="13" :stroke-width="1.8" /> Stars, constellations &amp; deep sky</strong>
                <span class="chip chip--ok">Catalogues</span>
              </div>
              <p>
                337 named stars and 5,000+ stars to magnitude 6 from the HYG v4.1 database (Hipparcos),
                constellation figures from d3-celestial, and 112 Messier and Local Group deep-sky objects
                with curated notes.
                <a href="https://github.com/astronexus/HYG-Database" target="_blank" rel="noopener">HYG <ExternalLink :size="10" /></a>
                <a href="https://github.com/ofrohn/d3-celestial" target="_blank" rel="noopener">d3-celestial <ExternalLink :size="10" /></a>
              </p>
            </div>
          </div>
        </section>

        <section class="about__section">
          <h3 class="about__h3"><span class="about__h3-num">03</span> Honest visual notes</h3>
          <div class="notes-grid">
            <div class="note-card">
              <strong>Scale</strong>
              <p>
                Positions and phases are real. Solar System discs are visually enlarged up to about 3×
                as you zoom, so Mercury and Neptune remain legible at wide fields; the readout always
                lists the true apparent diameter. The sky is a complete sphere with no opaque ground
                dome or terrain: objects below the horizon can still be seen, labelled, selected and
                followed, and the details panel notes when they are below the horizon.
              </p>
            </div>
            <div class="note-card">
              <strong>Stars in daylight</strong>
              <p>
                Open Sky is an atlas, not a camera: the 360° star sphere is always drawn, even when the
                Sun is above the horizon. Deep-sky markers show catalogue positions, while galaxies such
                as Andromeda and the Magellanic Clouds also appear as fuzzy patches in the NASA map.
              </p>
            </div>
            <div class="note-card">
              <strong>Privacy</strong>
              <p>
                No accounts, no analytics, no advertising. GPS stays on your device. Coordinates are
                sent only as an observer position to JPL Horizons (for ephemerides) and read from
                CelesTrak; city searches go to Open-Meteo, reverse geocoding to BigDataCloud, and the
                optional network estimate to ipwho.is / GeoJS / ipapi.co.
              </p>
            </div>
          </div>
        </section>

        <section class="about__section">
          <h3 class="about__h3"><span class="about__h3-num">04</span> Take Open Sky with you</h3>
          <div class="android-card">
            <span class="android-card__icon"><Smartphone :size="18" :stroke-width="1.7" /></span>
            <div class="android-card__copy">
              <strong>Open Sky VR for Android</strong>
              <p>
                The same live sky in a native shell with rotation-vector sensors, offline assets,
                Cardboard stereo VR and AR camera passthrough. Signed release APK,
                v{{ ANDROID_APP_VERSION }} ({{ ANDROID_APK_SIZE }}). Android 8.0 or newer.
                <a :href="ANDROID_RELEASES_URL" target="_blank" rel="noopener">Release notes &amp; versions</a>
              </p>
            </div>
            <a class="btn btn--primary android-card__btn" :href="ANDROID_APK_URL" target="_blank" rel="noopener">
              <Download :size="14" :stroke-width="1.9" />
              <span>Download APK</span>
            </a>
          </div>
        </section>

        <section class="about__status">
          <div class="about__status-head">
            <span class="eyebrow">This session</span>
            <span class="about__status-time">{{ clockLine }}</span>
          </div>
          <dl class="status-grid">
            <div><dt>Observer</dt><dd>{{ state.location.name }}<small>{{ coordLine }}</small></dd></div>
            <div><dt>Location source</dt><dd>{{ locationLine }}</dd></div>
            <div><dt>Look mode</dt><dd>{{ motionLine }}</dd></div>
            <div><dt>Time zone</dt><dd>{{ state.location.timezone }}<small>{{ clockLine }}</small></dd></div>
          </dl>
        </section>
      </div>

      <footer class="about__foot">
        <span>Open Sky · v{{ APP_VERSION }} · made for curious humans under clear skies</span>
        <button class="btn btn--primary about__done" type="button" @click="store.closeAbout()">Back to the sky</button>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  Compass,
  Database,
  Download,
  ExternalLink,
  Glasses,
  Hand,
  Keyboard,
  MousePointer2,
  Orbit,
  Satellite,
  Search,
  Smartphone,
  Sparkles,
  Star,
  X,
  ZoomIn,
} from 'lucide-vue-next';
import { useSky } from '../store/sky';
import { formatClock, formatCoordPair, formatTimeZoneAbbr } from '../lib/format';
import {
  ANDROID_APK_SIZE,
  ANDROID_APK_URL,
  ANDROID_APP_VERSION,
  ANDROID_RELEASES_URL,
  APP_VERSION,
} from '../lib/appLinks';

const store = useSky();
const { state } = store;

const coordLine = computed(() => formatCoordPair(state.location.lat, state.location.lon));
const clockLine = computed(
  () => `${formatClock(state.now, state.location.timezone, true)} ${formatTimeZoneAbbr(state.now, state.location.timezone)}`,
);

const locationLine = computed(() => {
  switch (state.location.source) {
    case 'gps':
      return 'GPS fix';
    case 'approx':
      return 'Network estimate';
    case 'manual':
      return 'Chosen place';
    default:
      return 'Default location';
  }
});

const motionLine = computed(() => {
  if (state.mode === 'motion') return 'Gyroscope + compass tracking';
  switch (state.motionStatus) {
    case 'denied':
      return 'Swipe mode · motion denied';
    case 'no-events':
      return 'Swipe mode · no gyroscope data';
    case 'unsupported':
      return 'Swipe mode · no motion sensors';
    case 'insecure':
      return 'Swipe mode · needs HTTPS';
    default:
      return 'Swipe / drag mode';
  }
});

const horizonsChip = computed(() => {
  const d = state.dataStatus;
  switch (d.horizons) {
    case 'live':
      return { text: `Live · ${d.horizonsCount}/${d.horizonsTotal}`, tone: 'chip--ok' };
    case 'cached':
      return { text: `Cached · ${d.horizonsCount}/${d.horizonsTotal}`, tone: 'chip--ice' };
    case 'loading':
      return { text: 'Syncing…', tone: 'chip--warn' };
    case 'partial':
      return { text: `Partial · ${d.horizonsCount}/${d.horizonsTotal}`, tone: 'chip--warn' };
    case 'fallback':
      return { text: 'Kepler fallback', tone: 'chip--warn' };
    default:
      return { text: 'Idle', tone: '' };
  }
});

const satChip = computed(() => {
  const d = state.dataStatus;
  switch (d.satellites) {
    case 'live':
      return { text: `Live · ${d.satCount}`, tone: 'chip--ok' };
    case 'cached':
      return { text: `Cached · ${d.satCount}`, tone: 'chip--ice' };
    case 'loading':
      return { text: 'Syncing…', tone: 'chip--warn' };
    case 'stale':
      return { text: 'Saved cache', tone: 'chip--warn' };
    case 'snapshot':
      return { text: 'Offline snapshot', tone: 'chip--warn' };
    case 'empty':
      return { text: 'Unavailable', tone: 'chip--warn' };
    default:
      return { text: 'Idle', tone: '' };
  }
});
</script>

<style scoped>
.about-modal {
  width: min(740px, calc(100vw - 24px));
  max-height: min(90dvh, 900px);
  display: flex;
  flex-direction: column;
  border-radius: 26px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: linear-gradient(168deg, rgba(14, 20, 37, 0.975), rgba(6, 9, 18, 0.985));
  box-shadow: 0 44px 120px rgba(0, 0, 0, 0.74), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  overflow: hidden;
  animation: modal-in 0.26s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.about__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 26px 28px 18px;
  flex: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}
.about__head .eyebrow {
  margin: 0 0 8px;
  color: var(--amber);
}
.about__head h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: clamp(32px, 4.4vw, 44px);
  line-height: 0.98;
  letter-spacing: -0.012em;
  color: #f6f2e8;
}
.close-btn {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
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
.about__body {
  overflow-y: auto;
  padding: 22px 28px 10px;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
  overscroll-behavior: contain;
}
.about__body::-webkit-scrollbar {
  width: 6px;
}
.about__body::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
  border-radius: 10px;
}
.about__section {
  margin-bottom: 24px;
}
.about__h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 13px;
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #dfe5f0;
}
.about__h3-num {
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.05em;
  color: var(--amber);
}

.guide-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 18px;
}
.guide {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 4px 0;
}
.guide--wide {
  grid-column: 1 / -1;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}
.guide--wide b {
  color: var(--amber-bright);
  font-weight: 620;
}
.guide--wide kbd {
  margin: 0 2px;
}
.guide__icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: rgba(255, 255, 255, 0.035);
  color: var(--amber);
}
.guide strong {
  display: block;
  margin-bottom: 3px;
  font-size: 12px;
  font-weight: 640;
  color: #ebe8df;
}
.guide p {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.58;
  color: #8794ad;
}
.guide kbd {
  display: inline-block;
  min-width: 17px;
  padding: 1px 5px;
  margin: 0 1px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.04);
  font-family: var(--font-mono);
  font-size: 9px;
  text-align: center;
  color: #b8c3d8;
}

.sources {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.source {
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.075);
  background: rgba(255, 255, 255, 0.028);
}
.source__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-bottom: 6px;
}
.source__top strong {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.01em;
  color: #edeae1;
}
.source__top strong svg {
  color: var(--amber);
}
.source p {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.62;
  color: #8b98b1;
}
.source a {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 5px;
  color: #b9c8e8;
  text-decoration: none;
  border-bottom: 1px solid rgba(185, 200, 232, 0.28);
  white-space: nowrap;
  transition: color 0.16s ease, border-color 0.16s ease;
}
.source a:hover {
  color: var(--amber-bright);
  border-color: var(--amber-bright);
}
.chip {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  white-space: nowrap;
  background: rgba(255, 255, 255, 0.07);
  color: #a6b2c9;
}
.chip--ok {
  background: rgba(147, 227, 166, 0.11);
  color: #a3e5b3;
}
.chip--ice {
  background: rgba(169, 199, 255, 0.12);
  color: var(--ice);
}
.chip--warn {
  background: rgba(246, 193, 119, 0.12);
  color: var(--amber);
}

.notes-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.note-card {
  padding: 13px 14px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.075);
  background: rgba(255, 255, 255, 0.026);
}
.note-card strong {
  display: block;
  margin-bottom: 6px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: var(--amber);
}
.note-card p {
  margin: 0;
  font-size: 11px;
  line-height: 1.6;
  color: #8996af;
}

.android-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid rgba(246, 193, 119, 0.22);
  background: linear-gradient(135deg, rgba(246, 193, 119, 0.09), rgba(255, 255, 255, 0.025));
}
.android-card__icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  border: 1px solid rgba(246, 193, 119, 0.24);
  background: rgba(246, 193, 119, 0.09);
  color: var(--amber);
}
.android-card__copy {
  flex: 1;
  min-width: 0;
}
.android-card__copy strong {
  display: block;
  font-size: 12.5px;
  font-weight: 650;
  color: #edeae1;
}
.android-card__copy p {
  margin: 3px 0 0;
  font-size: 11.5px;
  line-height: 1.55;
  color: #8b98b1;
}
.android-card__copy a {
  color: #e8c995;
  text-decoration: none;
  border-bottom: 1px solid rgba(232, 201, 149, 0.38);
  white-space: nowrap;
  transition: color 0.16s ease, border-color 0.16s ease;
}
.android-card__copy a:hover {
  color: var(--amber-bright);
  border-color: var(--amber-bright);
}
.android-card__btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 15px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 650;
  text-decoration: none;
  white-space: nowrap;
}

.about__status {
  margin-bottom: 12px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.025);
}
.about__status-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.about__status-head .eyebrow {
  color: #8d9ab4;
}
.about__status-time {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.06em;
  color: #7c89a3;
  text-transform: uppercase;
}
.status-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}
.status-grid dt {
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #6e7b95;
  margin-bottom: 4px;
}
.status-grid dd {
  margin: 0;
  font-size: 11.5px;
  font-weight: 570;
  color: #dde4f0;
  line-height: 1.4;
}
.status-grid dd small {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 8px;
  font-weight: 400;
  color: #75829c;
  letter-spacing: 0.02em;
}

.about__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  flex: none;
  padding: 14px 28px calc(16px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(5, 8, 16, 0.5);
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #68758e;
}
.about__done {
  height: 38px;
  padding: 0 20px;
  border-radius: 999px;
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}
@media (max-width: 740px) {
  .about__head {
    padding: 20px 18px 14px;
  }
  .about__body {
    padding: 18px 18px 8px;
  }
  .guide-grid {
    grid-template-columns: 1fr;
  }
  .notes-grid {
    grid-template-columns: 1fr;
  }
  .status-grid {
    grid-template-columns: 1fr 1fr;
  }
  .android-card {
    flex-wrap: wrap;
  }
  .android-card__btn {
    width: 100%;
    justify-content: center;
  }
  .about__foot {
    padding: 12px 18px calc(14px + env(safe-area-inset-bottom, 0px));
  }
  .about__foot > span {
    display: none;
  }
  .about__done {
    width: 100%;
  }
}
</style>
