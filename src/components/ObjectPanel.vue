<template>
  <Transition name="panel">
    <aside v-if="obj" :key="obj.id" class="opanel" role="dialog" aria-label="Object details">
      <div class="opanel__handle" aria-hidden="true"></div>
      <div class="opanel__scroll">
        <header class="opanel__top">
          <span class="eyebrow opanel__eyebrow">
            <span class="opanel__cat-dot" :style="{ background: obj.color || '#f6c177' }"></span>
            {{ obj.category }}
            <span v-if="obj.live" class="opanel__live"><i></i>Live</span>
          </span>
          <button class="close-btn" type="button" aria-label="Close details" @click="store.closePanel()">
            <X :size="16" :stroke-width="1.8" />
          </button>
        </header>

        <div class="opanel__hero">
          <ObjectGlyph :object="obj" size="lg" />
          <div class="opanel__titles">
            <h2 class="opanel__name">{{ obj.name }}</h2>
            <p class="opanel__sub">{{ obj.subtitle }}</p>
            <p v-if="altitudeLine" class="opanel__where">
              <span class="opanel__where-dot" :class="{ 'is-below': !obj.visible }"></span>
              {{ altitudeLine }}
            </p>
          </div>
        </div>

        <div v-if="!obj.visible" class="opanel__below">
          <ArrowDown :size="14" :stroke-width="1.8" />
          <span>{{ belowText }}</span>
        </div>

        <p v-if="description" class="opanel__desc">{{ description }}</p>

        <section class="opanel__section" aria-label="Live coordinates and data">
          <div class="opanel__section-head">
            <span class="eyebrow">Live readout</span>
            <span class="opanel__stamp">{{ readoutStamp }}</span>
          </div>
          <div class="stats" :class="{ 'stats--tight': stats.length === 5 }">
            <div v-for="s in stats" :key="s.label" class="stat" :class="{ 'stat--wide': s.wide }">
              <span class="stat__label">{{ s.label }}</span>
              <span class="stat__value">{{ s.value }}</span>
              <span v-if="s.sub" class="stat__sub">{{ s.sub }}</span>
            </div>
          </div>
        </section>

        <!-- Moons for planets -->
        <section v-if="showMoons" class="opanel__section" aria-label="Moons">
          <div class="opanel__section-head">
            <span class="eyebrow">Moons in the sky right now</span>
            <span v-if="moonsLoading" class="opanel__stamp">Syncing</span>
            <span v-else-if="moons.length" class="opanel__stamp">{{ moons.length }} tracked</span>
          </div>
          <div v-if="moons.length" class="moons">
            <div v-for="m in moons" :key="m.key" class="moon-row">
              <span class="moon-row__orb" aria-hidden="true"></span>
              <div class="moon-row__copy">
                <div class="moon-row__title">
                  <strong>{{ m.name }}</strong>
                  <span>{{ m.meta }}</span>
                </div>
                <p>{{ m.blurb }}</p>
              </div>
            </div>
          </div>
          <p v-else-if="moonsLoading" class="opanel__placeholder">Querying JPL Horizons for the positions of {{ moonNames }}…</p>
          <p v-else class="opanel__placeholder">Live moon positions are unavailable right now. JPL Horizons could not be reached.</p>
          <p v-if="obj.id === 'jupiter'" class="opanel__note">Separation and direction are calculated in real time from Jupiter's system barycentre using Astronomical Engine.</p>
          <p v-else-if="moons.length" class="opanel__note">Offsets are measured on the sky from {{ obj.name }}'s centre, from live JPL Horizons astrometry.</p>
        </section>

        <!-- Static details -->
        <section v-if="facts.length" class="opanel__section" aria-label="Key facts">
          <div class="opanel__section-head">
            <span class="eyebrow">By the numbers</span>
          </div>
          <dl class="facts">
            <div v-for="f in facts" :key="f.label" class="fact">
              <dt>{{ f.label }}</dt>
              <dd>{{ f.value }}</dd>
            </div>
          </dl>
        </section>

        <p v-if="dataNote" class="opanel__note opanel__note--warn">{{ dataNote }}</p>
        <p v-if="extraFootnote" class="opanel__note">{{ extraFootnote }}</p>

        <footer class="opanel__source">
          <span class="opanel__source-dot" :class="sourceDotClass"></span>
          <span>{{ sourceFooter }}</span>
        </footer>
      </div>

      <div class="opanel__actions">
        <button
          class="btn btn--primary opanel__center"
          type="button"
          :title="obj.visible ? 'Fly the view to this object' : 'Fly the view below the horizon to this object'"
          @click="store.centerSelected()"
        >
          <Crosshair :size="15" :stroke-width="1.9" />
          <span>Center in view</span>
        </button>
        <button
          class="btn btn--outline opanel__follow"
          :class="{ 'is-active': state.follow }"
          type="button"
          :aria-pressed="state.follow"
          :title="state.follow ? 'Stop following' : 'Keep this object centred as it moves'"
          @click="store.toggleFollow()"
        >
          <LocateFixed :size="15" :stroke-width="1.9" />
          <span>{{ state.follow ? 'Following' : 'Follow' }}</span>
        </button>
      </div>
    </aside>
  </Transition>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import {
  X,
  Crosshair,
  LocateFixed,
  ArrowDown,
} from 'lucide-vue-next';
import ObjectGlyph from './ObjectGlyph.vue';
import { useSky } from '../store/sky';
import { ASTEROID_BY_ID, BODY_BY_ID, DISTANT_MOON_DEFS } from '../data/bodies';
import { STAR_NOTES } from '../data/notes';
import {
  computeGalileanMoons,
  makeObserver,
  nextRiseSet,
} from '../lib/astro';
import {
  findNextPass,
  makeObserverGd,
} from '../lib/satellites';
import {
  formatAlt,
  formatAngular,
  formatAz,
  formatClock,
  formatCountdown,
  formatDateShort,
  formatDistanceAu,
  formatDurationMinutes,
  formatKm,
  formatLightYears,
  formatMag,
  formatMag1,
  formatNumber,
  lightTimeFromAu,
} from '../lib/format';

interface Stat {
  label: string;
  value: string;
  sub?: string;
  wide?: boolean;
}
interface MoonRow {
  key: string;
  name: string;
  meta: string;
  blurb: string;
}
interface PassSummary {
  value: string;
  sub?: string;
}

const store = useSky();
const { state } = store;

const obj = computed(() => store.selectedObject.value);
const def = computed(() => (obj.value && obj.value.group === 'solar' ? BODY_BY_ID[obj.value.id] ?? null : null));
const asteroidDef = computed(() =>
  obj.value && obj.value.group === 'smallbody' ? ASTEROID_BY_ID[obj.value.meta?.defId || ''] ?? null : null,
);
const satInfo = computed(() => obj.value?.meta?.satellite ?? null);
const dsoInfo = computed(() => obj.value?.meta?.dso ?? null);
const starInfo = computed(() => obj.value?.meta?.star ?? null);

const description = computed(() => obj.value?.description || '');

const altitudeLine = computed(() => {
  const o = obj.value;
  if (!o) return '';
  const side = formatAz(o.az);
  if (!o.visible) return `Below the horizon · azimuth ${side}`;
  return `${formatAlt(o.alt)} above the horizon · azimuth ${side}`;
});

const belowText = computed(() => {
  const o = obj.value;
  if (!o) return '';
  if (def.value && o.group === 'solar') {
    const obs = makeObserver(state.location);
    const rs = nextRiseSet(def.value, state.now, obs);
    if (rs.circumpolar) {
      return `${o.name} is circumpolar from this latitude — it stays ${o.alt < 0 ? 'below' : 'above'} the horizon all day.`;
    }
    if (rs.rise) {
      return `Below the horizon now · next rises at ${formatClock(rs.rise, state.location.timezone)} local time.`;
    }
    return `${o.name} does not rise within the next two days at this latitude.`;
  }
  if (o.group === 'satellite') {
    return `${o.name} is below the horizon right now. Check “Next pass” for the next time it clears 10°.`;
  }
  return `${o.name} is below the horizon right now. It will come back into view as Earth turns.`;
});

const readoutStamp = computed(() => {
  const o = obj.value;
  if (!o) return '';
  if (o.group === 'satellite') return 'SGP4 · live';
  if (o.group === 'smallbody') return o.live ? 'JPL · live' : 'Kepler fallback';
  if (o.group === 'solar') return 'Topocentric · live';
  return 'Equatorial J2000';
});

const stats = computed<Stat[]>(() => {
  const o = obj.value;
  if (!o) return [];
  const tz = state.location.timezone;

  if (o.group === 'solar' && def.value) {
    const d = def.value;
    const out: Stat[] = [
      { label: 'Altitude', value: formatAlt(o.alt) },
      { label: 'Azimuth', value: formatAz(o.az) },
      { label: 'Magnitude', value: formatMag1(o.mag) },
    ];
    if (d.key === 'moon') {
      out.push({
        label: 'Distance',
        value: formatKm(o.distanceKm, 0),
        sub: `light ${lightTimeFromAu((o.distanceKm ?? 0) / 149597870.7)}`,
      });
      out.push({
        label: 'Angular size',
        value: formatAngular(o.angularDiameter),
        sub: 'true apparent diameter',
      });
      out.push({
        label: 'Phase',
        value: o.meta?.phaseName || `${Math.round((o.phaseFraction ?? 0) * 100)}% lit`,
        sub: `${Math.round((o.phaseFraction ?? 0) * 100)}% illuminated`,
      });
    } else if (d.key === 'sun') {
      out.push({
        label: 'Distance',
        value: formatDistanceAu(o.distanceAu),
        sub: `light ${lightTimeFromAu(o.distanceAu)}`,
      });
      out.push({ label: 'Angular size', value: formatAngular(o.angularDiameter), sub: 'true apparent diameter' });
      out.push({ label: 'Phase', value: 'Self-luminous', sub: 'G2V main-sequence star' });
    } else {
      out.push({
        label: 'Distance',
        value: formatDistanceAu(o.distanceAu),
        sub: `light ${lightTimeFromAu(o.distanceAu)}`,
      });
      out.push({ label: 'Angular size', value: formatAngular(o.angularDiameter), sub: 'true apparent diameter' });
      out.push({
        label: 'Phase',
        value: `${Math.round((o.phaseFraction ?? 0) * 100)}% lit`,
        sub: `phase angle ${(o.phaseAngle ?? 0).toFixed(1)}°`,
      });
    }
    return out;
  }

  if (o.group === 'star' && starInfo.value) {
    const s = starInfo.value;
    const out: Stat[] = [
      { label: 'Altitude', value: formatAlt(o.alt) },
      { label: 'Azimuth', value: formatAz(o.az) },
      { label: 'Magnitude', value: formatMag(s.mag) },
      { label: 'Distance', value: s.dist != null ? formatLightYears(s.dist) : '—', sub: s.dist != null ? 'from Earth' : 'not measured' },
      { label: 'Spectral type', value: s.spect || '—', sub: o.meta?.colorName || undefined },
      {
        label: 'Absolute mag',
        value: s.absmag != null ? formatMag(s.absmag) : '—',
        sub: s.ci != null ? `B−V ${s.ci.toFixed(2)}` : undefined,
      },
    ];
    return out;
  }

  if (o.group === 'deepsky' && dsoInfo.value) {
    const d = dsoInfo.value;
    return [
      { label: 'Altitude', value: formatAlt(o.alt) },
      { label: 'Azimuth', value: formatAz(o.az) },
      { label: 'Apparent magnitude', value: d.mag != null ? formatMag1(d.mag) : '—' },
      { label: 'Apparent size', value: d.dim ? `${d.dim}′` : '—', sub: d.dim?.includes('x') ? 'arcminutes' : undefined },
      { label: 'Distance', value: d.distance ? formatLightYears(d.distance) : '—', sub: d.distance ? 'from Earth' : 'not listed' },
      { label: 'Class', value: d.typeLabel, sub: d.catalog },
    ];
  }

  if (o.group === 'constellation') {
    const c = o.meta?.constellation;
    if (!c) return [];
    return [
      { label: 'Altitude', value: formatAlt(o.alt) },
      { label: 'Azimuth', value: formatAz(o.az) },
      { label: 'Centre RA', value: `${(c.ra / 15).toFixed(2)} h`, sub: `${c.ra.toFixed(1)}°` },
      { label: 'Centre Dec', value: `${c.dec >= 0 ? '+' : '−'}${Math.abs(c.dec).toFixed(1)}°` },
      { label: 'Sky', value: c.dec >= 0 ? 'Northern hemisphere' : 'Southern hemisphere', sub: `IAU abbreviation ${c.abbr}` },
    ];
  }

  if (o.group === 'satellite' && satInfo.value) {
    const m = o.meta;
    const out: Stat[] = [
      { label: 'Elevation', value: formatAlt(o.alt), sub: o.visible ? 'above horizon' : 'below horizon' },
      { label: 'Azimuth', value: formatAz(o.az) },
      { label: 'Range', value: formatKm(m?.rangeKm, 0), sub: `light ${((m?.rangeKm ?? 0) / 299792.458).toFixed(3)} s` },
      { label: 'Orbit altitude', value: formatKm(m?.satelliteAltitudeKm, 0) },
      { label: 'Velocity', value: `${(m?.speedKmS ?? 0).toFixed(2)} km/s`, sub: 'orbital speed' },
      { label: 'Orbital period', value: `${satInfo.value.periodMin.toFixed(1)} min`, sub: `inclination ${satInfo.value.inclination.toFixed(1)}°` },
      { label: 'Next pass > 10°', value: passInfo.value.value, sub: passInfo.value.sub, wide: true },
    ];
    return out;
  }

  if (o.group === 'smallbody') {
    const sb = o.meta?.smallBody;
    const isHorizons = sb?.source === 'horizons';
    return [
      { label: 'Altitude', value: formatAlt(o.alt) },
      { label: 'Azimuth', value: formatAz(o.az) },
      { label: 'Magnitude', value: o.mag != null ? formatMag1(o.mag) : '—', sub: o.mag == null ? 'not available offline' : 'visual' },
      {
        label: 'Distance from Earth',
        value: formatDistanceAu(o.distanceAu),
        sub: o.distanceAu ? `light ${lightTimeFromAu(o.distanceAu)}` : undefined,
      },
      { label: 'Apparent size', value: formatAngular(o.angularDiameter), sub: asteroidDef.value ? `body ⌀ ${formatNumber(asteroidDef.value.diameterKm, 1)} km` : undefined },
      {
        label: 'Astrometry',
        value: isHorizons ? 'JPL Horizons' : 'Kepler fallback',
        sub: isHorizons ? `fetched ${formatClock(new Date(sb?.horizonsAt || Date.now()), tz)} ${formatDateShort(new Date(sb?.horizonsAt || Date.now()), tz)}` : 'approximate orbit',
        wide: true,
      },
    ];
  }

  return [];
});

const facts = computed(() => def.value?.facts ?? asteroidDef.value?.facts ?? []);

// --- Moons ---
const showMoons = computed(() => ['jupiter', 'saturn', 'neptune', 'pluto'].includes(obj.value?.id || ''));
const moonNames = computed(() => {
  switch (obj.value?.id) {
    case 'saturn':
      return 'Titan and Enceladus';
    case 'neptune':
      return 'Triton';
    case 'pluto':
      return 'Charon';
    default:
      return 'its moons';
  }
});
/** Moons of a planet sit east or west of it; use the sign of the east component of the position angle. */
function moonSide(paDeg: number): 'E' | 'W' {
  return Math.sin((paDeg * Math.PI) / 180) >= 0 ? 'E' : 'W';
}

const moons = computed<MoonRow[]>(() => {
  const o = obj.value;
  if (!o) return [];
  if (o.id === 'jupiter') {
    // Depend on the 1 Hz clock to keep moon offsets drifting live.
    void state.now;
    return computeGalileanMoons(state.now).map((m) => ({
      key: m.key,
      name: m.name,
      meta: `${m.separationArcmin.toFixed(1)}′ ${moonSide(m.positionAngle)} of Jupiter`,
      blurb: `${m.blurb} ⌀ ${formatNumber(m.diameterKm, 0)} km.`,
    }));
  }
  const list = store.distantMoons.value[o.id] || [];
  return [...list]
    .sort((a, b) => (b.def.diameterKm || 0) - (a.def.diameterKm || 0))
    .map((m) => ({
      key: m.def.id,
      name: m.def.name,
      meta:
        m.separationArcmin != null
          ? `${m.separationArcmin.toFixed(1)}′ ${moonSide(m.positionAngle ?? 0)} of ${o.name}${m.mag != null ? ` · mag ${formatMag1(m.mag)}` : ''}`
          : m.mag != null
            ? `mag ${formatMag1(m.mag)}`
            : 'live position',
      blurb: `${m.def.description} ⌀ ${formatNumber(m.def.diameterKm, 0)} km · orbit ${m.def.periodDays}.`,
    }));
});
const DEF_PARENT_IDS = new Set(DISTANT_MOON_DEFS.map((m) => m.parentId));
const moonsLoading = computed(() => {
  const o = obj.value;
  if (!o || o.id === 'jupiter') return false;
  if (!DEF_PARENT_IDS.has(o.id)) return false;
  const list = store.distantMoons.value[o.id];
  if (list && list.length) return false;
  return state.dataStatus.horizons === 'loading' || state.dataStatus.horizons === 'idle';
});

// --- Satellite next pass (computed on a slow timer, not every frame) ---
const passInfo = ref<PassSummary>({ value: 'Calculating…', sub: '' });
let passTimer: number | null = null;
let passSeq = 0;

function refreshPass() {
  const o = obj.value;
  const sat = o?.group === 'satellite' ? satInfo.value : null;
  if (!o || !sat) {
    passInfo.value = { value: '—' };
    return;
  }
  const entry = store.satCatalog.value.find((s) => s.noradId === sat.noradId);
  if (!entry) {
    passInfo.value = { value: '—' };
    return;
  }
  const seq = ++passSeq;
  const now = new Date();
  const gd = makeObserverGd(state.location.lat, state.location.lon, state.location.elevation || 0);
  const pass = findNextPass(entry, gd, now, 10, 36, 30);
  if (seq !== passSeq) return;
  if (!pass) {
    passInfo.value = { value: 'No pass in 36 h', sub: 'at this location' };
    return;
  }
  const currentlyUp = o.alt >= 10;
  if (currentlyUp) {
    passInfo.value = {
      value: 'Visible now',
      sub: `up to ${pass.maxElevation.toFixed(0)}° · about ${formatDurationMinutes(pass.durationMin)}`,
    };
  } else {
    passInfo.value = {
      value: formatCountdown(now, pass.start),
      sub: `starts ${formatClock(pass.start, state.location.timezone)} · max ${pass.maxElevation.toFixed(0)}° · ${formatDurationMinutes(pass.durationMin)}`,
    };
  }
}

watch(
  () => [obj.value?.id, satInfo.value?.noradId, state.location.lat, state.location.lon],
  () => {
    if (passTimer) {
      window.clearInterval(passTimer);
      passTimer = null;
    }
    refreshPass();
    if (obj.value?.group === 'satellite') {
      passTimer = window.setInterval(refreshPass, 15000);
    }
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  if (passTimer) window.clearInterval(passTimer);
});

// --- Source metadata ---
const dataNote = computed(() => {
  const o = obj.value;
  if (!o) return '';
  if (o.group === 'smallbody' && o.meta?.smallBody?.source === 'kepler') {
    return 'JPL Horizons could not be reached, so this position is computed from approximate Keplerian orbital elements. It may be off by a fraction of a degree.';
  }
  if (o.group === 'satellite') {
    if (state.dataStatus.satellites === 'snapshot') {
      return 'Live TLEs could not be fetched. Positions are propagated from a bundled snapshot and will drift from reality as the elements age.';
    }
    if (state.dataStatus.satellites === 'stale') {
      return 'Showing saved TLEs from an earlier session — positions may drift slightly from the real object.';
    }
  }
  return '';
});

const extraFootnote = computed(() => {
  const o = obj.value;
  if (!o) return '';
  if (o.group === 'solar') {
    return 'Discs are visually enlarged up to about 3× at wide fields so they read clearly; positions, phases and sizes in the readout are true values for your exact location. Time shown is local to the observer.';
  }
  if (o.group === 'deepsky') {
    return 'Deep-sky markers show catalogue positions and apparent sizes. The background Milky Way is NASA’s Deep Star Maps 2020 rendered in celestial coordinates.';
  }
  if (o.group === 'satellite') {
    return 'Visibility depends on your local sky and sunlight. TLEs are propagated with SGP4 for your exact coordinates.';
  }
  return '';
});

const sourceDotClass = computed(() => {
  const o = obj.value;
  if (!o) return 'ok';
  if (o.group === 'smallbody' && o.meta?.smallBody?.source === 'kepler') return 'warn';
  if (o.group === 'satellite' && (state.dataStatus.satellites === 'snapshot' || state.dataStatus.satellites === 'stale')) return 'warn';
  return 'ok';
});

const sourceFooter = computed(() => {
  const o = obj.value;
  if (!o) return '';
  const tz = state.location.timezone;
  if (o.group === 'solar') {
    const d = def.value;
    return `Astronomical Engine · topocentric ${d?.key === 'sun' || d?.key === 'moon' ? 'ELP-2000 / VSOP87' : 'VSOP87'} · updated ${formatClock(state.now, tz, true)}`;
  }
  if (o.group === 'star') {
    if (starInfo.value?.name) {
      const alias = STAR_NOTES[starInfo.value.name]?.aliases?.[0];
      return `Hipparcos / HYG v4.1${alias ? ` · also called ${alias}` : ''} · J2000`;
    }
    return 'Hipparcos / HYG v4.1 · J2000';
  }
  if (o.group === 'deepsky') return 'Messier & NGC catalogue · d3-celestial · J2000';
  if (o.group === 'constellation') return 'IAU constellation figures · d3-celestial · J2000';
  if (o.group === 'satellite' && satInfo.value) {
    const s = satInfo.value;
    return `CelesTrak TLE epoch ${formatDateShort(s.epoch, 'UTC')} · SGP4 via satellite.js · NORAD ${s.noradId}`;
  }
  if (o.group === 'smallbody') {
    const sb = o.meta?.smallBody;
    if (sb?.source === 'horizons') {
      return `JPL Horizons astrometry · fetched ${formatClock(new Date(sb.horizonsAt), tz)} local · ${o.live ? 'live' : 'cached'}`;
    }
    return 'Keplerian elements from JPL SBDB · computed locally';
  }
  return '';
});
</script>

<style scoped>
.opanel {
  position: fixed;
  top: calc(84px + env(safe-area-inset-top, 0px));
  right: clamp(12px, 2.2vw, 28px);
  z-index: 65;
  width: min(384px, calc(100vw - 24px));
  max-height: calc(100dvh - 186px - env(safe-area-inset-top, 0px));
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: linear-gradient(168deg, rgba(13, 19, 35, 0.94), rgba(6, 9, 18, 0.95));
  backdrop-filter: blur(28px) saturate(1.25);
  -webkit-backdrop-filter: blur(28px) saturate(1.25);
  box-shadow: 0 32px 90px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  overflow: hidden;
}
.opanel__handle {
  display: none;
}
.opanel__scroll {
  overflow-y: auto;
  padding: 18px 20px 8px;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
  overscroll-behavior: contain;
}
.opanel__scroll::-webkit-scrollbar {
  width: 5px;
}
.opanel__scroll::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.16);
  border-radius: 10px;
}

.opanel__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.opanel__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--amber);
  font-size: 9px;
}
.opanel__cat-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  box-shadow: 0 0 8px currentColor;
}
.opanel__live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 4px;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(159, 227, 174, 0.11);
  color: #a5e6b4;
  font-size: 7.5px;
  letter-spacing: 0.12em;
}
.opanel__live i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 6px currentColor;
  animation: live-pulse 1.8s ease-in-out infinite;
}
.close-btn {
  display: grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 30px;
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

.opanel__hero {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 14px;
}
.opanel__titles {
  min-width: 0;
}
.opanel__name {
  margin: 0 0 4px;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: clamp(36px, 3.4vw, 46px);
  line-height: 0.96;
  letter-spacing: -0.015em;
  color: #f7f2e7;
  overflow-wrap: anywhere;
}
.opanel__sub {
  margin: 0 0 7px;
  font-size: 11.5px;
  font-weight: 500;
  color: #909db7;
  line-height: 1.4;
}
.opanel__where {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #8c99b2;
  line-height: 1.45;
}
.opanel__where-dot {
  flex: none;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #93e3a6;
  box-shadow: 0 0 7px rgba(147, 227, 166, 0.7);
}
.opanel__where-dot.is-below {
  background: #7a86a0;
  box-shadow: none;
}

.opanel__below {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(246, 193, 119, 0.22);
  background: rgba(246, 193, 119, 0.07);
  color: #e6c797;
  font-size: 11.5px;
  line-height: 1.5;
}
.opanel__below svg {
  flex: none;
  margin-top: 2px;
}

.opanel__desc {
  margin: 0 0 16px;
  font-size: 12.8px;
  line-height: 1.68;
  color: #b9c3d8;
  font-weight: 430;
}

.opanel__section {
  margin-bottom: 16px;
}
.opanel__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.opanel__section-head .eyebrow {
  color: #8d9ab4;
  font-size: 8.5px;
}
.opanel__stamp {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6d7993;
  white-space: nowrap;
}

.stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 11px 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.075);
  background: rgba(255, 255, 255, 0.032);
  min-width: 0;
}
.stat--wide {
  grid-column: 1 / -1;
}
.stat__label {
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: #74819b;
}
.stat__value {
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 520;
  letter-spacing: -0.01em;
  color: #f0ede4;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.stat__sub {
  font-size: 10px;
  color: #7d8aa4;
  line-height: 1.35;
}

/* Moons */
.moons {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.moon-row {
  display: flex;
  gap: 10px;
  padding: 10px 11px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.07);
  background: rgba(255, 255, 255, 0.028);
}
.moon-row__orb {
  flex: none;
  width: 9px;
  height: 9px;
  margin-top: 4px;
  border-radius: 50%;
  background: #d9d2c1;
  box-shadow: 0 0 0 3px rgba(217, 210, 193, 0.1), 0 0 10px rgba(217, 210, 193, 0.3);
}
.moon-row__copy {
  min-width: 0;
}
.moon-row__title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin-bottom: 3px;
}
.moon-row__title strong {
  font-size: 12.5px;
  font-weight: 640;
  color: #f1ede3;
}
.moon-row__title span {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.04em;
  color: var(--amber);
}
.moon-row__copy p {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: #8895ae;
}

/* Facts */
.facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
  margin: 0;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}
.fact {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 9px 0 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  min-width: 0;
}
.fact dt {
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: #74819b;
}
.fact dd {
  margin: 0;
  font-size: 12px;
  font-weight: 520;
  color: #dfe5f0;
  line-height: 1.4;
}

.opanel__placeholder {
  margin: 0;
  padding: 12px;
  border-radius: 12px;
  border: 1px dashed rgba(255, 255, 255, 0.12);
  font-size: 11.5px;
  line-height: 1.55;
  color: #8491ab;
}
.opanel__note {
  margin: 0 0 12px;
  font-size: 10.5px;
  line-height: 1.58;
  color: #71809a;
}
.opanel__note--warn {
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid rgba(246, 193, 119, 0.2);
  background: rgba(246, 193, 119, 0.06);
  color: #d9b989;
}
.opanel__source {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 10px 0 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  font-family: var(--font-mono);
  font-size: 8px;
  line-height: 1.55;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #6a7790;
}
.opanel__source-dot {
  flex: none;
  width: 5px;
  height: 5px;
  margin-top: 4px;
  border-radius: 50%;
  background: #86d99b;
  box-shadow: 0 0 7px rgba(134, 217, 155, 0.6);
}
.opanel__source-dot.warn {
  background: var(--amber);
  box-shadow: 0 0 7px rgba(246, 193, 119, 0.6);
}

.opanel__actions {
  display: flex;
  gap: 8px;
  padding: 12px 18px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(5, 8, 16, 0.55);
}
.opanel__actions .btn {
  height: 42px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
}
.opanel__center {
  flex: 1;
}
.opanel__follow {
  padding: 0 16px;
}
.opanel__follow.is-active {
  border-color: rgba(246, 193, 119, 0.5) !important;
  background: rgba(246, 193, 119, 0.12) !important;
  color: var(--amber-bright) !important;
}
.opanel__actions .btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Panel transition */
.panel-enter-active,
.panel-leave-active {
  transition: opacity 0.25s ease, transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  transform: translateX(18px) scale(0.985);
}

@keyframes live-pulse {
  0%,
  100% {
    opacity: 0.45;
  }
  50% {
    opacity: 1;
  }
}

/* Mobile bottom sheet */
@media (max-width: 760px) {
  .opanel {
    top: auto;
    bottom: 0;
    left: 0;
    right: 0;
    width: 100%;
    max-height: 70dvh;
    border-radius: 24px 24px 0 0;
    border-left: 0;
    border-right: 0;
    border-bottom: 0;
    box-shadow: 0 -24px 70px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }
  .opanel__handle {
    display: block;
    flex: none;
    width: 36px;
    height: 4px;
    margin: 9px auto 0;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.22);
  }
  .opanel__scroll {
    padding: 12px 16px 6px;
  }
  .opanel__name {
    font-size: 38px;
  }
  .opanel__actions {
    padding: 10px 14px calc(12px + env(safe-area-inset-bottom, 0px));
  }
  .panel-enter-from,
  .panel-leave-to {
    transform: translateY(28px);
  }
}
</style>
