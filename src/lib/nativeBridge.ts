import * as THREE from 'three';
import { getScreenAngle } from './sensors';

/**
 * Bridge between the Android VR wrapper (OpenSkyAndroid) and the web app.
 *
 * Native side streams:
 *   - `__openSkyNativeOrientation(x, y, z, w)` — Android rotation-vector quaternion (device → Android ENU world)
 *   - back button / VR trigger callbacks invoked on `window.__openSkyExitVR()` / `window.__openSkyVRTrigger()`
 *
 * The web app calls native methods on `window.OpenSkyAndroid` when present.
 */

export interface NativeOrientationSample {
  x: number;
  y: number;
  z: number;
  w: number;
  at: number;
}

export interface NativeBridgeHandlers {
  onEnterVR: () => void;
  onExitVR: () => void;
  onTrigger: () => void;
  /** Android Back button while not in VR: close overlays, return true when handled. */
  onBack: () => boolean;
}

/** Maps Android world axes (E, N, U) into Open Sky world axes (E, Up, S = −N). */
const Q_ANDROID_WORLD_TO_THREE = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _screenRoll = new THREE.Quaternion();

let nativeSample: NativeOrientationSample | null = null;
let handlers: NativeBridgeHandlers | null = null;
let installed = false;

type AndroidBridge = {
  setVR?: (active: boolean) => void;
  haptic?: () => void;
  setImmersive?: (enabled: boolean) => void;
  getDeviceInfo?: () => string;
  [key: string]: unknown;
};

function androidBridge(): AndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { OpenSkyAndroid?: AndroidBridge }).OpenSkyAndroid;
  return b && typeof b === 'object' ? b : null;
}

export function hasNativeBridge(): boolean {
  return androidBridge() !== null;
}

export function nativeCall(method: keyof AndroidBridge, ...args: unknown[]): boolean {
  const bridge = androidBridge();
  if (!bridge) return false;
  const fn = bridge[method];
  if (typeof fn !== 'function') return false;
  try {
    (fn as (...a: unknown[]) => unknown).apply(bridge, args);
    return true;
  } catch {
    return false;
  }
}

/**
 * Convert an Android ENU quaternion [x, y, z, w] into a Three.js camera quaternion for our world.
 *
 * The Android rotation vector is reported relative to the device's natural (portrait) axes, while
 * the page is rendered in the current display orientation. Rotate about the camera's local Z axis
 * by the display angle so that in landscape (2D rotation or forced VR landscape) the camera's
 * "up" follows the screen's logical top instead of the phone's short edge (which would roll the
 * horizon 90°). Mirrors the `-screenAngle` roll applied in sensors.ts for browser orientation events.
 */
export function nativeQuaternionToCamera(
  x: number,
  y: number,
  z: number,
  w: number,
  out = new THREE.Quaternion(),
  screenAngleDeg: number = getScreenAngle(),
): THREE.Quaternion {
  out.set(x, y, z, w).premultiply(Q_ANDROID_WORLD_TO_THREE);
  const angle = Number.isFinite(screenAngleDeg) ? ((screenAngleDeg % 360) + 360) % 360 : 0;
  if (angle !== 0) {
    out.multiply(_screenRoll.setFromAxisAngle(Z_AXIS, -angle * THREE.MathUtils.DEG2RAD));
  }
  return out;
}

/** Latest native orientation sample if it is fresh enough, else null. Times use performance.now(). */
export function getNativeOrientation(maxAgeMs = 700): NativeOrientationSample | null {
  if (!nativeSample) return null;
  if (performance.now() - nativeSample.at > maxAgeMs) return null;
  return nativeSample;
}

export function setupNativeBridge(h: NativeBridgeHandlers) {
  if (typeof window === 'undefined') return;
  handlers = h;
  const w = window as unknown as Record<string, unknown>;
  w.__openSkyNativeOrientation = (x: number, y: number, z: number, qw: number) => {
    const nx = Number(x);
    const ny = Number(y);
    const nz = Number(z);
    const nw = Number(qw);
    if (![nx, ny, nz, nw].every(Number.isFinite)) return;
    nativeSample = { x: nx, y: ny, z: nz, w: nw, at: performance.now() };
  };
  w.__openSkyExitVR = () => {
    handlers?.onExitVR();
  };
  w.__openSkyVRTrigger = () => {
    handlers?.onTrigger();
  };
  w.__openSkyEnterVRFromNative = () => {
    handlers?.onEnterVR();
  };
  w.__openSkyHandleBack = () => {
    return handlers?.onBack ? handlers.onBack() : false;
  };
  installed = true;
}

export function isNativeBridgeInstalled(): boolean {
  return installed;
}

/** Only for tests/diagnostics: forget the last sensor sample. */
export function clearNativeOrientationForTest() {
  nativeSample = null;
}
