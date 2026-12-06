'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const project = JSON.parse(fs.readFileSync(path.join(root, 'chroms.config.json'), 'utf8'));
const api = JSON.parse(fs.readFileSync(path.join(root, 'docs/api.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const bundle = fs.readFileSync(path.join(root, 'chroms.js'), 'utf8');
const Chroms = require(path.join(root, 'chroms.js'));

assert.strictEqual(project.version, pkg.version, 'project manifest version must match package version');
assert.strictEqual(api.version, pkg.version, 'API manifest version must match package version');
assert.strictEqual(Chroms.version, pkg.version, 'runtime version must match package version');
assert.ok(bundle.startsWith('/*! Chroms Engine v' + pkg.version + ' |'), 'bundle header must match package version');
assert.ok(changelog.includes('## [' + pkg.version + ']'), 'changelog must contain the current release');
assert.ok(fs.existsSync(path.join(root, pkg.bin.chroms)), 'CLI entrypoint must exist');

['moveTowards', 'normalizeAngle', 'lerpAngle', 'pingPong', 'roundTo'].forEach((name) => {
  assert.strictEqual(typeof Chroms.Math[name], 'function', 'Chroms.Math.' + name + ' must be available');
});
['raycastAll', 'queryCircle', 'overlapCircle', 'overlapRect', 'overlapPoint'].forEach((name) => {
  assert.strictEqual(typeof Chroms.PhysicsWorld.prototype[name], 'function', 'PhysicsWorld.' + name + ' must be available');
});

console.log('release metadata ok: ' + pkg.version);
