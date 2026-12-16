<template>
  <section class="intro" aria-label="Welcome to Open Sky">
    <div class="intro__top">
      <BrandMark large />
      <div class="intro__tag">
        <span class="live-dot"></span>
        <span>Real-time planetarium</span>
        <span class="intro__tag-sep"></span>
        <span class="intro__tag-date">{{ dateLine }}</span>
      </div>
    </div>

    <div class="intro__body">
      <div class="intro__copy">
        <p class="intro__eyebrow">
          <span class="intro__eyebrow-line"></span>
          A window on the cosmos, right above you
        </p>
        <h1 class="intro__title">
          The universe,<br />
          <em>exactly</em> where<br class="intro__br-wide" />
          you point.
        </h1>
        <p class="intro__lede">
          Turn your phone into a live window on the night sky. A real 360° map of the galaxy,
          the planets and Moon in their true places, asteroids from JPL, and satellites
          crossing overhead — all positioned for where you stand, right now.
        </p>

        <div class="intro__perms">
          <div class="perm">
            <span class="perm__icon perm__icon--amber"><Compass :size="17" :stroke-width="1.6" /></span>
            <div>
              <strong>Motion &amp; orientation</strong>
              <p>Follows wherever you aim your phone. No gyroscope? Swipe to look around.</p>
            </div>
          </div>
          <div class="perm">
            <span class="perm__icon perm__icon--ice"><LocateFixed :size="17" :stroke-width="1.6" /></span>
            <div>
              <strong>Your location</strong>
              <p>Places the sky above you. Stays on your device; falls back to a network estimate.</p>
            </div>
          </div>
        </div>

        <div class="intro__actions">
          <button class="btn btn--primary btn--xl" :disabled="state.entering" @click="store.enterWithPermissions()">
            <span>Enable &amp; look up</span>
            <span class="btn__arrow"><ArrowRight :size="16" /></span>
          </button>
          <button class="btn btn--ghost btn--xl" :disabled="state.entering" @click="store.enterWithSwipe()">
            <Hand :size="16" :stroke-width="1.7" />
            <span>Explore with swipe</span>
          </button>
        </div>

        <p class="intro__vr">
          <Glasses :size="13" :stroke-width="1.8" />
          <span>Cardboard VR stereo is built in — in this browser and the Android app.</span>
        </p>

        <a class="intro__android" :href="ANDROID_APK_URL" target="_blank" rel="noopener">
          <Smartphone :size="14" :stroke-width="1.8" />
          <span>Download the Android app</span>
          <span class="intro__android-meta">APK · v{{ ANDROID_APP_VERSION }} · {{ ANDROID_APK_SIZE }}</span>
          <Download :size="13" :stroke-width="1.9" />
        </a>

        <p class="intro__fineprint">
          <LockKeyhole :size="12" :stroke-width="1.8" />
          <span>No account. No tracking. Location never leaves your browser.</span>
          <span v-if="!secure" class="intro__fineprint-warn">Motion needs HTTPS — swipe works everywhere.</span>
        </p>
      </div>

      <aside class="intro__now" aria-label="Objects currently above the horizon">
        <div class="now__head">
          <span class="eyebrow">Above you now</span>
          <span class="now__loc">
            <MapPin :size="11" :stroke-width="1.8" />
            <span v-if="state.locationResolved">{{ state.location.name }}</span>
            <span v-else class="now__locating">Locating…</span>
            <em v-if="state.locationResolved && state.location.source === 'approx'">approx.</em>
          </span>
        </div>
        <ul v-if="aboveNow.length" class="now__list">
          <li v-for="o in aboveNow" :key="o.id" class="now__item">
            <span class="now__glyph" :style="{ '--dot': o.color || '#f6c177' }">
              <span></span>
            </span>
            <span class="now__info">
              <strong>{{ o.name }}</strong>
              <small>{{ o.category }}</small>
            </span>
            <span class="now__alt">{{ formatAltShort(o.alt) }}</span>
          </li>
        </ul>
        <p v-else class="now__empty">Reading the sky above {{ state.location.name }}…</p>
        <div class="now__foot">
          <span>{{ formatClock(state.now, state.location.timezone) }} local</span>
          <span class="now__foot-sep"></span>
          <span>Horizon view</span>
        </div>
      </aside>
    </div>

    <footer class="intro__foot">
      <span>NASA Deep Star Maps 2020</span>
      <span class="dot-sep"></span>
      <span>Astronomical Engine ephemerides</span>
      <span class="dot-sep"></span>
      <span>JPL Horizons</span>
      <span class="dot-sep"></span>
      <span>CelesTrak TLEs</span>
    </footer>

    <Transition name="enter-fade">
      <div v-if="state.entering" class="intro__entering" role="status" aria-live="polite">
        <div class="entering__card">
          <div class="orbit-loader" aria-hidden="true">
            <span class="orbit-loader__ring orbit-loader__ring--a"></span>
            <span class="orbit-loader__ring orbit-loader__ring--b"></span>
            <span class="orbit-loader__core"></span>
          </div>
          <p class="eyebrow">Opening your sky</p>
          <p class="entering__step">{{ stepText }}</p>
          <p class="entering__hint">
            If your browser asks for permission to use your location or motion sensors, choose
            <strong>Allow</strong>.
          </p>
        </div>
      </div>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  ArrowRight,
  Compass,
  Download,
  Glasses,
  Hand,
  LocateFixed,
  LockKeyhole,
  MapPin,
  Smartphone,
} from 'lucide-vue-next';
import BrandMark from './BrandMark.vue';
import { useSky } from '../store/sky';
import { isSecureForSensors } from '../lib/geo';
import { ANDROID_APK_SIZE, ANDROID_APK_URL, ANDROID_APP_VERSION } from '../lib/appLinks';
import {
  formatAltShort,
  formatClock,
  formatLongDate,
} from '../lib/format';

const store = useSky();
const { state } = store;

const secure = isSecureForSensors();

const dateLine = computed(() => formatLongDate(state.now, state.location.timezone));

const stepText = computed(() => state.enterStep || 'Preparing your window on the universe…');

const aboveNow = computed(() => {
  const objs = store.objects.value;
  const solar = objs
    .filter((o) => o.group === 'solar' && o.visible && o.alt > 4)
    .sort((a, b) => b.priority - a.priority);
  const stars = objs
    .filter((o) => o.group === 'star' && o.visible)
    .sort((a, b) => b.priority - a.priority);
  return [...solar, ...stars].slice(0, 3);
});
</script>

<style scoped>
.intro {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  padding: clamp(18px, 3.4vh, 34px) clamp(20px, 4.6vw, 68px) clamp(14px, 2.6vh, 26px);
  color: var(--paper);
  overflow: hidden;
  background:
    linear-gradient(90deg, rgba(3, 5, 12, 0.95) 0%, rgba(3, 5, 12, 0.86) 28%, rgba(3, 5, 12, 0.46) 58%, rgba(3, 5, 12, 0.2) 82%, rgba(3, 5, 12, 0.42) 100%),
    linear-gradient(180deg, rgba(3, 5, 12, 0.72) 0%, rgba(3, 5, 12, 0.12) 22%, rgba(3, 5, 12, 0) 68%, rgba(3, 5, 12, 0.82) 100%);
}
.intro::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 70% 55% at 76% 40%, rgba(52, 80, 150, 0.13), transparent 62%);
  mix-blend-mode: screen;
}

.intro__top {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex: none;
}
.intro__tag {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  height: 34px;
  padding: 0 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 999px;
  background: rgba(7, 11, 22, 0.5);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #cdd5e6;
  white-space: nowrap;
}
.intro__tag-sep {
  width: 1px;
  height: 10px;
  background: rgba(255, 255, 255, 0.18);
}
.intro__tag-date {
  color: var(--faint);
}

.intro__body {
  position: relative;
  z-index: 2;
  flex: 1;
  display: flex;
  align-items: center;
  min-height: 0;
  padding: clamp(14px, 3vh, 34px) 0 clamp(12px, 2vh, 22px);
}
.intro__copy {
  width: min(670px, 58vw);
}
.intro__eyebrow {
  display: flex;
  align-items: center;
  gap: 11px;
  margin: 0 0 clamp(14px, 2.4vh, 24px);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--amber);
}
.intro__eyebrow-line {
  width: 28px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--amber));
  opacity: 0.8;
}
.intro__title {
  margin: 0 0 clamp(16px, 2.6vh, 26px);
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: clamp(46px, 6.25vw, 94px);
  line-height: 0.94;
  letter-spacing: -0.018em;
  color: #f6f2e8;
  text-wrap: balance;
  text-shadow: 0 2px 30px rgba(0, 0, 0, 0.45);
}
.intro__title em {
  font-style: italic;
  color: var(--amber-bright);
  padding-right: 0.04em;
}
.intro__br-wide {
  display: none;
}
.intro__lede {
  max-width: 545px;
  margin: 0 0 clamp(18px, 3vh, 30px);
  font-size: clamp(13.5px, 1.06vw, 15.5px);
  line-height: 1.68;
  color: #bfc8da;
  font-weight: 430;
}

.intro__perms {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(12px, 1.8vw, 24px);
  max-width: 590px;
  margin-bottom: clamp(20px, 3.4vh, 34px);
}
.perm {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}
.perm__icon {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: rgba(8, 12, 23, 0.55);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.perm__icon--amber {
  color: var(--amber);
  box-shadow: inset 0 0 0 1px rgba(246, 193, 119, 0.08), 0 0 22px rgba(246, 193, 119, 0.08);
}
.perm__icon--ice {
  color: var(--ice);
  box-shadow: inset 0 0 0 1px rgba(169, 199, 255, 0.08), 0 0 22px rgba(169, 199, 255, 0.07);
}
.perm strong {
  display: block;
  margin: 1px 0 4px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: #ede9df;
}
.perm p {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: #8e9ab3;
  font-weight: 430;
}

.intro__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: clamp(14px, 2.2vh, 20px);
}
.btn--xl {
  height: 52px;
  padding: 0 10px 0 24px;
  gap: 14px;
  font-size: 13px;
  letter-spacing: 0.01em;
  border-radius: 999px;
}
.btn--ghost.btn--xl {
  padding: 0 22px;
}
.btn__arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(20, 13, 4, 0.12);
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.btn--primary:hover:not(:disabled) .btn__arrow {
  transform: translateX(3px);
}
.intro__vr {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  font-weight: 500;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #c4b28f;
}
.intro__vr svg {
  flex: none;
  color: var(--amber);
}
.intro__android {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 0 0 12px;
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid rgba(246, 193, 119, 0.28);
  background: rgba(246, 193, 119, 0.09);
  color: #f8dfb4;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.01em;
  text-decoration: none;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
}
.intro__android:hover {
  background: rgba(246, 193, 119, 0.17);
  border-color: rgba(246, 193, 119, 0.55);
  color: #fff4df;
  transform: translateY(-1px);
}
.intro__android svg {
  flex: none;
  color: var(--amber);
}
.intro__android-meta {
  font-family: var(--font-mono);
  font-size: 8px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #a69070;
}
.intro__fineprint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin: 0;
  max-width: 560px;
  font-size: 11.5px;
  line-height: 1.5;
  color: #7784a0;
}
.intro__fineprint svg {
  flex: none;
  color: #8b97b0;
}
.intro__fineprint-warn {
  color: var(--amber);
}

.intro__now {
  position: absolute;
  right: 0;
  bottom: clamp(14px, 3vh, 30px);
  width: 300px;
  padding: 18px 18px 14px;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: linear-gradient(160deg, rgba(11, 16, 30, 0.72), rgba(6, 9, 18, 0.62));
  backdrop-filter: blur(22px) saturate(1.2);
  -webkit-backdrop-filter: blur(22px) saturate(1.2);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  animation: now-in 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both 0.25s;
}
.now__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.now__loc {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 150px;
  font-size: 11px;
  font-weight: 550;
  color: #d5dcea;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.now__loc svg {
  color: var(--amber);
  flex: none;
}
.now__loc em {
  font-style: normal;
  font-family: var(--font-mono);
  font-size: 8px;
  color: var(--faint);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.now__locating {
  color: var(--faint);
}
.now__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.now__item {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 9px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.075);
}
.now__glyph {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--dot) 55%, white 20%), color-mix(in srgb, var(--dot) 65%, black 35%) 55%, rgba(5, 8, 16, 0.9) 100%);
  box-shadow: 0 0 14px color-mix(in srgb, var(--dot) 28%, transparent);
}
.now__glyph span {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.18);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.3);
}
.now__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.now__info strong {
  font-size: 13px;
  font-weight: 620;
  color: #f2eee3;
  letter-spacing: 0.005em;
}
.now__info small {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #77839d;
}
.now__alt {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--amber);
}
.now__empty {
  margin: 12px 0;
  font-size: 12px;
  color: var(--muted);
}
.now__foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  padding-top: 11px;
  border-top: 1px solid rgba(255, 255, 255, 0.075);
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: #6d7994;
}
.now__foot-sep {
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #6d7994;
}

.intro__foot {
  position: relative;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  flex: none;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: #5c6882;
}
.dot-sep {
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #5c6882;
  opacity: 0.8;
}

/* Entering overlay */
.intro__entering {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(3, 5, 11, 0.8);
  backdrop-filter: blur(16px) saturate(1.1);
  -webkit-backdrop-filter: blur(16px) saturate(1.1);
}
.entering__card {
  width: min(440px, 100%);
  padding: 38px 34px 34px;
  text-align: center;
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: linear-gradient(165deg, rgba(15, 21, 38, 0.86), rgba(6, 9, 18, 0.9));
  box-shadow: 0 36px 90px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.07);
}
.orbit-loader {
  position: relative;
  width: 74px;
  height: 74px;
  margin: 0 auto 26px;
  display: grid;
  place-items: center;
}
.orbit-loader__ring {
  position: absolute;
  inset: 6px;
  border-radius: 50%;
  border: 1px solid transparent;
  border-top-color: var(--amber);
  border-right-color: rgba(246, 193, 119, 0.2);
  animation: spin 1.8s linear infinite;
}
.orbit-loader__ring--b {
  inset: 0;
  transform: rotate(55deg) scaleY(0.55);
  border-top-color: var(--ice);
  border-right-color: rgba(169, 199, 255, 0.15);
  animation: spin-b 2.8s linear infinite;
}
.orbit-loader__core {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--amber-bright);
  box-shadow: 0 0 26px 6px rgba(246, 193, 119, 0.4);
  animation: pulse-core 1.8s ease-in-out infinite;
}
.entering__card .eyebrow {
  display: block;
  margin-bottom: 14px;
  color: var(--amber);
  letter-spacing: 0.22em;
}
.entering__step {
  margin: 0 0 16px;
  font-family: var(--font-serif);
  font-size: clamp(26px, 4.2vw, 34px);
  line-height: 1.12;
  letter-spacing: -0.01em;
  color: #f5f1e6;
  text-wrap: balance;
}
.entering__hint {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.65;
  color: #8996b0;
}
.entering__hint strong {
  color: #d6ddec;
  font-weight: 620;
}

.enter-fade-enter-active,
.enter-fade-leave-active {
  transition: opacity 0.3s ease;
}
.enter-fade-enter-from,
.enter-fade-leave-to {
  opacity: 0;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes spin-b {
  from {
    transform: rotate(55deg) scaleY(0.55);
  }
  to {
    transform: rotate(415deg) scaleY(0.55);
  }
}
@keyframes pulse-core {
  0%,
  100% {
    transform: scale(0.85);
    opacity: 0.75;
  }
  50% {
    transform: scale(1.1);
    opacity: 1;
  }
}
@keyframes now-in {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Responsive */
@media (max-width: 1180px) {
  .intro__now {
    display: none;
  }
  .intro__copy {
    width: min(680px, 78vw);
  }
}
@media (max-width: 900px) {
  .intro {
    background:
      linear-gradient(90deg, rgba(3, 5, 12, 0.94) 0%, rgba(3, 5, 12, 0.82) 52%, rgba(3, 5, 12, 0.42) 100%),
      linear-gradient(180deg, rgba(3, 5, 12, 0.7) 0%, rgba(3, 5, 12, 0.14) 25%, rgba(3, 5, 12, 0.5) 70%, rgba(3, 5, 12, 0.88) 100%);
  }
  .intro__copy {
    width: min(620px, 100%);
  }
  .intro__title {
    font-size: clamp(44px, 9.8vw, 72px);
  }
  .intro__br-wide {
    display: inline;
  }
  .intro__foot {
    display: none;
  }
}
@media (max-width: 720px) {
  .intro {
    padding: 16px 18px 20px;
    overflow-y: auto;
    background:
      linear-gradient(180deg, rgba(3, 5, 12, 0.86) 0%, rgba(3, 5, 12, 0.62) 26%, rgba(3, 5, 12, 0.72) 62%, rgba(3, 5, 12, 0.94) 100%);
  }
  .intro__tag {
    height: 30px;
    padding: 0 11px;
    font-size: 8px;
    gap: 7px;
  }
  .intro__tag-sep,
  .intro__tag-date {
    display: none;
  }
  .intro__body {
    align-items: flex-start;
    padding-top: 8vh;
  }
  .intro__eyebrow {
    font-size: 9px;
    margin-bottom: 16px;
  }
  .intro__title {
    font-size: clamp(42px, 12.4vw, 62px);
    line-height: 0.96;
    margin-bottom: 18px;
  }
  .intro__title br:nth-of-type(1) {
    display: none;
  }
  .intro__br-wide {
    display: none;
  }
  .intro__lede {
    font-size: 13.5px;
    line-height: 1.62;
    margin-bottom: 22px;
    color: #b6c0d4;
  }
  .intro__perms {
    grid-template-columns: 1fr;
    gap: 12px;
    margin-bottom: 24px;
  }
  .perm p {
    font-size: 11.5px;
  }
  .intro__actions {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    margin-bottom: 16px;
  }
  .btn--xl {
    width: 100%;
    justify-content: center;
    height: 50px;
  }
  .btn--primary.btn--xl {
    justify-content: space-between;
    padding-left: 22px;
    padding-right: 10px;
  }
  .intro__fineprint {
    font-size: 10.5px;
  }
  .intro__android {
    max-width: 100%;
    flex-wrap: wrap;
    row-gap: 3px;
    border-radius: 14px;
  }
  .entering__card {
    padding: 32px 24px 28px;
  }
}
@media (max-width: 390px) {
  .intro__title {
    font-size: 41px;
  }
}
@media (max-height: 720px) and (min-width: 721px) {
  .intro__lede {
    margin-bottom: 16px;
  }
  .intro__perms {
    margin-bottom: 18px;
  }
  .intro__actions {
    margin-bottom: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .intro__now {
    animation: none;
  }
}
</style>
