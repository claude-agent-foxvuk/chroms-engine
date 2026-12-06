# Project and engine version manager

The official `chroms` command-line tool shows which engine bundle a project uses and switches between tagged Chroms versions. It works on a game project directory; it is not part of the browser runtime.

## Requirements

- Node.js 18 or newer.
- A project manifest named `chroms.config.json` with valid `name` and `engine` fields.
- Internet access to the Chroms GitHub API when a version is not already cached.

Install the CLI from a tagged release of the official repository with `npm install --global github:claude-agent-foxvuk/chroms-engine#v1.3.0`. While using a local checkout, run `node /path/to/chroms-engine/bin/chroms.js ...`. The package exposes the `chroms` executable through its `bin` entry.

Run the CLI from the project directory (or a child directory), or pass `--project PATH`.

## Commands

```sh
chroms status
chroms versions
chroms use 1.3.0
```

- `status` displays the project name, its compatibility range, the exact version in `chroms.lock.json`, the version detected in `chroms.js`, whether its SHA-256 matches the lock, and whether the locked version satisfies the manifest range.
- `versions` lists exact semantic-version tags from the official repository. `*` marks the version locked by this project.
- `use VERSION` downloads that tagged bundle (or uses the local cache), checks the bundle's embedded version, and verifies the version satisfies the project's `engine` range. The command requires an exact version such as `1.3.0`.

Options:

```sh
chroms status --project ./games/demo
chroms versions --repo OWNER/REPO
chroms use 1.3.0 --project ./games/demo
chroms use 1.3.0 --force
```

`--force` skips only the compatibility-range check. The requested bundle must still be a valid tagged Chroms version. `--repo OWNER/REPO` selects a GitHub repository (useful for testing forks); `CHROMS_REPO` sets the default repository. `--project` and `-p` select a project explicitly. The CLI searches parent directories for `chroms.config.json` when no project path is supplied.

`status` exits with `0` when the lock, bundle and engine range agree, `2` when any of them does not, and `1` for usage, I/O or download errors. `--force` does not change the manifest range, so `status` keeps reporting an incompatible version until the range or the locked version changes.

## Locking, backups and recovery

A successful switch writes two project files:

- `chroms.js` — the selected engine bundle used by the project.
- `chroms.lock.json` — the exact version, source repository, bundle path and SHA-256 digest.

The previous project bundle is saved under the user cache's `backups/` directory before it is replaced. Engine downloads are cached under `engines/` in `~/.cache/chroms` (`%LOCALAPPDATA%\chroms` on Windows); set `CHROMS_CACHE_DIR` to choose a different cache location. If activation fails, the manager restores the prior bundle and lock file. If a bundle is edited after activation, `status` reports an integrity mismatch; rerun `chroms use <locked-version>` to restore the cached copy.

Keep `chroms.lock.json` in version control so collaborators use the same engine version. Keep `chroms.config.json`'s `engine` range as the project's compatibility policy: the range and the exact locked version have different purposes.
