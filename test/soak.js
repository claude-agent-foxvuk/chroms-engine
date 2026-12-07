'use strict';

/**
 * Long-session headless soak test (reviewer risk: multi-minute sessions).
 *
 * Drives 5,400 frames (~90 simulated seconds at 60 fps) with deterministic
 * per-cycle spawning, group pooling, destroyed interactive + draggable pickups,
 * particles, tweens, timers, animations, modal overlays and 30 scene restarts.
 * At the same frame of every cycle all engine collections must return to the
 * exact warm-up sizes, the canvas save stack must stay balanced, and average
 * frame cost must stay small (catches accidental O(n^2) growth).
 */
const assert = require('assert');
const { installDom } = require('./stub-dom');

const dom = installDom();
const Chroms = require('../chroms.js');

const CYCLES = 30;
const FRAMES_PER_CYCLE = 180;
const SNAPSHOT_FRAME = 40;

function countListeners(emitter) {
  return Object.keys(emitter._listeners || {}).reduce(
    (sum, key) => sum + emitter._listeners[key].length,
    0
  );
}

// Repeated Game construction/destruction must not leak global/document listeners.
const baselineDomListeners = dom.listenerCount();
class TinyScene extends Chroms.Scene {
  constructor() {
    super('tiny');
  }
  create() {
    this.add.rect(10, 10, 20, 20, '#fff').setInteractive().setDraggable(true);
  }
}
for (let i = 0; i < 15; i += 1) {
  const temp = new Chroms.Game({
    width: 320,
    height: 240,
    scene: [TinyScene],
    autoStart: false,
    scaleMode: 'none'
  });
  temp.step(1 / 60);
  temp.destroy();
  assert.strictEqual(dom.listenerCount(), baselineDomListeners, 'Game destroy leaked DOM listener');
  assert.strictEqual(global.document.body.children.length, 0, 'Game destroy left its canvas attached');
}

class ModalSoakScene extends Chroms.Scene {
  constructor() {
    super('soak-modal');
  }
  create() {
    this.setBlockInput(true);
    this.add.button(10, 10, 120, 40, 'Paused').setScrollFactor(0);
  }
}

class SoakScene extends Chroms.Scene {
  constructor() {
    super('soak');
  }
  create() {
    this.rng = new Chroms.Random(1337);
    this.frameInCycle = 0;
    this.physics.setBounds(0, 0, 1600, 1200);

    if (!this.anims.exists('pulse')) {
      this.anims.create({ key: 'pulse', frames: [0, 1, 2], frameRate: 12, repeat: -1 });
    }

    this.player = this.add.sprite(100, 100, 24, 24, '#89b4fa');
    this.player.enablePhysics({ collideWorldBounds: true, bounce: 0.2 });
    this.player.play('pulse');

    this.platforms = this.add.group();
    for (let i = 0; i < 10; i += 1) {
      this.platforms
        .create(120 + i * 130, 240 + (i % 3) * 140, 90, 18, '#45475a')
        .enablePhysics({ immovable: true });
    }
    this.physics.addCollider(this.player, this.platforms);

    this.bullets = this.add.group();
    this.enemies = this.add.group();
    this.pickups = this.add.group();

    this.physics.addCollider(this.bullets, this.enemies, (bullet, enemy) => {
      this.recycleBullet(bullet);
      enemy.destroy();
    });
    this.physics.overlapPair(this.player, this.pickups, (_player, pickup) => {
      pickup.destroy();
    });

    this.hud = this.add.text(12, 12, 'soak', { fontSize: 14 }).setScrollFactor(0);
    this.tweens.add({ targets: this.hud, alpha: 0.5, duration: 300, yoyo: true, repeat: -1 });

    this.emitter = this.add.particles(100, 100, {
      follow: this.player,
      frequency: 40,
      quantity: 2,
      max: 100,
      lifespan: { min: 150, max: 400 },
      speed: { min: 30, max: 120 },
      size: { min: 2, max: 4 },
      colors: ['#f9e2af', '#fab387']
    });

    this.time.loop(200, () => {
      this.camera.shake(60, 1.5);
    });

    this.camera.follow(this.player, { lerpX: 1, lerpY: 1 });
    this.camera.setBounds(0, 0, 1600, 1200);
  }
  recycleBullet(bullet) {
    bullet.setVelocity(0, 0).setActive(false).setVisible(false);
  }
  fireBullet() {
    let bullet = this.bullets.getFirst(false);
    if (!bullet) {
      if (this.bullets.length >= 24) return;
      bullet = this.bullets.create(this.player.x, this.player.y, 6, 6, '#f9e2af');
      bullet.enablePhysics();
    }
    bullet
      .setPosition(this.player.x + 12, this.player.y + 12)
      .setActive(true)
      .setVisible(true)
      .setVelocity(360, -40);
  }
  spawnEnemy() {
    if (this.enemies.countActive(true) >= 12) return;
    const enemy = this.enemies.create(this.rng.int(200, 1400), this.rng.int(80, 1000), 22, 22, '#f38ba8');
    enemy.enablePhysics({ immovable: true });
    enemy.play('pulse');
  }
  spawnPickup() {
    if (this.pickups.length >= 6) {
      const oldest = this.pickups.getFirst(true);
      if (oldest) oldest.destroy();
    }
    // Every third pickup lands on the player (tests overlap-destroy); the
    // rest stay alive in the world so interactive/drag registries are non-empty
    // at the snapshot frame and recycle once the cap of 6 is reached.
    const nearPlayer = this.frameInCycle % 45 === 15;
    const pickup = this.pickups.create(
      nearPlayer ? this.player.x : this.rng.int(900, 1400),
      nearPlayer ? this.player.y : this.rng.int(700, 1000),
      14,
      14,
      '#a6e3a1'
    );
    pickup.setInteractive();
    pickup.setDraggable(true, {
      onDragEnd: (item) => {
        if (this.rng.bool(0.5)) item.destroy();
      }
    });
  }
  update() {
    this.frameInCycle += 1;
    const t = this.frameInCycle / 60;
    this.player.setVelocity(Math.cos(t * 2) * 220, Math.sin(t * 1.3) * 220);

    if (this.frameInCycle % 6 === 0) this.fireBullet();
    if (this.frameInCycle % 12 === 0) this.spawnEnemy();
    if (this.frameInCycle % 15 === 0) this.spawnPickup();

    // Occasionally simulate a drag-and-destroy on the newest pickup.
    if (this.frameInCycle % 45 === 20) {
      const pickup = this.pickups.getFirst(true);
      if (pickup) {
        this.input.pointer.x = this.camera.worldToScreen(pickup.x, pickup.y).x;
        this.input.pointer.y = this.camera.worldToScreen(pickup.x, pickup.y).y;
        this.input._beginDrag();
        if (this.input._dragging) this.input._endDrag();
      }
    }

    this.bullets.children.forEach((bullet) => {
      if (bullet.active && (bullet.x > 1600 || bullet.y < 0)) this.recycleBullet(bullet);
    });

    if (this.frameInCycle % 30 === 0) {
      this.physics.overlapCircle(this.player.x, this.player.y, 80);
      this.physics.raycast(this.player.x, this.player.y, this.player.x + 300, this.player.y);
      this.physics.queryRect(this.player.x - 40, this.player.y - 40, 80, 80);
    }

    if (this.frameInCycle === 60 && this._cycle % 3 === 0) this.launch('soak-modal');
    if (this.frameInCycle === 100 && this.game.isActive('soak-modal')) {
      this.game.stopScene('soak-modal');
    }
    this.hud.setText('cycle ' + this._cycle + ' f' + this.frameInCycle);
  }
}

const game = new Chroms.Game({
  width: 800,
  height: 600,
  scene: [SoakScene, ModalSoakScene],
  autoStart: false,
  scaleMode: 'none',
  seed: 42
});

function snapshot() {
  const scene = game.getScene('soak');
  return {
    bodies: game.physics.bodies.length,
    colliders: game.physics.colliders.length,
    interactive: game.input._interactive.length,
    dragTargets: game.input._dragTargets.length,
    animSprites: game.anims.sprites.length,
    animKeys: Object.keys(game.anims.anims).length,
    gameListeners: countListeners(game.events),
    sceneListeners: countListeners(scene.events),
    sceneChildren: scene.children.length,
    bullets: scene.bullets.length,
    enemies: scene.enemies.length,
    pickups: scene.pickups.length,
    globalTweens: game.tweens.tweens.length,
    globalTimers: game.time.timers.length,
    domListeners: dom.listenerCount(),
    sceneStack: game.sceneStack.join(',')
  };
}

let expected = null;
let maxFrameMs = 0;
const startedAt = performance.now();
const heapBefore = process.memoryUsage().heapUsed;

for (let cycle = 0; cycle < CYCLES; cycle += 1) {
  game.getScene('soak')._cycle = cycle;
  if (cycle > 0) game.startScene('soak');

  for (let frame = 0; frame < FRAMES_PER_CYCLE; frame += 1) {
    const t0 = performance.now();
    game.step(1 / 60);
    const elapsed = performance.now() - t0;
    if (elapsed > maxFrameMs) maxFrameMs = elapsed;

    assert.strictEqual(game.lastError, null, 'unexpected runtime error at cycle ' + cycle + ' frame ' + frame);
    assert.strictEqual(game.ctx.depth, 0, 'canvas save/restore stack unbalanced');

    if (frame === SNAPSHOT_FRAME) {
      const current = snapshot();
      if (cycle === 1) {
        expected = current;
      } else if (cycle >= 2) {
        assert.deepStrictEqual(
          current,
          expected,
          'engine state grew or drifted at cycle ' + cycle + ' frame ' + frame
        );
      }
    }
  }
}

const totalMs = performance.now() - startedAt;
const totalFrames = CYCLES * FRAMES_PER_CYCLE;
const avgFrameMs = totalMs / totalFrames;
const heapAfter = process.memoryUsage().heapUsed;

assert.ok(expected, 'warm-up snapshot recorded');
assert.ok(game.ctx.maxDepth <= 16, 'canvas save depth stayed bounded: ' + game.ctx.maxDepth);
// Generous ceiling: catches runaway per-frame growth without depending on host speed.
assert.ok(avgFrameMs < 5, 'average headless frame cost too high: ' + avgFrameMs.toFixed(3) + ' ms');
const maxCanvasDepth = game.ctx.maxDepth;

game.destroy();
assert.strictEqual(dom.listenerCount(), baselineDomListeners, 'final destroy leaked DOM listeners');
dom.restore();

console.log(
  'soak ok: ' +
    JSON.stringify({
      frames: totalFrames,
      restarts: CYCLES - 1,
      totalMs: Math.round(totalMs),
      avgFrameMs: Number(avgFrameMs.toFixed(4)),
      maxFrameMs: Number(maxFrameMs.toFixed(2)),
      maxCanvasDepth,
      heapUsedDeltaMB: Number(((heapAfter - heapBefore) / (1024 * 1024)).toFixed(2)),
      steadyState: expected
    })
);
