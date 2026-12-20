import * as THREE from 'three';
import type { SkyObject } from '../types';
import {
  formatAlt,
  formatAz,
  formatDistanceAu,
  formatKm,
  formatLightYears,
  formatMag1,
} from './format';

export interface VrLabelVisual {
  texture: THREE.CanvasTexture;
  aspect: number;
  heightDeg: number;
  priority: number;
}

export interface VrCardData {
  name: string;
  category: string;
  subtitle: string;
  stats: string[];
  description: string;
  accent: string;
  tag: string;
  tagLive: boolean;
}

/** Canvas dimensions of the in-VR info card; shared with the world-anchored close button mesh. */
export const VR_CARD_CANVAS = { width: 1024, height: 512 } as const;

/** Close button geometry in card canvas pixels (top-right corner). */
export const VR_CARD_CLOSE = { sizePx: 96, marginPx: 34 } as const;

const FONT_SANS = "'Manrope Variable', Manrope, system-ui, sans-serif";
const FONT_SERIF = "'Instrument Serif', Georgia, serif";
const FONT_MONO = "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace";

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function shortMeta(obj: SkyObject): string {
  switch (obj.labelMode) {
    case 'body':
      if (obj.id === 'sun') return 'G2V star';
      return obj.mag != null ? `${formatMag1(obj.mag)} mag` : '';
    case 'small':
      return obj.category.replace('Near-Earth asteroid', 'NEA').toUpperCase();
    case 'dso': {
      const dso = obj.meta?.dso;
      if (!dso) return '';
      return dso.name !== dso.id ? dso.id : '';
    }
    case 'star':
      return obj.meta?.star?.desig || '';
    default:
      return '';
  }
}

function labelColor(obj: SkyObject): string {
  if (obj.group === 'solar') return '#f7f1e4';
  if (obj.group === 'constellation') return '#b8c9ec';
  return obj.color || '#f6c177';
}

/**
 * Draw a crisp label for one world object. Used as a Three.js Sprite texture inside VR eyes
 * so labels get stereo parallax and lens distortion together with the sky.
 */
export function makeVrLabelVisual(obj: SkyObject): VrLabelVisual {
  const isCon = obj.labelMode === 'constellation';
  const isSat = obj.labelMode === 'satellite';
  const color = labelColor(obj);
  const meta = isCon ? '' : shortMeta(obj);
  const showMarker = obj.labelMode === 'star' || obj.labelMode === 'dso' || obj.labelMode === 'small';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  if (isCon) {
    const text = obj.name.toUpperCase();
    ctx.font = `italic 400 46px ${FONT_SERIF}`;
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '5px';
    } catch {
      /* older engines */
    }
    const tw = Math.ceil(ctx.measureText(text).width);
    canvas.width = Math.max(32, tw + 64);
    canvas.height = 88;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `italic 400 46px ${FONT_SERIF}`;
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '5px';
    } catch {
      /* ignore */
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(190,210,248,0.86)';
    ctx.fillText(text, canvas.width / 2 + 2, canvas.height / 2 + 2);
    return finishVrLabelVisual(canvas, 3.05, obj.priority - 28);
  }

  const H = 86;
  const nameFont = isSat ? `550 36px ${FONT_MONO}` : `670 47px ${FONT_SANS}`;
  const metaFont = `550 24px ${FONT_MONO}`;
  const ls = isSat ? '1.5px' : '0px';
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = ls;
  } catch {
    /* ignore */
  }
  ctx.font = nameFont;
  const nameW = ctx.measureText(obj.name).width;
  ctx.font = metaFont;
  const metaW = meta ? ctx.measureText(meta).width : 0;
  const markerW = showMarker ? 32 : 0;
  const gap = meta ? 16 : 0;
  const padX = 27;
  const W = Math.ceil(padX * 2 + markerW + nameW + gap + metaW);
  canvas.width = Math.max(48, W);
  canvas.height = H;
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = ls;
  } catch {
    /* ignore */
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Pill backdrop
  roundRectPath(ctx, 4, 8, canvas.width - 8, H - 16, 35);
  const grad = ctx.createLinearGradient(0, 6, 0, H - 6);
  grad.addColorStop(0, 'rgba(13,20,37,0.88)');
  grad.addColorStop(1, 'rgba(5,8,17,0.86)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(255,255,255,0.19)';
  ctx.stroke();

  let x = padX;
  const midY = H / 2 + 2;

  if (showMarker) {
    const mx = x + 10;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3.2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    if (obj.labelMode === 'dso') {
      if (obj.kind === 'galaxy') {
        ctx.translate(mx, midY);
        ctx.rotate(-0.45);
        ctx.beginPath();
        ctx.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (obj.kind === 'nebula') {
        ctx.translate(mx, midY);
        ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-7.5, -7.5, 15, 15);
      } else if (obj.kind === 'cluster') {
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(mx, midY, 11.5, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(mx, midY, 8.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (obj.labelMode === 'small') {
      ctx.translate(mx, midY);
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = 0.8;
      ctx.fillRect(-6.5, -6.5, 13, 13);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-6.5, -6.5, 13, 13);
    } else {
      ctx.beginPath();
      ctx.arc(mx, midY, 6.5, 0, Math.PI * 2);
      ctx.globalAlpha = 0.55;
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(mx, midY, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    x += markerW;
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = nameFont;
  ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 6;
  ctx.fillText(obj.name, x, midY - (meta ? 1 : 0));
  x += nameW + gap;
  if (meta) {
    ctx.font = metaFont;
    ctx.fillStyle = obj.group === 'solar' ? '#f6c177' : color;
    ctx.globalAlpha = 0.82;
    ctx.fillText(meta, x, midY + 2);
    ctx.globalAlpha = 1;
  }

  const heightDeg = obj.labelMode === 'body' ? 3.0 : isSat ? 2.9 : obj.labelMode === 'small' ? 2.75 : 2.75;
  return finishVrLabelVisual(canvas, heightDeg, obj.priority);
}

function finishVrLabelVisual(canvas: HTMLCanvasElement, heightDeg: number, priority: number): VrLabelVisual {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return {
    texture,
    aspect: canvas.width / canvas.height,
    heightDeg,
    priority,
  };
}

/** Compose concise, live values for the in-VR card from the current SkyObject. */
export function getVrCardData(obj: SkyObject): VrCardData {
  const stats: string[] = [`ALT ${formatAlt(obj.alt)}`, `AZ ${formatAz(obj.az)}`];
  let subtitle = obj.subtitle || obj.category;
  if (obj.group === 'solar') {
    stats.push(`MAG ${formatMag1(obj.mag)}`);
    if (obj.id === 'moon') {
      stats.push(`DIST ${formatKm(obj.distanceKm, 0)}`);
      stats.push((obj.meta?.phaseName || `${Math.round((obj.phaseFraction ?? 0) * 100)}% lit`).toUpperCase());
    } else {
      stats.push(`DIST ${formatDistanceAu(obj.distanceAu)}`);
      stats.push(`SIZE ${obj.angularDiameter != null ? obj.angularDiameter.toFixed(2) + '°' : '—'}`);
    }
  } else if (obj.group === 'star') {
    const s = obj.meta?.star;
    stats.push(`MAG ${formatMag1(obj.mag)}`);
    if (s?.dist != null) stats.push(`DIST ${formatLightYears(s.dist)}`);
    if (s?.spect) stats.push(s.spect.toUpperCase());
  } else if (obj.group === 'deepsky') {
    const d = obj.meta?.dso;
    stats.push(`MAG ${formatMag1(obj.mag)}`);
    if (d?.distance) stats.push(`DIST ${formatLightYears(d.distance)}`);
    if (d?.dim) stats.push(`SIZE ${d.dim}′`);
  } else if (obj.group === 'constellation') {
    const c = obj.meta?.constellation;
    if (c) {
      stats.push(c.dec >= 0 ? 'NORTHERN SKY' : 'SOUTHERN SKY');
      stats.push(`RA ${(c.ra / 15).toFixed(1)}h`);
    }
    subtitle = `${subtitle} · IAU 88`;
  } else if (obj.group === 'smallbody') {
    stats.push(obj.mag != null ? `MAG ${formatMag1(obj.mag)}` : 'KEPLER FALLBACK');
    stats.push(`DIST ${formatDistanceAu(obj.distanceAu)}`);
    stats.push(`SIZE ${obj.angularDiameter != null ? obj.angularDiameter.toFixed(2) + '″' : '—'}`);
  } else if (obj.group === 'satellite') {
    subtitle = `${obj.subtitle || 'Satellite'} · NORAD ${obj.meta?.satellite?.noradId ?? ''}`;
    stats.push(`RANGE ${formatKm(obj.meta?.rangeKm, 0)}`);
    stats.push(`SPEED ${(obj.meta?.speedKmS ?? 0).toFixed(2)} KM/S`);
    stats.push(`ORBIT ${formatKm(obj.meta?.satelliteAltitudeKm, 0)}`);
  }
  let tag = 'CATALOGUE';
  let tagLive = false;
  if (obj.group === 'solar' || obj.group === 'satellite') {
    tag = obj.live === false ? 'CACHED' : 'LIVE';
    tagLive = obj.live !== false;
  } else if (obj.group === 'smallbody') {
    tag = obj.live ? 'JPL LIVE' : 'KEPLER FALLBACK';
    tagLive = !!obj.live;
  } else if (obj.group === 'constellation') {
    tag = 'IAU 88';
  } else if (obj.group === 'deepsky') {
    tag = 'MESSIER';
  }
  return {
    name: obj.name,
    category: obj.category,
    subtitle,
    stats: stats.slice(0, 4),
    description: obj.description || '',
    accent: obj.color || '#f6c177',
    tag,
    tagLive,
  };
}

/** Draw the head-locked VR info card (1024 × 512) whenever the selected object or its live data changes. */
export function paintVrInfoCard(canvas: HTMLCanvasElement, data: VrCardData) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Panel
  roundRectPath(ctx, 6, 6, W - 12, H - 12, 44);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, 'rgba(16,24,46,0.95)');
  bg.addColorStop(1, 'rgba(5,8,17,0.96)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.17)';
  ctx.stroke();
  // Accent hairline across the top
  ctx.save();
  roundRectPath(ctx, 6, 6, W - 12, H - 12, 44);
  ctx.clip();
  const accent = ctx.createLinearGradient(0, 0, W, 0);
  accent.addColorStop(0, 'rgba(246,193,119,0.95)');
  accent.addColorStop(0.55, 'rgba(246,193,119,0.28)');
  accent.addColorStop(1, 'rgba(246,193,119,0)');
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 7);
  ctx.restore();

  // Keep the top-right corner clear for the world-anchored close button mesh.
  const closeLeft = W - VR_CARD_CLOSE.marginPx - VR_CARD_CLOSE.sizePx;
  const tagRight = closeLeft - 24;

  // Status tag at top right, left of the close button
  ctx.font = `600 22px ${FONT_MONO}`;
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '2px';
  } catch {
    /* ignore */
  }
  const tagW = ctx.measureText(data.tag).width;
  ctx.fillStyle = data.tagLive ? 'rgba(147,227,166,0.98)' : 'rgba(246,193,119,0.95)';
  ctx.beginPath();
  ctx.arc(tagRight - tagW - 20, 66, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = data.tagLive ? 'rgba(196,236,211,0.95)' : 'rgba(248,220,178,0.92)';
  ctx.fillText(data.tag, tagRight - tagW, 74);

  // Eyebrow category
  ctx.font = `650 27px ${FONT_MONO}`;
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '3px';
  } catch {
    /* ignore */
  }
  ctx.fillStyle = data.accent;
  const categoryMaxW = Math.max(200, tagRight - tagW - 34 - 52);
  ctx.fillText(data.category.toUpperCase(), 52, 74, categoryMaxW);

  // Title
  ctx.font = `400 96px ${FONT_SERIF}`;
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
  } catch {
    /* ignore */
  }
  ctx.fillStyle = '#f8f3e9';
  ctx.fillText(data.name, 46, 170, Math.max(260, tagRight - 46));

  // Subtitle
  ctx.font = `550 33px ${FONT_SANS}`;
  ctx.fillStyle = '#9aa8c1';
  ctx.fillText(data.subtitle, 52, 214, W - 104);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.11)';
  ctx.fillRect(52, 236, W - 104, 2.5);

  // Live stats row
  ctx.font = `550 31px ${FONT_MONO}`;
  ctx.fillStyle = '#f3efe6';
  ctx.fillText(data.stats.join('  ·  '), 52, 284, W - 104);

  // Description: at most two large lines, ellipsis when truncated
  const maxLines = 2;
  const words = data.description.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  ctx.font = `480 35px ${FONT_SANS}`;
  const maxWidth = W - 108;
  let line = '';
  let truncated = false;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      if (lines.length === maxLines - 1) {
        truncated = true;
        break;
      }
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) {
    if (truncated) {
      let clipped = line;
      while (clipped.length > 4 && ctx.measureText(`${clipped}…`).width > maxWidth) {
        clipped = clipped.slice(0, -1);
      }
      lines.push(`${clipped}…`);
    } else {
      lines.push(line);
    }
  }
  ctx.fillStyle = '#b7c2d7';
  let y = 340;
  for (const l of lines) {
    ctx.fillText(l, 52, y, maxWidth);
    y += 46;
  }

  // Footer hint
  ctx.font = `550 18px ${FONT_MONO}`;
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '2px';
  } catch {
    /* ignore */
  }
  ctx.fillStyle = 'rgba(246,193,119,0.68)';
  ctx.fillText('STARE AT × OR TRIGGER TO CLOSE  ·  LOOK AT A LABEL TO SELECT', 52, 482, W - 104);
}
