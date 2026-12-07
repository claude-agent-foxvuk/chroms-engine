# Changelog

All notable changes to Chroms. The project follows semantic versioning.

## [1.3.1] — 2026-12-06

A bug-fix and consistency release following the 1.3.0 review. All changes are backward compatible: optional `options` arguments on area/point physics queries, `chroms --version`, and fixes across the CLI, input, widgets, render state and AI manifests.

### Added

- `queryRect`, `overlapRect`, `queryPoint` and `overlapPoint` accept an optional `{ targets, includeSensors }` argument, matching `queryCircle` / `overlapCircle` and `raycast` / `raycastAll`.
- `chroms --version` / `-v` prints the CLI's bundled engine version without requiring a project.
- `Chroms.describe()` and `docs/api.json` now expose an explicit `limitations` list (Canvas 2D only, AABB physics, one camera per scene, no TMX/layout/scroll views, single-primary-pointer widgets) and the full `Chroms.Math` helper list.
- Added `scripts/bump-version.js` (`npm run bump -- X.Y.Z`) — the manifest/version updater referenced by the README — which validates every target pattern before writing and rebuilds `chroms.js`.
- Added `test/soak.js`: 5,400 headless frames (~90 simulated seconds) with 29 scene restarts, modal overlays, pooled bullets, destroyed interactive/draggable pickups, particles, tweens, timers and animations, asserting zero growth in engine registries, bounded canvas save depth and stable per-frame cost.

### Fixed — CLI

- `chroms status` in a project without `chroms.lock.json` now validates the `chroms.js` on disk: a missing bundle, an unrecognized bundle header, or a bundle outside `chroms.config.json`'s `engine` range exits with code `2` and a recovery hint instead of silently reporting `0`.
- Downloads from the GitHub Contents API verify the returned git blob SHA-1; cached bundles are checked against a `.sha256` sidecar and re-downloaded automatically if corrupted.
- `chroms use v1.3.1` normalizes the leading `v`; pre-release tags (such as `v1.4.0-rc.1`) are no longer listed by `chroms versions`, since release bundle banners carry exact `X.Y.Z` versions only.

### Fixed — physics

- `raycastAll`, `queryRect`, `overlapRect`, `queryPoint` and `overlapPoint` now skip disabled bodies and inactive or destroyed objects, matching `queryCircle`. Previously rays and rect/point queries still hit pooled (`setActive(false)`) or disabled bodies.
- Sensor defaults are preserved: raycasts skip sensors unless `includeSensors: true`; rect, point and circle queries include sensors unless `includeSensors: false`.
- `raycastAll` with non-finite coordinates returns `[]` instead of producing `NaN` hits. `overlapRect`, `overlapPoint` and `overlapCircle` short-circuit without allocating a filtered array.

### Fixed — input and widgets

- `Joystick` resets `value`, `magnitude` and `activeTouch` (and notifies `onChange`) when a modal scene blocks input (`scene.setBlockInput(true)`), when `game.pause()` is called, or on `setActive(false)`. Previously a character could keep moving under a modal dialog.
- `Button` clears `pressed`/`hovered` and `Slider` clears `dragging` on input blocking, `game.pause()` and `setActive(false)`. `game.pause()` also ends an active drag immediately, so releasing the pointer during a pause cannot fire a button `click` on resume.
- `Button`, `Joystick`, `Slider` and `Toggle` hit tests convert screen coordinates through their own scene's camera instead of the shared `pointer.worldX/Y` (which belongs to whichever scene updated last).
- Keyboard events targeting HTML `input`, `textarea`, `select` or `contentEditable` elements no longer drive game actions or get `preventDefault()`; `keyup` still releases a key held before focus entered a form field. Window `blur` now emits `action-up` for held actions.
- `wheelDelta` accumulates wheel events within a frame instead of keeping only the last event.
- Releasing the primary touch while another touch remains on screen hands primary tracking to the remaining touch instead of reporting `pointer.isDown === false`.
- `GameObject.destroy()` unregisters the object from drag targets and cleanly ends an active drag on it (`onDragEnd` fires once, `isDragged` resets), preventing `_dragTargets` growth across destroyed objects and scene restarts. `Body.setAllowSleep()` is documented as a compatibility no-op.

### Fixed — loop and rendering

- `game.events` `preupdate` now fires before scene updates and physics; previously it fired immediately before `postupdate` after the whole simulation step.
- `Scene._render()` wraps the HUD pass and camera overlays in an outer `try/finally`, so a throwing screen-space child can no longer leak a `ctx.save()` or `camera.backgroundColor` fill style onto the canvas stack.

### Tooling

- `build.js`, `scripts/bump-version.js` and `test/release.js` normalize CRLF line endings, so a Windows checkout produces the same bundle bytes as Linux and the bump script finds its patterns there. Added `.gitattributes` (`* text=auto eol=lf`) so future checkouts stay LF.
- Added a GitHub Actions CI workflow that rebuilds the bundle, checks it is byte-identical to `src/*.js`, and runs `npm run check`, `npm test` and `git diff --check` on Ubuntu and Windows for every pull request and push to `main`.

### Docs, manifests and tests

- Removed a duplicate top-level `"mathHelpers"` key in `docs/api.json` that caused `JSON.parse` to discard the 1.3.0 math helper entries; documented `Game.setProjectConfig`/`getProjectConfig`, `GameObject.toLocal`/`inScreenSpace`/`isScreenSpace`, `Body.setAllowSleep`, `AnimationManager.forget`, `InputManager` interactive helpers, missing game events (`project-config`, `project-warning`, `action-down`, `action-up`) and the `api.json` `methods` schema convention.
- Updated `docs/llms.txt` and English/Russian guides for spatial query options, widget reset behavior, editable-target keyboard handling, drag cleanup, `preupdate` order, `chroms status` exit codes and group pooling (`setActive(false).setVisible(false)`); added an "Upgrading to 1.3.1" section to `migration.md`.
- Fixed broken Phaser-style `this.scene.start(...)` / `this.scene.restart()` / `this.scene.launch(...)` snippets across `getting-started.md`, `game-and-scenes.md`, `game-objects.md` and `effects-and-camera.md` (scene control methods live directly on `Chroms.Scene`: `this.start(...)`), and removed the stale "No continuous collision detection" limitation left over from before 1.3.0's swept-AABB fix.
- `test/release.js` now checks bundle freshness against `src/*.js`, all 14 versioned file markers, EN/RU guide parity and doc code blocks for Phaser `this.scene.*` calls, rejects duplicate JSON keys, verifies `project.version` satisfies `project.engine`, and cross-checks every public runtime method and math helper against `docs/api.json` and `Chroms.describe()` instead of hardcoding 1.3.0 method names.

## [1.3.0] — 2026-12-06

A feature release that adds the official project/version manager CLI and corrects wildcard version-range matching.

### Added — project/version manager

- Added the dependency-free `chroms` CLI for Node.js 18+: `chroms status`, `chroms versions` and `chroms use VERSION`.
- `status` reports the manifest compatibility range, exact locked engine version, detected bundle version and SHA-256 integrity.
- `versions` reads tagged releases from the official GitHub repository; `use` fetches a tagged bundle, validates its embedded version and checks it against the project's `engine` range.
- Added `chroms.lock.json` to pin an exact version and bundle hash. Downloads are cached, old project bundles are backed up in the user cache, and a failed activation restores the previous bundle and lock.
- Added English and Russian CLI guides. Projects can select an explicit directory with `--project`, another GitHub repository with `--repo`, or opt out of the compatibility-range check with `--force`.

### Added — engine utilities

- Added five math helpers: `Chroms.Math.moveTowards`, `normalizeAngle`, `lerpAngle`, `pingPong` and `roundTo`.
- Added five physics queries: `raycastAll`, `queryCircle`, `overlapCircle`, `overlapRect` and `overlapPoint`.

### Fixed

- Bare partial ranges such as `1.2` and wildcard ranges such as `1.2.x` / `1.2.*` now match all patch versions in that prefix instead of incorrectly requiring exactly `1.2.0`.
- Version ranges with a numeric segment after a wildcard (for example `1.*.3`) are rejected as malformed.
- Hardened config cloning/merging against prototype pollution and made engine-owned Canvas save/restore safe when rendering throws.
- Fixed pointer coordinate conversion for camera/world/HUD input and drag, pointer-cancel cleanup, and JSON asset loading (including HTTP errors).
- Validated sprite-sheet frame dimensions, spacing and margins; prevented excessive frame counts.
- Fixed disabled physics worlds, added swept-AABB handling for fast body and tilemap collisions, and made hidden-tab pause stop simulation updates.
- `AssetLoader` exposes JSON assets as `jsonAssets` instead of shadowing the `json()` method with a `json` property.
- Collision and tilemap callbacks still fire once per frame when the physics world runs several substeps.
- The build banner now reads its version from `package.json` and omits timestamps for reproducible builds.

### Tests

- Added CLI smoke tests for release listing, activation, lock integrity, backups, compatibility enforcement, and detection of a modified bundle.
- Added engine regression coverage for the new math/physics APIs, input transforms, canvas state, asset loading, continuous collision checks and config safety.

## [1.2.3] — 2026-11-27

A small feature release: project metadata, version helpers and a batch of runtime fixes.

### Added — project metadata

- `chroms.config.json`: a project manifest with `name`, `version`, `engine`, `description`, `author` (string or `{ name, email, url }`), `license`, `homepage`, `entry`, `keywords` and `configVersion`. `name` and `engine` are required; the rest is optional.
- `engine` accepts an exact version or a range: `1.2.3`, `^1.2`, `~1.2.3`, `>=1.2.0`, `1.x`, `*`, `||` and comma-separated constraints.
- `Chroms.loadConfig(url)` fetches `chroms.config.json`, validates it and resolves with the normalized manifest; `Chroms.validateConfig(data)` returns `{ ok, errors, warnings, config }` for an already parsed object.
- `new Chroms.Game({ project })` stores it as `game.project`, emits `project-config`, exposes `game.getProjectConfig()` and `game.projectErrors`, and includes it in `game.describe().project`. A manifest built for another engine version only warns (`project-warning`).
- `Chroms.compareVersions(a, b)`, `Chroms.satisfies(version, range)`, `Chroms.isCompatible(range)` and `Chroms.CONFIG_SCHEMA_VERSION`.
- **Every release in this repository now contains the manifest.** Older tagged commits were rewritten with the same messages, authors and dates so each one carries a `chroms.config.json` for its own version, and the tags were moved to the rewritten commits.

### Fixed

- Physics separation moved immovable-body collisions along both axes: a vertical hit also shifted the body horizontally by the overlap and a horizontal hit shifted it vertically. Each axis now moves only along the resolved axis.
- `sound.setSfxVolume()` changed the stored value but not the volume of sounds already playing; it now re-applies channel volumes immediately.
- A fade started by `stopMusic(fade)` kept a reference after the handle stopped and went on writing its volume; `stopAll()` also kept pending fades and the paused-music flag. Fades are dropped with their handle and `stopAll()` clears the paused state.
- `sound.play()` chose the music channel for any looping sound even when `channel: 'sfx'` was passed; an explicit channel now wins.
- Window blur left held keys, the pointer-down flag, secondary pointers and an active drag alive. Blur now releases all of them.
- `enableDrag({ dragX: false })` snapped the locked axis back to the position the object had when dragging was enabled, not to its position when the drag began.
- `game.sendToBack()` reordered the stack without updating `game.currentScene`, which stayed on the scene that had just moved to the bottom.
- `game.removeScene()` left a queued scene start behind, so the removed scene could come back when the loader finished.
- `EventEmitter.once()` removed listeners with `off()`, which also deleted a persistent `on()` listener registered with the same function and context. It now removes only its own entry.
- Loading a texture atlas whose image failed registered a broken atlas as loaded; the failure is now reported through `loader.errors` and `load-complete`.
- `loader.get(key)` returned `null` for sprite sheets and atlases even though `loader.has(key)` was true.
- `camera.setSize()` changed the viewport without re-applying camera bounds, leaving the camera outside its limits after a resize.
- `TweenManager` emitted `complete` for tweens that were stopped or dropped with their target. It now emits `remove` for every removal and `complete` only for a tween that finished.

### Tests

- Regressions for vertical/horizontal separation against immovable bodies, SFX volume changes, fade cleanup, drag axis locks, `sendToBack()`, `EventEmitter.once()`, manifest validation and engine-range matching.

### Docs

- Version bumped to 1.2.3 across the README, docs (en/ru), API manifest, `llms.txt`, demo pages, bundle header and `package.json`.
- Documented the manifest, `Chroms.loadConfig` / `validateConfig`, `game.project`, the engine-version warning and the version range helpers.
- Documented that every tagged release contains a `chroms.config.json` for its own version.

## [1.2.2] — 2026-11-27

A bug-fix release that closes the remaining known issues from the 1.2 review. The API only grows: `scene.blockInput`, `scene.setBlockInput()`, `object.toLocal()`, `object.inScreenSpace()` and the tween `onStop` hook.

### Fixed

- Pointer input ignored scene state: hidden or paused scenes still received `setInteractive` clicks, buttons, sliders, toggles and joysticks, and `game.pause()` did not stop them. Input is now filtered by `scene.status === 'running'`, by `game.paused` and by `scene.blockInput` on any scene above.
- Hit tests used raw `x`/`y`, so interactive objects inside a `Container` were clickable at the wrong place (or not at all). `toLocal()` now walks the parent chain (position, rotation, scale, origin), and drag offsets are stored in the parent's space.
- Disabling input or emptying the interactive list dropped hover state without emitting `pointerout`, leaving `object.isHovered` stuck at `true`. The manager now emits `pointerout` for each object it forgets.
- `wake()` always resumed a sleeping scene as `running`, so a scene paused before `sleep()` silently restarted. `sleep()` remembers the status and `wake()` restores it.
- `camera.fadeOut()` / `fadeIn()` kept `_fadeTween` after the tween was stopped, and stopping a fade still ran `onComplete`. Stopped fades now clear the reference, and `Tween.stop()` calls an optional `onStop` instead of `onComplete`. `panTo()` / `zoomTo()` clear their references on stop as well.
- Starting a scene while another scene's assets were loading reset the shared loader queue, losing the new scene's queued assets. Starts are now queued (`scene-queued`) and drained when the load finishes.
- `Scene._render()` left the camera transform and a `save()` on the canvas stack when a child threw during the world pass. The pass is wrapped in `try/finally`.
- The error overlay drew under whatever transform was active when the exception happened. It now resets `setTransform`, `globalAlpha` and `globalCompositeOperation` before drawing.
- `_simulate` could step physics for a scene that had stopped itself inside `update()`. Running scenes are collected before updates and re-filtered afterwards.

### Changed

- `Sprite` caches its resolved frame per texture/frame key instead of calling `loader.getFrame()` on every draw.
- `ParticleEmitter.draw()` computes alpha/scale ranges and the flat color once per draw, not once per particle.
- `PhysicsWorld.step()` reuses one cache map (`_cacheStore`) instead of allocating a `Map` per step.

### Tests

- Regressions for scene-status and `blockInput` input gating, `game.pause()`, container hit tests, `onStop`, cancelled fades, the error-overlay transform reset, queued scene starts, reused physics cache and cached sprite frames.

### Docs

- Version bumped to 1.2.2 across the README, docs (en/ru), API manifest, `llms.txt`, demo pages and bundle header.
- Documented input gating, `blockInput`, the parent-aware hit tests, `onStop` and the scene-start queue.
- Documented the versioning and tag policy in the README: annotated tags only on release commits, and no version-like tag names for non-release commits.

## [1.2.1] — 2026-11-27

A patch release with five runtime fixes. No API changes.

### Fixed

- A scene put to `sleep()` stayed invisible after it was restarted, because scene cleanup never restored `camera.visible`.
- `camera.panTo()` was overwritten by `follow()` every frame: the follow lerp ran after the pan tween and reset the position. Following is now suspended while a pan is running and resumes when the pan ends.
- `sound.musicPause()` left the paused flag set after the track was stopped, so a new track reported `isMusicPlaying() === false` and `musicResume()` acted on a stale state. `musicPlay()` and `stopMusic()` reset it.
- `body.scene` was captured when the body was created, so `object.addTo(otherScene)` left the body tied to the old scene and scene-aware physics froze or simulated it incorrectly. The body now reads the owning scene from its object.
- The animation registry only dropped destroyed sprites. `anims.stop()`, `sprite.stop()` and a finished animation now unregister as well, so pooled sprites no longer accumulate; `anims.stopAll()` iterates a copy so it does not skip entries while unregistering.

### Tests

- Regressions for the slept-scene restart, `panTo` versus `follow`, the stale music-paused flag, reparented bodies and animation registry cleanup.

### Docs

- Version bumped to 1.2.1 across the README, docs (en/ru), API manifest, `llms.txt`, demo pages and the bundle header.
- The compatibility notes no longer claim that sliders are missing.

## [1.2.0] — 2026-11-26

A feature release: layered scenes, collision layers, UI widgets and richer input. Every 1.1.x API keeps working.

### Added — scenes

- Multiple active scenes: `game.launchScene(key)`, `scene.launch(key)`, `game.getActiveScenes()`, `game.sceneStack`, `bringToTop()` / `sendToBack()`, `scene.isActive()`, and the events `scene-launch`, `scene-bring-to-top`, `scene-sent-to-back`.
- All running scenes update and render in stack order (bottom to top); `game.currentScene` is the topmost one.
- Physics is scene-aware: bodies of paused or sleeping scenes are skipped while other scenes keep simulating.

### Added — physics

- Collision layers and masks: `body.collisionGroup`, `body.collidesWith`, `setCollisionGroup()`, `setCollidesWith()`, plus `world.setCollisionMatrix({ player: ['enemy'] })`. Honoured by colliders, `overlap()` and `collideNow()`.
- `world.moveTo(object, x, y, speed)` and `body.setVelocityFromAngle(degrees, speed)`.
- A per-step cache for body lists, so collider checks stop rebuilding arrays for every pair.

### Added — UI and rendering

- `add.slider`, `add.progressBar` and `add.toggle` with change callbacks, ranges, steps, disabled states and an animated toggle knob.
- `add.polygon(x, y, points, { color, stroke, closed })` with `containsPoint()` and `getArea()`.
- `sprite.setTint(color)` / `clearTint()`, cached per texture frame through an offscreen canvas.
- `tilemap.getObjects(layer)` and `tilemap.getObjectByName(name)` for object layers.

### Added — input

- `object.setInteractive({ onClick, onHover, onOut, onDown, onUp, hitArea, offsetX, offsetY })` emits `pointerover`, `pointerout`, `pointerdown`, `pointerup` and `click`, keeps `object.isHovered` in sync and unregisters on destroy.
- Key chords: `input.addKeyCombo(name, codes)`, `keyComboDown()`, `keyComboJustDown()`.
- `input.pointer.button` and pointer pressure.

### Added — effects, data, audio

- Tween `repeatDelay`.
- Color tweens now interpolate `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `rgba()` values instead of flipping at 50%.
- `storage.export()` and `storage.import(snapshot, replace?)`.
- `sound.musicPause()`, `sound.musicResume()` and `sound.isMusicPlaying()`.

### Changed

- `removeScene(key)` stops and cleans the scene through the same path as `stopScene()`.
- `game.destroy()` shuts down every active scene, not only the current one.

### Docs

- README, English and Russian docs, `docs/api.json` and `docs/llms.txt` describe the 1.2.0 API.

### Tests

- Coverage for multi-scene launch/pause/reorder/stop, collision layers and matrix, steering helpers, slider/progress/toggle widgets, polygon geometry, sprite tinting, interactive pointer events, key chords, color tweens, `repeatDelay`, storage snapshots, music pause and tilemap object layers.

### Known limitations

- All active scenes share one physics world and one pointer; `input.pointer.worldX/Y` belongs to the last updated scene, so HUD scenes should use `setScrollFactor(0)`.
- Scenes load one at a time. A start requested while another scene was mid-load was not supported in 1.2.1; **resolved in 1.2.2**, where such starts are queued (`scene-queued`) and drained when the loader finishes.

## [1.1.3] — 2026-11-26

Small bug-fix release with manual stepping and a runtime error overlay.

### Added

- `game.step(dt?)` advances one frame (default `game.fixedStep`) outside `requestAnimationFrame`, so tests, replays, turn-based games and headless harnesses can drive the loop deterministically. `dt` is not clamped by `maxDelta`.
- Runtime error overlay: an exception thrown from `update()` or `render()` is caught, logged once, emitted as `game.events.on('error', (error, phase))`, drawn over the canvas and pauses the game. `game.lastError` holds message, stack, phase, frame and time; `game.clearError()` dismisses the overlay. Configure with `errorOverlay` (`{ show, title }`) or disable catching with `catchErrors: false`.

### Fixed

- `camera.zoomTo()` tweened `zoom` without its limits, so a small or negative target produced an infinite `worldView`. Zoom is now clamped to 0.05–20 while tweening and on completion, and a running zoom tween is stopped before a new one starts.
- `physics.stats.time` measured with `Date.now()` instead of `performance.now()`.
- `tween.complete()` on a yoyo tween started the return leg instead of finishing: it now applies the end value, fires `onComplete` and unregisters itself.
- A `pointercancel` (touch interrupted by the system, finger leaving the surface) left `input.pointer.isDown` stuck and kept drag state alive; `pointerup` and `pointercancel` now share one release path.

### Docs

- Version 1.1.3 across the README, API manifest, llms.txt, changelog and demos.
- Documented `game.step`, the error overlay, `errorOverlay` and `catchErrors`.

### Tests

- Regression coverage for `game.step`, zoom clamping, yoyo `complete()`, `pointercancel` and the paused error overlay.

## [1.1.2] — 2026-11-26

A bug-fix release with a small set of additions. Nothing in 1.1.1 is removed.

### Added

- `camera.panTo(x, y, duration, ease?)` glides the camera to a world position with a tween.
- `game.setPixelArt(true)` switches to crisp pixel-art rendering (no smoothing, one device pixel per game pixel); `setPixelArt(false)` restores the defaults.
- `game.toggleFullscreen()` requests or exits document fullscreen and resolves quietly when the browser blocks it.
- `group.getByName(name)` and `group.getClosest(x, y, aliveOnly?)` on `Group`.
- `anims.pauseAll()`, `anims.resumeAll()` and `anims.stopAll()` now drive every sprite that played an animation; previously `pauseAll` was a no-op.
- Particle `size` accepts `{ min, max }` and is sampled per particle.

### Fixed

- `TileSprite` applied its scroll offset twice on browsers without `CanvasPattern.setTransform`, shifting the tiles.
- Tween `hold` had no visible effect: yoyo and repeating tweens jumped back to their start value immediately instead of holding the end value.
- Physics colliders built from plain objects survived a scene switch and kept colliding in the next scene; colliders are now scoped to the current scene.
- `physics.stats.pairs` accumulated for the whole session instead of reporting pairs per step.
- Starting a second `camera.fadeIn()`/`fadeOut()` while one was running tweened the same alpha twice.
- `Body.setAllowGravity` was defined twice.
- `AnimationManager` kept a reference to every sprite that ever played an animation, including destroyed ones. A sprite now removes itself from the registry in `destroy()`, so long-running games no longer grow an unbounded sprite list.

### Docs

- Version 1.1.2 across the README, API manifest, changelog and demos.
- The README, docs and `Chroms.describe()` now state explicitly that the API is inspired by Phaser 3 (independent Canvas 2D implementation).

### Tests

- Regression coverage for tween hold, ranged particle size, animation manager control, group lookup, `panTo`, `setPixelArt`, the fullscreen guard and collider scene scoping.

## [1.1.1] — 2026-11-26

### Fixed

- Yoyo animations now finish after the return leg instead of looping forever, so `repeat: 0` completes and repeat counts work.
- The audio loader no longer reports progress twice when both `loadeddata` and `canplaythrough` fire for the same asset.
- Scene event listeners are removed when a scene is cleaned up, preventing duplicate handlers after `restart()` or repeated `startScene()` calls.
- Plugins from the game config are installed before the first scene is created, so `create()` can use them.

### Tests

- Added regression coverage for yoyo animation completion, plugin install order and scene-listener cleanup.

## [1.1.0] — 2026-11-26

This release turns the v1.0 prototype into a complete small engine. The v1.0 API (`Game`, `Scene`, `add.sprite`, `add.text`, `physics.overlap`) continues to work.

### Added — core

- Fixed-step scene updates (`fixedUpdate`) and a fixed-step physics accumulator.
- Scene registry with `addScene`, `getScene`, `removeScene`, `startScene`, `stopScene`, `pauseScene`, `resumeScene`, `sleepScene`, `wakeScene`.
- Scene transitions with `{ fade, fadeColor }`.
- Automatic loading screen with progress bar and configurable style.
- Scaling modes `fit`, `letterbox`, `stretch`, `none`, pixel-ratio handling and pointer remapping.
- Game pause/resume, time scaling, screenshot, plugins, `destroy()`.
- Debug overlay (FPS, objects, bodies, scene, body boxes, pointer) toggled by a key.
- `Chroms.describe()` AI manifest, `docs/api.json`, `docs/llms.txt`.

### Added — objects and rendering

- `GameObject` transform system: origin, scale, rotation, alpha, depth, blend modes, visibility, active state, names, data bags, events, destruction.
- Screen-space HUD objects with `setScrollFactor(0)`.
- `Rect` with rounded corners and strokes, `Circle`, `Line`, `TileSprite`.
- `Text` with alignment, wrapping, fixed width, line spacing, stroke, shadow, background, padding and typewriter effect.
- `Container` parent transforms and `Group` collections with pooling helpers.
- `Button` with hover/press/disabled states and `Joystick` for touch controls.
- Sprite sheets, texture atlases, frame selection, flipping and animation playback.
- `AnimationManager` with frame ranges, frame rate, repeat, yoyo and callbacks.
- Depth sorting and camera-culled tilemap rendering.

### Added — physics

- `Body` with velocity, acceleration, gravity, drag, max velocity, bounce, immovable/static, sensors, world bounds, blocked flags and callbacks.
- `PhysicsWorld` with fixed stepping, persistent colliders, overlap pairs, one-shot queries, raycasts, rectangle/point queries, stats and debug flag.
- Group/array/object/body targets for colliders and queries.
- Tilemap collision resolution and `addTilemapCollider`.
- Collision events on the world, body and object level.

### Added — input

- Action bindings, key capture/release, multiple pointers, wheel delta.
- World-space pointer coordinates through the camera.
- Drag-and-drop for game objects.
- Gamepad polling helpers.
- Virtual joystick object.

### Added — effects and camera

- `TweenManager`/`Tween`: delays, yoyo, repeat, hold, dotted property paths, `{ from, to }`, 30+ easings, counters, sequential chains, per-tween and global time scales.
- `TimerManager`/`Timer`: delays, loops, repeats, named timers, pause/resume, progress.
- Particle emitters: speed/angle/lifespan ranges, colors, alpha/scale curves, gravity, zones, follow, textures, blend modes, bursts.
- Camera: follow with lerp, deadzone, offsets, bounds, zoom, zoom tweens, shake, fade in/out, flash, background color, world/screen conversion.

### Added — assets, audio, data

- Loader queues for images, audio, JSON, text, sprite sheets and atlases; progress and error reporting.
- Sound manager: SFX/music channels, per-play volume/rate, music fades, master/music/SFX volume, mute, WebAudio beeps, gesture unlock.
- `SaveManager` with localStorage, namespace and in-memory fallback.
- Seeded `Random`, `Vec2`, math helpers and easings.

### Added — content and tooling

- New arena demo (`index.html`) and multi-scene showcase (`examples/showcase.html`).
- English and Russian documentation, migration guide, AI agent guide, API manifest.
- `build.js` bundler from `src/` and a headless smoke test (`test/smoke.js`).

### Changed

- The game loop clamps and time-scales `dt`; physics runs after `scene.update()`.
- Scene switching destroys previous scene objects, bodies, tweens and timers.
- Text now defaults to `textBaseline: 'top'`.
- `scene.camera` is a `Camera` instance instead of a plain object.
- Custom `draw(ctx)` implementations receive local coordinates.
- `sound.play` returns a handle and accepts options (numeric volume still supported).
- Asset queue is drained after loading; failed assets are recorded and do not block `create()`.

### Fixed

- Loader no longer re-runs stale queue items after completion.
- Sound playback is tracked and can be stopped.
- Canvas resizing preserves aspect ratio and maps pointer coordinates correctly.
- Old scene objects/timers no longer leak across scene switches.
- Collision velocity response on the X axis and tile collision velocity response.

### Compatibility

- v1.0 scenes (`super('Key')`), factories, sprites, texts, `setVelocity`, `setGravityY`, `physics.overlap` and `load.start(callback)` remain supported.
- See `docs/en/migration.md` and `docs/ru/migration.md`.

### Known limitations

- Canvas 2D only; no WebGL, shaders or batching.
- AABB physics only; no rotated bodies, circles, joints or continuous collision detection.
- One camera per scene; no split-screen.
- No TMX/Tiled import, object layers or tile properties.
- No built-in text inputs, sliders, layouts or scroll views.
