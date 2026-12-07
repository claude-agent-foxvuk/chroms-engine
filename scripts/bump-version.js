#!/usr/bin/env node
'use strict';

/**
 * Update the engine version across package/project manifests, runtime constant,
 * docs headers and demo pages, then rebuild chroms.js.
 *
 * Usage: node scripts/bump-version.js 1.3.1   (or: npm run bump -- 1.3.1)
 *
 * All patterns are validated in memory before any file is written. Historical
 * notes (CHANGELOG.md, migration guides, "What changed in X.Y.Z") are untouched.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const arg = process.argv[2] || '';
const match = arg.trim().match(/^[vV]?(\d+\.\d+\.\d+)$/);
if (!match) {
  console.error('Usage: node scripts/bump-version.js MAJOR.MINOR.PATCH');
  process.exit(1);
}
const next = match[1];
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const project = JSON.parse(fs.readFileSync(path.join(root, 'chroms.config.json'), 'utf8'));
const prev = pkg.version;

if (prev === next) {
  console.log('Version is already ' + next + '; rebuilding bundle only.');
  execFileSync(process.execPath, [path.join(root, 'build.js')], { stdio: 'inherit' });
  process.exit(0);
}

const pending = [];

function stageReplace(rel, replacements) {
  const file = path.join(root, rel);
  // Normalize CRLF so the patterns below match on Windows checkouts too.
  const original = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  let text = original;
  replacements.forEach(([from, to]) => {
    const count = text.split(from).length - 1;
    if (count !== 1) {
      throw new Error(rel + ': expected exactly 1 match, found ' + count + ' for: ' + from);
    }
    text = text.replace(from, to.split('__NEW__').join(next));
  });
  if (text !== original) pending.push({ file, rel, text });
}

stageReplace('package.json', [['  "version": "' + prev + '",', '  "version": "__NEW__",']]);
stageReplace('chroms.config.json', [
  ['  "version": "' + project.version + '",', '  "version": "__NEW__",'],
  ['  "engine": "' + project.engine + '",', '  "engine": "^__NEW__",']
]);
stageReplace('docs/api.json', [['  "version": "' + prev + '",', '  "version": "__NEW__",']]);
stageReplace('src/00-core.js', [
  [' * Chroms Engine v' + prev + '\n', ' * Chroms Engine v__NEW__\n'],
  ["  const VERSION = '" + prev + "';", "  const VERSION = '__NEW__';"]
]);
stageReplace('README.md', [['# Chroms Engine v' + prev + '\n', '# Chroms Engine v__NEW__\n']]);
stageReplace('docs/llms.txt', [
  ['# Chroms Engine v' + prev + ' — LLM quick reference', '# Chroms Engine v__NEW__ — LLM quick reference']
]);
stageReplace('docs/en/index.md', [
  ['# Chroms Engine v' + prev + ' — documentation', '# Chroms Engine v__NEW__ — documentation'],
  ['Current version: **' + prev + '**.', 'Current version: **__NEW__**.']
]);
stageReplace('docs/ru/index.md', [
  ['# Chroms Engine v' + prev + ' — документация', '# Chroms Engine v__NEW__ — документация'],
  ['Версия: **' + prev + '**', 'Версия: **__NEW__**']
]);
stageReplace('docs/en/game-objects.md', [
  ["title.setText('Chroms v" + prev + "');", "title.setText('Chroms v__NEW__');"]
]);
stageReplace('docs/ru/game-objects.md', [
  ["title.setText('Chroms v" + prev + "');", "title.setText('Chroms v__NEW__');"]
]);
stageReplace('docs/en/project-manager.md', [['chroms-engine#v' + prev, 'chroms-engine#v__NEW__']]);
stageReplace('docs/ru/project-manager.md', [['chroms-engine#v' + prev, 'chroms-engine#v__NEW__']]);
stageReplace('index.html', [
  ['<title>Chroms Engine v' + prev + ' — Arena demo</title>', '<title>Chroms Engine v__NEW__ — Arena demo</title>'],
  ["'v" + prev + ' — 2D engine for humans and AI\'', "'v__NEW__ — 2D engine for humans and AI'"]
]);
stageReplace('examples/showcase.html', [
  ['<title>Chroms v' + prev + ' — Showcase</title>', '<title>Chroms v__NEW__ — Showcase</title>'],
  ["'Chroms v" + prev + " mini-games'", "'Chroms v__NEW__ mini-games'"]
]);

try {
  pending.forEach(({ file, rel, text }) => {
    fs.writeFileSync(file, text, 'utf8');
    console.log('updated ' + rel);
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

execFileSync(process.execPath, [path.join(root, 'build.js')], { stdio: 'inherit' });
console.log('Bumped ' + prev + ' -> ' + next + '. Add the CHANGELOG.md and README release notes next.');
