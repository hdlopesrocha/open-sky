<template>
  <div class="modal-backdrop" @mousedown.self="store.closeLocation()">
    <section class="location-modal" role="dialog" aria-modal="true" aria-label="Choose your location" @mousedown.stop>
      <header class="lm__head">
        <div class="lm__head-copy">
          <p class="eyebrow">Observer position</p>
          <h2>Your place under the sky</h2>
          <p class="lm__lede">
            The sky is computed for the exact spot you stand on. Better coordinates mean sharper
            positions for the Moon, satellites and asteroids.
          </p>
        </div>
        <button class="close-btn" type="button" aria-label="Close location dialog" @click="store.closeLocation()">
          <X :size="16" :stroke-width="1.8" />
        </button>
      </header>

      <div class="lm__current">
        <span class="lm__current-icon"><MapPin :size="17" :stroke-width="1.7" /></span>
        <div class="lm__current-copy">
          <div class="lm__current-title">
            <strong>{{ state.location.name }}</strong>
            <span class="lm__badge" :class="`lm__badge--${state.location.source}`">{{ currentBadge }}</span>
          </div>
          <p class="lm__current-meta">
            {{ formatCoordPair(state.location.lat, state.location.lon) }}
            <span>·</span> {{ state.location.timezone }}
            <template v-if="state.location.source === 'gps' && state.location.accuracy">
              <span>·</span> ±{{ Math.round(state.location.accuracy) }} m
            </template>
          </p>
        </div>
      </div>

      <div class="lm__quick-actions">
        <button class="btn btn--primary lm__quick" type="button" :disabled="gpsBusy || approxBusy" @click="useGps">
          <RotateCw v-if="gpsBusy" :size="15" class="spin" />
          <LocateFixed v-else :size="15" :stroke-width="1.9" />
          <span>{{ gpsBusy ? 'Getting a GPS fix…' : 'Use my GPS' }}</span>
        </button>
        <button class="btn btn--outline lm__quick" type="button" :disabled="gpsBusy || approxBusy" @click="useApprox">
          <RotateCw v-if="approxBusy" :size="15" class="spin" />
          <Wifi v-else :size="15" :stroke-width="1.9" />
          <span>{{ approxBusy ? 'Checking network…' : 'Use network estimate' }}</span>
        </button>
      </div>

      <p v-if="actionError" class="lm__msg lm__msg--error lm__action-error" role="alert">{{ actionError }}</p>

      <div class="lm__divider"><span>or choose a place</span></div>

      <div class="lm__search-row">
        <div class="lm__field">
          <Search :size="16" :stroke-width="1.8" class="lm__field-icon" />
          <input
            ref="inputEl"
            v-model="query"
            class="lm__input"
            type="text"
            autocomplete="off"
            spellcheck="false"
            placeholder="Search a city, or type 38.72, -9.14"
            aria-label="Search for a city or enter coordinates"
            @keydown.enter.prevent="submitSearch"
          />
          <span v-if="searching" class="lm__field-loading"><RotateCw :size="14" class="spin" /></span>
        </div>
      </div>

      <div class="lm__samples" aria-label="Example searches">
        <span>Try</span>
        <button v-for="s in samples" :key="s" type="button" class="lm__sample" @click="query = s">{{ s }}</button>
      </div>

      <div class="lm__results" aria-live="polite">
        <p v-if="error" class="lm__msg lm__msg--error">{{ error }}</p>
        <p v-else-if="searched && !searching && !results.length" class="lm__msg">
          No places found for “{{ lastQuery }}”. Try another spelling or enter coordinates like
          <button type="button" class="lm__inline-link" @click="query = '38.72, -9.14'">38.72, -9.14</button>.
        </p>
        <button
          v-for="p in results"
          :key="p.id"
          class="lm__result"
          type="button"
          @click="pick(p)"
        >
          <span class="lm__result-pin"><MapPin :size="14" :stroke-width="1.8" /></span>
          <span class="lm__result-copy">
            <strong>{{ p.name }}</strong>
            <small>
              {{ [p.admin1, p.country].filter(Boolean).join(', ') }}
              <template v-if="p.population"> · {{ formatNumber(p.population) }} people</template>
            </small>
          </span>
          <span class="lm__result-meta">
            <span>{{ formatCoordPair(p.lat, p.lon) }}</span>
            <small>{{ p.timezone }}</small>
          </span>
        </button>
      </div>

      <footer class="lm__foot">
        <LockKeyhole :size="12" :stroke-width="1.8" />
        <span>Your coordinates stay in this browser. Only the observer position is sent to JPL Horizons and CelesTrak for ephemerides.</span>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  LocateFixed,
  LockKeyhole,
  MapPin,
  RotateCw,
  Search,
  Wifi,
  X,
} from 'lucide-vue-next';
import { useSky } from '../store/sky';
import { searchPlaces, type PlaceResult } from '../lib/geo';
import { formatCoordPair, formatNumber } from '../lib/format';

const store = useSky();
const { state } = store;

const query = ref('');
const results = ref<PlaceResult[]>([]);
const searching = ref(false);
const searched = ref(false);
const error = ref('');
const lastQuery = ref('');
const gpsBusy = ref(false);
const approxBusy = ref(false);
const actionError = ref('');
const inputEl = ref<HTMLInputElement | null>(null);

const samples = ['Lisbon', 'London', 'New York', 'Tokyo', 'Cape Town', '38.72, -9.14'];

let debounce: number | null = null;
let searchSeq = 0;

const currentBadge = computed(() => {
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

async function runSearch(q: string) {
  const my = ++searchSeq;
  searching.value = true;
  error.value = '';
  lastQuery.value = q;
  try {
    const r = await searchPlaces(q);
    if (my !== searchSeq) return;
    results.value = r;
  } catch {
    if (my !== searchSeq) return;
    results.value = [];
    error.value = 'Place search could not be reached. Check your connection or try GPS / network estimate.';
  } finally {
    if (my === searchSeq) {
      searching.value = false;
      searched.value = true;
    }
  }
}

watch(query, (q) => {
  if (debounce) window.clearTimeout(debounce);
  const s = q.trim();
  error.value = '';
  actionError.value = '';
  if (s.length < 2) {
    searchSeq++;
    results.value = [];
    searched.value = false;
    searching.value = false;
    return;
  }
  searching.value = true;
  debounce = window.setTimeout(() => runSearch(s), 300);
});

function submitSearch() {
  if (debounce) window.clearTimeout(debounce);
  const s = query.value.trim();
  if (s.length >= 2) void runSearch(s);
}

function pick(p: PlaceResult) {
  store.usePlaceFromModal(p);
  store.closeLocation();
}

async function useGps() {
  if (gpsBusy.value || approxBusy.value) return;
  actionError.value = '';
  gpsBusy.value = true;
  try {
    const ok = await store.useGpsFromModal();
    if (ok) {
      store.closeLocation();
    } else {
      actionError.value =
        'Could not get a GPS fix. Location access may be blocked by your browser — allow it in site settings, pick a place below, or use the network estimate.';
    }
  } finally {
    gpsBusy.value = false;
  }
}

async function useApprox() {
  if (gpsBusy.value || approxBusy.value) return;
  actionError.value = '';
  approxBusy.value = true;
  try {
    const ok = await store.useApproxFromModal();
    if (ok) {
      store.closeLocation();
    } else {
      actionError.value =
        'The network location service could not be reached. Check your connection or choose a place below.';
    }
  } finally {
    approxBusy.value = false;
  }
}

onMounted(() => {
  nextTick(() => inputEl.value?.focus());
});
onBeforeUnmount(() => {
  if (debounce) window.clearTimeout(debounce);
});
</script>

<style scoped>
.location-modal {
  width: min(600px, calc(100vw - 24px));
  max-height: min(88dvh, 820px);
  display: flex;
  flex-direction: column;
  border-radius: 26px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: linear-gradient(168deg, rgba(14, 20, 37, 0.97), rgba(6, 9, 18, 0.98));
  box-shadow: 0 44px 120px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  padding: 26px 26px 18px;
  overflow: hidden;
  animation: modal-in 0.26s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.lm__head,
.lm__current,
.lm__quick-actions,
.lm__divider,
.lm__field,
.lm__samples,
.lm__foot {
  flex: none;
}
.lm__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
}
.lm__head-copy .eyebrow {
  margin: 0 0 8px;
  color: var(--amber);
}
.lm__head h2 {
  margin: 0 0 9px;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: clamp(32px, 4.4vw, 42px);
  line-height: 0.98;
  letter-spacing: -0.012em;
  color: #f6f2e8;
}
.lm__lede {
  margin: 0;
  max-width: 430px;
  font-size: 12.5px;
  line-height: 1.62;
  color: #8d9ab3;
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

.lm__current {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 14px;
  border-radius: 16px;
  border: 1px solid rgba(246, 193, 119, 0.18);
  background: linear-gradient(120deg, rgba(246, 193, 119, 0.08), rgba(255, 255, 255, 0.025));
  margin-bottom: 14px;
}
.lm__current-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: rgba(246, 193, 119, 0.13);
  color: var(--amber);
}
.lm__current-copy {
  min-width: 0;
}
.lm__current-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 3px;
}
.lm__current-title strong {
  font-size: 14px;
  font-weight: 650;
  color: #f4f0e6;
}
.lm__badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: rgba(255, 255, 255, 0.07);
  color: #a1aec6;
}
.lm__badge--gps {
  background: rgba(147, 227, 166, 0.12);
  color: #a5e6b4;
}
.lm__badge--approx {
  background: rgba(246, 193, 119, 0.13);
  color: var(--amber);
}
.lm__badge--manual {
  background: rgba(169, 199, 255, 0.13);
  color: var(--ice);
}
.lm__current-meta {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.035em;
  color: #8290aa;
  line-height: 1.5;
}
.lm__current-meta span {
  margin: 0 3px;
  opacity: 0.5;
}

.lm__quick-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
  margin-bottom: 18px;
}
.lm__quick {
  height: 44px;
  border-radius: 13px;
  font-size: 12px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: transform 0.18s ease, background 0.18s ease, border-color 0.18s ease, opacity 0.18s ease;
}
.lm__quick:disabled {
  opacity: 0.65;
  cursor: wait;
}
.spin {
  animation: spin 0.9s linear infinite;
}

.lm__divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #6d7993;
}
.lm__divider::before,
.lm__divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: rgba(255, 255, 255, 0.08);
}

.lm__field {
  position: relative;
  display: flex;
  align-items: center;
  height: 48px;
  padding: 0 14px;
  gap: 10px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.035);
  transition: border-color 0.2s ease, background 0.2s ease;
}
.lm__field:focus-within {
  border-color: rgba(246, 193, 119, 0.45);
  background: rgba(255, 255, 255, 0.055);
}
.lm__field-icon {
  color: #8290aa;
  flex: none;
}
.lm__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: #f3efe6;
  font-family: var(--font-sans);
  font-size: 13.5px;
  font-weight: 500;
}
.lm__input::placeholder {
  color: #6f7c96;
  font-weight: 430;
}
.lm__field-loading {
  color: var(--amber);
  display: inline-flex;
}

.lm__samples {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 10px 2px 8px;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #6d7993;
}
.lm__sample {
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.095);
  background: rgba(255, 255, 255, 0.03);
  color: #a8b3c9;
  font-family: var(--font-sans);
  font-size: 10.5px;
  font-weight: 550;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
.lm__sample:hover {
  background: rgba(246, 193, 119, 0.1);
  border-color: rgba(246, 193, 119, 0.3);
  color: var(--amber-bright);
}

.lm__results {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
  overscroll-behavior: contain;
}
.lm__results::-webkit-scrollbar {
  width: 5px;
}
.lm__results::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.16);
  border-radius: 10px;
}
.lm__msg {
  margin: 8px 2px;
  padding: 14px;
  border-radius: 12px;
  border: 1px dashed rgba(255, 255, 255, 0.11);
  font-size: 12px;
  line-height: 1.6;
  color: #8794ad;
}
.lm__msg--error {
  border-color: rgba(246, 193, 119, 0.24);
  color: #d9b989;
}
.lm__action-error {
  margin: 0 0 14px;
}

.lm__inline-link {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--amber);
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.lm__result {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  padding: 10px 11px;
  border: 1px solid transparent;
  border-radius: 13px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.lm__result:hover {
  background: rgba(255, 255, 255, 0.055);
  border-color: rgba(255, 255, 255, 0.08);
}
.lm__result-pin {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: rgba(246, 193, 119, 0.08);
  color: var(--amber);
}
.lm__result-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.lm__result-copy strong {
  font-size: 13px;
  font-weight: 630;
  color: #f0ece2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lm__result-copy small {
  font-size: 11px;
  color: #7f8ca6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lm__result-meta {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.02em;
  color: #8f9cb5;
  white-space: nowrap;
}
.lm__result-meta small {
  font-size: 8px;
  color: #65718b;
}

.lm__foot {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 16px;
  padding-top: 13px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  font-size: 10.5px;
  line-height: 1.55;
  color: #6f7c95;
}
.lm__foot svg {
  flex: none;
  margin-top: 2px;
  color: #8c99b2;
}

@media (max-width: 560px) {
  .location-modal {
    padding: 20px 16px 14px;
    border-radius: 22px;
  }
  .lm__quick-actions {
    grid-template-columns: 1fr;
  }
  .lm__result-meta {
    display: none;
  }
  .lm__current-meta {
    font-size: 8.5px;
  }
  .lm__samples {
    display: none;
  }
}
</style>
