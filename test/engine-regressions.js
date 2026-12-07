'use strict';

const assert = require('assert');
const { installDom } = require('./stub-dom');
const dom = installDom();
const Chroms = require('../chroms.js');

async function run() {
  // Math helpers added in 1.3.0.
  assert.strictEqual(Chroms.Math.moveTowards(0, 10, 3), 3);
  assert.strictEqual(Chroms.Math.moveTowards(8, 10, 3), 10);
  assert.strictEqual(Chroms.Math.moveTowards(8, 10, -3), 8);
  assert.ok(Math.abs(Chroms.Math.normalizeAngle(-Math.PI / 2) - 1.5 * Math.PI) < 1e-10);
  assert.ok(Math.abs(Chroms.Math.lerpAngle(350 * Math.PI / 180, 10 * Math.PI / 180, 0.5)) < 1e-10);
  assert.strictEqual(Chroms.Math.pingPong(7, 5), 3);
  assert.strictEqual(Chroms.Math.pingPong(-2, 5), 2);
  assert.strictEqual(Chroms.Math.roundTo(12.345, 2), 12.35);
  assert.strictEqual(Chroms.Math.roundTo(126, -1), 130);

  // Clone/merge must not invoke the legacy __proto__ setter or copy inherited keys.
  const hostile = JSON.parse('{"__proto__":{"polluted":true},"safe":1}');
  const cloned = Chroms.utils.clone(hostile);
  assert.strictEqual(Object.prototype.polluted, undefined);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(cloned, '__proto__'), true);
  const merged = Chroms.utils.deepMerge({}, hostile);
  assert.strictEqual(Object.prototype.polluted, undefined);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(merged, '__proto__'), true);

  // Disabling the physics world now disables collision checks and callbacks too.
  const disabled = new Chroms.PhysicsWorld({ enabled: false });
  const da = { x: 0, y: 0, width: 10, height: 10, active: true };
  const db = { x: 5, y: 0, width: 10, height: 10, active: true };
  disabled.add(da);
  disabled.add(db);
  let disabledHits = 0;
  disabled.collide(da, db, () => { disabledHits += 1; });
  disabled.step(1 / 60, []);
  assert.strictEqual(disabledHits, 0);
  assert.strictEqual(da.x, 0);
  assert.strictEqual(db.x, 5);

  // Swept AABB catches a fast body that crosses a thin wall within one substep.
  const world = new Chroms.PhysicsWorld({ fixedStep: 1 / 120 });
  const mover = { x: 0, y: 0, width: 2, height: 2, active: true };
  const wall = { x: 5, y: 0, width: 2, height: 2, active: true };
  world.add(mover);
  world.add(wall, { immovable: true });
  mover.body.setVelocity(1000, 0);
  let wallHits = 0;
  world.collide(mover, wall, () => { wallHits += 1; });
  world.step(1 / 60, []);
  assert.ok(wallHits > 0, 'swept collision should report the fast body');
  assert.ok(mover.x <= 3.01, 'fast body should stop at the near side of the wall: ' + mover.x);

  // Tilemap colliders use the same swept path check.
  const tileWorld = new Chroms.PhysicsWorld({ fixedStep: 1 / 120 });
  const tileMover = { x: 0, y: 0, width: 1, height: 1, active: true };
  const map = new Chroms.Tilemap(null, {
    tileWidth: 2,
    tileHeight: 2,
    width: 8,
    height: 1,
    layers: [{ name: 'wall', solid: true, data: [0, 0, 1, 0, 0, 0, 0, 0] }]
  });
  tileWorld.add(tileMover);
  tileMover.body.setVelocity(1000, 0);
  tileWorld.addTilemapCollider(tileMover, map);
  tileWorld.step(1 / 60, []);
  assert.ok(tileMover.x <= 3.01, 'fast body should stop before a solid tile: ' + tileMover.x);

  // A 60fps frame runs two 120Hz substeps. Contacts are resolved in each
  // substep, but callbacks must still fire once per frame, as in 1.2.
  const reportWorld = new Chroms.PhysicsWorld({ fixedStep: 1 / 120 });
  const reportA = { x: 0, y: 0, width: 10, height: 10, active: true };
  const reportB = { x: 5, y: 0, width: 10, height: 10, active: true };
  reportWorld.add(reportA);
  reportWorld.add(reportB, { immovable: true });
  let pairReports = 0;
  reportWorld.addCollider(reportA, reportB, () => { pairReports += 1; }, { overlapOnly: true });
  const reportMap = new Chroms.Tilemap(null, {
    tileWidth: 16,
    tileHeight: 16,
    width: 2,
    height: 2,
    layers: [{ name: 'walls', solid: true, data: [1, 1, 1, 1] }]
  });
  const tileReporter = { x: 0, y: -16, width: 16, height: 16, active: true };
  reportWorld.add(tileReporter);
  let tileReports = 0;
  reportWorld.addTilemapCollider(tileReporter, reportMap, () => { tileReports += 1; });
  tileReporter.body.setVelocity(0, 1000);
  reportWorld.step(1 / 60, []);
  assert.strictEqual(reportWorld.stats.steps, 2, 'the frame should run two substeps');
  assert.strictEqual(pairReports, 1, 'overlap callback should fire once per frame');
  assert.strictEqual(tileReports, 1, 'tile callback should fire once per frame');

  // New radius queries and all-hit raycasts.
  const queryWorld = new Chroms.PhysicsWorld();
  const near = { x: 4, y: 4, width: 4, height: 4, active: true };
  const far = { x: 12, y: 4, width: 4, height: 4, active: true };
  queryWorld.add(near);
  queryWorld.add(far);
  assert.deepStrictEqual(queryWorld.queryCircle(0, 6, 6), [near.body]);
  assert.strictEqual(queryWorld.overlapRect(0, 0, 5, 5), true);
  assert.strictEqual(queryWorld.overlapRect(30, 30, 5, 5), false);
  assert.strictEqual(queryWorld.overlapPoint(4, 4), true);
  assert.strictEqual(queryWorld.overlapPoint(30, 30), false);
  assert.strictEqual(queryWorld.overlapCircle(0, 6, 6), true);
  assert.strictEqual(queryWorld.overlapCircle(0, 6, 2), false);
  const rayHits = queryWorld.raycastAll(0, 6, 30, 6);
  assert.deepStrictEqual(rayHits.map((hit) => hit.body), [near.body, far.body]);
  assert.strictEqual(queryWorld.raycast(0, 6, 30, 6).body, near.body);

  // Camera transforms are true inverses, including the shake offset.
  const camera = new Chroms.Camera(null, 10, 20, 100, 100, 2);
  camera.shakeOffset.set(6, -4);
  const screen = camera.worldToScreen(50, 60);
  const worldPoint = camera.screenToWorld(screen.x, screen.y);
  assert.ok(Math.abs(worldPoint.x - 50) < 1e-10);
  assert.ok(Math.abs(worldPoint.y - 60) < 1e-10);

  // Interactive children inherit screen-space and each object's own camera.
  const sceneA = { status: 'running', children: [], camera: new Chroms.Camera(null, 100, 40, 100, 100, 2) };
  const input = Object.create(Chroms.InputManager.prototype);
  input.pointer = { x: 20, y: 30, worldX: 999, worldY: 999 };
  const hud = new Chroms.Container(sceneA, 0, 0).setScrollFactor(0);
  const hudChild = new Chroms.Rect(sceneA, 5, 6, 10, 10, '#fff');
  hud.add(hudChild);
  assert.deepStrictEqual(input._interactivePoint(hudChild), { x: 20, y: 30 });
  const worldObject = new Chroms.Rect(sceneA, 5, 6, 10, 10, '#fff');
  assert.deepStrictEqual(input._interactivePoint(worldObject), sceneA.camera.screenToWorld(20, 30));
  const sceneB = { status: 'running', children: [], camera: new Chroms.Camera(null, -30, 5, 100, 100, 1) };
  const otherObject = new Chroms.Rect(sceneB, 0, 0, 10, 10, '#fff');
  assert.deepStrictEqual(input._interactivePoint(otherObject), sceneB.camera.screenToWorld(20, 30));

  // Engine-owned Canvas save/restore pairs remain balanced when drawing throws.
  const ctx = {
    depth: 0,
    save() { this.depth += 1; },
    restore() { this.depth -= 1; },
    translate() {},
    rotate() {},
    scale() {}
  };
  const drawable = new Chroms.GameObject(null, 0, 0, 1, 1);
  drawable.draw = () => { throw new Error('expected draw failure'); };
  assert.throws(() => drawable.render(ctx), /expected draw failure/);
  assert.strictEqual(ctx.depth, 0);

  const image = { width: 8, height: 8 };
  const sprite = new Chroms.Sprite({ load: { getFrame: () => null, getImage: () => image } }, 0, 0, 8, 8, 'hero');
  ctx.drawImage = () => { throw new Error('expected drawImage failure'); };
  assert.throws(() => sprite.render(ctx), /expected drawImage failure/);
  assert.strictEqual(ctx.depth, 0);

  // Loader rejects HTTP error responses and invalid sprite dimensions safely.
  const loader = new Chroms.AssetLoader();
  assert.throws(() => loader.spritesheet('bad', 'bad.png', 0, 16), RangeError);
  const previousFetch = global.fetch;
  try {
    global.fetch = async () => ({ ok: false, status: 404, json: async () => ({ valid: true }) });
    loader.json('missing', '/missing.json');
    const result = await new Promise((resolve) => loader.start(null, resolve));
    assert.strictEqual(result.errors.length, 1);
    assert.strictEqual(loader.has('missing'), false);
  } finally {
    global.fetch = previousFetch;
  }

  // 1.3.1: all spatial queries share enabled/active/destroyed filtering and
  // accept { targets, includeSensors } without changing sensor defaults.
  const filterWorld = new Chroms.PhysicsWorld();
  const solidTarget = { x: 10, y: 10, width: 10, height: 10, active: true };
  const inactiveTarget = { x: 40, y: 10, width: 10, height: 10, active: false };
  const disabledTarget = { x: 70, y: 10, width: 10, height: 10, active: true };
  const destroyedTarget = { x: 100, y: 10, width: 10, height: 10, active: true, destroyed: true };
  const sensorTarget = { x: 130, y: 10, width: 10, height: 10, active: true };
  filterWorld.add(solidTarget);
  filterWorld.add(inactiveTarget);
  filterWorld.add(disabledTarget, { enabled: false });
  filterWorld.add(destroyedTarget);
  filterWorld.add(sensorTarget, { isSensor: true });

  assert.deepStrictEqual(
    filterWorld.raycastAll(0, 15, 200, 15).map((hit) => hit.object),
    [solidTarget],
    'raycastAll skips inactive, disabled, destroyed and sensor bodies by default'
  );
  assert.deepStrictEqual(
    filterWorld.raycastAll(0, 15, 200, 15, { includeSensors: true }).map((hit) => hit.object),
    [solidTarget, sensorTarget]
  );
  assert.deepStrictEqual(filterWorld.raycastAll(NaN, 0, 10, 10), [], 'non-finite rays return no hits');
  assert.deepStrictEqual(
    filterWorld.queryRect(0, 0, 200, 30).map((body) => body.object),
    [solidTarget, sensorTarget],
    'queryRect skips inactive/disabled/destroyed bodies and keeps sensors by default'
  );
  assert.deepStrictEqual(
    filterWorld.queryRect(0, 0, 200, 30, { includeSensors: false }).map((body) => body.object),
    [solidTarget]
  );
  assert.strictEqual(filterWorld.overlapRect(39, 9, 12, 12), false, 'overlapRect ignores inactive bodies');
  assert.strictEqual(filterWorld.overlapPoint(45, 15), false, 'overlapPoint ignores inactive bodies');
  assert.strictEqual(filterWorld.overlapPoint(75, 15), false, 'overlapPoint ignores disabled bodies');
  assert.strictEqual(filterWorld.overlapPoint(105, 15), false, 'overlapPoint ignores destroyed objects');
  assert.strictEqual(filterWorld.overlapCircle(45, 15, 4), false);
  assert.strictEqual(filterWorld.overlapRect(129, 9, 12, 12), true);
  assert.strictEqual(filterWorld.overlapRect(129, 9, 12, 12, { includeSensors: false }), false);
  assert.strictEqual(filterWorld.overlapPoint(135, 15), true);
  assert.strictEqual(filterWorld.overlapPoint(135, 15, { includeSensors: false }), false);
  assert.strictEqual(filterWorld.overlapCircle(135, 15, 2), true);
  assert.strictEqual(filterWorld.overlapCircle(135, 15, 2, { includeSensors: false }), false);
  assert.deepStrictEqual(
    filterWorld.queryPoint(15, 15, { targets: [inactiveTarget, solidTarget] }).map((b) => b.object),
    [solidTarget],
    'queryPoint honours targets'
  );
  assert.deepStrictEqual(
    filterWorld.queryRect(0, 0, 200, 30, { targets: [sensorTarget], includeSensors: false }),
    []
  );

  // 1.3.1: game loop event order, modal/pause widget reset, per-scene widget
  // hit tests, HUD render error balance, keyboard/wheel/multi-touch input.
  const baselineListeners = dom.listenerCount();
  const trace = [];
  let worldScene = null;
  let overlayScene = null;
  let joystickChanges = [];

  class InputWorldScene extends Chroms.Scene {
    constructor() {
      super('input-world');
    }
    create() {
      worldScene = this;
      this.camera.setBackgroundColor('#112233');
      this.joy = this.add.joystick(80, 500, {
        radius: 40,
        onChange: (value) => joystickChanges.push([value.x, value.y])
      }).setScrollFactor(0);
      this.btn = this.add.button(300, 480, 100, 50, 'Fire').setScrollFactor(0);
      this.slider = this.add.slider(300, 300, 120, { value: 0 }).setScrollFactor(0);
      this.faller = this.add.rect(50, 50, 10, 10, '#fff').enablePhysics({ gravityY: 600 });
      this.worldButton = this.add.button(510, 20, 80, 40, 'World');
    }
    update() {
      trace.push({ name: 'scene.update', fallerY: this.faller.y });
    }
  }
  class ModalScene extends Chroms.Scene {
    constructor() {
      super('modal');
    }
    create() {
      this.setBlockInput(true);
    }
  }
  class OverlayScene extends Chroms.Scene {
    constructor() {
      super('overlay');
    }
    create() {
      overlayScene = this;
      this.add.rect(0, 0, 20, 20, '#45475a');
    }
  }

  const game = new Chroms.Game({
    width: 800,
    height: 600,
    scene: [InputWorldScene, ModalScene, OverlayScene],
    autoStart: false,
    scaleMode: 'none'
  });
  worldScene.camera.scrollTo(500, 0);
  game.events.on('preupdate', () => trace.push({ name: 'preupdate', fallerY: worldScene.faller.y }));
  game.events.on('postupdate', () => trace.push({ name: 'postupdate', fallerY: worldScene.faller.y }));

  trace.length = 0;
  game.step(1 / 60);
  assert.deepStrictEqual(
    trace.map((entry) => entry.name),
    ['preupdate', 'scene.update', 'postupdate'],
    'preupdate must fire before scene update and postupdate after physics'
  );
  assert.strictEqual(trace[0].fallerY, trace[1].fallerY, 'preupdate sees pre-physics state');
  assert.ok(trace[2].fallerY > trace[1].fallerY, 'postupdate sees post-physics state');
  assert.strictEqual(game.ctx.depth, 0, 'normal frame leaves canvas stack balanced');

  // Bottom-scene world button uses its own camera even when a top scene
  // with a different camera updates later and overwrites pointer.worldX/Y.
  game.launchScene('overlay');
  dom.fireCanvas(game.canvas, 'pointermove', { pointerId: 9, clientX: 30, clientY: 30 });
  game.step(1 / 60);
  assert.strictEqual(game.input.pointer.worldX, 30, 'shared pointer.worldX belongs to top camera');
  assert.strictEqual(worldScene.worldButton.hovered, true, 'widget hit test uses its own scene camera');
  game.stopScene('overlay');

  // Joystick held, then a modal scene blocks input: value must reset to zero.
  joystickChanges = [];
  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 1, clientX: 110, clientY: 500, button: 0 });
  game.step(1 / 60);
  assert.ok(worldScene.joy.magnitude > 0.5, 'joystick responds while unblocked');
  game.launchScene('modal');
  game.step(1 / 60);
  assert.strictEqual(worldScene.joy.activeTouch, false);
  assert.strictEqual(worldScene.joy.magnitude, 0, 'modal blockInput resets joystick magnitude');
  assert.deepStrictEqual([worldScene.joy.value.x, worldScene.joy.value.y], [0, 0]);
  assert.deepStrictEqual(joystickChanges[joystickChanges.length - 1], [0, 0], 'onChange observes reset');
  game.stopScene('modal');
  dom.fireWindow('pointerup', { pointerId: 1 });
  game.step(1 / 60);

  // Joystick setActive(false) resets immediately even without update().
  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 1, clientX: 110, clientY: 500, button: 0 });
  game.step(1 / 60);
  assert.ok(worldScene.joy.magnitude > 0);
  worldScene.joy.setActive(false);
  assert.strictEqual(worldScene.joy.magnitude, 0);
  assert.strictEqual(worldScene.joy.value.x, 0);
  dom.fireWindow('pointerup', { pointerId: 1 });

  // Button pressed state clears on game.pause(); slider dragging clears on setActive(false).
  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 1, clientX: 330, clientY: 500, button: 0 });
  game.step(1 / 60);
  assert.strictEqual(worldScene.btn.pressed, true);
  game.pause();
  game.step(1 / 60);
  assert.strictEqual(worldScene.btn.pressed, false, 'paused game clears pressed button');
  assert.strictEqual(worldScene.btn.hovered, false);
  game.resume();
  dom.fireWindow('pointerup', { pointerId: 1 });
  game.step(1 / 60);

  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 1, clientX: 340, clientY: 310, button: 0 });
  game.step(1 / 60);
  assert.strictEqual(worldScene.slider.dragging, true);
  worldScene.slider.setActive(false);
  assert.strictEqual(worldScene.slider.dragging, false);
  dom.fireWindow('pointerup', { pointerId: 1 });
  game.step(1 / 60);

  // HUD draw exceptions must not leak Scene._render's canvas save().
  const hudBomb = worldScene.add.rect(10, 10, 20, 20, '#fff').setScrollFactor(0);
  hudBomb.draw = () => {
    throw new Error('hud draw boom');
  };
  game.render();
  assert.ok(game.lastError && game.lastError.phase === 'render');
  assert.strictEqual(game.ctx.depth, 0, 'HUD draw failure restores scene canvas state');
  game.clearError();
  hudBomb.destroy();
  game.resume();
  game.step(1 / 60);
  assert.strictEqual(game.lastError, null);
  assert.strictEqual(game.ctx.depth, 0);

  // Keyboard: editable targets neither drive game keys nor get preventDefault.
  game.input.capture(['Space']);
  const actions = [];
  game.input.events.on('action-down', (name) => actions.push('down:' + name));
  game.input.events.on('action-up', (name) => actions.push('up:' + name));
  game.input.addAction('jump', ['Space']);
  game.input.addAction('left', ['KeyA']);

  const typedSpace = dom.fireWindow('keydown', { code: 'Space', target: { tagName: 'INPUT' } });
  assert.strictEqual(typedSpace.defaultPrevented, false, 'typing Space in <input> is not captured');
  assert.strictEqual(game.input.isDown('Space'), false);

  const typedEditable = dom.fireWindow('keydown', { code: 'Space', target: { isContentEditable: true } });
  assert.strictEqual(typedEditable.defaultPrevented, false);
  assert.strictEqual(game.input.isDown('Space'), false);

  dom.fireWindow('keydown', { code: 'KeyA', target: game.canvas });
  assert.strictEqual(game.input.isDown('KeyA'), true);
  const releasedInForm = dom.fireWindow('keyup', { code: 'KeyA', target: { tagName: 'TEXTAREA' } });
  assert.strictEqual(game.input.isDown('KeyA'), false, 'keyup in form still releases held game key');
  assert.strictEqual(game.input.isJustUp('KeyA'), true);

  dom.fireWindow('keydown', { code: 'Space', target: game.canvas });
  actions.length = 0;
  dom.fireWindow('blur', {});
  assert.strictEqual(game.input.isDown('Space'), false);
  assert.deepStrictEqual(actions, ['up:jump'], 'blur emits action-up for held actions');
  void releasedInForm;

  // Wheel deltas accumulate within a frame and reset afterwards.
  dom.fireCanvas(game.canvas, 'wheel', { deltaY: 40 });
  dom.fireCanvas(game.canvas, 'wheel', { deltaY: 25 });
  assert.strictEqual(game.input.wheelDelta, 65);
  game.step(1 / 60);
  assert.strictEqual(game.input.wheelDelta, 0);

  // Releasing the primary touch hands tracking to a remaining touch.
  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 11, clientX: 10, clientY: 10, button: 0 });
  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 12, clientX: 200, clientY: 200, button: 0 });
  dom.fireWindow('pointerup', { pointerId: 11 });
  assert.strictEqual(game.input.pointer.isDown, true, 'second touch keeps pointer down');
  assert.strictEqual(game.input.pointer.justUp, false);
  dom.fireCanvas(game.canvas, 'pointermove', { pointerId: 12, clientX: 220, clientY: 240 });
  assert.strictEqual(game.input.pointer.x, 220);
  assert.strictEqual(game.input.pointer.y, 240);
  dom.fireWindow('pointerup', { pointerId: 12 });
  assert.strictEqual(game.input.pointer.isDown, false);
  assert.strictEqual(game.input.pointer.justUp, true);

  // Destroying a dragged object unregisters it from _dragTargets and ends the
  // active drag once; destroying inside onDragEnd does not recurse.
  let dragEnds = 0;
  const card = worldScene.add.rect(1100, 100, 40, 40, '#fff');
  game.input.enableDrag(card, { onDragEnd: () => { dragEnds += 1; } });
  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 21, clientX: 610, clientY: 110, button: 0 });
  assert.strictEqual(card.isDragged, true);
  card.destroy();
  assert.strictEqual(dragEnds, 1);
  assert.strictEqual(card.isDragged, false);
  assert.strictEqual(game.input._dragging, null);
  assert.ok(!game.input._dragTargets.includes(card));
  dom.fireWindow('pointerup', { pointerId: 21 });

  let selfDestroyEnds = 0;
  const card2 = worldScene.add.rect(1100, 200, 40, 40, '#fff');
  game.input.enableDrag(card2, {
    onDragEnd: (obj) => {
      selfDestroyEnds += 1;
      obj.destroy();
    }
  });
  dom.fireCanvas(game.canvas, 'pointerdown', { pointerId: 22, clientX: 610, clientY: 210, button: 0 });
  dom.fireWindow('pointerup', { pointerId: 22 });
  assert.strictEqual(selfDestroyEnds, 1);
  assert.strictEqual(card2.destroyed, true);
  assert.ok(!game.input._dragTargets.includes(card2));

  game.destroy();
  assert.strictEqual(dom.listenerCount(), baselineListeners, 'game.destroy removes all global listeners');
  dom.restore();

  console.log('engine regressions ok');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
