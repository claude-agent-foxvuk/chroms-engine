'use strict';

const assert = require('assert');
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

  console.log('engine regressions ok');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
