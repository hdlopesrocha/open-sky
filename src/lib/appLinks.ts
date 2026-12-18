/**
 * Public links and version metadata for the companion Android app.
 *
 * Release builds are distributed through GitHub Releases using the standard
 * asset names `OpenSkyVR-vX.Y.Z.apk` (immutable) and `OpenSkyVR-latest.apk`
 * (byte-identical latest alias). The default download URL always resolves to
 * the latest alias of the newest stable release (GitHub excludes drafts and
 * prereleases from `releases/latest`). Override with `VITE_ANDROID_APK_URL`
 * when self-hosting the APK elsewhere.
 */
export const ANDROID_RELEASES_URL = 'https://github.com/hdlopesrocha/open-sky/releases';
export const ANDROID_APK_URL: string =
  (import.meta.env.VITE_ANDROID_APK_URL as string | undefined)?.trim() ||
  `${ANDROID_RELEASES_URL}/latest/download/OpenSkyVR-latest.apk`;

/** Injected at build time from package.json — bump with `make version-bump VERSION=x.y.z`. */
export const APP_VERSION = __APP_VERSION__;
export const ANDROID_APP_VERSION = APP_VERSION;
export const ANDROID_APK_SIZE = '~13 MB';
