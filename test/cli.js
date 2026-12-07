'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pkg = require('../package.json');
const { run, gitBlobSha1, sha256 } = require('../bin/chroms.js');

const bundle = fs.readFileSync(path.join(__dirname, '..', 'chroms.js'));
const blobSha = gitBlobSha1(bundle);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chroms-cli-'));
const project = path.join(root, 'demo');
const cacheDir = path.join(root, 'cache');
fs.mkdirSync(project, { recursive: true });
const writeManifest = (engine) => {
  fs.writeFileSync(
    path.join(project, 'chroms.config.json'),
    JSON.stringify({ name: 'demo', version: '0.1.0', engine }, null, 2)
  );
};
writeManifest('^1.3.0');
fs.writeFileSync(path.join(project, 'chroms.js'), '/*! Chroms Engine v1.2.3 | old project bundle */\n');

const output = [];
const errors = [];
let downloads = 0;
let tamperDownload = false;
const response = (body) => ({ ok: true, status: 200, json: async () => body });
const fetchImpl = async (url) => {
  if (url.includes('/tags?')) {
    return response([
      { name: 'v1.2.3' },
      { name: '1.2.3' },
      { name: 'v' + pkg.version },
      { name: 'v1.4.0-rc.1' },
      { name: 'not-a-release' }
    ]);
  }
  if (url.includes('/contents/chroms.js?')) {
    downloads += 1;
    return response({
      encoding: 'base64',
      content: bundle.toString('base64'),
      sha: tamperDownload ? '0'.repeat(40) : blobSha
    });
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
const reset = () => {
  output.length = 0;
  errors.length = 0;
};

(async () => {
  try {
    assert.strictEqual(await run(['--help'], deps), 0);
    assert.ok(output.join('').includes('Chroms project/version manager'));

    // --version works outside a project directory.
    reset();
    assert.strictEqual(await run(['--version'], { ...deps, cwd: root }), 0);
    assert.ok(output.join('').includes('engine ' + pkg.version));

    // 1.3.1: an unmanaged project bundle is still validated against `engine`.
    reset();
    assert.strictEqual(await run(['status'], deps), 2);
    assert.ok(output.join('').includes('Bundle version: 1.2.3'));
    assert.ok(output.join('').includes('OUTSIDE ENGINE RANGE'));
    assert.ok(errors.join('').includes('outside ^1.3.0'));

    // Missing and unrecognized bundles fail with exit code 2 too.
    reset();
    fs.rmSync(path.join(project, 'chroms.js'));
    assert.strictEqual(await run(['status'], deps), 2);
    assert.ok(errors.join('').includes('No chroms.js bundle found'));

    reset();
    fs.writeFileSync(path.join(project, 'chroms.js'), '// not a chroms bundle\n');
    assert.strictEqual(await run(['status'], deps), 2);
    assert.ok(errors.join('').includes('Could not detect the Chroms version'));

    // A compatible unmanaged bundle passes status with code 0.
    reset();
    fs.writeFileSync(path.join(project, 'chroms.js'), bundle);
    assert.strictEqual(await run(['status'], deps), 0);
    assert.ok(output.join('').includes('Locked version: not managed'));
    assert.ok(output.join('').includes('Compatibility: ok'));

    reset();
    assert.strictEqual(await run(['versions'], deps), 0);
    const listed = output.join('');
    assert.ok(listed.includes(pkg.version));
    assert.ok(listed.includes('1.2.3'));
    assert.strictEqual(listed.split('1.2.3').length - 1, 1, 'duplicate v-prefixed tags collapse');
    assert.ok(!listed.includes('1.4.0-rc.1'), 'pre-release tags are not listed as stable releases');
    assert.ok(!listed.includes('not-a-release'));

    // Leading `v` is accepted and normalized in the lock file.
    reset();
    assert.strictEqual(await run(['use', 'v' + pkg.version], deps), 0);
    assert.ok(output.join('').includes('Activated Chroms ' + pkg.version));
    const lockPath = path.join(project, 'chroms.lock.json');
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    assert.strictEqual(lock.engine.version, pkg.version);
    assert.strictEqual(lock.engine.sha256, sha256(bundle));
    const cachedFile = path.join(cacheDir, 'engines', 'claude-agent-foxvuk--chroms-engine', pkg.version, 'chroms.js');
    assert.ok(fs.existsSync(cachedFile));
    assert.strictEqual(fs.readFileSync(cachedFile + '.sha256', 'utf8').trim(), sha256(bundle));
    assert.strictEqual(downloads, 1);
    assert.ok(output.join('').includes('backup'));

    reset();
    assert.strictEqual(await run(['status'], deps), 0);
    assert.ok(output.join('').includes('Locked version: ' + pkg.version));
    assert.ok(output.join('').includes('Bundle integrity: ok'));
    assert.ok(output.join('').includes('Compatibility: ok'));

    // Cached copy uses the sidecar hash and avoids re-downloading.
    reset();
    assert.strictEqual(await run(['use', pkg.version], deps), 0);
    assert.strictEqual(downloads, 1, 'valid cache avoids network');

    // Corrupted cache (valid banner, damaged body) is re-downloaded automatically.
    fs.appendFileSync(cachedFile, '\n// cache corruption\n');
    reset();
    assert.strictEqual(await run(['use', pkg.version], deps), 0);
    assert.strictEqual(downloads, 2, 'corrupted cache triggers re-download');
    assert.strictEqual(sha256(fs.readFileSync(path.join(project, 'chroms.js'))), sha256(bundle));
    assert.strictEqual(await run(['status'], deps), 0);

    // A GitHub blob SHA mismatch aborts activation without touching project files.
    tamperDownload = true;
    fs.appendFileSync(cachedFile, '\n// corrupt again\n');
    const beforeLock = fs.readFileSync(lockPath, 'utf8');
    reset();
    assert.strictEqual(
      await run(['use', pkg.version], { ...deps, cacheDir: path.join(root, 'cache-tampered') }),
      1
    );
    assert.ok(errors.join('').includes('blob SHA-1 integrity check'));
    assert.strictEqual(fs.readFileSync(lockPath, 'utf8'), beforeLock);
    tamperDownload = false;

    // Locked range mismatch and manual bundle edits still return 2.
    writeManifest('^2.0.0');
    reset();
    assert.strictEqual(await run(['status'], deps), 2);
    assert.ok(output.join('').includes('OUTSIDE ENGINE RANGE'));
    writeManifest('^1.3.0');

    fs.appendFileSync(path.join(project, 'chroms.js'), '\n// edited manually\n');
    reset();
    assert.strictEqual(await run(['status'], deps), 2);
    assert.ok(errors.join('').includes('do not match'));

    reset();
    errors.length = 0;
    assert.strictEqual(await run(['use', '1.2.3'], deps), 1);
    assert.ok(errors.join('').includes('outside the project engine range'));

    reset();
    assert.strictEqual(await run(['use', '1.3.1-beta.1'], deps), 1);
    assert.ok(errors.join('').includes('exact semantic version'));

    reset();
    assert.strictEqual(await run(['status', '--project', project], { ...deps, cwd: root }), 2);

    console.log('cli smoke ok');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
