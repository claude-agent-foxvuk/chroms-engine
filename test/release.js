'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

const pkg = require(path.join(root, 'package.json'));
const project = JSON.parse(read('chroms.config.json'));
const apiText = read('docs/api.json');
const api = JSON.parse(apiText);
const changelog = read('CHANGELOG.md');
const readme = read('README.md');
const bundle = read('chroms.js');
const Chroms = require(path.join(root, 'chroms.js'));

// 1. Version consistency across manifests, runtime, bundle, docs and demos.
assert.strictEqual(project.version, pkg.version, 'project manifest version must match package version');
assert.ok(
  Chroms.satisfies(project.version, project.engine),
  'project version ' + project.version + ' must satisfy its own engine range ' + project.engine
);
assert.strictEqual(api.version, pkg.version, 'API manifest version must match package version');
assert.strictEqual(Chroms.version, pkg.version, 'runtime version must match package version');
assert.strictEqual(Chroms.VERSION, pkg.version, 'runtime VERSION must match package version');
assert.strictEqual(Chroms.describe().version, pkg.version, 'describe() version must match package version');
assert.ok(bundle.startsWith('/*! Chroms Engine v' + pkg.version + ' |'), 'bundle header must match package version');
assert.ok(changelog.includes('## [' + pkg.version + ']'), 'changelog must contain the current release');
assert.ok(readme.startsWith('# Chroms Engine v' + pkg.version + '\n'), 'README title must carry current version');
assert.ok(read('docs/llms.txt').startsWith('# Chroms Engine v' + pkg.version + ' '), 'llms.txt title must carry current version');
assert.ok(read('docs/en/index.md').startsWith('# Chroms Engine v' + pkg.version + ' '), 'en docs title must carry current version');
assert.ok(read('docs/ru/index.md').startsWith('# Chroms Engine v' + pkg.version + ' '), 'ru docs title must carry current version');
assert.ok(read('index.html').includes('<title>Chroms Engine v' + pkg.version + ' '), 'demo title must carry current version');
assert.ok(read('examples/showcase.html').includes('<title>Chroms v' + pkg.version + ' '), 'showcase title must carry current version');
assert.ok(fs.existsSync(path.join(root, pkg.bin.chroms)), 'CLI entrypoint must exist');
assert.ok(fs.existsSync(path.join(root, 'scripts/bump-version.js')), 'version bump script referenced by README must exist');

// 2. Built bundle must be byte-for-byte fresh against src/*.js.
const srcDir = path.join(root, 'src');
const srcFiles = fs
  .readdirSync(srcDir)
  .filter((file) => file.endsWith('.js'))
  .sort();
const parts = srcFiles.map(
  (file) => '/* ---- ' + file + ' ---- */\n' + fs.readFileSync(path.join(srcDir, file), 'utf8').replace(/\r\n/g, '\n').trimEnd()
);
const expectedBundle =
  '/*! Chroms Engine v' + pkg.version + ' | docs: docs/en/index.md / docs/ru/index.md */\n' +
  parts.join('\n\n') +
  '\n';
assert.strictEqual(bundle, expectedBundle, 'chroms.js is out of date with src/*.js; run node build.js');

// 3. Reject duplicate keys anywhere in api.json (JSON.parse silently keeps the last one).
function assertNoDuplicateJsonKeys(text, label) {
  let i = 0;
  const len = text.length;
  const stack = [];
  const skipWs = () => {
    while (i < len && /\s/.test(text[i])) i += 1;
  };
  const readString = () => {
    const start = i;
    i += 1;
    while (i < len) {
      const ch = text[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      i += 1;
      if (ch === '"') return JSON.parse(text.slice(start, i));
    }
    throw new Error(label + ': unterminated string');
  };
  while (i < len) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '"') {
      const value = readString();
      skipWs();
      const top = stack[stack.length - 1];
      if (top && top.type === 'object' && text[i] === ':') {
        if (top.keys.has(value)) {
          const line = text.slice(0, i).split('\n').length;
          throw new Error(label + ': duplicate key "' + value + '" near line ' + line);
        }
        top.keys.add(value);
      }
      continue;
    }
    if (ch === '{') stack.push({ type: 'object', keys: new Set() });
    else if (ch === '[') stack.push({ type: 'array', keys: null });
    else if (ch === '}' || ch === ']') stack.pop();
    i += 1;
  }
}
assert.throws(
  () => assertNoDuplicateJsonKeys('{"a":1,"nested":{"b":1,"b":2}}', 'fixture'),
  /duplicate key "b"/,
  'duplicate-key detector self-test'
);
assertNoDuplicateJsonKeys(apiText, 'docs/api.json');

// 4. docs/api.json and Chroms.describe() must stay in sync with the real runtime surface.
function documentedMethods(className, seen) {
  const entry = api.classes[className];
  if (!entry || (seen && seen.has(className))) return { instance: new Set(), static: new Set() };
  const visited = seen || new Set();
  visited.add(className);
  const raw = Array.isArray(entry.methods) ? entry.methods : Object.keys(entry.methods || {});
  const all = raw.concat(entry.lifecycle || []);
  const result = entry.extends
    ? documentedMethods(entry.extends, visited)
    : { instance: new Set(), static: new Set() };
  all.forEach((sig) => {
    const match = String(sig).match(/^([A-Za-z0-9_]+)(?:\.([A-Za-z0-9_]+))?\s*\(/);
    if (!match) return;
    if (match[2]) result.static.add(match[2]);
    else result.instance.add(match[1]);
  });
  return result;
}

function runtimeInstanceMethods(cls) {
  const names = new Set();
  for (let proto = cls.prototype; proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    Object.getOwnPropertyNames(proto).forEach((name) => {
      if (name === 'constructor' || name.startsWith('_')) return;
      if (typeof Object.getOwnPropertyDescriptor(proto, name).value === 'function') names.add(name);
    });
  }
  return names;
}

Object.keys(api.classes).forEach((className) => {
  const cls = Chroms[className];
  assert.strictEqual(typeof cls, 'function', 'api.json class missing at runtime: ' + className);
  if (api.classes[className].extends) {
    assert.ok(cls.prototype instanceof Chroms[api.classes[className].extends], className + ' extends mismatch');
  }
  const documented = documentedMethods(className);
  const actual = runtimeInstanceMethods(cls);
  actual.forEach((name) => {
    assert.ok(documented.instance.has(name), className + '.' + name + '() is missing from docs/api.json');
  });
  documented.instance.forEach((name) => {
    assert.ok(actual.has(name), 'docs/api.json lists non-existent method ' + className + '.' + name + '()');
  });
  const staticNames = Object.getOwnPropertyNames(cls).filter(
    (name) => !['length', 'name', 'prototype'].includes(name) && !name.startsWith('_') && typeof cls[name] === 'function'
  );
  staticNames.forEach((name) => {
    assert.ok(documented.static.has(name), className + '.' + name + '() static is missing from docs/api.json');
  });
  documented.static.forEach((name) => {
    assert.strictEqual(typeof cls[name], 'function', 'docs/api.json lists non-existent static ' + className + '.' + name);
  });
});

// Every exported Chroms class should be described in api.json.
Object.keys(Chroms).forEach((key) => {
  const value = Chroms[key];
  if (
    typeof value === 'function' &&
    value.prototype &&
    /^[A-Z]/.test(key) &&
    Object.getOwnPropertyNames(value.prototype).length > 1
  ) {
    assert.ok(api.classes[key], 'runtime class ' + key + ' is missing from docs/api.json');
  }
});

const mathDocumented = new Set(
  api.mathHelpers.methods.map((sig) => sig.match(/^([A-Za-z0-9_]+)\s*\(/)[1])
);
Object.keys(Chroms.Math).forEach((name) => {
  if (typeof Chroms.Math[name] !== 'function') return;
  assert.ok(mathDocumented.has(name), 'Chroms.Math.' + name + ' is missing from docs/api.json mathHelpers');
  assert.ok(Chroms.describe().systems.math.includes(name), 'Chroms.Math.' + name + ' is missing from Chroms.describe()');
});
mathDocumented.forEach((name) => {
  assert.strictEqual(typeof Chroms.Math[name], 'function', 'api.json mathHelpers lists unknown ' + name);
});

api.easings.forEach((name) => {
  assert.strictEqual(typeof Chroms.resolveEase(name), 'function', 'unknown easing in api.json: ' + name);
});
assert.deepStrictEqual(Chroms.describe().limitations, api.limitations, 'limitations differ between describe() and api.json');

// 5. Remaining versioned markers (keeps scripts/bump-version.js coverage honest).
assert.ok(read('docs/en/index.md').includes('Current version: **' + pkg.version + '**.'), 'en index current version stale');
assert.ok(read('docs/ru/index.md').includes('Версия: **' + pkg.version + '**'), 'ru index current version stale');
['en', 'ru'].forEach((lang) => {
  assert.ok(
    read('docs/' + lang + '/project-manager.md').includes('chroms-engine#v' + pkg.version),
    lang + ' project-manager install tag stale'
  );
  assert.ok(
    read('docs/' + lang + '/game-objects.md').includes("title.setText('Chroms v" + pkg.version + "');"),
    lang + ' game-objects Text example version stale'
  );
});
assert.ok(read('index.html').includes("'v" + pkg.version + " — 2D engine for humans and AI'"), 'demo subtitle version stale');
assert.ok(read('examples/showcase.html').includes("'Chroms v" + pkg.version + " mini-games'"), 'showcase subtitle version stale');

// 6. Documentation guide parity and code-snippet sanity.
const enGuides = fs.readdirSync(path.join(root, 'docs/en')).filter((f) => f.endsWith('.md')).sort();
const ruGuides = fs.readdirSync(path.join(root, 'docs/ru')).filter((f) => f.endsWith('.md')).sort();
assert.deepStrictEqual(ruGuides, enGuides, 'docs/en and docs/ru guide lists differ');

const phaserSceneCall = /\bthis\.scene\.(?:start|launch|restart|stop|pause|resume|sleep|wake|bringToTop|sendToBack|isActive|setBlockInput)\s*\(/;
const docsToScan = ['README.md'].concat(
  enGuides.map((f) => 'docs/en/' + f),
  ruGuides.map((f) => 'docs/ru/' + f)
);
docsToScan.forEach((rel) => {
  const lines = read(rel).split('\n');
  let inFence = false;
  lines.forEach((line, index) => {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence && phaserSceneCall.test(line)) {
      assert.fail(rel + ':' + (index + 1) + ' uses Phaser-style this.scene.*() inside a code block: ' + line.trim());
    }
  });
  assert.ok(!/No continuous collision detection|Нет continuous collision detection/.test(read(rel)), rel + ' repeats stale pre-1.3.0 tunneling claim');
});

console.log('release metadata ok: ' + pkg.version);
