#!/usr/bin/env node
'use strict';

/**
 * Official Chroms project/version manager.
 *
 * Commands:
 *   chroms status [--project PATH]
 *   chroms versions [--project PATH] [--repo OWNER/REPO]
 *   chroms use VERSION [--project PATH] [--repo OWNER/REPO] [--force]
 *   chroms --version
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const Chroms = require('../chroms.js');

const DEFAULT_REPO = 'claude-agent-foxvuk/chroms-engine';
const CONFIG_FILE = 'chroms.config.json';
const LOCK_FILE = 'chroms.lock.json';
const BUNDLE_FILE = 'chroms.js';

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/** Git blob object ID returned by the GitHub Contents API (`data.sha`). */
function gitBlobSha1(buffer) {
  return crypto
    .createHash('sha1')
    .update('blob ' + buffer.length + '\0', 'utf8')
    .update(buffer)
    .digest('hex');
}

/** Normalize an exact release version ('1.3.1' or 'v1.3.1' -> '1.3.1'); null otherwise. */
function normalizeVersion(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^[vV]?(\d+\.\d+\.\d+)$/);
  return match ? match[1] : null;
}

function bundleVersion(bundle) {
  const match = bundle.toString('utf8', 0, Math.min(bundle.length, 4096)).match(/Chroms Engine v(\d+\.\d+\.\d+)/);
  return match ? match[1] : null;
}

function parseArgs(args) {
  const positional = [];
  const options = { force: false, help: false, version: false, project: null, repo: process.env.CHROMS_REPO || DEFAULT_REPO };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--version' || arg === '-v') {
      options.version = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--project' || arg === '-p') {
      if (!args[i + 1]) throw new Error(arg + ' requires a path');
      options.project = args[++i];
    } else if (arg === '--repo') {
      if (!args[i + 1]) throw new Error('--repo requires OWNER/REPO');
      options.repo = args[++i];
    } else if (arg.startsWith('-')) {
      throw new Error('Unknown option: ' + arg);
    } else {
      positional.push(arg);
    }
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(options.repo)) {
    throw new Error('Repository must be in OWNER/REPO form');
  }
  return { positional, options };
}

function findProjectRoot(start, explicitPath) {
  if (explicitPath) {
    const root = path.resolve(start, explicitPath);
    if (!fs.existsSync(path.join(root, CONFIG_FILE))) {
      throw new Error('No ' + CONFIG_FILE + ' found in ' + root);
    }
    return root;
  }
  let current = path.resolve(start);
  while (true) {
    if (fs.existsSync(path.join(current, CONFIG_FILE))) return current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error('No ' + CONFIG_FILE + ' found in this directory or its parents. Use --project PATH.');
}

function readProject(root) {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(root, CONFIG_FILE), 'utf8'));
  } catch (error) {
    throw new Error('Cannot read ' + CONFIG_FILE + ': ' + error.message);
  }
  const validation = Chroms.validateConfig(manifest);
  if (!validation.ok) throw new Error('Invalid ' + CONFIG_FILE + ': ' + validation.errors.join('; '));
  return validation.config;
}

function readLock(root) {
  const file = path.join(root, LOCK_FILE);
  if (!fs.existsSync(file)) return null;
  let lock;
  try {
    lock = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error('Cannot read ' + LOCK_FILE + ': ' + error.message);
  }
  if (!lock || lock.lockVersion !== 1 || !lock.engine || typeof lock.engine.version !== 'string') {
    throw new Error(LOCK_FILE + ' has an unsupported or invalid format');
  }
  return lock;
}

function getStatus(root, manifest, lock) {
  const bundlePath = path.join(root, BUNDLE_FILE);
  let bundle = null;
  let detectedVersion = null;
  if (fs.existsSync(bundlePath)) {
    bundle = fs.readFileSync(bundlePath);
    detectedVersion = bundleVersion(bundle);
  }
  const lockedVersion = lock ? lock.engine.version : null;
  const integrityMatches = !!(
    lock && bundle && lock.engine.sha256 && sha256(bundle) === lock.engine.sha256
  );
  const consistent = lock
    ? !!(bundle && detectedVersion === lockedVersion && integrityMatches)
    : !!(bundle && detectedVersion);
  // Unmanaged projects still have a concrete bundle on disk: check it too.
  const activeVersion = lockedVersion || detectedVersion;
  const compatible = !!(activeVersion && Chroms.satisfies(activeVersion, manifest.engine));
  return { manifest, lock, bundle, detectedVersion, lockedVersion, integrityMatches, consistent, compatible };
}

function cacheRoot(options) {
  if (options.cacheDir) return path.resolve(options.cacheDir);
  if (process.env.CHROMS_CACHE_DIR) return path.resolve(process.env.CHROMS_CACHE_DIR);
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, 'chroms');
  }
  return path.join(os.homedir(), '.cache', 'chroms');
}

function cachedBundlePath(version, options) {
  const repository = options.repo.replace('/', '--');
  return path.join(cacheRoot(options), 'engines', repository, version, BUNDLE_FILE);
}

async function fetchJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'chroms-version-manager'
    }
  });
  if (!response || !response.ok) {
    const status = response && response.status;
    throw new Error('GitHub API request failed' + (status ? ' (' + status + ')' : '') + ': ' + url);
  }
  return response.json();
}

async function getVersions(repo, fetchImpl) {
  const tags = await fetchJson('https://api.github.com/repos/' + repo + '/tags?per_page=100', fetchImpl);
  if (!Array.isArray(tags)) throw new Error('Unexpected GitHub tags response');
  const versions = [];
  tags.forEach((tag) => {
    const name = normalizeVersion(tag && tag.name);
    // Pre-release tags carry bundles whose banner has no pre-release suffix,
    // so they cannot pass activation's exact version check.
    if (name && versions.indexOf(name) === -1) versions.push(name);
  });
  versions.sort((a, b) => Chroms.compareVersions(b, a));
  return versions;
}

async function downloadBundle(repo, version, fetchImpl) {
  const ref = encodeURIComponent('v' + version);
  const url = 'https://api.github.com/repos/' + repo + '/contents/' + BUNDLE_FILE + '?ref=' + ref;
  const data = await fetchJson(url, fetchImpl);
  if (!data || data.encoding !== 'base64' || typeof data.content !== 'string') {
    throw new Error('GitHub did not return the ' + BUNDLE_FILE + ' bundle for v' + version);
  }
  const bundle = Buffer.from(data.content.replace(/\s/g, ''), 'base64');
  if (
    typeof data.sha === 'string' &&
    /^[0-9a-f]{40}$/i.test(data.sha) &&
    gitBlobSha1(bundle) !== data.sha.toLowerCase()
  ) {
    throw new Error('Downloaded ' + BUNDLE_FILE + ' for v' + version + ' failed the GitHub blob SHA-1 integrity check');
  }
  const actualVersion = bundleVersion(bundle);
  if (actualVersion !== version) {
    throw new Error('Downloaded bundle version mismatch: requested ' + version + ', received ' + (actualVersion || 'unknown'));
  }
  return bundle;
}

function writeAtomic(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.tmp-' + process.pid + '-' + crypto.randomBytes(4).toString('hex');
  try {
    fs.writeFileSync(temp, contents);
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function saveBackup(root, bundle, options) {
  if (!bundle) return null;
  const projectId = sha256(Buffer.from(path.resolve(root))).slice(0, 16);
  const folder = path.join(cacheRoot(options), 'backups', projectId);
  fs.mkdirSync(folder, { recursive: true });
  const backup = path.join(folder, 'chroms.js.' + Date.now() + '.' + sha256(bundle).slice(0, 12) + '.bak');
  fs.writeFileSync(backup, bundle);
  return backup;
}

async function useVersion(root, manifest, requestedVersion, options, fetchImpl) {
  const version = normalizeVersion(requestedVersion);
  if (!version) {
    throw new Error('Version must be an exact semantic version, for example 1.3.0');
  }
  if (!options.force && !Chroms.satisfies(version, manifest.engine)) {
    throw new Error(
      'Chroms ' + version + ' is outside the project engine range ' + manifest.engine + '. Update the range or pass --force.'
    );
  }

  const cachedPath = cachedBundlePath(version, options);
  let bundle = null;
  if (fs.existsSync(cachedPath)) {
    const candidate = fs.readFileSync(cachedPath);
    const digestPath = cachedPath + '.sha256';
    const expectedDigest = fs.existsSync(digestPath)
      ? fs.readFileSync(digestPath, 'utf8').trim()
      : null;
    if (
      bundleVersion(candidate) === version &&
      (expectedDigest === null || sha256(candidate) === expectedDigest)
    ) {
      bundle = candidate;
    }
  }
  if (!bundle) {
    bundle = await downloadBundle(options.repo, version, fetchImpl);
    writeAtomic(cachedPath, bundle);
    writeAtomic(cachedPath + '.sha256', sha256(bundle) + '\n');
  }

  const bundlePath = path.join(root, BUNDLE_FILE);
  const lockPath = path.join(root, LOCK_FILE);
  const oldBundle = fs.existsSync(bundlePath) ? fs.readFileSync(bundlePath) : null;
  const oldLock = fs.existsSync(lockPath) ? fs.readFileSync(lockPath) : null;
  const backup = saveBackup(root, oldBundle, options);
  const digest = sha256(bundle);
  const lock = {
    lockVersion: 1,
    engine: {
      name: 'chroms',
      version,
      source: 'https://github.com/' + options.repo,
      bundle: BUNDLE_FILE,
      sha256: digest
    }
  };
  const lockText = JSON.stringify(lock, null, 2) + '\n';
  const bundleTemp = bundlePath + '.tmp-' + process.pid;
  const lockTemp = lockPath + '.tmp-' + process.pid;
  try {
    fs.writeFileSync(bundleTemp, bundle);
    fs.writeFileSync(lockTemp, lockText);
    fs.renameSync(bundleTemp, bundlePath);
    fs.renameSync(lockTemp, lockPath);
  } catch (error) {
    if (oldBundle) writeAtomic(bundlePath, oldBundle);
    else if (fs.existsSync(bundlePath)) fs.unlinkSync(bundlePath);
    if (oldLock) writeAtomic(lockPath, oldLock);
    else if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
    throw new Error('Could not activate Chroms ' + version + '; previous project files were restored. ' + error.message);
  } finally {
    if (fs.existsSync(bundleTemp)) fs.unlinkSync(bundleTemp);
    if (fs.existsSync(lockTemp)) fs.unlinkSync(lockTemp);
  }
  return { version, digest, backup };
}

function printHelp(out) {
  out('Chroms project/version manager\n\n' +
    'Usage:\n' +
    '  chroms status [--project PATH]\n' +
    '  chroms versions [--project PATH] [--repo OWNER/REPO]\n' +
    '  chroms use VERSION [--project PATH] [--repo OWNER/REPO] [--force]\n' +
    '  chroms --version\n\n' +
    'A project is identified by chroms.config.json. The selected exact version is\n' +
    'recorded in chroms.lock.json and installed as ./chroms.js.\n');
}

async function run(args, dependencies) {
  const deps = dependencies || {};
  const stdout = deps.stdout || ((text) => process.stdout.write(text));
  const stderr = deps.stderr || ((text) => process.stderr.write(text));
  const fetchImpl = deps.fetchImpl || global.fetch;
  try {
    const { positional, options } = parseArgs(args);
    if (deps.cacheDir) options.cacheDir = deps.cacheDir;
    const command = positional[0] || 'help';
    if (options.version) {
      stdout('chroms CLI (engine ' + Chroms.version + ')\n');
      return 0;
    }
    if (options.help || command === 'help') {
      printHelp(stdout);
      return 0;
    }
    if (!['status', 'versions', 'use'].includes(command)) {
      throw new Error('Unknown command: ' + command + '. Run "chroms help".');
    }
    if (!fetchImpl && command !== 'status') throw new Error('This Node.js version does not provide fetch(). Use Node.js 18 or newer.');
    const root = findProjectRoot(deps.cwd || process.cwd(), options.project);
    const manifest = readProject(root);
    const lock = readLock(root);

    if (command === 'status') {
      const state = getStatus(root, manifest, lock);
      stdout('Project: ' + manifest.name + '\n');
      stdout('Engine range: ' + manifest.engine + '\n');
      stdout('Locked version: ' + (state.lockedVersion || 'not managed') + '\n');
      stdout('Bundle version: ' + (state.detectedVersion || 'not found') + '\n');
      if (lock) {
        stdout('Bundle integrity: ' + (state.integrityMatches ? 'ok' : 'MISMATCH') + '\n');
      }
      if (state.bundle) {
        stdout('Compatibility: ' + (state.compatible ? 'ok' : 'OUTSIDE ENGINE RANGE') + '\n');
      }
      if (!state.bundle) {
        const restore = state.lockedVersion || 'VERSION';
        stderr('No ' + BUNDLE_FILE + ' bundle found in ' + root + '. Run "chroms use ' + restore + '" to install one.\n');
        return 2;
      }
      if (lock && !state.consistent) {
        stderr('The lock file and project bundle do not match. Run "chroms use ' + state.lockedVersion + '" to restore the locked bundle.\n');
        return 2;
      }
      if (!state.detectedVersion) {
        stderr('Could not detect the Chroms version in ' + BUNDLE_FILE + '. Run "chroms use VERSION" to install an official bundle.\n');
        return 2;
      }
      if (!state.compatible) {
        const active = state.lockedVersion || state.detectedVersion;
        stderr(
          'The ' + (lock ? 'locked' : 'project bundle') + ' engine version ' + active +
          ' is outside ' + manifest.engine + '. Update the range or run "chroms use VERSION" with a compatible version.\n'
        );
        return 2;
      }
      return 0;
    }

    if (command === 'versions') {
      const versions = await getVersions(options.repo, fetchImpl);
      if (!versions.length) {
        stdout('No tagged Chroms versions found in ' + options.repo + '.\n');
        return 0;
      }
      versions.forEach((version) => stdout((lock && lock.engine.version === version ? '* ' : '  ') + version + '\n'));
      return 0;
    }

    const version = positional[1];
    if (!version) throw new Error('Use "chroms use VERSION", for example "chroms use 1.3.0".');
    const result = await useVersion(root, manifest, version, options, fetchImpl);
    stdout('Activated Chroms ' + result.version + ' in ' + root + '.\n');
    stdout('Lock file: ' + path.join(root, LOCK_FILE) + '\n');
    if (result.backup) stdout('Previous bundle backup: ' + result.backup + '\n');
    return 0;
  } catch (error) {
    stderr('chroms: ' + error.message + '\n');
    return 1;
  }
}

if (require.main === module) {
  run(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}

module.exports = {
  run,
  bundleVersion,
  findProjectRoot,
  getStatus,
  getVersions,
  useVersion,
  normalizeVersion,
  gitBlobSha1,
  sha256
};
