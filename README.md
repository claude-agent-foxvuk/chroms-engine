# Chroms Engine v1.3.1

[![CI](https://github.com/claude-agent-foxvuk/chroms-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/claude-agent-foxvuk/chroms-engine/actions/workflows/ci.yml)

A small, dependency-free 2D game engine for the browser. It renders with Canvas 2D, ships as one file, and is designed for two audiences: people who want a readable API, and AI agents that need a predictable, documented surface.

The API is **inspired by Phaser 3** — `Scene` subclasses with `preload`/`create`/`update`, an `add` factory, groups, tweens, timers, a camera and AABB physics. The implementation is independent: Phaser is not bundled, required or imported, and Chroms stays Canvas 2D only.

```html
<script src="chroms.js"></script>
<script>
  class GameScene extends Chroms.Scene {
    constructor() {
      super('GameScene');
    }
    create() {
      this.physics.setBounds(0, 0, 800, 600);
      this.player = this.add.circle(400, 300, 20, '#89b4fa');
      this.player.enablePhysics({ collideWorldBounds: true });
      this.add.text(20, 20, 'Hello, Chroms', { fontSize: 24, color: '#cdd6f4' });
    }
    update() {
      let vx = 0;
      let vy = 0;
      if (this.input.isDown('ArrowLeft')) vx -= 200;
      if (this.input.isDown('ArrowRight')) vx += 200;
      if (this.input.isDown('ArrowUp')) vy -= 200;
      if (this.input.isDown('ArrowDown')) vy += 200;
      this.player.setVelocity(vx, vy);
    }
  }

  new Chroms.Game({
    width: 800,
    height: 600,
    scene: [GameScene],
    backgroundColor: '#181825'
  });
</script>
```

## Feature overview

Chroms started in v1.0 as a four-class proof of concept. The current release covers:

- **Game core** — fixed-step loop, scene registry, fade transitions, loading screen, scaling modes, pause/resume, screenshot, plugins, debug overlay, event bus.
- **Scenes** — `init → preload → create → update → fixedUpdate → shutdown`, pause/sleep/wake, restart, object factories, groups and containers.
- **Game objects** — sprites, images, sprite sheets, atlases, text (wrap/stroke/shadow/typewriter), rectangles with rounded corners, circles, lines, tile sprites, buttons, virtual joystick, animated sprites, HUD `setScrollFactor(0)`.
- **Physics** — AABB bodies with gravity, acceleration, drag, bounce, sensors, world bounds, persistent colliders, overlap checks, raycasts, spatial queries, tilemap collision, collision events.
- **Camera** — follow with lerp and deadzone, bounds, zoom, shake, fade-in/out, flash, world/screen conversion.
- **Effects** — property tweens with 30+ easings, yoyo/repeat/delay/hold, timelines, counters, timers, particle emitters with zones/colors/gravity/blend modes.
- **Input** — keyboard state, action bindings, pointer/touch with world coordinates, wheel, drag-and-drop, gamepad polling.
- **Assets & audio** — images, audio, JSON, text, sprite sheets, texture atlases, progress/errors; music/SFX channels, fades, mute, WebAudio beeps.
- **Tilemaps** — JSON maps, layers, tinted color tiles or sprite-sheet tiles, per-layer collision, dynamic tile edits.
- **Persistence & math** — localStorage save manager, seeded RNG, vectors, angle/distance helpers, 30+ easings.
- **AI support** — `Chroms.describe()` runtime manifest plus [`docs/llms.txt`](docs/llms.txt) and [`docs/api.json`](docs/api.json).
- **Project/version manager (CLI)** — inspect the active engine version, list tagged releases, and switch a project's bundled `chroms.js` with a lockfile and backup.

## What changed in 1.3.1

A backward-compatible bug-fix and consistency release after the 1.3.0 review:

- **CLI (`chroms`)** — `status` now validates unmanaged projects too: a missing, unrecognized or out-of-range `chroms.js` exits with code `2` instead of `0`. Downloads verify the GitHub blob SHA-1, cached bundles are checked against a `.sha256` sidecar and re-downloaded if corrupted, `use v1.3.1` normalizes the leading `v`, pre-release tags are hidden from `versions`, and `chroms --version` works anywhere.
- **Physics queries** — `raycastAll`, `queryRect`/`overlapRect` and `queryPoint`/`overlapPoint` now skip disabled bodies and inactive/destroyed objects just like `queryCircle`. Area/point queries accept optional `{ targets, includeSensors }`; sensor defaults stay unchanged (rays exclude sensors unless opted in; area/point/circle include them unless `includeSensors: false`).
- **Input & widgets** — `Joystick`, `Button` and `Slider` reset immediately when blocked by a modal scene, `game.pause()` or `setActive(false)`; widget hit tests use their own scene's camera; key events in HTML `input`/`textarea`/`select`/`contentEditable` are ignored; `blur` emits `action-up`; `wheelDelta` accumulates per frame; lifting the primary touch hands tracking to a remaining touch; `GameObject.destroy()` unregisters drag targets and ends an active drag cleanly.
- **Loop & rendering** — `game.events` `preupdate` now fires before scene updates and physics (previously right next to `postupdate`), and a throwing HUD object in `Scene._render()` can no longer leak canvas state.
- **AI manifests & release tooling** — fixed a duplicate `"mathHelpers"` key in `docs/api.json` that hid the 1.3.0 math helpers from `JSON.parse`, filled in missing methods/events/limitations across `api.json`, `llms.txt` and `Chroms.describe()`, fixed Phaser-style `this.scene.start(...)` doc snippets (`Chroms.Scene` exposes `this.start(...)` directly), added `scripts/bump-version.js` (`npm run bump -- X.Y.Z`), strengthened `test/release.js` (bundle freshness, duplicate JSON keys, runtime ↔ manifest coverage, doc snippet checks) and added `test/soak.js` (5,400 frames / 29 restarts leak and frame-cost check).

## What changed in 1.3.0

- Added the official `chroms` CLI: `status`, `versions`, and `use VERSION` manage an exact engine version for projects containing `chroms.config.json`.
- `chroms.lock.json` records the exact version and bundle SHA-256; switching validates the project's engine range, stores a backup, and updates the bundle and lock together with rollback on failure. `--force` explicitly bypasses the range check.
- Added five math helpers (`moveTowards`, `normalizeAngle`, `lerpAngle`, `pingPong`, `roundTo`) and five physics queries (`raycastAll`, `queryCircle`, `overlapCircle`, `overlapRect`, `overlapPoint`).
- Fixed config prototype-pollution risks, Canvas state leaks on render errors, pointer/drag coordinate conversion, HTTP asset failures, invalid spritesheets, disabled physics, fast-body/tilemap tunneling and hidden-tab simulation. Bare and wildcard ranges such as `1.2` and `1.2.x` now match their version prefixes; invalid wildcard forms such as `1.*.3` are rejected.

## What changed in 1.2.3

A small feature release: project metadata, version helpers and a batch of runtime fixes.

- **Project metadata.** `chroms.config.json` describes a project the way `package.json` does: name, version, author, license, homepage, entry, keywords and — the important one — `engine`, the Chroms version the project targets. `Chroms.loadConfig(url)` fetches and validates it, `Chroms.validateConfig(data)` checks an object, `new Chroms.Game({ project })` exposes it as `game.project`, and `game.describe()` includes it. An engine mismatch warns instead of breaking the game. Every tagged release in this repository, including the older ones, now ships the manifest for its own version.
- **Version helpers.** `Chroms.compareVersions(a, b)`, `Chroms.satisfies(version, range)` (`^`, `~`, `>=`, `<=`, `>`, `<`, `1.x`, `*`) and `Chroms.isCompatible(range)`.
- **Physics separation.** A vertical collision with an immovable body no longer also pushes the moving body sideways, and a horizontal one no longer pushes it vertically.
- **Audio.** `sound.setSfxVolume()` applies to sounds that are already playing, a fade envelope is dropped when its handle stops, `stopAll()` resets paused-music state and pending fades, and an explicit `channel` wins over `loop` in `sound.play()`.
- **Input.** Losing window focus releases held keys, pointers and drags, and `enableDrag({ dragX: false })` keeps the axis at the position where the drag started rather than where the object was when the drag was enabled.
- **Scenes and events.** `sendToBack()` updates `game.currentScene`, `removeScene()` drops queued starts for that scene, `camera.setSize()` re-applies bounds, a stopped tween no longer emits the tween manager's `complete` event, and `EventEmitter.once()` removes only its own entry, so an `on()` listener with the same function survives.
- **Loader.** `load.get(key)` resolves sprite sheets and atlases, and a failed atlas image is reported as an error instead of being registered.

## What changed in 1.2.2

A bug-fix release. The API only grows: `scene.blockInput` / `scene.setBlockInput()` and a tween `onStop` hook.

- **Input is scene-aware.** Paused and sleeping scenes no longer react to clicks, `game.pause()` stops widget and `setInteractive` input, and `scene.setBlockInput(true)` lets a modal scene swallow pointer input for the scenes below it. Objects that lose hover while input is disabled now get `pointerout`.
- **Hit tests follow containers.** `setInteractive`, buttons, toggles, sliders and joysticks inside a `Container` (including rotated and scaled parents) use the same transform as rendering, and a drag keeps the offset in the parent's space instead of jumping.
- **Transforms are exact.** `object.toLocal(x, y)` and `object.inScreenSpace()` convert scene points into an object's own space through the whole parent chain.
- **Fades and pans clean up.** `wake()` restores a scene that was paused before `sleep()`; stopped pan, zoom and fade tweens clear their references, and a cancelled fade tween no longer calls `onComplete` — use the new `onStop` config instead.
- **Scene starts wait for the loader.** `startScene()` / `launchScene()` during an asset load are queued (event `scene-queued`) instead of resetting the loader, then drained when the load completes.
- **Errors cannot corrupt the frame.** A throwing world pass restores the canvas state (`try/finally`), the error overlay resets the transform, alpha and composite mode before drawing, and the overlay survives a camera transform.
- **Frame order and cost.** `_simulate` collects running scenes before updating, so a scene stopped inside `update()` gets no physics step; sprite frame lookups are cached, particle draw hoists emitter ranges and colors out of the particle loop, and the physics step reuses its cache map instead of allocating one per step.

## What changed in 1.2.1

A patch release with five runtime fixes and no API changes:

- A scene that was `sleep()`-ed stayed invisible after a restart; scene cleanup now restores `camera.visible`.
- `camera.panTo()` is no longer overwritten every frame by `follow()`; following pauses for the pan and resumes after it.
- `sound.musicPause()` no longer leaves the paused flag set on a stopped track, so `isMusicPlaying()` and `musicResume()` stay correct.
- `body.scene` now follows the object, so `object.addTo(otherScene)` keeps scene-aware physics in the right scene.
- Stopped and finished animations unregister from the animation registry, so pooled sprites no longer accumulate there.

## What is new in 1.2.0

- **Multiple active scenes** — `scene.launch(key)` starts an overlay or HUD over a running scene, `game.getActiveScenes()` returns the stack in render order, `bringToTop()` / `sendToBack()` reorder it, `scene.isActive()` checks membership. Paused or sleeping scenes keep their bodies frozen automatically.
- **Collision layers** — `body.setCollisionGroup('player')`, `body.setCollidesWith(['enemy'])` and `world.setCollisionMatrix({ player: ['enemy'], enemy: ['player'] })`.
- **UI widgets** — `add.slider`, `add.progressBar`, `add.toggle` with change callbacks, values, steps and disabled states.
- **Rendering** — `add.polygon(points, { color, stroke })` with `containsPoint()` and `getArea()`, and `sprite.setTint(color)` / `clearTint()` (cached per frame).
- **Pointer events on any object** — `object.setInteractive({ onClick, onHover, onOut, onDown, onUp })` emits `pointerover`/`pointerout`/`pointerdown`/`pointerup`/`click`; `input.pointer.button` reports the mouse button.
- **Key chords** — `input.addKeyCombo('dash', ['ShiftLeft', 'KeyD'])` with `keyComboDown()` / `keyComboJustDown()`.
- **Tweens** — `repeatDelay`, plus real color interpolation for `'#rrggbb'` / `rgb()` strings.
- **Data and audio** — `storage.export()` / `storage.import(snapshot)`, `sound.musicPause()` / `musicResume()` / `isMusicPlaying()`.
- **Tilemaps** — object layers via `tilemap.getObjects(layer)` and `getObjectByName(name)`.
- **Physics** — `physics.moveTo(object, x, y, speed)`, `body.setVelocityFromAngle(deg, speed)`, per-frame body caching for collider checks.

See [CHANGELOG.md](CHANGELOG.md) for details.

## What changed in 1.1.3

- `game.step(dt?)` advances one frame by hand, outside `requestAnimationFrame` — for tests, replays and turn-based play.
- Runtime error overlay: an exception in `update()`/`render()` is caught, logged once, emitted as `game.events.on('error')`, drawn over the canvas and pauses the game. `game.clearError()` dismisses it; `catchErrors: false` rethrows.
- Fixes: `camera.zoomTo()` clamps the zoom, `tween.complete()` finishes yoyo tweens, `physics.stats.time` uses `performance.now()`, `pointercancel` releases the pointer and any drag.

See [CHANGELOG.md](CHANGELOG.md) for details.

## What changed in 1.1.2

- Fixes: `TileSprite` scroll offset, tween `hold`, colliders leaking across scene switches, per-step collision stats, double camera fades, a duplicated `Body` method.
- Additions: `camera.panTo()`, `game.setPixelArt()`, `game.toggleFullscreen()`, `group.getByName()`/`getClosest()`, working `anims.pauseAll()`/`resumeAll()`/`stopAll()`, ranged particle `size`.

See [CHANGELOG.md](CHANGELOG.md) for details.

The demo [`index.html`](index.html) and [`examples/showcase.html`](examples/showcase.html) use shapes only, so they run offline.

## Docs

English (primary):

- [Documentation home](docs/en/index.md)
- [Getting started](docs/en/getting-started.md)
- [Core concepts](docs/en/core-concepts.md)
- [Game & scenes](docs/en/game-and-scenes.md)
- [Game objects](docs/en/game-objects.md)
- [Input & physics](docs/en/input-and-physics.md)
- [Effects & camera](docs/en/effects-and-camera.md)
- [Assets, audio, storage](docs/en/assets-audio-storage.md)
- [Tilemaps](docs/en/tilemaps.md)
- [Guide for AI agents](docs/en/ai-agents.md)
- [Migration and upgrades](docs/en/migration.md)
- [Project/version manager CLI](docs/en/project-manager.md)

Русская документация: [docs/ru/index.md](docs/ru/index.md).

Project metadata lives in [`chroms.config.json`](chroms.config.json) and is described under [Project metadata](docs/en/index.md#project-metadata) (и по-русски: [Метаданные проекта](docs/ru/index.md#метаданные-проекта)).

## Project layout

```
chroms.js              built single-file engine (do not edit by hand)
chroms.config.json     project manifest (name, version, engine, author, license)
src/*.js               source modules, concatenated in filename order
bin/chroms.js          official project/version manager CLI
build.js               node build.js -> chroms.js
scripts/bump-version.js version/manifest updater + bundle rebuild
index.html             arena demo (repository entry point / landing page)
examples/              focused multi-scene mini-games
test/                  headless smoke, regression, CLI, soak and release checks
docs/                  English + Russian docs, llms.txt, api.json
```

`index.html` stays at the repository root on purpose: it is the default landing demo and the natural entry point for GitHub Pages or a static host. `examples/` holds smaller scenes that each focus on one subsystem (physics, particles, tilemaps).

## Build, run, test

```bash
npm run build       # rebuild chroms.js from src/*.js
npm run check       # syntax-check bundle, CLI and bump script
npm test            # smoke + engine regressions + CLI + long-session soak + release checks
node test/soak.js   # 5,400-frame soak run with steady-state leak counters and frame timing

CI runs the same rebuild, syntax and test checks on Ubuntu and Windows for every pull request and every push to `main`.
```

Serve the folder with any static server for JSON/audio assets:

```bash
python -m http.server 8080
# or: npx serve .
```

## Releases, versions and tags

- Run `node scripts/bump-version.js X.Y.Z` (or `npm run bump -- X.Y.Z`). It validates every target pattern in memory first, then updates `package.json`, `chroms.config.json` (`version` and the `engine` range), `src/00-core.js` (`VERSION`), `docs/api.json`, `docs/llms.txt`, the README and en/ru docs headers, CLI install tags and both demo pages, and rebuilds `chroms.js`. Historical changelog/migration entries are left untouched.
- A release is one commit that bumps the version, fills in `CHANGELOG.md` and the README's "What changed" section, and ships the rebuilt bundle. That commit gets a single annotated tag `vMAJOR.MINOR.PATCH`.
- Only releases are tagged. A commit that does not change the version — a docs refresh, or a fix that lands after a release was already tagged — gets no tag of its own: it is inside the history of the next release tag, so `git log v1.1.3` and release diffs already contain it. Avoid version-like names such as `v1.2.1+docs.1`, which readers and tooling take for a release that never existed.
- Use annotated tags (`git tag -a v1.3.1 -m "Chroms 1.3.1: ..."`), not lightweight ones, so `git describe` and GitHub Releases have a message and a tagger date.
- Checklist: add `CHANGELOG.md` and README release notes → `npm run bump -- X.Y.Z` → `npm run check` → `npm test` (verifies bundle freshness, `api.json` ↔ runtime sync and runs the soak test) → commit → tag → `git push origin main --tags`.

## Design notes and scope

- Canvas 2D, one file, no runtime dependencies, no build step required at runtime.
- Gameplay coordinates are pixels with the origin at the top-left and `y` growing down.
- API angles are degrees; math helpers use radians. Durations are milliseconds; `update(dt)` receives seconds.
- Physics is axis-aligned (AABB); rotated sprites use their unrotated box. Fast bodies/tiles use swept-AABB within a substep.
- Everything is single-threaded and deterministic apart from `Math.random` / the seeded `Random`.
- Scene switches destroy scene objects and scene-scoped timers/tweens; use game-level managers for persistence across scenes.

Deliberate scope limits (candidates for future minor/major releases, not bugs):

- **Canvas 2D only** — no WebGL renderer, custom shaders or GPU batching. For heavy particle/sprite counts, measure on target devices (`node test/soak.js` checks headless simulation cost and leaks, not GPU rasterization).
- **AABB physics only** — no rotated bodies, true circle shapes (`isCircle` / `setCircle()` is cosmetic), joints or sleeping bodies (`Body.setAllowSleep()` is a compatibility no-op). Spatial queries (`queryCircle`, etc.) still test exact circle-vs-AABB distance.
- **One camera per scene** — no camera rotation or split-screen; layer scenes for HUD/modals.
- **UI & maps** — widgets (`Button`, `Joystick`, `Slider`, `ProgressBar`, `Toggle`) exist, but there is no layout system, scroll view, text-input widget or TMX/Tiled importer (tilemaps use plain JSON). Widgets and drag track one primary pointer at a time.

## License

No license file is included in this repository. Add one before distributing.
