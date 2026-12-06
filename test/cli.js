'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { run } = require('../bin/chroms.js');

const bundle = fs.readFileSync(path.join(__dirname, '..', 'chroms.js'));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chroms-cli-'));
const project = path.join(root, 'demo');
const cacheDir = path.join(root, 'cache');
fs.mkdirSync(project, { recursive: true });
fs.writeFileSync(
  path.join(project, 'chroms.config.json'),
  JSON.stringify({ name: 'demo', version: '0.1.0', engine: '^1.3.0' }, null, 2)
);
fs.writeFileSync(path.join(project, 'chroms.js'), '/*! Chroms Engine v1.2.3 | old project bundle */\n');

const output = [];
const errors = [];
const response = (body) => ({ ok: true, status: 200, json: async () => body });
const fetchImpl = async (url) => {
  if (url.includes('/tags?')) {
    return response([{ name: 'v1.2.3' }, { name: 'v1.3.0' }, { name: 'not-a-release' }]);
  }
  if (url.includes('/contents/chroms.js?')) {
    return response({ encoding: 'base64', content: bundle.toString('base64') });
  }
  throw new Error('Unexpected mock URL ' + url);
};
const deps = {
  cwd: project,
  cacheDir,
  fetchImpl,
  stdout: (text) => output.push(text),
  stderr: (text) => errors.push(text)
};

(async () => {
  try {
    assert.strictEqual(await run(['--help'], deps), 0);
    assert.ok(output.join('').includes('Chroms project/version manager'));
    output.length = 0;

    assert.strictEqual(await run(['status'], deps), 0);
    assert.ok(output.join('').includes('Engine range: ^1.3.0'));
    assert.ok(output.join('').includes('Bundle version: 1.2.3'));

    output.length = 0;
    assert.strictEqual(await run(['versions'], deps), 0);
    assert.ok(output.join('').includes('1.3.0'));
    assert.ok(output.join('').includes('1.2.3'));
    assert.ok(!output.join('').includes('not-a-release'));

    output.length = 0;
    assert.strictEqual(await run(['use', '1.3.0'], deps), 0);
    assert.ok(output.join('').includes('Activated Chroms 1.3.0'));
    assert.ok(fs.existsSync(path.join(project, 'chroms.lock.json')));
    assert.ok(fs.existsSync(path.join(cacheDir, 'engines', 'claude-agent-foxvuk--chroms-engine', '1.3.0', 'chroms.js')));
    assert.ok(output.join('').includes('backup'));

    output.length = 0;
    assert.strictEqual(await run(['status'], deps), 0);
    assert.ok(output.join('').includes('Locked version: 1.3.0'));
    assert.ok(output.join('').includes('Bundle integrity: ok'));
    assert.ok(output.join('').includes('Compatibility: ok'));

    fs.writeFileSync(path.join(project, 'chroms.config.json'), JSON.stringify({ name: 'demo', version: '0.1.0', engine: '^2.0.0' }));
    assert.strictEqual(await run(['status'], deps), 2);
    assert.ok(output.join('').includes('OUTSIDE ENGINE RANGE'));
    fs.writeFileSync(path.join(project, 'chroms.config.json'), JSON.stringify({ name: 'demo', version: '0.1.0', engine: '^1.3.0' }));

    fs.appendFileSync(path.join(project, 'chroms.js'), '\n// edited manually\n');
    output.length = 0;
    assert.strictEqual(await run(['status'], deps), 2);
    assert.ok(errors.join('').includes('do not match'));

    output.length = 0;
    errors.length = 0;
    assert.strictEqual(await run(['use', '1.2.3'], deps), 1);
    assert.ok(errors.join('').includes('outside the project engine range'));

    output.length = 0;
    assert.strictEqual(await run(['status', '--project', project], { ...deps, cwd: root }), 2);

    console.log('cli smoke ok');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
