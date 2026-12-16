import { Euler, Quaternion, Vector3 } from 'three';
import { isSecureForSensors } from './geo';
import { norm360 } from './astro';

export interface OrientationSample {
  alpha: number;
  beta: number;
  gamma: number;
  absolute: boolean;
  compassHeading: number | null;
  screenAngle: number;
  at: number;
}

export type MotionPermissionResult =
  | { ok: true }
  | { ok: false; reason: 'unsupported' | 'denied' | 'insecure' | 'no-events' };

/** Current display rotation in degrees (0, 90, 180, 270; may be negative in legacy browsers). */
export function getScreenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const so = window.screen?.orientation;
  if (so && typeof so.angle === 'number' && Number.isFinite(so.angle)) return so.angle;
  const o = (window as unknown as { orientation?: number }).orientation;
  return typeof o === 'number' && Number.isFinite(o) ? o : 0;
}

function hasOrientationValues(e: DeviceOrientationEvent): boolean {
  return e.alpha != null || e.beta != null || e.gamma != null;
}

/** Convert W3C device orientation angles into a camera quaternion for our east/up/south world. */
export function orientationSampleToQuaternion(
  sample: OrientationSample,
  screenAngleDeg: number = sample.screenAngle,
): [number, number, number, number] {
  const zee = new Vector3(0, 0, 1);
  const euler = new Euler();
  const q0 = new Quaternion();
  const q1 = new Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const q = new Quaternion();

  // Compass heading (clockwise from true north) maps to alpha = -heading in our camera convention.
  const alphaDeg =
    sample.compassHeading != null && Number.isFinite(sample.compassHeading)
      ? norm360(360 - sample.compassHeading)
      : norm360(sample.alpha);
  const rawOrient = Number.isFinite(screenAngleDeg) ? screenAngleDeg : 0;
  const orient = ((rawOrient % 360) + 360) % 360;

  euler.set(
    (sample.beta || 0) * (Math.PI / 180),
    alphaDeg * (Math.PI / 180),
    -(sample.gamma || 0) * (Math.PI / 180),
    'YXZ',
  );
  q.setFromEuler(euler);
  q.multiply(q1);
  q.multiply(q0.setFromAxisAngle(zee, -orient * (Math.PI / 180)));
  return [q.x, q.y, q.z, q.w];
}

/**
 * Listens to absolute + relative device orientation and motion events.
 * iOS permission must be requested synchronously from a user gesture.
 */
export class OrientationTracker {
  private abs: OrientationSample | null = null;
  private rel: OrientationSample | null = null;
  private started = false;
  private motionSeen = 0;
  permissionRequested = false;
  latest: OrientationSample | null = null;
  lastEventAt = 0;
  eventCount = 0;

  get supported(): boolean {
    return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  }

  async requestPermission(): Promise<MotionPermissionResult> {
    if (!this.supported) return { ok: false, reason: 'unsupported' };
    if (!isSecureForSensors()) return { ok: false, reason: 'insecure' };
    const D = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied' | 'default'>;
    };
    const M = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceMotionEvent;
    // Call both requests immediately while the user gesture is still active.
    const orientationReq: Promise<string> =
      typeof D.requestPermission === 'function'
        ? D.requestPermission().catch(() => 'denied')
        : Promise.resolve('granted');
    const motionReq: Promise<string> =
      M && typeof M.requestPermission === 'function'
        ? M.requestPermission().catch(() => 'granted')
        : Promise.resolve('granted');
    const [o] = await Promise.all([orientationReq, motionReq]);
    this.permissionRequested = true;
    if (o !== 'granted') return { ok: false, reason: 'denied' };
    return { ok: true };
  }

  start() {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    window.addEventListener('deviceorientationabsolute', this.handleAbsolute as EventListener, true);
    window.addEventListener('deviceorientation', this.handleRelative as EventListener, true);
    window.addEventListener('devicemotion', this.handleMotion as EventListener, true);
  }

  stop() {
    if (!this.started) return;
    this.started = false;
    window.removeEventListener('deviceorientationabsolute', this.handleAbsolute as EventListener, true);
    window.removeEventListener('deviceorientation', this.handleRelative as EventListener, true);
    window.removeEventListener('devicemotion', this.handleMotion as EventListener, true);
  }

  private makeSample(e: DeviceOrientationEvent, absolute: boolean): OrientationSample {
    const wh = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
    const compassHeading = typeof wh === 'number' && Number.isFinite(wh) && wh >= 0 ? wh : null;
    return {
      alpha: e.alpha ?? 0,
      beta: e.beta ?? 0,
      gamma: e.gamma ?? 0,
      absolute: absolute || compassHeading != null,
      compassHeading,
      screenAngle: getScreenAngle(),
      at: performance.now(),
    };
  }

  private accept(sample: OrientationSample, absolute: boolean) {
    const now = performance.now();
    if (absolute) this.abs = sample;
    else this.rel = sample;
    const chosen =
      this.abs && now - this.abs.at < 1200 ? this.abs : this.rel && now - this.rel.at < 1200 ? this.rel : sample;
    this.latest = chosen;
    this.lastEventAt = now;
    this.eventCount++;
  }

  private handleAbsolute = (e: DeviceOrientationEvent) => {
    if (!hasOrientationValues(e)) return;
    this.accept(this.makeSample(e, true), true);
  };

  private handleRelative = (e: DeviceOrientationEvent) => {
    if (!hasOrientationValues(e)) return;
    const sample = this.makeSample(e, !!e.absolute);
    this.accept(sample, sample.absolute);
  };

  private handleMotion = () => {
    this.motionSeen++;
  };

  get hasMotionEvents() {
    return this.motionSeen > 0;
  }
}

/** Wait until orientation data arrives or the timeout expires. */
export function waitForOrientation(tracker: OrientationTracker, timeoutMs = 1600): Promise<boolean> {
  if (tracker.latest) return Promise.resolve(true);
  return new Promise((resolve) => {
    const start = performance.now();
    const tick = () => {
      if (tracker.latest) {
        resolve(true);
      } else if (performance.now() - start >= timeoutMs) {
        resolve(false);
      } else {
        setTimeout(tick, 50);
      }
    };
    tick();
  });
}

export const orientationTracker = new OrientationTracker();
