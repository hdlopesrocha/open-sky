<template>
  <div class="modal-backdrop search-backdrop" @mousedown.self="store.closeSearch()">
    <section class="search" role="dialog" aria-modal="true" aria-label="Search the sky">
      <div class="search__bar">
        <Search :size="18" :stroke-width="1.8" class="search__bar-icon" />
        <input
          ref="inputEl"
          v-model="query"
          class="search__input"
          type="text"
          inputmode="search"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder="Search planets, stars, galaxies, satellites…"
          aria-label="Search the sky"
          @keydown="onInputKeydown"
        />
        <button class="search__esc" type="button" aria-label="Close search" @click="store.closeSearch()">esc</button>
      </div>

      <div class="search__tabs" role="tablist" aria-label="Filter results">
        <button
          v-for="t in tabs"
          :key="t.key"
          class="search__tab"
          :class="{ 'is-active': tab === t.key }"
          type="button"
          role="tab"
          :aria-selected="tab === t.key"
          @click="setTab(t.key)"
        >
          {{ t.label }}
        </button>
      </div>

      <div ref="listEl" class="search__list">
        <div class="search__meta">
          <span>{{ metaLabel }}</span>
          <span class="search__keys"><kbd>↑</kbd><kbd>↓</kbd> browse <kbd>↵</kbd> fly there</span>
        </div>

        <button
          v-for="(o, i) in results"
          :key="o.id"
          class="search-result"
          :class="{ 'is-active': i === activeIndex }"
          type="button"
          @mouseenter="activeIndex = i"
          @click="choose(o)"
        >
          <ObjectGlyph :object="o" size="sm" />
          <span class="search-result__copy">
            <strong>{{ o.name }}</strong>
            <small>{{ o.subtitle || o.category }}</small>
          </span>
          <span class="search-result__side">
            <span class="search-result__cat">{{ shortCategory(o) }}</span>
            <span class="search-result__where" :class="{ 'is-below': !o.visible }">
              {{ o.visible ? `${formatAltShort(o.alt)} up` : 'Below horizon' }}
            </span>
          </span>
        </button>

        <div v-if="!results.length" class="search__empty">
          <p>No objects match “{{ query.trim() }}”.</p>
          <small>Try a planet, a star, a Messier number or a satellite — for example “ISS”, “M31”, “Sirius”, “Ceres” or “Orion”.</small>
        </div>
      </div>

      <footer class="search__foot">
        <span><i class="foot-dot foot-dot--ok"></i>Live positions for {{ state.location.name }}</span>
        <span class="search__foot-sep"></span>
        <span>{{ totalIndexed }} objects indexed</span>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { Search } from 'lucide-vue-next';
import ObjectGlyph from './ObjectGlyph.vue';
import { useSky } from '../store/sky';
import { STAR_NOTES } from '../data/notes';
import type { SkyObject } from '../types';
import { formatAltShort } from '../lib/format';

type TabKey = 'all' | 'solar' | 'stars' | 'deepsky' | 'small' | 'satellites' | 'constellations';

const store = useSky();
const { state } = store;

const tabs: { key: TabKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'solar', label: 'Solar system' },
  { key: 'stars', label: 'Stars' },
  { key: 'deepsky', label: 'Deep sky' },
  { key: 'small', label: 'Small bodies' },
  { key: 'satellites', label: 'Satellites' },
  { key: 'constellations', label: 'Constellations' },
];

const GROUP_BY_TAB: Record<Exclude<TabKey, 'all'>, SkyObject['group']> = {
  solar: 'solar',
  stars: 'star',
  deepsky: 'deepsky',
  small: 'smallbody',
  satellites: 'satellite',
  constellations: 'constellation',
};

const PARENT_KEYWORDS: Record<string, string> = {
  jupiter: 'io europa ganymede callisto galilean',
  saturn: 'titan enceladus rhea mimas dione tethys iapetus',
  neptune: 'triton',
  pluto: 'charon',
  mars: 'phobos deimos',
  uranus: 'titania oberon miranda ariel umbriel',
};

const query = ref('');
const tab = ref<TabKey>('all');
const activeIndex = ref(0);
const inputEl = ref<HTMLInputElement | null>(null);
const listEl = ref<HTMLDivElement | null>(null);

function haystack(o: SkyObject): string {
  const parts: string[] = [o.name, o.subtitle || '', o.category];
  const star = o.meta?.star;
  if (star) {
    if (star.desig) parts.push(star.desig);
    if (star.constellation) parts.push(star.constellation);
    if (star.name && STAR_NOTES[star.name]?.aliases) parts.push(...(STAR_NOTES[star.name].aliases || []));
  }
  const dso = o.meta?.dso;
  if (dso) {
    parts.push(dso.id, dso.catalog || '', dso.alt || '', dso.typeLabel);
  }
  if (o.id.startsWith('dso-')) parts.push(o.id.slice(4));
  const sat = o.meta?.satellite;
  if (sat) parts.push(sat.intlDes || '', `norad ${sat.noradId}`);
  if (o.meta?.constellation) parts.push(o.meta.constellation.abbr);
  if (PARENT_KEYWORDS[o.id]) parts.push(PARENT_KEYWORDS[o.id]);
  return parts.join(' ').toLowerCase();
}

const indexed = computed(() =>
  store.objects.value.map((o) => ({
    o,
    hay: haystack(o),
    name: o.name.toLowerCase(),
  })),
);
const totalIndexed = computed(() => indexed.value.length);

const results = computed<SkyObject[]>(() => {
  const q = query.value.trim().toLowerCase();
  const group = tab.value === 'all' ? null : GROUP_BY_TAB[tab.value];
  const scored: { o: SkyObject; score: number }[] = [];
  for (const item of indexed.value) {
    const o = item.o;
    if (group && o.group !== group) continue;
    let score = 0;
    if (!q) {
      score = o.priority + (o.visible ? 15 : 0) - (o.group === 'constellation' ? 30 : 0);
    } else {
      if (item.name === q) score += 150;
      else if (item.name.startsWith(q)) score += 105;
      else if (item.name.split(/\s+/).some((w) => w.startsWith(q))) score += 82;
      else if (item.name.includes(q)) score += 56;
      const inHay = item.hay.includes(q);
      if (inHay) score += 28;
      if (!score) continue;
      // Multi-word queries: reward consecutive token coverage
      const tokens = q.split(/\s+/).filter(Boolean);
      if (tokens.length > 1) {
        const matched = tokens.filter((t) => item.hay.includes(t)).length;
        if (matched === tokens.length) score += 30;
      }
      score += o.priority * 0.26 + (o.visible ? 8 : 0);
      if (o.group === 'constellation') score -= 30;
      if (o.meta?.dso?.featured) score += 6;
    }
    scored.push({ o, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 44).map((s) => s.o);
});

const metaLabel = computed(() => {
  const q = query.value.trim();
  if (!q) {
    if (tab.value === 'all') return 'Highlights of the sky';
    return tabs.find((t) => t.key === tab.value)?.label || '';
  }
  return `${results.value.length} ${results.value.length === 1 ? 'match' : 'matches'}`;
});

function setTab(k: TabKey) {
  tab.value = k;
  activeIndex.value = 0;
  inputEl.value?.focus();
}

watch(query, () => {
  activeIndex.value = 0;
});

function shortCategory(o: SkyObject): string {
  if (o.group === 'star') return 'Star';
  if (o.group === 'deepsky') return o.kind === 'galaxy' ? 'Galaxy' : o.kind === 'nebula' ? 'Nebula' : 'Cluster';
  if (o.group === 'satellite') return o.meta?.satellite?.group === 'stations' ? 'Station' : 'Satellite';
  if (o.group === 'constellation') return 'Constellation';
  if (o.group === 'smallbody') return o.category;
  return o.category;
}

function scrollActiveIntoView() {
  nextTick(() => {
    const el = listEl.value?.querySelector('.search-result.is-active') as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  });
}

function onInputKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (!results.value.length) return;
    activeIndex.value = (activeIndex.value + 1) % results.value.length;
    scrollActiveIntoView();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (!results.value.length) return;
    activeIndex.value = (activeIndex.value - 1 + results.value.length) % results.value.length;
    scrollActiveIntoView();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const pick = results.value[activeIndex.value];
    if (pick) choose(pick);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    store.closeSearch();
  }
}

function choose(o: SkyObject) {
  store.closeSearch();
  store.selectObject(o.id, { fly: true });
}

onMounted(() => {
  nextTick(() => inputEl.value?.focus());
});
</script>

<style scoped>
.search-backdrop {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: clamp(48px, 9vh, 110px) 14px 20px;
}
.search {
  width: min(660px, 100%);
  max-height: min(78dvh, 760px);
  display: flex;
  flex-direction: column;
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: linear-gradient(170deg, rgba(14, 20, 37, 0.96), rgba(6, 9, 18, 0.97));
  box-shadow: 0 40px 110px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  overflow: hidden;
  animation: search-in 0.26s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.search__bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 18px;
  height: 64px;
  flex: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.search__bar-icon {
  color: var(--amber);
  flex: none;
}
.search__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: #f5f1e7;
  font-family: var(--font-sans);
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 0.005em;
}
.search__input::placeholder {
  color: #6f7c96;
  font-weight: 430;
}
.search__esc {
  flex: none;
  height: 26px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: rgba(255, 255, 255, 0.04);
  color: #8996b0;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}
.search__esc:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.search__tabs {
  display: flex;
  gap: 4px;
  padding: 10px 14px;
  flex: none;
  overflow-x: auto;
  border-bottom: 1px solid rgba(255, 255, 255, 0.065);
  scrollbar-width: none;
}
.search__tabs::-webkit-scrollbar {
  display: none;
}
.search__tab {
  flex: none;
  height: 30px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: #8c99b3;
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.015em;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease;
}
.search__tab:hover {
  color: #eae7de;
  background: rgba(255, 255, 255, 0.05);
}
.search__tab.is-active {
  color: var(--amber-bright);
  border-color: rgba(246, 193, 119, 0.28);
  background: rgba(246, 193, 119, 0.1);
}

.search__list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 10px 10px;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.16) transparent;
  overscroll-behavior: contain;
}
.search__list::-webkit-scrollbar {
  width: 6px;
}
.search__list::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
  border-radius: 10px;
}
.search__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px 7px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #6e7b95;
}
.search__keys {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  letter-spacing: 0.06em;
}
.search__keys kbd {
  display: inline-grid;
  place-items: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  font-family: var(--font-mono);
  font-size: 8.5px;
  color: #9ca8c0;
}

.search-result {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 9px 10px;
  border: 1px solid transparent;
  border-radius: 14px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.search-result + .search-result {
  margin-top: 1px;
}
.search-result.is-active {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.09);
}
.search-result.is-active :deep(.glyph) {
  transform: scale(1.04);
}
.search-result__copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.search-result__copy strong {
  font-size: 13px;
  font-weight: 620;
  letter-spacing: 0.006em;
  color: #f1ede4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.search-result__copy small {
  font-size: 11px;
  color: #7f8ca6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.search-result__side {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  max-width: 44%;
}
.search-result__cat {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #76839d;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.search-result__where {
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.04em;
  color: var(--amber);
  white-space: nowrap;
}
.search-result__where.is-below {
  color: #5e6b84;
}

.search__empty {
  padding: 34px 22px 40px;
  text-align: center;
}
.search__empty p {
  margin: 0 0 8px;
  font-family: var(--font-serif);
  font-size: 25px;
  color: #e8e4d9;
}
.search__empty small {
  display: block;
  max-width: 380px;
  margin: 0 auto;
  font-size: 12px;
  line-height: 1.6;
  color: #7f8ca6;
}

.search__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex: none;
  padding: 11px 20px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #69768f;
}
.search__foot > span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.foot-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #93e3a6;
  box-shadow: 0 0 7px rgba(147, 227, 166, 0.6);
}
.search__foot-sep {
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #69768f;
}

@keyframes search-in {
  from {
    opacity: 0;
    transform: translateY(-12px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@media (max-width: 640px) {
  .search-backdrop {
    padding: 12px 8px 8px;
  }
  .search {
    max-height: calc(100dvh - 20px);
    border-radius: 20px;
  }
  .search__bar {
    height: 56px;
    padding: 0 14px;
  }
  .search__input {
    font-size: 15px;
  }
  .search__keys {
    display: none;
  }
  .search-result__side {
    max-width: 36%;
  }
  .search-result__cat {
    display: none;
  }
  .search__foot {
    padding: 10px 16px;
  }
}
</style>
