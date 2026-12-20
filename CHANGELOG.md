# Changelog

All notable changes to Open Sky are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/). Release notes are extracted from the
matching `## [version]` section by the GitHub Release workflow.

## [Unreleased]

Changes queued for the next release go here. Add the new version section with its
release date when preparing a release (see [docs/RELEASING.md](docs/RELEASING.md)).

## [1.2.1] - 2026-12-20

### Fixed

- AR now enables compass/gyro motion tracking automatically when the camera starts (even if the
  sky was opened in swipe mode) and locks the sky field of view to the rear camera's visible FOV
  in both portrait and landscape, so the Sun, Moon, planets and labels line up with the live
  camera feed.

## [1.2.0] - 2026-12-20

### Added

- Selecting the Moon or a planet now renders its full orbital path projected onto the sky sphere,
  tinted to the body and visible in both the normal view and Cardboard VR. The orbit is sampled over
  one sidereal period around the current observer position (Earth-centred for the Moon, heliocentric
  for planets) and updates with the selected object.
- New **Solar System orbits** layer (on by default) renders all planet orbits at once, including
  Pluto and the Moon.
- New **Asteroid belt** layer renders 760 low-poly 3D faceted asteroids as a single
  `THREE.InstancedMesh`, distributed along the main belt between Mars and Jupiter and projected into
  the current sky with per-instance shape, rotation and colour variation. Both layers work in normal
  view and Cardboard VR and persist in `localStorage`.

### Changed

- VR object info cards are now anchored to the selected object in the sky instead of following the
  head, include a close button, and can be dismissed by staring at that button (~1 s dwell), tapping /
  pressing the viewer trigger while looking at the card, or pressing Back/Esc (Back/Esc exits VR on
  the next press).

### Fixed

- Corrected the EQJ-to-horizon rotation order so the star map, constellations, labels, ecliptic and
  computed sky positions all share the same true orientation as the Sun, Moon and planets.

## [1.1.1] - 2026-12-18

### Fixed

- VR mode now applies barrel lens pre-distortion around each eye's actual lens centre, aligns
  per-eye projections to the viewer's lens spacing and phone screen width, renders eyes at native
  high-DPI resolution, and hides the non-stereo VR bar/hints after idle so text and objects stay
  sharp and fuse comfortably.

## [1.1.0] - 2026-12-18

### Added

- AR camera passthrough now works inside Cardboard VR: AR stays active when entering VR, can be
  toggled from the VR bar, and the live camera feed is passed through both stereo eyes with lens
  pre-distortion behind the sky overlay.

## [1.0.1] - 2026-12-16

### Changed

- Android download links now resolve to the latest signed GitHub Release asset
  (`releases/latest/download/OpenSkyVR-release.apk`), with release notes and version history linked
  from the field guide.
- App version is injected from `package.json` into the web app, Android `versionName`/`versionCode`
  and the About dialog, so version bumps happen in one place.
- Added a GitHub Release workflow, version/changelog helper scripts and the release protocol in
  `docs/RELEASING.md`.

## [1.0.0] - 2026-12-16

### Added

- Real-time, sensor-driven 360° planetarium web app (Vue 3 + TypeScript + Three.js) with
  GPS location and gyroscope/compass pointing, plus swipe and keyboard fallback.
- NASA Deep Star Maps 2020 all-sky background rotated for observer location and sidereal time,
  named stars, 88 constellations, 110 Messier objects and Local Group galaxies.
- Sun, Moon phases and planets computed on-device with Astronomical Engine, plus Pluto using
  NASA/JHUAPL/SwRI New Horizons imagery.
- Live asteroids and planetary moons from JPL Horizons with Keplerian fallback, and CelesTrak
  satellite TLEs propagated with SGP4 and a bundled offline snapshot.
- Complete zenith-to-nadir sphere: below-horizon objects remain visible, labelled, selectable
  and followable.
- Self-contained Cardboard stereo VR renderer with per-eye distortion, in-world labels, gaze
  dwell selection and calibration controls.
- AR camera passthrough in the browser and Android app.
- Native Android VR/AR WebView shell with rotation-vector sensors, offline assets, native
  network proxies, immersive VR lifecycle and a signed release APK.
- Self-signed HTTPS workflow, zero-dependency production server, full Makefile including
  `cloc`, and GitHub Pages deployment at <https://hdlopesrocha.github.io/open-sky/>.

### Fixed

- VR horizon rotation in forced landscape: native and browser orientation paths now apply the
  display rotation roll so the horizon stays level at 90° and 270°.
- Motion/AR camera stream lifecycle and permissions on the web and Android bridges.

## [Unreleased]: https://github.com/hdlopesrocha/open-sky/compare/v1.2.1...HEAD
[1.2.1]: https://github.com/hdlopesrocha/open-sky/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/hdlopesrocha/open-sky/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/hdlopesrocha/open-sky/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/hdlopesrocha/open-sky/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/hdlopesrocha/open-sky/releases/tag/v1.0.1
[1.0.0]: https://github.com/hdlopesrocha/open-sky/releases/tag/v1.0.0
