/**
 * Public links for the companion Android app.
 *
 * The signed release APK is published alongside the GitHub Pages site, so the
 * default works from the hosted web app, local dev and the Android shell alike.
 * Override with `VITE_ANDROID_APK_URL` when self-hosting the APK elsewhere.
 */
export const ANDROID_APK_URL: string =
  (import.meta.env.VITE_ANDROID_APK_URL as string | undefined)?.trim() ||
  'https://hdlopesrocha.github.io/open-sky/OpenSkyVR-release.apk';

export const ANDROID_APP_VERSION = '1.0.0';
export const ANDROID_APK_SIZE = '~13 MB';
