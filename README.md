# Open Sky

**The universe, exactly where you point.**

Open Sky is a real-time, sensor-driven planetarium built with **Vue 3 + TypeScript + Three.js**,
with **Cardboard stereo VR**, **AR camera passthrough** and a **native Android VR/AR app** (`android/`).
It turns a phone into a window on the universe: a real, complete **360° celestial sphere** (zenith to
nadir) built from NASA's all-sky map, live planets, Moon phases, Pluto, JPL-tracked asteroids,
planetary moons and CelesTrak satellites — all placed at their true positions for the observer's
location and time.

No account, no analytics, no build-time API keys.

---

## Quick start

```bash
npm install
npm run dev        # https://localhost:5173 if certs/ exist, else http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # Vite preview server (also proxies /api)
npm start          # self-hosted production server (dist + cached proxies), PORT default 4173
```

Requirements: Node 20+ (Node 22 recommended) and a modern browser with WebGL 2.

### Makefile (web + Android)

A root `Makefile` wraps all common tasks (run `make help` to list them):

| Target | What it does |
| --- | --- |
| `make install` | Install npm dependencies if `package.json`/lockfile changed |
| `make dev` | Start the Vite dev server on `0.0.0.0:5173` (HTTPS automatically when `certs/` exists) |
| `make dev-https` | Generate a self-signed cert if needed, then start the HTTPS dev server |
| `make typecheck` | `vue-tsc --noEmit` |
| `make build` | Type-check + production build into `dist/` |
| `make preview` | Vite preview server (`0.0.0.0:4173`) |
| `make serve` | Build and run `server.mjs` (uses HTTPS when `certs/` exists, else HTTP) |
| `make cert` | Generate `certs/server.crt` + `certs/server.key` (self-signed, localhost + hostname + LAN IPs) |
| `make https` | Generate the cert, build and serve `dist/` over HTTPS on `PORT` (default 4173) |
| `make cloc` | Lines-of-code report with `cloc` (excludes dependencies/build output) and total LOC |
| `make android-debug` | Build the web app + debug APK and copy it to `OpenSkyVR-debug.apk` |
| `make android-release` | Build the web app + signed release APK and copy it to `OpenSkyVR-release.apk` |
| `make gh-pages` | Build for GitHub Pages (`VITE_BASE=/open-sky/`) and publish the web app to the `gh-pages` branch (no APK files) |
| `make version` | Show the current `package.json` version and derived Android `versionCode` |
| `make version-bump VERSION=x.y.z` | Bump `package.json` + `package-lock.json` (web and Android read the version from it) |
| `make release-check` | Validate version/tag/CHANGELOG and type-check before tagging |
| `make release-notes` | Print the `CHANGELOG.md` section for the current version |
| `make android-install` | Build the debug APK, install and launch it via `adb` |
| `make android-lint` | Android lint for the debug variant |
| `make android-clean` | Clean Android Gradle build outputs |
| `make check` | Type-check + Android lint |
| `make clean` | Remove `dist/` and Android build outputs (keeps `certs/`) |
| `make all` | `build` + `android-debug` |

Useful overrides: `make https PORT=8443`, `CERT_DIR=...`, `JAVA_HOME=...`, `ANDROID_HOME=...`.
The Android targets auto-detect a local JDK fallback (`~/.jdks/jdk-21.0.13.1+2`) when `JAVA_HOME`
does not contain `javac`.

### HTTPS with a self-signed certificate

Motion sensors, geolocation and the AR camera require a **secure context** (HTTPS or `localhost`) on
phones. Open Sky ships a one-command local HTTPS workflow:

```bash
make cert          # or: npm run cert  /  bash scripts/gen-cert.sh
make https         # builds dist/ and serves https://0.0.0.0:4173 with the cert
```

`scripts/gen-cert.sh` creates `certs/server.key` + `certs/server.crt` (RSA 2048, SHA-256, SANs for
`localhost`, `127.0.0.1`, `::1`, the machine hostname and every non-loopback LAN IPv4 address, valid
825 days). Existing certificates are reused until 7 days before expiry; `FORCE=1 bash
scripts/gen-cert.sh` regenerates them.

- `server.mjs` (and `npm start`) automatically switches to HTTPS when `certs/server.key` and
  `certs/server.crt` exist, or when `SSL_KEY`/`SSL_CERT` point to custom PEM files. It prints the
  local and LAN `https://<ip>:4173` URLs on startup.
- The Vite dev and preview servers (`npm run dev`, `make dev`, `npm run preview`) also pick up the
  same cert automatically; force HTTPS with `VITE_HTTPS=1` or plain HTTP with `VITE_HTTPS=0`.
- `certs/` is git-ignored. Phones show a certificate warning once (self-signed) — accept it to
  continue. If you prefer a trusted certificate, use [mkcert](https://github.com/FiloSottile/mkcert)
  and drop `key.pem`/`cert.pem` in and pass `SSL_KEY=... SSL_CERT=...`.

Other deployment options (HTTPS automatic): Vercel/Netlify configs are included, or use a tunnel
(Cloudflare Tunnel, ngrok, localtunnel, …). For the installable Android app the wrapper supplies
sensors, location and camera natively, so no certificate is involved.

### GitHub Releases, versions & Pages

The web app is published at <https://hdlopesrocha.github.io/open-sky/>. Android releases are managed
on GitHub Releases:

- Latest release: <https://github.com/hdlopesrocha/open-sky/releases/latest>
- Latest signed APK: <https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk>
- Release history: <https://github.com/hdlopesrocha/open-sky/releases>

Pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`, which verifies the version and changelog,
builds the web app and a signed release APK (or uses the committed signed APK when signing secrets are
not configured), attaches the standard `OpenSkyVR-vX.Y.Z.apk` (versioned) and `OpenSkyVR-latest.apk`
(byte-identical latest alias) assets plus `OpenSkyVR-vX.Y.Z.apk.sha256`, and publishes the GitHub
Release. The app links to the latest-release asset from the welcome screen, the desktop top bar and the field guide
(**About → Take Open Sky with you**); override with `VITE_ANDROID_APK_URL` if you host the APK elsewhere.
APK downloads are served **only** from GitHub Releases — GitHub Pages publishes the web app alone and no
longer mirrors any APK.

`package.json` `version` is the single source of truth: Vite injects it into the web app as
`__APP_VERSION__`, and Gradle reads it for the Android `versionName` and derived `versionCode`
(`major*10000 + minor*100 + patch`). The full versioning and release protocol — SemVer rules, signing
secrets, checklist, prereleases, hotfixes and rollback — is documented in
[docs/RELEASING.md](docs/RELEASING.md).

```bash
make version-bump VERSION=1.1.0   # update package.json + package-lock.json
make release-check                # validate version/changelog + typecheck
make gh-pages                     # build dist/ with VITE_BASE=/open-sky/, add .nojekyll, push gh-pages
PUSH=0 make gh-pages              # update the local gh-pages branch only
```

`scripts/publish-gh-pages.sh` creates an orphan-style history on `gh-pages` (no parent for the first
deploy), so source files stay on the main branch while Pages serves only `dist/`. APK files are never
copied to `gh-pages`; signed APKs are distributed exclusively through GitHub Releases. All public assets
(star maps, planet textures, favicon) resolve through `publicAsset()` / Vite's base URL, so the same
build works at the root (Android WebView, self-hosting) and under the `/open-sky/` project sub-path.

### On a phone (gyroscope + compass + AR)

When prompted, allow **Location**, **Motion & Orientation** and (for AR) **Camera**. On iOS, both
`DeviceOrientationEvent.requestPermission()` and `DeviceMotionEvent.requestPermission()` are requested
synchronously inside the "Enable & look up" tap. If location or motion is denied/unavailable, the app
falls back to network-based approximate location and finger-swipe camera control, with clear toasts.

---

## AR camera passthrough (web + Android)

Tap **AR** (the camera button next to VR in the bottom dock) after entering the sky to overlay the
live sky on the rear camera feed:

- **Live rear camera background** — `getUserMedia({ video: { facingMode: { ideal: 'environment' } },
  audio: false })` feeds a `THREE.VideoTexture` drawn fullscreen (aspect-cover) in an orthographic
  pass before the 3D sky scene. The opaque NASA star map and star points are hidden while AR is on;
  bodies, satellites, constellation figures, orbit tracks, labels and the HUD remain anchored to
  their true alt/az directions, and AR automatically enables motion tracking and matches the sky
  projection to the rear camera's visible field of view (portrait or landscape), so labels and
  planets/Sun line up with what the camera sees.
- **Toggle / lifecycle** — tap AR again to exit; the camera stream and its off-screen `<video>` are
  released immediately, and on tab hide / unmount too. AR stays active when entering VR and can be
  toggled from the VR bar: the live camera feed is rendered behind the sky in **both stereo eyes** with
  the same Cardboard lens pre-distortion as the scene. Exiting VR keeps AR running if it was on. The
  dark vignette overlay is disabled in AR mode so the camera pass-through stays clean.
- **Permissions & errors** — camera denial, missing camera, or an insecure (plain HTTP LAN) origin
  produce clear toasts and a status-aware button tooltip; retry by tapping AR again. On the web the
  page must be served over **HTTPS** (or `localhost`).
- **Android** — the native shell declares `CAMERA` (with camera features marked `required="false"`)
  and implements `WebChromeClient.onPermissionRequest`: only the bundled
  `appassets.androidplatform.net` origin may request `RESOURCE_VIDEO_CAPTURE`, which triggers the
  Android runtime camera permission dialog and then grants the WebView request (microphone requests
  are denied). `onPermissionRequestCanceled` and `onDestroy` clean up pending requests. The bridge
  info reports `"ar":true`.

---

## VR: web app + Android app

### Cardboard VR in the web app (no install)

Tap **VR** (the glasses button in the bottom dock) after entering the sky. The web app switches to a
full-screen **side-by-side stereoscopic Cardboard view**:

- **Two eyes, true stereo** — the shared Three.js scene renders into per-eye WebGL render targets with
  cameras offset by your IPD (default 63.5 mm) and a 90° per-eye field of view.
- **Lens pre-distortion** — a fullscreen GLSL pass applies Cardboard barrel pre-warp around each
  lens optical centre (radial K1/K2, normalised to the eye corner so it fills the viewport without
  black corners), colour-space conversion and soft vignette so real pincushion Cardboard lenses
  straighten the image and text stays sharp. Each eye renders at native high-DPI resolution.
  Eye/lens spacing, lens FOV (65–105°), lens distortion and phone screen width are live sliders in
  **Calibrate**, persisted in `localStorage`; the per-eye projection principal point is shifted to
  match the lens centres so stereo pairs fuse cleanly instead of forcing the eyes to diverge.
- **Head tracking** — gyroscope + compass via `deviceorientationabsolute` / `deviceorientation`
  (+ `webkitCompassHeading` on iOS). If no motion data is available (desktop preview, insecure context,
  permission denied), the VR view falls back to dragging / arrow keys so it can still be demonstrated.
- **AR passthrough in VR** — the **AR** button in the VR bar starts or stops the rear-camera feed without
  leaving VR. When AR is on, the final star map and star points are hidden and the camera video is drawn
  into each eye's render target before the sky overlay, so it receives stereo lens pre-distortion too.
  Entering VR while AR is already active keeps the camera running.
- **Labels in stereo** — the DOM label layer is replaced by ~140 in-world `THREE.Sprite` billboards drawn
  from canvas textures (bodies, bright stars, featured deep-sky objects, asteroids, stations, major
  constellations) with screen-space collision avoidance, rendered independently to each eye so they get
  parallax and lens distortion.
- **Gaze selection** — a head-locked reticle shows dwell progress at the centre of each eye. Look at any
  labelled object for ~0.95 s to select it (short haptic tick on Android). A live **info card** with title,
  category, alt/az, magnitude, distance, phase/range and a short description is anchored to the selected
  object in the sky in both eyes, so it stays fixed to that object as you look around. Stare at the card's
  **×** close button for ~0.95 s, or tap / press the viewer trigger while looking at the card, to dismiss
  it; **Back** or **Esc** closes the card first and exits VR on the next press. Look elsewhere and dwell on
  another label to choose a new target; tap the screen, or press a viewer/volume trigger, to select
  immediately.
- **Comfort** — entering VR requests fullscreen and landscape orientation lock (where the browser permits);
  **Exit VR** button, `Esc`, or Android **Back** closes an open info card first, then leaves VR and restores
  the normal HUD, field of view and selection panel. A "rotate to landscape" hint appears in portrait.
- **Works everywhere WebGL 2 works** — desktop, Android Chrome, iOS Safari. It is a self-contained
  Cardboard renderer, not a WebXR headset runtime; no WebXR browser flag or headset is required.

### Native Android app (`android/`)

The signed **release APK** is published on GitHub Releases:

```
https://github.com/hdlopesrocha/open-sky/releases/latest/download/OpenSkyVR-latest.apk
https://github.com/hdlopesrocha/open-sky/releases
```

GitHub Release assets follow the standard naming convention: `OpenSkyVR-vX.Y.Z.apk` is the immutable
versioned APK for tag `vX.Y.Z`, and `OpenSkyVR-latest.apk` is its byte-identical latest alias. Prebuilt
copies are kept at the repository root for local signing/build fallback; public downloads are served
exclusively from the GitHub Release assets above:

```
OpenSkyVR-vX.Y.Z.apk         GitHub Release asset: versioned signed release build
OpenSkyVR-latest.apk         GitHub Release asset: latest alias (portfolio/web downloads)
OpenSkyVR-release.apk        local prebuilt signed release build used as workflow fallback
OpenSkyVR-debug.apk          local debug build (never attached to a release)
```

- **Package** `com.opensky.vr`, app label **Open Sky VR**, minSdk 26 (Android 8.0), target/compile SDK 35,
  ~13 MB, release-signed (installable with "unknown sources"). The web app links directly to the
  published APK from the welcome screen, the top bar and the field guide.
- **Offline-first WebView shell** — serves the built `dist/` from APK assets at
  `https://appassets.androidplatform.net` (a secure origin, so geolocation, `localStorage`, canvas and
  WebGL work). No web server is needed on the phone.
- **Native sensor bridge** — `SensorManager` rotation vector (or game rotation vector fallback) at
  `SENSOR_DELAY_GAME` is converted to an Android ENU quaternion and streamed ~50–60 Hz to the web app via
  `window.__openSkyNativeOrientation(x, y, z, w)`. The web app maps Android ENU → Open Sky axes
  (`Rx(−90°)`) and drives both 2D “Motion” mode and VR with the same filtered quaternion, snapping on the
  first sample. No DeviceOrientation permission dance on Android.
- **Native network proxies** — `/api/horizons` (JPL Horizons) and `/api/celestrak` (CelesTrak GP TLEs,
  30 min in-memory cache; Horizons 5 min) are intercepted in `shouldInterceptRequest` and fetched
  on-device with `HttpURLConnection`, so the same live-data + Kepler/snapshot fallbacks work inside the APK.
- **VR lifecycle** — calling `OpenSkyAndroid.setVR(true)` switches the activity to
  `SENSOR_LANDSCAPE`, keeps the screen on and re-applies immersive sticky mode (edge-to-edge, hidden bars,
  display-cutout support). File/asset/sensor streaming pauses cleanly in `onPause`.
- **Viewer buttons** — while in VR: **Volume Down**, **Enter / D-pad centre**, or gamepad **A** triggers the
  VR selection (`__openSkyVRTrigger`), and closes an info card while looking at it; **Back** closes the
  info card first, then exits VR and closes overlays or exits the app; a short vibration acknowledges
  selection (`VIBRATE`). Volume Up still adjusts volume.
- **Geolocation bridge** — WebView geolocation prompts are wired to Android runtime location permissions
  (fine or coarse); denial falls back to the web app's network-estimate chain.
- **AR camera permission bridge** — `CAMERA` permission + runtime prompt flow for the bundled origin
  powers the same AR passthrough button as the web app inside the APK (rear camera → WebGL overlay).
- **Full 360° sky** — the native app shares the complete zenith-to-nadir sphere, including
  below-horizon labels, selection, search fly-to and follow, in both 2D and VR.
- **External links** (credits/sources) open in the system browser. Search input works with the keyboard and
  the WebView back/overlay handling. The launcher intent filter also declares the classic
  `com.google.intent.category.CARDBOARD` category.
- **Launcher icon & loading screen** — adaptive dark-sky star/orbit icon and a native "Open Sky VR" splash
  that fades out when the web app finishes loading.

#### Build / install the Android app

Prerequisites: Node 20+ (for the web build), **JDK 17 or newer** (`JAVA_HOME` must contain `javac`), and
Android SDK **platform 35 + Build-Tools 35.0.0** (`ANDROID_HOME` or `android/local.properties` with
`sdk.dir=`).

```bash
# from the project root — simplest path (builds the web app, APK and copies ./OpenSkyVR-debug.apk):
make android-debug
make android-install            # install + launch on a connected device/emulator

# or drive Gradle directly:
cd android
./gradlew assembleDebug          # builds the web app + bundles dist/ + assembles the APK
# or, to reuse an existing root dist/:
./gradlew assembleDebug -PskipWebBuild

adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.opensky.vr/com.opensky.vr.MainActivity
```

From the project root you can also run `npm run android:build`, `npm run android:release` and
`npm run android:install` (set `ANDROID_HOME` and `JAVA_HOME` first). The Gradle wrapper uses Gradle
8.10.2 and Android Gradle Plugin 8.8.1; `preBuild` depends on `syncWebAssets` which copies `dist/`
into generated assets (`assets/www`).

Release builds are signed locally with a git-ignored `android/keystore.properties` and a keystore under
`android/keystore/`:

```properties
storeFile=keystore/opensky-release.jks
storePassword=…
keyAlias=opensky
keyPassword=…
```

`make android-release` builds the web app, signs the release APK with that key and copies it to
`./OpenSkyVR-release.apk`. Without `android/keystore.properties`, Gradle still produces an unsigned
`app-release-unsigned.apk` (and `make android-release` prints a reminder). For CI releases, configure
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`
as GitHub Actions secrets as described in [docs/RELEASING.md](docs/RELEASING.md).

Typical device flow: launch **Open Sky VR** → allow location if prompted (or use network estimate / swipe
explore) → tap **AR** to overlay the sky on the live camera feed (allow camera when prompted), or tap
**VR** → rotate the phone into a Cardboard viewer → look around and dwell on a label to select (its orbit
path and object-anchored info card appear) → tap/trigger at the card or press **Back** to close it, then
press **Back** or tap **Exit VR** to leave.

---

## What is in the sky

| Layer | What you see | Source / live behaviour |
| --- | --- | --- |
| **360° star sphere** | Real all-sky map from 1.7 billion Gaia DR2 stars + Hipparcos-2 / Tycho-2, plus a crisp Hipparcos/HYG point layer to mag 6.0 | [NASA SVS Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851), 8K desktop / 6K phone / 4K low-memory texture, rotated for observer latitude, longitude and sidereal time |
| **Sun, Moon, planets, Pluto** | Textured discs with true phase lighting, Saturn's rings, Sun corona; real magnitudes, distances, angular sizes; selecting the Moon or a planet draws its full orbit projected on the sky as a solid line tinted to the body; the **Solar System orbits** layer overlays every planet, Moon and Pluto orbit at once | Computed on-device with [Astronomical Engine](https://github.com/cosinekitty/astronomy) (VSOP87 / ELP-2000); topocentric + refraction |
| **Asteroid belt** | Toggleable **Asteroid belt** layer renders 760 low-poly 3D instanced rocks along the main belt between Mars and Jupiter, projected into their current sky directions with per-instance shape, rotation and colour variation | Deterministic Keplerian belt population (2.1–3.3 AU) propagated from the current date |
| **Named stars** | 337 properly named stars (5,019 stars to mag 6.0 in the point layer) with labels, distances, spectral types, curated notes, aliases | HYG Database v4.1 (Hipparcos), J2000 precessed live to the horizon frame |
| **Constellations** | All 88 IAU constellations: figures, large serif names, descriptions | d3-celestial line data |
| **Deep-sky objects** | 110 Messier objects + Large & Small Magellanic Clouds: galaxies, nebulae, clusters with type-shaped markers, common names and notes | Messier catalogue via d3-celestial; curated descriptions/distances |
| **Asteroids** | Ceres, Vesta, Pallas, Juno, Psyche, Eros — live astrometry | [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) via same-origin proxy, cached 3 h; automatic **Keplerian fallback** when unreachable |
| **Planetary moons** | Jupiter's Io, Europa, Ganymede, Callisto computed locally; Saturn's Titan & Enceladus, Neptune's Triton, Pluto's Charon fetched live inside the parent's panel with sky-plane offsets | Astronomical Engine; JPL Horizons for Titan, Enceladus, Triton, Charon |
| **Satellites** | ISS, Tiangong, Hubble, ~270+ stations / brightest / science / weather objects as moving amber markers; selected object gets an orbit-track arc; live range, altitude, velocity and next pass above 10° | [CelesTrak](https://celestrak.org/) GP TLEs propagated with SGP4 (satellite.js) every 125 ms; cached 2 h; instant offline snapshot |
| **Ground & horizon** | Complete 360° sphere from zenith (+90°) to nadir (−90°): no opaque ground dome, so you can pan below the horizon; horizon ring, compass marks, optional alt-az grid and ecliptic stay anchored to the local horizon frame | Horizon frame (east / up / south) |

### Interactions

- **Motion mode (phone):** gyroscope + compass/absolute orientation events drive the camera quaternion
  (`deviceorientationabsolute`, `deviceorientation` + `webkitCompassHeading` on iOS, screen-orientation
  rotation applied). Smoothly filtered; zoom still works with pinch or the dock.
- **Swipe mode (touch & mouse):** drag with momentum across the full 360° sphere — horizontal rotation is
  unlimited and altitude spans **+90° to −90°**, including below the horizon; wheel/pinch zoom (96° down
  to 1.5°), arrow keys pan, `+` / `−` zoom, `0` resets FOV.
- **Tap** an object, label or search result for live details; **double-tap / double-click** (or search
  `Enter`) flies to it. On phones the target is placed in the upper third so it stays visible above the
  bottom sheet. Objects below the horizon can still be selected, labelled, flown to and followed; the
  details panel notes "Below the horizon" without blocking interaction.
- **AR** (dock camera button): live rear-camera passthrough with the sky overlaid; stays active in VR
  (toggle it from the VR bar) so the camera passes through both stereo eyes — see the AR section above.
- **VR** (dock glasses button): Cardboard stereo mode — see the VR section above.
- **Follow** keeps a selected object centred as it moves, even below the horizon (essential for
  satellites). Dragging cancels follow.
- **Layers panel:** star names, constellations, deep-sky objects, satellites, asteroids, solar-system
  orbits (including Pluto and the Moon), the low-poly instanced asteroid belt, ecliptic, altitude grid,
  plus live-feed status and a manual refresh. Layers persist in `localStorage`.
- **Search** (`/`, `⌘K` / `Ctrl+K`): fuzzy-ish ranking across every indexed object, with group tabs, keyboard
  navigation and aliases (e.g. `Alpha Centauri`, `North Star`, moon names find their parent planet).
- **Location modal:** GPS, network estimate (ipwho.is → GeoJS → ipapi.co), place search (Open-Meteo
  geocoding, with quick picks and population), or manual `lat, lon` input.
- **Object panel:** live readout grid, curated description, facts, phase, next rise/set for Solar System
  bodies, moon systems, next satellite pass, and an honest source footer (live / cached / approximate).

---

## Data flow & offline behaviour

```
Browser ──► /api/horizons ──► ssd.jpl.nasa.gov/api/horizons.api     (JPL sends no CORS headers)
Browser ──► /api/celestrak ─► celestrak.org/NORAD/elements/gp.php  (cached 30 min on our server)
Browser ──► celestrak.org directly                                   (fallback on static hosts)
Browser ──► ipwho.is / GeoJS / ipapi.co                              (approximate location)
Browser ──► Open-Meteo geocoding / BigDataCloud reverse geocoding
```

- **Dev (`vite.config.ts`)**, **self-hosted (`server.mjs`)** and **Vercel (`api/*.js`, `vercel.json`)** proxy
  both upstream astronomy feeds; **Netlify** rewrites both in `netlify.toml`.
- On pure static hosts with no proxy, the app still tries CelesTrak directly (it is CORS-enabled) and
  Horizons directly; if Horizons remains unreachable, asteroids switch to bundled Keplerian elements and
  are clearly labelled **Kepler fallback**.
- **JPL Horizons** responses are cached in `localStorage` per rounded observer site for 3 hours. Results
  are recomputed to alt/az every 125 ms from their apparent RA/Dec, so bodies rise and set correctly.
- **CelesTrak TLEs** are seeded immediately from `src/data/tleFallback.json` (so satellites never vanish),
  then replaced by a fresh localStorage cache or live TLEs. TLE errors/staleness are shown in the UI/data note.
- **Location fallback chain:** GPS → last/background IP estimate → default Greenwich (clearly labelled).
  Changing location clears site-specific Horizons astrometry and re-queries; CelesTrak needs no location.
- **Page hidden:** the tick loop pauses when `document.hidden` to save battery.

### Accuracy notes

- Solar System positions, phases, magnitudes and distances use Astronomical Engine (VSOP87/ELP-2000,
  nutation, aberration, topocentric parallax, horizon refraction). Bodies and stars use the same instantaneous
  horizon frame, so they stay consistent as Earth turns.
- Planet discs are visually magnified up to about 3× at close zoom so Mercury or Neptune remain legible;
  the readout always shows the true apparent diameter. Saturn's rings and the Sun's glow are illustrative.
- There is no opaque ground dome or terrain: the star map is a full sphere, so panning below the
  horizon reveals the part of the sky underneath your feet (still labelled and selectable). Stars stay
  visible in daylight (atlas mode).
- Deep-sky objects are catalogue markers (plus what is visible in the NASA map, e.g. Andromeda and the
  Magellanic Clouds); no DSS imagery is embedded.
- Planet textures are from Solar System Scope (CC BY 4.0), except Pluto, which uses NASA/JHUAPL/SwRI's
  public-domain New Horizons global color mosaic (unmapped south-polar gaps smoothly filled).

---

## Project structure

```
index.html
CHANGELOG.md              Keep a Changelog history; source for GitHub Release notes
docs/RELEASING.md         versioning + release protocol (tags, CI workflow, signing secrets, rollback)
.github/workflows/release.yml
                          tag-triggered release: verifies version/changelog, builds, publishes standard APKs + checksum
AGENTS.md                 agent instructions, including the mandatory APK release naming standard
Makefile                  web + Android + HTTPS + cloc + version targets (run `make help`)
vite.config.ts            Vite + dev proxies (+ optional HTTPS from certs/)
server.mjs                zero-dependency production server (static dist + cached proxies, auto HTTPS)
vercel.json, api/         serverless proxies for Vercel (horizons, celestrak)
netlify.toml              Netlify build + proxy redirects
OpenSkyVR-release.apk     prebuilt signed release APK (web app bundled, native VR/AR shell)
OpenSkyVR-debug.apk       prebuilt debug APK (web app bundled, native VR/AR shell)
make gh-pages / scripts/publish-gh-pages.sh
                          builds with the Pages sub-path base and publishes the web app only to gh-pages
android/                  native Android VR/AR project (Gradle 8.10.2 + AGP 8.8.1, Java, no AndroidX)
  app/src/main/java/com/opensky/vr/MainActivity.java
                          WebView asset host, network proxies, sensor bridge, VR lifecycle, keys, haptics,
                          camera permission bridge for AR
  app/src/main/AndroidManifest.xml   permissions (location, camera, vibrate) + optional camera features
  app/src/main/res/       adaptive icon, theme, strings
  app/build.gradle        builds web app + syncs dist/ into APK assets + reads version from package.json
certs/                    git-ignored self-signed TLS certs generated by `make cert`
public/
  favicon.svg
  textures/starmap_4k.jpg, starmap_6k.jpg, starmap_8k.jpg   NASA Deep Star Maps 2020 (graded)
  textures/planets/*.webp, saturn_ring.png                  Solar System Scope textures
scripts/
  build-data.py           rebuilds src/data catalogues from HYG + d3-celestial raw files
  gen-cert.sh             generates the self-signed HTTPS certificate (SANs: localhost, hostname, LAN IPs)
  publish-gh-pages.sh     builds for GitHub Pages and updates/pushes the gh-pages branch
  bump-version.mjs        show/bump package.json + package-lock.json version
  check-version.sh        validates tag == package.json == package-lock + CHANGELOG section
  release-notes.sh        extracts a version's CHANGELOG section for GitHub Releases
src/
  App.vue                 app shell, HUD, global shortcuts, modal routing
  style.css               design tokens, buttons, modals, sky-label + reticle styles
  components/
    SkyCanvas.vue         Three.js full-sphere scene, shaders, camera, sensors, pointing, orbit trails,
                          AR video background + VR stereo renderer
    Onboarding.vue        hero + permission hand-off + entering state
    TopBar.vue            brand, location chip, clock, search/layers/info buttons
    CompassRibbon.vue     heading tape + readout
    BottomDock.vue        motion/swipe modes, FOV zoom, labels toggle, AR + VR
    LayersPanel.vue       layer switches + live data feed statuses
    ObjectPanel.vue       live object details, moon systems, satellite passes, actions
    ObjectGlyph.vue       procedural thumbnails (texture lenses, star, galaxy/nebula art …)
    SearchPalette.vue     search / command palette
    LocationModal.vue     GPS, network estimate, place search
    VrOverlay.vue         VR top bar, viewer calibration sliders, hint strip, rotate prompt
    AboutModal.vue        field guide, sources, session status, privacy
    ToastStack.vue        transient notices
  store/sky.ts            single reactive store, tickers, Horizons/CelesTrak/TLE orchestration, AR camera lifecycle
  lib/
    astro.ts              horizon frames, body/catalogue/small-body builders, Moon phases, moons
    horizons.ts           queue + parser + localStorage cache for JPL Horizons
    satellites.ts         TLE parsing, CelesTrak fetch, SGP4 look angles, passes, orbit tracks
    sensors.ts            iOS permission requests, absolute orientation, quaternion mapping
    nativeBridge.ts       Android JS bridge + ENU→Open Sky quaternion conversion
    vrUi.ts               VR sprite label cards + head-locked Canvas info card renderer
    geo.ts                GPS, IP fallback chain, reverse geocoding, place search
    labelLayer.ts         DOM label diffing, projection, collision avoidance, reticle, horizon marks
    format.ts             display formatting helpers
    assets.ts             publicAsset() — resolves public/ files against Vite's base URL
    appLinks.ts           GitHub Releases APK URL + build-time app version
  data/
    bodies.ts             curated body/asteroid/moon definitions and facts
    notes.ts              curated star & constellation notes and aliases
    catalogs.ts           imports generated JSON catalogues
    stars.json            5,019 stars to mag 6.0 with names/designations/spectral data (HYG v4.1)
    constellations.json   88 merged IAU constellation figures
    deepsky.json          110 Messier + LMC/SMC entries
    tleFallback.json      small bundled CelesTrak TLE snapshot (offline seed)
```

### Rebuilding catalogues

```bash
# Download HYG v4.1 CSV and d3-celestial data files into scripts/raw (URLs in the script header), then:
python3 scripts/build-data.py scripts/raw src/data
```

The star-map JPEGs were produced from NASA's linear EXR maps with an ImageMagick tone curve
(`-colorspace RGB -evaluate multiply 6.5 -gamma 1.05 -colorspace sRGB -level 34%,100%,1.2 -modulate 100,140,100`).
Texture resolution is chosen at runtime from GPU limits / form factor:
8K (`8192×4096`) desktop, 6K phones/tablets, 4K below 6144 max texture size.

---

## Credits & licences

- **NASA SVS — Deep Star Maps 2020** (Ernie Wright / NASA Goddard): Gaia DR2, Hipparcos-2, Tycho-2, Yale BSC,
  UCAC3, XHIP — public NASA media, credit appreciated. <https://svs.gsfc.nasa.gov/4851>
- **HYG Database v4.1** (David Nash, astronexus) — CC BY-SA 4.0. Derived `stars.json` keeps the same licence.
- **d3-celestial** (Olaf Frohn) — BSD-3-Clause. Constellation and Messier data derived from it.
- **Solar System Scope textures** — CC BY 4.0. <https://www.solarsystemscope.com/textures/>
- **Pluto global color mosaic** — NASA / Johns Hopkins University APL / Southwest Research Institute
  (New Horizons, public domain), via Wikimedia Commons `Pluto color mapmosaic.jpg`; south-polar gaps filled.
- **Astronomical Engine** (Don Cross) — MIT.
- **satellite.js** — MIT. **Three.js** — MIT. **Vue** — MIT. **Lucide** icons — ISC.
- **JPL Horizons** (NASA/JPL-Caltech) and **CelesTrak** (Dr. T.S. Kelso) for live public data.
- **Cardboard stereo renderer, AR passthrough & Android VR/AR shell** are original code in this repository
  (no Google VR SDK dependency); "Cardboard" refers to the open viewer format. Android is a trademark of
  Google LLC.
- **Open-Meteo Geocoding**, **BigDataCloud Reverse Geocoding**, **ipwho.is**, **GeoJS**, **ipapi.co** for
  place/location helpers.

Open Sky is an educational/atlas project. Satellite pass predictions and asteroid fallback orbits are
approximate; do not use it for navigation or safety-critical decisions. Cardboard lens distortion is a
generic radial profile — fine-tune IPD/FOV/distortion for your viewer; it is not calibrated per headset.
The published `OpenSkyVR-vX.Y.Z.apk` / `OpenSkyVR-latest.apk` release assets are signed with a local release key; the debug APK is debug-signed.
See [docs/RELEASING.md](docs/RELEASING.md) for the release and versioning protocol.
