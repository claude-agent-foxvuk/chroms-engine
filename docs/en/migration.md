# Migrating and upgrading

Most of this page covers v1.0 → v1.1, because that release changed behavior. v1.1 → v1.2 was additive: new APIs only, with four small semantic changes listed under [Upgrading from 1.1](#upgrading-from-11).

v1.1 keeps the four public v1.0 concepts (`Chroms.Game`, `Chroms.Scene`, `Chroms.Sprite`, `Chroms.Text`) and the shape of `this.add` / `this.physics`, so most small games run unchanged. This page lists the behavioral differences that can still surprise you.

## Upgrading to 1.3.1

1.3.1 is a bugfix and consistency patch: no removed or renamed APIs. Drop in the new `chroms.js` (or run `chroms use 1.3.1`). Five behavioral details to check:

- **Physics queries ignore disabled/inactive/destroyed bodies.** `raycast`, `raycastAll`, `queryRect/Point/Circle` and `overlapRect/Point/Circle` now skip `body.setEnabled(false)` bodies and objects with `active === false` or `destroyed === true`. If you used spatial queries to detect pooled-inactive objects, keep them `active` or filter through `targets` explicitly.
- **`game.events` `preupdate` order.** `preupdate` now fires at the start of simulation (before scene updates, timers/tweens and physics) instead of after physics. `postupdate` still fires after physics and global tweens/timers.
- **Drag lifecycle callbacks.** `input.disableDrag(object)`, `object.destroy()` and `game.pause()` end an active drag immediately and call `onDragEnd` once (previously `disableDrag` dropped the drag silently and `destroy()` leaked a drag target). Guard against the object already being destroyed inside `onDragEnd` before calling further methods on it.
- **Widget state resets.** `Joystick` (value + `onChange`), `Button` (`pressed`/`hovered`) and `Slider` (`dragging`) reset when a modal scene blocks input, on `game.pause()`, and on `widget.setActive(false)`.
- **CLI `status` without a lock file.** `chroms status` in an unmanaged project now checks `chroms.js` against `manifest.engine` too, exiting `2` when `chroms.js` is missing, has no recognizable version banner, or is out of range (previously unmanaged projects exited `0`). `versions` hides pre-release tags, `use` accepts `v1.3.1`, and cache corruption is healed automatically via `.sha256` sidecars.

## Upgrading to 1.3.0

1.3.0 is additive for gameplay code: new math helpers and physics queries, stricter asset and spritesheet checks, and an optional CLI. Three details can still matter:

- `AssetLoader`'s JSON storage property is now `loader.jsonAssets`. It used to be `loader.json`, which shadowed the `loader.json(key, url)` method. Use `loader.getJSON(key)` or the new property; loading and reading JSON assets is otherwise unchanged.
- Bare and wildcard ranges such as `1.2` and `1.2.x` now match every patch release in that prefix. Before, `1.2` matched only `1.2.0`. Ranges with operators (`^`, `~`, `>=`, `<=`, `>`, `<`) are unchanged, and malformed forms such as `1.*.3` are rejected.
- Collision and tilemap callbacks still fire once per frame even though physics can run several substeps. The world now resolves contacts inside each substep so fast bodies and tilemaps no longer tunnel.

The optional `chroms` CLI (Node.js 18+) pins an exact engine version in `chroms.lock.json`; see [the project manager guide](project-manager.md). It is not part of the browser runtime, and projects without a lock file run unchanged (from 1.3.1, `chroms status` still validates their `chroms.js` against `engine`).

## Running v1.0 code

```js
class PlayScene extends Chroms.Scene {
  constructor() {
    super('PlayScene');
  }

  create() {
    this.player = this.add.sprite(380, 280, 40, 40, '#89b4fa');
    this.target = this.add.sprite(200, 150, 25, 25, '#f9e2af');
    this.scoreText = this.add.text(20, 35, 'Score: 0', {
      font: 'bold 22px sans-serif',
      color: '#cdd6f4'
    });
  }

  update(dt) {
    this.player.setVelocity(320, 0);
    if (this.physics.overlap(this.player, this.target)) {
      this.scoreText.setText('Score: 10');
    }
  }
}

new Chroms.Game({
  width: 800,
  height: 600,
  backgroundColor: '#1e1e2e',
  scene: [PlayScene]
});
```

This still works. `Sprite` objects without bodies are accepted by `physics.overlap` as static AABB proxies.

## What changed

### Scene lifecycle and cleanup

- `create()` now runs after `preload()` assets finish, not before a manual loader callback.
- Switching or restarting a scene **destroys** its objects and bodies, and clears `scene.tweens` / `scene.time`.
- A new `shutdown()` hook runs before destruction.
- `game.startScene` can take `{ fade }`.
- `scene.pause()`, `resume()`, `sleep()`, `wake()` exist.

If v1.0 code relied on scene objects surviving a switch, move that state to `game.storage`, a global, or the game-level managers.

### Physics

- Bodies now integrate in a fixed-step world **after** `scene.update()`. v1.0 moved sprites during rendering.
- Global/body gravity, acceleration, drag, max velocity, bounce, sensors, world bounds and tile collision are new.
- `physics.overlap(a, b)` is still a boolean query and still accepts body-less objects, but colliders that move objects must use real bodies.
- Persistent collisions use `physics.addCollider` / `physics.collide`; register them once.
- `sprite.setGravityY()` creates a body on demand. `updatePhysics()` (v1.0 internal) no longer exists.
- Rotation, origin and scale do not change the body; AABB only.

### Rendering and objects

- `draw(ctx)` overrides now receive local coordinates with `(0, 0)` at the object's top-left box (origin-adjusted), not absolute world coordinates.
- Text now defaults to `textBaseline = 'top'`. v1.0 used the canvas default (`alphabetic`), so text drawn at the same `y` sits roughly one line height lower/higher depending on font. Adjust `y` or set `style.baseline: 'alphabetic'`.
- `Sprite.x/y` are still top-left. `setOrigin()` is new and default is still `0, 0`.
- `depth`, `blendMode`, `scrollFactor`, animations, shapes, tilemaps, particles and UI objects are new.
- Scene children are sorted by depth; v1.0 drew insertion order.

### Scene manager

- v1.0 had a constructor patch that created scenes with no arguments. v1.1 calls `new SceneClass()` normally; `super('Key')` and `super({ key })` are both supported.
- Multiple scenes can be registered without immediately starting all of them; `startScene` is explicit.
- `scene.camera` is now a `Camera` instance instead of `{ x, y, zoom }`. Setting `camera.x/y/zoom` still works as world scroll/zoom, but use the methods for follow, bounds, shake and fades.

### Loader

- `load.start(onComplete)` still works; `load.start(onProgress, onComplete)` is new.
- The queue is drained after loading, and failures are collected in `loader.errors` instead of being silent.
- `spritesheet`, `atlas`, `json` and `text` were added.
- JSON/text loading uses `fetch` and therefore requires HTTP.

### Audio

- `sound.play(key, volume)` (numeric second argument) is still accepted.
- The preferred form is `sound.play(key, { volume, rate, loop, channel })`.
- `musicPlay`, `stopMusic`, volume controls and `beep` were added.
- `sound.play` now returns a handle (or `null`).

### Game loop

- `dt` is clamped and time-scaled.
- Physics uses its own accumulator; `scene.fixedUpdate(step)` runs deterministic fixed steps before `update`.
- `game.pause()` stops simulation but keeps rendering.
- `game.timeScale`, `game.time`, `game.tweens`, plugins, debug overlay, scaling modes and `screenshot()` are new.

## Upgrading from 1.1

1.2 added multiple active scenes, collision layers, UI widgets, polygons, sprite tints, pointer events on objects, key chords, color tweens, `repeatDelay`, storage snapshots, music pause and tilemap object layers. Existing code keeps working. Check these assumptions:

- **`startScene` is unchanged** — it still stops every other active scene. Overlays, HUDs and pause menus use `launchScene` / `scene.launch` instead; `game.getActiveScenes()` returns the stack.
- **Physics is scene-aware** — bodies of paused or sleeping scenes are frozen while other scenes keep simulating. Code that paused a scene and still expected its bodies to move must resume it.
- **`body.scene` is now read from the object** — reparenting with `object.addTo(otherScene)` changes which scene owns the body, so the scene filter follows the move.
- **Animations unregister on stop and completion** — `anims.sprites` no longer accumulates every sprite that ever played. Inspect `sprite._anim.playing` (or `isPlaying()`) instead of registry membership.
- **`camera.panTo()` outranks `follow()`** — following is suspended for the duration of the pan and resumes afterwards.

1.2.1 fixed five runtime bugs without API changes: a slept scene now renders after a restart, `panTo` is no longer overwritten by follow, the music-paused flag no longer survives `stopMusic()`, reparented bodies stay in the right scene and stopped or finished animations leave the animation registry.

1.2.3 adds the project manifest (`chroms.config.json`, `Chroms.loadConfig`, `Chroms.validateConfig`, `game.project`) and version range helpers (`Chroms.compareVersions`, `Chroms.satisfies`, `Chroms.isCompatible`). Nothing is removed. Declaring `engine` is new, so existing projects keep working without a manifest; add one to get the version-mismatch warning and metadata in `game.describe()`. Every tagged release in this repository now contains the manifest for its own version.

1.2.2 added `scene.setBlockInput(true)` and the tween `onStop` hook; the rest is fixes. Pointer input now ignores scenes that are not running and scenes under a `blockInput` scene, hit tests respect `Container` transforms, and a stopped fade clears `camera._fadeTween` without calling `onComplete` (use `onStop`). If a paused scene used to receive clicks, move that UI into a running scene instead.

## Version checks

```js
if (Chroms.version.startsWith('1.2')) {
  // use 1.2 APIs
}
```

`Chroms.VERSION` is also available.

## Known 1.0 quirks that are now fixed

- Loader no longer leaves a completed queue in place, so `start()` cannot re-run stale items.
- Sound handles are tracked and can be stopped.
- Failed images still fall back to colored rectangles but no longer stall the queue.
- Scene switching no longer leaves old objects and timers running.
- Canvas resizing keeps the aspect ratio and maps pointer coordinates correctly.
