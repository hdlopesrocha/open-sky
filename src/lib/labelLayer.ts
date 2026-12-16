import * as THREE from 'three';
import type { Layers, SkyObject } from '../types';
import { D2R } from './astro';

interface LabelCallbacks {
  onSelect: (id: string) => void;
  onActivate: (id: string) => void;
}

interface Entry {
  obj: SkyObject;
  root: HTMLDivElement;
  textEl: HTMLSpanElement;
  nameEl: HTMLSpanElement;
  metaEl: HTMLSpanElement;
  metaText: string;
  w: number;
  h: number;
  shown: boolean;
  lastLift: number;
  lastColor: string;
  tmp: { x: number; y: number; ok: boolean };
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const META_MODE: Record<string, string> = {
  sun: '',
  body: 'mag',
  dso: 'catalog',
  small: 'category',
  star: '',
  satellite: '',
  constellation: '',
};

const HORIZON_NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const HORIZON_PRIMARY = new Set(['N', 'E', 'S', 'W']);

function fmtMag(mag: number | null | undefined): string {
  if (mag == null || !Number.isFinite(mag)) return '';
  const s = mag < 0 ? `−${Math.abs(mag).toFixed(1)}` : `+${mag.toFixed(1)}`;
  return `${s} mag`;
}

function metaFor(obj: SkyObject): string {
  switch (META_MODE[obj.labelMode]) {
    case 'mag':
      return fmtMag(obj.mag);
    case 'catalog': {
      const dso = obj.meta?.dso;
      if (!dso) return '';
      return dso.name !== dso.id ? dso.id : '';
    }
    case 'category':
      return obj.category === 'Asteroid' || obj.category === 'Dwarf planet' || obj.category === 'Near-Earth asteroid'
        ? obj.category
        : '';
    default:
      return '';
  }
}

export class LabelLayer {
  private root: HTMLElement;
  private entries = new Map<string, Entry>();
  private sorted: Entry[] = [];
  private callbacks: LabelCallbacks;
  private reticle: HTMLDivElement;
  private horizonMarks: { el: HTMLDivElement; dir: [number, number, number]; primary: boolean }[] = [];
  private lastSelectedId: string | null = null;
  private lastChromeOn = false;

  constructor(root: HTMLElement, callbacks: LabelCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    // Selected-object reticle
    this.reticle = document.createElement('div');
    this.reticle.className = 'sky-reticle';
    for (let i = 0; i < 4; i++) {
      const corner = document.createElement('span');
      corner.className = `sky-reticle__corner sky-reticle__corner--${i}`;
      this.reticle.appendChild(corner);
    }
    this.reticle.style.display = 'none';
    root.appendChild(this.reticle);

    // Horizon compass marks
    for (let i = 0; i < 8; i++) {
      const azDeg = i * 45;
      const az = azDeg * D2R;
      const alt = 0.5 * D2R;
      const dir: [number, number, number] = [Math.cos(alt) * Math.sin(az), Math.sin(alt), -Math.cos(alt) * Math.cos(az)];
      const el = document.createElement('div');
      const primary = HORIZON_PRIMARY.has(HORIZON_NAMES[i]);
      el.className = `horizon-mark${primary ? ' horizon-mark--primary' : ''}`;
      el.innerHTML = `<span class="horizon-mark__tick"></span><span class="horizon-mark__label">${HORIZON_NAMES[i]}</span>`;
      el.style.display = 'none';
      root.appendChild(el);
      this.horizonMarks.push({ el, dir, primary });
    }
  }

  invalidateSizes() {
    for (const e of this.entries.values()) {
      e.w = 0;
      e.h = 0;
    }
  }

  private createEntry(obj: SkyObject): Entry {
    const root = document.createElement('div');
    root.className = `sky-label sky-label--${obj.labelMode}`;
    root.dataset.id = obj.id;
    if (obj.kind === 'galaxy' || obj.kind === 'nebula' || obj.kind === 'cluster' || obj.kind === 'dso') {
      root.classList.add(`sky-label--dso-${obj.kind}`);
    }
    if (obj.labelMode === 'small') root.classList.add('sky-label--smallbody');
    if (obj.color) root.style.setProperty('--label-color', obj.color);

    const dot = document.createElement('span');
    dot.className = 'sky-label__dot';
    const text = document.createElement('span');
    text.className = 'sky-label__text';
    const name = document.createElement('span');
    name.className = 'sky-label__name';
    name.textContent = obj.name;
    const meta = document.createElement('span');
    meta.className = 'sky-label__meta';
    text.appendChild(name);
    text.appendChild(meta);
    root.appendChild(dot);
    root.appendChild(text);

    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    root.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSelect(obj.id);
    });
    root.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      this.callbacks.onActivate(obj.id);
    });

    this.root.appendChild(root);
    return {
      obj,
      root,
      textEl: text,
      nameEl: name,
      metaEl: meta,
      metaText: '',
      w: 0,
      h: 0,
      shown: false,
      lastLift: -1,
      lastColor: obj.color || '',
      tmp: { x: 0, y: 0, ok: false },
    };
  }

  private measure(e: Entry) {
    if (e.w > 0 && e.h > 0) return;
    const prevDisplay = e.root.style.display;
    const prevVis = e.root.style.visibility;
    e.root.style.display = 'block';
    e.root.style.visibility = 'hidden';
    // Force layout while temporarily visible for measurement.
    e.w = e.textEl.offsetWidth || 60;
    e.h = e.textEl.offsetHeight || 18;
    e.root.style.display = prevDisplay || 'none';
    e.root.style.visibility = prevVis;
  }

  private layerAllows(obj: SkyObject, layers: Layers): boolean {
    if (!obj.layer) return true;
    return !!layers[obj.layer];
  }

  /** Reconcile label DOM with the current object list and layer settings. */
  sync(objects: SkyObject[], layers: Layers, labelsVisible: boolean, selectedId: string | null) {
    const wanted = new Set<string>();
    for (const obj of objects) {
      if (!labelsVisible) continue;
      if (!this.layerAllows(obj, layers)) continue;
      wanted.add(obj.id);
      let e = this.entries.get(obj.id);
      if (!e) {
        e = this.createEntry(obj);
        this.entries.set(obj.id, e);
      }
      e.obj = obj;
      if (e.nameEl.textContent !== obj.name) e.nameEl.textContent = obj.name;
      const meta = metaFor(obj);
      if (meta !== e.metaText) {
        e.metaText = meta;
        e.metaEl.textContent = meta;
        e.metaEl.style.display = meta ? '' : 'none';
        e.w = 0;
        e.h = 0;
      }
      // Keep label color in sync with object updates (only touch the DOM when it changed).
      if (obj.color && obj.color !== e.lastColor) {
        e.lastColor = obj.color;
        e.root.style.setProperty('--label-color', obj.color);
      }
      if (e.root.dataset.kind !== obj.kind) {
        if (e.root.dataset.kind) e.root.classList.remove(`sky-label--dso-${e.root.dataset.kind}`);
        e.root.dataset.kind = obj.kind;
        if (obj.kind === 'galaxy' || obj.kind === 'nebula' || obj.kind === 'cluster' || obj.kind === 'dso') {
          e.root.classList.add(`sky-label--dso-${obj.kind}`);
        }
      }
    }

    // Remove stale entries
    for (const [id, e] of this.entries) {
      if (!wanted.has(id)) {
        e.root.remove();
        this.entries.delete(id);
      }
    }

    // Rebuild sorted list (selected first, then priority desc)
    const list = [...this.entries.values()];
    list.sort((a, b) => {
      if (a.obj.id === selectedId) return -1;
      if (b.obj.id === selectedId) return 1;
      return b.obj.priority - a.obj.priority;
    });
    this.sorted = list;
    this.lastSelectedId = selectedId;
  }

  private projectDir(
    dir: [number, number, number],
    camera: THREE.PerspectiveCamera,
    forward: THREE.Vector3,
    width: number,
    height: number,
    v: THREE.Vector3,
  ): { x: number; y: number; ok: boolean } {
    const dot = dir[0] * forward.x + dir[1] * forward.y + dir[2] * forward.z;
    if (dot <= 0.02) return { x: 0, y: 0, ok: false };
    v.set(dir[0], dir[1], dir[2]).multiplyScalar(100).project(camera);
    const x = (v.x * 0.5 + 0.5) * width;
    const y = (-v.y * 0.5 + 0.5) * height;
    return { x, y, ok: Number.isFinite(x) && Number.isFinite(y) };
  }

  /**
   * Called every animation frame. Projects labels, resolves collisions, positions the selected reticle
   * and horizon compass marks.
   */
  update(
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    showChrome: boolean,
    labelsVisible: boolean,
    selectedId: string | null,
  ) {
    const _fwd = _tmpFwd;
    const _v = _tmpVec;
    camera.getWorldDirection(_fwd);
    const fov = camera.fov;

    // If chrome is off (intro) or labels are disabled, hide everything quickly.
    if (!showChrome) {
      if (this.lastChromeOn) {
        for (const e of this.sorted) {
          if (e.shown) {
            e.root.style.display = 'none';
            e.root.classList.remove('is-shown', 'is-selected');
            e.shown = false;
          }
        }
        this.reticle.style.display = 'none';
        for (const m of this.horizonMarks) m.el.style.display = 'none';
        this.lastChromeOn = false;
      }
      return;
    }
    this.lastChromeOn = true;

    // Hide all labels if master label switch is off.
    if (!labelsVisible) {
      for (const e of this.sorted) {
        if (e.shown) {
          e.root.style.display = 'none';
          e.root.classList.remove('is-shown', 'is-selected');
          e.shown = false;
        }
      }
      this.reticle.style.display = 'none';
      for (const m of this.horizonMarks) m.el.style.display = 'none';
      return;
    }

    const selectedEntry = selectedId ? this.entries.get(selectedId) : undefined;
    if (selectedId !== this.lastSelectedId) {
      // selection changed since sync; make sure sorted has selected first
      this.lastSelectedId = selectedId;
      this.sorted.sort((a, b) => {
        if (a.obj.id === selectedId) return -1;
        if (b.obj.id === selectedId) return 1;
        return b.obj.priority - a.obj.priority;
      });
    }

    // 1) Project all entries once
    for (const e of this.sorted) {
      const p = this.projectDir(e.obj.dir, camera, _fwd, width, height, _v);
      e.tmp.x = p.x;
      e.tmp.y = p.y;
      e.tmp.ok = p.ok;
    }

    const placed: Rect[] = [];
    let placedCount = 0;
    const maxLabels = width < 700 ? 20 : 34;
    const margin = 6;
    const pad = 4;
    const halfFov = (fov * D2R) / 2;
    const pxPerRad = height / (2 * Math.tan(halfFov));

    const place = (e: Entry, isSelected: boolean): boolean => {
      const obj = e.obj;
      if (!e.tmp.ok) return false;
      if (!isSelected && obj.minFov && obj.minFov > 0 && fov > obj.minFov + 0.6) return false;
      if (!isSelected && placedCount >= maxLabels) return false;

      let lift = 13;
      if (obj.group === 'solar' && obj.labelMode === 'body') {
        const diameter = obj.displayDiameter ?? 0.4;
        const radPx = Math.tan((diameter * D2R) / 2) * pxPerRad;
        lift = Math.min(Math.max(radPx, 7), height * 0.42) + 13;
      } else if (obj.labelMode === 'dso' || obj.labelMode === 'small' || obj.labelMode === 'star') {
        lift = 13;
      }

      this.measure(e);
      const isCon = obj.labelMode === 'constellation';
      let rect: Rect;
      if (isCon) {
        rect = { x: e.tmp.x - e.w / 2, y: e.tmp.y - e.h / 2, w: e.w, h: e.h };
      } else {
        rect = { x: e.tmp.x - e.w / 2, y: e.tmp.y - lift - e.h, w: e.w, h: e.h };
      }

      const inside =
        rect.x >= margin &&
        rect.y >= margin &&
        rect.x + rect.w <= width - margin &&
        rect.y + rect.h <= height - margin;
      if (!isSelected && !inside) return false;

      if (!isSelected) {
        for (const r of placed) {
          if (
            rect.x < r.x + r.w + pad &&
            rect.x + rect.w + pad > r.x &&
            rect.y < r.y + r.h + pad - 1 &&
            rect.y + rect.h + pad - 1 > r.y
          ) {
            return false;
          }
        }
      }
      placed.push(rect);
      placedCount++;

      e.root.style.display = 'block';
      const sx = Math.round(e.tmp.x * 10) / 10;
      const sy = Math.round(e.tmp.y * 10) / 10;
      e.root.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
      const liftRounded = Math.round(lift);
      if (liftRounded !== e.lastLift) {
        e.lastLift = liftRounded;
        e.root.style.setProperty('--lift', `${liftRounded}px`);
      }
      if (!e.shown) {
        e.root.classList.add('is-shown');
        e.shown = true;
      }
      if (isSelected !== e.root.classList.contains('is-selected')) {
        e.root.classList.toggle('is-selected', isSelected);
      }
      return true;
    };

    // 2) Selected object always gets first pick
    let selectedVisible = false;
    let selectedScreen: { x: number; y: number; liftRad: number } | null = null;
    if (selectedEntry) {
      const obj = selectedEntry.obj;
      if (selectedEntry.tmp.ok) {
        const p = this.projectDir(obj.dir, camera, _fwd, width, height, _v);
        const diameter = obj.displayDiameter ?? 0.4;
        selectedScreen = {
          x: p.x,
          y: p.y,
          liftRad: Math.tan((diameter * D2R) / 2) * pxPerRad,
        };
        if (place(selectedEntry, true)) {
          selectedVisible = true;
        }
      }
    }

    // 3) Everyone else by priority
    for (const e of this.sorted) {
      if (e === selectedEntry) continue;
      if (e.obj.id === selectedId) continue;
      const ok = place(e, false);
      if (!ok && e.shown) {
        e.root.style.display = 'none';
        e.root.classList.remove('is-shown', 'is-selected');
        e.shown = false;
      }
    }

    // 4) Reticle around selected object
    if (selectedVisible && selectedScreen) {
      let size = 34;
      if (selectedEntry) {
        if (selectedEntry.obj.labelMode === 'body' || selectedEntry.obj.labelMode === 'dso') {
          size = Math.max(34, selectedScreen.liftRad * 2 + 26);
        }
        if (selectedEntry.obj.labelMode === 'constellation') size = 52;
      }
      this.reticle.style.display = 'block';
      this.reticle.style.width = `${size}px`;
      this.reticle.style.height = `${size}px`;
      this.reticle.style.transform = `translate3d(${selectedScreen.x - size / 2}px, ${selectedScreen.y - size / 2}px, 0)`;
    } else {
      this.reticle.style.display = 'none';
    }

    // 5) Horizon compass marks
    for (const m of this.horizonMarks) {
      const p = this.projectDir(m.dir, camera, _fwd, width, height, _v);
      const show = p.ok && p.x > 8 && p.x < width - 8 && p.y > 20 && p.y < height - 20;
      if (show) {
        if (m.el.style.display === 'none') m.el.style.display = 'flex';
        m.el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
      } else if (m.el.style.display !== 'none') {
        m.el.style.display = 'none';
      }
    }
  }
}

const _tmpVec = new THREE.Vector3();
const _tmpFwd = new THREE.Vector3();
