# Project and engine version manager

The official `chroms` command-line tool shows which engine bundle a project uses and switches between tagged Chroms versions. It works on a game project directory; it is not part of the browser runtime.

## Requirements

- Node.js 18 or newer.
- A project manifest named `chroms.config.json` with valid `name` and `engine` fields.
- Internet access to the Chroms GitHub API when a version is not already cached.

Install the CLI from a tagged release of the official repository with `npm install --global github:claude-agent-foxvuk/chroms-engine#v1.3.1`. While using a local checkout, run `node /path/to/chroms-engine/bin/chroms.js ...`. The package exposes the `chroms` executable through its `bin` entry.

Run the CLI from the project directory (or a child directory), or pass `--project PATH`.

## Commands

```sh
chroms status
chroms versions
chroms use 1.3.1
chroms --version
```

- `status` displays the project name, its compatibility range, the exact version in `chroms.lock.json` (or `not managed`), the version detected in `chroms.js`, whether its SHA-256 matches the lock, and whether the active version (locked, or the bundle on disk when unmanaged) satisfies the manifest range.
- `versions` lists exact stable semantic-version tags from the official repository (pre-release tags such as `v1.4.0-rc.1` are omitted because release bundle banners carry exact `X.Y.Z` versions). `*` marks the version locked by this project.
- `use VERSION` downloads that tagged bundle (or uses the local cache), verifies its GitHub blob SHA-1 and embedded version, and checks the version against the project's `engine` range. Accepts an exact version such as `1.3.1` or `v1.3.1`.
- `--version` / `-v` prints the CLI's own bundled engine version and works outside any project.

Options:

```sh
chroms status --project ./games/demo
chroms versions --repo OWNER/REPO
chroms use 1.3.1 --project ./games/demo
chroms use 1.3.1 --force
```

`--force` skips only the compatibility-range check. The requested bundle must still be a valid tagged Chroms version. `--repo OWNER/REPO` selects a GitHub repository (useful for testing forks); `CHROMS_REPO` sets the default repository. `--project` and `-p` select a project explicitly. The CLI searches parent directories for `chroms.config.json` when no project path is supplied.

`status` exits with `0` when the bundle and engine range agree (and match the lock, if one exists), `2` when `chroms.js` is missing, its version header is unrecognized, the lock does not match the bundle, or the active version (locked or unmanaged) is outside `engine`, and `1` for usage, I/O, download or integrity errors. `--force` does not change the manifest range, so `status` keeps reporting an incompatible version until the range or the selected version changes.

## Locking, backups and recovery

A successful switch writes two project files:

- `chroms.js` — the selected engine bundle used by the project.
- `chroms.lock.json` — the exact version, source repository, bundle path and SHA-256 digest.

The previous project bundle is saved under the user cache's `backups/` directory before it is replaced. Engine downloads are cached under `engines/` in `~/.cache/chroms` (`%LOCALAPPDATA%\chroms` on Windows) together with a `chroms.js.sha256` sidecar; set `CHROMS_CACHE_DIR` to choose a different cache location. Downloads are verified against the git blob SHA-1 returned by the GitHub Contents API, and a cached bundle whose version header or sidecar SHA-256 does not match is re-downloaded automatically. If activation fails, the manager restores the prior bundle and lock file. If a bundle is edited after activation, `status` reports an integrity mismatch; rerun `chroms use <locked-version>` to restore the cached copy.

Keep `chroms.lock.json` in version control so collaborators use the same engine version. Keep `chroms.config.json`'s `engine` range as the project's compatibility policy: the range and the exact locked version have different purposes.
