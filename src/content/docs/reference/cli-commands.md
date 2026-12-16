---
title: CLI Commands
description: The complete catalog of builder CLI commands, their arguments, flags, and usage examples.
sidebar:
  order: 1
---

The `builder` binary is the user-facing entry point of Project Builder: it parses commands, validates input, and orchestrates schematic engines. This page catalogs every registered command. If you have not installed the CLI yet, start with the [installation guide](/getting-started/installation/).

Run `builder --help` for the top-level listing, or `builder <command> --help` for command-specific usage. `builder --version` prints the binary version.

## Command summary

| Command | Aliases | Status | Purpose |
|---|---|---|---|
| [`builder init`](#builder-init) | — | Available | Initialise a Project Builder workspace in the current repository |
| [`builder execute`](#builder-execute) | `e`, `g`, `generate` | Available | Execute a schematic against an existing project workspace |
| [`builder new schematic`](#builder-new-schematic) | `s` | Available | Create a new schematic in the workspace |
| [`builder new collection`](#builder-new-collection) | `c` | Available | Create a new collection in the workspace |
| [`builder info`](#builder-info) | — | Available | Inspect the project's registered collections and schematics, and those of its declared libraries |
| [`builder describe`](#builder-describe) | — | Available | Set the title, jobs, keywords and description a generator is chosen by |
| [`builder selection shortlist`](#builder-selection-shortlist) | — | Available | List the generators of local collections and declared libraries that cover at least one of a goal's jobs |
| [`builder add`](#builder-add) | — | Available | Declare an external library in the Manifest and sync it |
| [`builder remove`](#builder-remove) | — | Available | Take an external library out of the Manifest and sync |
| [`builder sync`](#builder-sync) | — | Available | Resolve what the Manifest declares and write the Lock |
| [`builder validate`](#builder-validate) | — | Available | Check that the workspace is aligned with its schematics |
| [`builder mcp`](#builder-mcp) | — | Available | Serve every command as an MCP tool over stdio, and write the server's entry into AI clients |

## Global flags

These persistent flags are accepted by every command:

| Flag | Values | Effect |
|---|---|---|
| `--output` | `pretty`, `json` | Output format: `pretty` (human-readable) or `json`, one `{result, error, warnings}` envelope on stdout for CI, pipes and AI agents. Default: auto-detect from terminal. |
| `--theme` | `light`, `dark`, `auto` | Terminal color scheme. Default `auto`, resolved from the `BUILDER_THEME` environment variable or terminal detection. |
| `--verbose` | boolean | Print full diagnostic output (sanitised) for subprocess/engine failures and enable debug-level log lines (text mode only). |
| `--help` | boolean | Show help for the command. |
| `--version` | boolean | Print the CLI version (root command only). |

Boolean flag conventions: `--flag` means `true`, `--no-flag` means `false`, and `--flag=value` sets the explicit value.

See [CLI output and errors](/reference/cli-output-and-errors/) for how `--output`, `--theme`, and `--verbose` shape what the CLI prints, and for the exit-code contract.

---

## `builder init`

Bootstraps a Project Builder workspace in an existing repository. It runs in the CLI only and does not call any schematic engine.

### Synopsis

```sh
builder init [directory] [flags]
```

`directory` is optional. When omitted, `init` operates on the current working directory. The chosen directory is taken literally: `init` does **not** climb the filesystem looking for `.git` or `package.json`.

### What it does

A successful `init` produces:

1. **`project-builder.json`** at the project root, the workspace anchor file (schema v1). Its `$schema` is the path, relative to the file, of the `schemas/project-builder.schema.json` of the SDK root that resolves, as in `./node_modules/@pbuilder/sdk/schemas/project-builder.schema.json`. With no SDK root yet it holds that path for the SDK that `init` installs, and `init --force` keeps the `$schema` of an existing file (CLI v0.58.0 or later). See [The schema of the Collection definition](/guides/collection-definition-schema/#point-a-file-at-its-schema).
2. **`schematics/.gitkeep`**, a skeleton folder for local schematic authoring (later filled in by `builder new schematic`).
3. **`.claude/skills/pbuilder/`**, the bundled AI skill artefact set: `SKILL.md` (router) plus `use.md`, `choose.md`, `create.md`. Written only for a workspace that uses Claude Code: one with a `.claude/` directory or a `CLAUDE.md` file, or when you pass `--agent claude-code`. For any other workspace `init` writes no skill files. A `--force` refresh finds the `.claude/` directory it wrote before and keeps the skill.
4. **A fenced reference block in `AGENTS.md`** (preferred) or `CLAUDE.md`, idempotent and line-exact. `init` writes it to `AGENTS.md` when that file exists, to `CLAUDE.md` when only that file exists, and to a new `AGENTS.md` when neither exists. The block names `.claude/skills/pbuilder/SKILL.md` when `init` wrote the skill, and the install command below when it did not.
5. **`package.json` setup**: `devDependencies["@pbuilder/sdk"]` and a `scripts["generate:types"]` entry, each added only when its key is missing. See [`package.json` edits](#packagejson-edits).

Every `init` that gives guidance (that is, without `--no-skill`) also reports `npx skills add Project-Builder-Schematics/project-builder-skills@v<version>`, where `<version>` is the version of the CLI that runs, in its text output and as `install_command` in the JSON result. The command installs the same skill for any agent, and `init` reports it whether or not it wrote the Claude Code skill. See [Use Project Builder with AI coding agents](/guides/ai-agents/#install-the-skill-for-another-agent). To have the agent follow your architecture rules, see [How do I make AI coding agents follow our architecture rules?](/guides/agents-follow-architecture-rules/).

After the writes, `init` invokes your detected package manager to install the SDK (with a 120-second timeout), unless `--no-install` or `--no-sdk-dependency` is set. `init` never prompts unless you pass `--interactive`: with it, on a terminal and with `--mcp` unset, it asks about MCP server setup. With `--mcp=yes`, or a yes to that question, `init` runs the same setup as [`builder mcp install`](#builder-mcp) for the project: it writes the server's entry into the project file of each AI client found in your home directory and reports those files as `mcp` in the JSON result. When it finds no client, it shows the command that starts the server and an `mcpServers` block to paste, as `mcp_print`, and `init` still succeeds. A client file `init` cannot read or write does not fail it either: `init` warns with `warn_mcp_install_failed`, keeps the entries it wrote and shows the block. With `--dry-run`, `mcp` lists the client files a real run would create or update.

The outputs are written in the order above. If a later step fails, earlier outputs stay on disk, because there is no whole-init rollback. Fix the cause and re-run with `--force`.

### `package.json` edits

`init` adds two entries to `package.json`:

| Entry | Value |
|---|---|
| `devDependencies["@pbuilder/sdk"]` | `>=0.1.0` |
| `scripts["generate:types"]` | A shell loop that runs `pbuilder-codegen` once for every `schema.json` under `schematics/`, skipping `files/` template trees |

The edit is additive and lossless:

- **Only missing keys are added.** An SDK version you already pinned, or your own `generate:types` script, is never overwritten.
- **Existing bytes are kept.** New entries are inserted into the file as it is: indentation, tabs, CRLF line endings and key order elsewhere stay untouched, and the inserted lines follow the surrounding style. When `package.json` does not exist, `init` creates a minimal one.
- **Nothing to add means identical content.** When both entries already exist, the file content stays byte-identical. `init` still writes the file, so do not rely on it being untouched on disk (for example, its modification time).
- **With no entry requested, `package.json` is not touched at all.** Under `--no-sdk-dependency` (with its inherited `--skip-types-script`), `init` does not read, create or write it. `--no-skill` does not change this.

`init` validates the fields it is about to edit:

- A `devDependencies` or `scripts` field that is present but is not an object of strings (including `"scripts": null`) is invalid, not an empty map. `init` stops with [`invalid_input`](/reference/cli-output-and-errors/#builder-init) (`package.json scripts field is not a valid string map`) and leaves `package.json` unchanged. Repair the field and re-run. Each field is checked only when its entry is requested.
- A `package.json` that is not valid JSON fails the same way.
- A document whose root is `null` is treated as an empty object.

These guarantees cover the CLI's own edit. The install step that follows, and any install you run later, is your package manager's, and it can rewrite `package.json` and the lockfile itself. Use `--no-install` to separate the two.

### Flags

| Flag | Effect |
|---|---|
| `--force` | Re-run on an existing project: `project-builder.json` is read-merged (`collections`, `externals`, `dialects`, `settings`, and unknown keys preserved; a `dependencies` key is moved to `externals`), while the skill artefact set and marker block are regenerated. |
| `--dry-run` | Preview every planned operation without writing any files. |
| `--json` | Same as `--output=json`: prints the JSON envelope. Combines with `--dry-run` for a full structured plan. |
| `--interactive` | Ask about MCP setup when `--mcp` is not given. Needs a terminal; without one, `init` asks nothing. |
| `--non-interactive` | Deprecated. `init` is non-interactive by default, so the flag only prints the `warn_non_interactive_deprecated` warning. It cannot be combined with `--interactive`. |
| `--package-manager=<npm\|pnpm\|yarn\|bun>` | Override package-manager detection. Default: lockfile sniff (pnpm > yarn > bun > npm) with `npm` as fallback. |
| `--no-install` | Skip the package-manager install step only. The requested `package.json` entries are still added; run the install manually later. |
| `--no-sdk-dependency` | Do not add `@pbuilder/sdk` to `devDependencies` and do not run the install step. Existing entries are preserved, never removed. Its value is also the default for `--skip-types-script`. See [Evaluate without adopting the SDK](/guides/evaluate-without-sdk/). |
| `--skip-types-script` | Do not add the `generate:types` script. When omitted, it takes the value of `--no-sdk-dependency`; an explicit value, such as `--skip-types-script=false`, always wins. |
| `--agent=claude-code` | Write the Claude Code skill even when the workspace has no `.claude/` directory and no `CLAUDE.md`. `claude-code` is the only accepted value: any other value fails with `init_agent_unsupported` before anything is written, and the suggestion names `npx skills add Project-Builder-Schematics/project-builder-skills`. Combined with `--no-skill` it fails with `invalid_input`, because the two contradict each other. |
| `--no-skill` | Skip the agent guidance only: the skill artefact set, the install command in the report and the AGENTS/CLAUDE reference block. The SDK dev-dependency and `generate:types` follow `--no-sdk-dependency`, the install follows `--no-install`, and MCP follows `--mcp`. Earlier releases also skipped the SDK dev-dependency with `--no-skill`, so a script that ran `builder init --no-skill` to leave `package.json` untouched must now add `--no-sdk-dependency`. |
| `--mcp=<yes\|no\|prompt>` | Set up the MCP server: `yes` runs `builder mcp install` for the project. Default: `prompt` with `--interactive` on a terminal, otherwise `no`. `--mcp=prompt` asks by itself and needs a terminal: without one, `init` fails with `init_prompt_needs_terminal`. |
| `--publishable` | Create a library project in an empty directory, or convert the workspace, with one Manifest at the workspace root. After everything `init` does, it declares and installs the SDK and runs the SDK's `environment` built-in schematic, which writes the library folder with its own `package.json`, `tsconfig.json`, `.gitignore` and registry configuration. With `--no-sdk-dependency` or `--no-install`, the SDK root must resolve from `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` or an installed SDK, or the command is refused before it writes anything. See [Use and publish library schematics](/guides/library-schematics/#write-and-publish-a-library). |
| `--library-folder=<dir>` | With `--publishable`: the library folder, relative to the workspace root. Default: `library`. |
| `--library-name=<name>` | With `--publishable`: the package name. Default: the workspace `package.json` name plus `-schematics`, else the workspace directory name. |
| `--registry=<npm\|github\|codeartifact\|custom>` | With `--publishable`: where the library publishes. Default: `github`. |
| `--registry-input=<name=value>` | With `--publishable`: an input of the registry, repeatable: `domain`, `domain-owner`, `region` and `repository` for `codeartifact`, `url` for `custom`. |

### Package setup flags

`--no-sdk-dependency` and `--skip-types-script` decide what `init` asks of `package.json`. The table assumes a real run without `--no-install`; "add" means add when the key is missing.

| `--no-sdk-dependency` | `--skip-types-script` | Add `@pbuilder/sdk` | Add `generate:types` | Run install |
|---|---|---|---|---|
| omitted / `false` | omitted / `false` | Yes | Yes | Yes |
| omitted / `false` | `true` | Yes | No | Yes |
| `true` | omitted / `true` | No | No | No |
| `true` | `false` | No | Yes | No |

`--no-sdk-dependency=false` keeps the normal SDK setup, and `--skip-types-script=false` overrides the inherited default. This applies to these two `init` flags only. It is not a general rule that one `--no-` flag negates another. `--no-install` removes only the install step from any row.

When `--no-sdk-dependency` is set, `init` prints a warning with the ways to provide an SDK: use one already at `node_modules/@pbuilder/sdk`, or install it locally with your package manager.

With `--dry-run`, `init` writes nothing and installs nothing:

- It reads the real `package.json` only when an entry is requested, and lists only the entries that are actually missing (for example `Would modify: package.json (generate:types)`), plus the install step when it would run. Invalid fields fail the preview the same way they fail a real run.
- The skill artefact set and the agent marker appear as planned creates/appends according to the same rules as a real run: the skill only for a workspace that uses Claude Code, the marker whatever already exists on disk. Treat them as a plan: the real run may differ.

### Examples

```sh
# Standard init — project-builder.json + schematics/ + skill artefact set +
# AGENTS/CLAUDE marker + npm install (never prompts)
builder init

# Same, and write the MCP server's entry into each AI client found
builder init --mcp=yes

# Init a sibling directory
builder init ./my-new-workspace

# Preview the full plan as JSON (no writes, no subprocess)
builder init --dry-run --json /tmp/preview

# CI / AI agent flow — JSON output, explicit PM, no MCP (init never prompts by default)
builder init --json --package-manager=pnpm --mcp=no .

# Ask about MCP setup on a terminal
builder init --interactive

# Skip install (you'll run it manually later)
builder init --no-install

# Write the Claude Code skill in a workspace that has no .claude/ or CLAUDE.md yet
builder init --agent claude-code

# Minimal init — only project-builder.json + schematics/ (no skill, no marker, no SDK)
builder init --no-skill --no-sdk-dependency

# Evaluate without declaring the SDK — no SDK entry, no generate:types, no install
builder init --no-sdk-dependency

# Same, but keep a generate:types entry
builder init --no-sdk-dependency --skip-types-script=false

# Adopt the SDK without adding generate:types
builder init --skip-types-script

# Force re-init over an existing workspace
builder init --force
```

---

## `builder execute`

Runs a named schematic against a project workspace. Aliases: `e`, `g`, `generate`.

### Synopsis

```sh
builder execute [CLI flags] <collection>:<schematic> [schematic flags]
builder execute [CLI flags] --inline <factory source | -> [schematic flags]
```

Provide the schematic as `<collection>:<schematic>` (for example `@schematics/angular:component`). The collection must be registered in `project-builder.json`: the one in the working directory (created by `builder init`), or the one named by [`--manifest`](#external-manifest---manifest).

To run a factory that no collection holds, give its text to `--inline` instead of a name; see [Run a factory without a schematic (`--inline`)](#run-a-factory-without-a-schematic---inline).

A library declared under `externals` and pinned by [`builder sync`](#builder-sync) is addressed by its name or its `alias`: `<library>:<schematic>` runs a schematic of its default collection, and `<library>/<collection>:<schematic>` one of its other collections. `<library>/default` is not a collection. A name with no collection is searched in the order of `settings.schematicCollections`, which may list a library; when several entries hold the name, the first wins and `warn_schematic_shadowed` is raised. A declared library the Lock does not pin, or whose cache copy is missing, fails with `execute_collection_not_found` and the suggestion to run `builder sync`. See [Use and publish library schematics](/guides/library-schematics/).

Before it resolves any name, `execute` compares the Manifest with the Lock. When a Lock exists and was resolved from other Manifest inputs, the run fails with `sync_lock_drift` (exit 3); run `builder sync`. A Manifest with no Lock is not checked. See [Drift on `builder execute`](/guides/sync-and-the-lock/#drift-on-builder-execute).

### What it does

`execute` validates the workspace (`project-builder.json` must exist in the working directory, or in the directory named by `--manifest`), resolves the collection and schematic across all registration shapes, validates your inputs against the schematic's `schema.json`, and then runs the schematic through the engine, streaming its events to the terminal. When the run ends, it reports every operation grouped by class, followed by a summary that counts each class; see [Output formats](/reference/cli-output-and-errors/#output-formats) for the text layout and the JSON `plan` and `changes` arrays.

From v0.20.0, `execute` also hands the engine every schematic of every collection the Manifest defines, as path entries or through a `collection.json`, so a schematic can run another one with `invoke`. Inline entries and schematics the CLI cannot resolve are left out, and invoking one fails as an unknown schematic of its collection. A schematic of a library invokes the collections of its own library; see [Invoke a library schematic](/guides/invoke/#invoke-a-library-schematic). An invoked evaluator runs read-only. See [Invoke another schematic](/guides/invoke/).

From CLI v0.53.0, `execute` checks the dialect settings of every level before the Run starts and refuses a setting that cannot apply with `invalid_input`; see [Dialect settings checks](/reference/cli-output-and-errors/#dialect-settings-checks) and the guide [Dialect settings](/guides/dialect-settings/). A Manifest that sets none changes nothing.

### SDK requirement

`execute` runs the schematic against the `@pbuilder/sdk` installed at `node_modules/@pbuilder/sdk` in the workspace, or against an SDK outside the project (see [SDK source](#sdk-source)). A declaration in `package.json` does not install anything: the package must be present, complete and readable. Declaring it is not required; see [Evaluate without adopting the SDK](/guides/evaluate-without-sdk/).

Before it inspects the installation, `execute` selects a version requirement from the **first** of these sources that is present:

1. `package.json` → `devDependencies["@pbuilder/sdk"]`
2. `package.json` → `dependencies["@pbuilder/sdk"]`
3. `project-builder.json` → `sdk.version`
4. None present: `0.2.4`, the oldest SDK the CLI is tested against. It is not a guarantee that every newer SDK works.

The requirement is read as npm reads a version range. A bare version such as `0.2.4` is a floor; a range of `>=`, `>`, `<=`, `<`, `=`, `^` or `~` comparators is honoured as written, so `^0.15.0` accepts `0.15.x` and refuses `0.16.0` (`sdk_version_above_ceiling`). The `>=0.1.0` entry that `builder init` adds accepts any version from `0.1.0` up. A protocol prefix such as `workspace:` or `npm:` is refused with `sdk_requirement_invalid`.

The selected value must be valid. An invalid value fails with `sdk_requirement_invalid`, and the CLI does not fall back to a lower-priority source. Once a source is selected, the sources below it are not read. See [SDK diagnostics](/reference/cli-output-and-errors/#sdk-diagnostics).

To declare a requirement without adding a dependency, set it in `project-builder.json`:

```json
{
  "sdk": {
    "version": "0.2.4"
  }
}
```

`init` never writes this block, and the top-level `dependencies` key in `project-builder.json` plays no part in SDK selection.

The SDK and the CLI must also fit each other. `@pbuilder/sdk` 0.24.0 sends frames of up to 64 MiB to the engine, and engines older than v0.16.0, shipped before CLI v0.24.0, cap a frame at 4 MiB and reject a larger one. Run SDK 0.24.0 with CLI v0.24.0 or later. The same engine serves reads of up to 8 MiB per file; see [Files over the read cap](/guides/evaluations/#files-over-the-read-cap).

From v0.22.0, when the installed SDK is 0.20.0 or later, `execute` and `validate` hand a generator root its qualified name, `collection:schematic`, as the request addressed it. With SDK 0.23.0 or later, the runner then names a failing factory whose package lies outside the workspace as `factory <collection:schematic>` instead of by a path of the machine. Older SDKs get no name and run as before.

### SDK source

`execute` takes the SDK from the **first** of these sources that is present:

1. [`--sdk-root=<dir>`](#--sdk-root-and-builder_sdk_root)
2. The [`BUILDER_SDK_ROOT`](#--sdk-root-and-builder_sdk_root) environment variable
3. [`sdk.root`](#external-sdk-root-sdkroot) in the working directory's `project-builder.json`
4. The workspace's installed `node_modules/@pbuilder/sdk`
5. The SDK installed [globally](#global-sdk), found through the workspace's package manager

A source that is present but not valid fails the run before anything starts: `execute` never falls back to a lower source, the global one included, and the error names the source that gave the value. A source below the first present one is not examined. The first three name an SDK outside the project and share the same validation, the same link and the same diagnostics, described under `sdk.root` below. The version requirement and the identity check apply to all five. The run's report says which source gave the SDK; see [Which SDK ran](#which-sdk-ran).

A schematic of an installed library is the exception: it runs on the SDK the Lock pins for it, from its copy in the builder cache. When `--sdk-root` or `BUILDER_SDK_ROOT` names a different root, the run uses the pinned SDK and warns with `warn_sdk_root_library_pinned`. A root found by default, such as the workspace's install, is replaced without a warning.

### Global SDK

CLI v0.58.10 or later. When none of `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` and the workspace's `node_modules/@pbuilder/sdk` is present, `execute` looks for an `@pbuilder/sdk` installed globally. A source that is present but not valid is never replaced by a global SDK.

Only the workspace's own package manager is asked, never another as a fallback. It is the first of these that gives a signal:

1. The one `package.json` declares in `packageManager`.
2. The one whose lockfile the workspace holds.
3. npm, when neither gives a signal.

npm is asked with `npm root -g` and bun with `bun pm ls -g`. Those two are the only package managers supported. The SDK the package manager reports passes the same checks as any external root and is linked into the workspace when the run commits. The report names the package manager and why it was chosen: `SDK 0.56.0 (source: global, package manager: bun chosen from package.json)`, where the reason is `package.json`, `lockfile` or `default`.

The run fails before anything starts, with exit 4, when no SDK can be found this way:

| Situation | Code | Reason | Repair |
|---|---|---|---|
| Several lockfiles and no `packageManager` | `execute_sdk_global_unavailable` | `sdk_global_manager_ambiguous` | Declare `packageManager` in `package.json`, or set `BUILDER_SDK_ROOT` |
| yarn, pnpm, or a `packageManager` value the CLI does not recognise | `execute_sdk_global_unavailable` | `sdk_global_manager_unsupported` | Set `BUILDER_SDK_ROOT` to an installed `@pbuilder/sdk` directory |
| The package manager failed when asked | `execute_sdk_global_unavailable` | `sdk_global_query_failed` | Set `BUILDER_SDK_ROOT` |
| The package manager reports no `@pbuilder/sdk` | `execute_sdk_not_installed` | | Install the SDK globally with that package manager, or use another source. The message says which one was asked |

See [SDK diagnostics](/reference/cli-output-and-errors/#sdk-diagnostics).

### Which SDK ran

The report of `execute` says which SDK ran, by version and source, never by path (CLI v0.58.9 or later). As text it is one line just before the summary:

```text
SDK 0.56.0 (source: workspace)
✓ done — 1 create
```

With `--output=json`, `result.sdk` holds `{"version", "source"}`, with `packageManager` and `chosenFrom` added for the source `global`. The sources are `flag`, `environment`, `manifest`, `workspace`, `global` and `lock`. See [Which SDK ran](/reference/cli-output-and-errors/#which-sdk-ran) for each one. `builder validate` reports it the same way.

### External SDK root (`sdk.root`)

`sdk.root` runs schematics against an `@pbuilder/sdk` that lives outside the project, typically a global install, without installing it into the project or editing `package.json`:

```json title="project-builder.json"
{
  "sdk": {
    "root": "/Users/me/.bun/install/global/node_modules/@pbuilder/sdk"
  }
}
```

An absolute path is used as is; a relative path resolves against the directory that holds `project-builder.json`. The path is canonicalised, so symbolic links in it are resolved. The value is checked when `execute` or `new schematic` runs, not when the configuration is read. For setup, the link `execute` creates and how to undo it, see [Use an external SDK root](/guides/external-sdk-root/).

**What the root must be.** The `@pbuilder/sdk` package directory itself, as a global install lays it out (`~/.bun/install/global/node_modules/@pbuilder/sdk` for `bun add -g`, `<npm root -g>/@pbuilder/sdk` for `npm install -g`). Before linking anything, `execute` validates the root:

- **Identity**: its `package.json` name is `@pbuilder/sdk`. Every source passes this check, the workspace's own `node_modules/@pbuilder/sdk` included (CLI v0.58.11 or later); a package with another name fails with `sdk_root_package_mismatch`.
- **Distribution**: `dist/runner-manifest.json` is present, names an entry and a files list, and the entry and every listed file exist under the root. SDK 0.15.x moved its files, so it needs CLI v0.12.1 or later; v0.12.0 refuses it with `sdk_root_dist_incomplete`. Before each runner starts, the engine also compares every listed file with the SHA-256 digest the runner manifest gives; a file that differs, is missing or is a symbolic link fails the run before any factory runs, and the error does not name the file.
- **Version**: the installed version meets the [SDK requirement](#sdk-requirement), selected exactly as for a local install.
- **Dependencies**: the SDK's own runtime dependencies resolve from a `node_modules` at or above the root. A package-manager cache directory does not qualify. The workspace's own install goes through the same check.
- **Permissions**: the root is not writable by its group or by other users, no directory above it is world-writable without the sticky bit, and the root and its ancestors are owned by you or by root. A directory above the root that is only **group**-writable does not fail the run: it emits the `warn_sdk_root_group_writable` warning and execution continues.

**The link.** When the run commits, `execute` creates exactly one entry: `node_modules/@pbuilder/sdk`, a **symbolic link** to the canonical root. Runs that do not commit (`--dry-run` or `--commit=never`) never create or repoint it; see [Dry run](#dry-run). A real `node_modules/@pbuilder/sdk` that differs from the root fails with `execute_sdk_link_path_conflict`, and deleting `sdk.root` leaves the link in place, so the next run fails with `execute_manifest_path_escape` until you delete it.

When the link already points at another root, `execute` repoints it and warns with `warn_sdk_link_repointed`: `node_modules/@pbuilder/sdk moved from the SDK of the source workspace to the SDK of the source environment`. The message names the entry and the two sources the link moved between, never a path. Creating the link or keeping it does not warn, and a root named with `--sdk-root` is never warned about. The link a run leaves is the source `workspace` for the next run that names no root.

**`builder new schematic`** resolves the SDK root the way `execute` does, with no prior `execute` and no link. It validates the root the same way, except for the version requirement, which only `execute` enforces. A root that is given but refused fails the command with `new_sdk_codegen_undeclared` before any file is written; only when no SDK root is present at all does it write the scaffold, warn and skip `schema.generated.ts`. See [`builder new schematic`](#builder-new-schematic).

**`builder info`** ignores `sdk.root`, valid or not.

**Messages never contain the path.** No error, warning, suggestion or JSON field includes the configured root's filesystem path. Locations are described relative to the root: "the configured root itself", "1 level above the root", "N levels above the root".

**Regenerating types by hand.** No package manager installed anything, so there is no `node_modules/.bin/pbuilder-codegen` shim. See [Type generation with `sdk.root`](/guides/type-generation/#when-the-sdk-comes-from-sdkroot).

Every error code and reason is listed in [SDK diagnostics](/reference/cli-output-and-errors/#sdk-diagnostics).

### `--sdk-root` and `BUILDER_SDK_ROOT`

`--sdk-root=<dir>` names an external SDK root for one run without touching `project-builder.json`. The `BUILDER_SDK_ROOT` environment variable does the same for every run; the flag always wins over it. They name the same directory as `sdk.root` and go through the same validation, the same link and the same diagnostics. The [how-to](/guides/external-sdk-root/) walks through the three sources and their precedence.

- **Value.** Absolute, or relative to the **working directory**, not to `project-builder.json`. `~` is not expanded by the CLI: a shell expands it when you assign the variable, but a value quoted in the shell or written into an editor or agent settings file stays literal and fails with `sdk_root_unresolvable`.
- **Local paths only.** A value that starts with a URL scheme or a drive letter fails with `sdk_root_unsupported_scheme` before the filesystem is touched.
- **Empty values.** An empty `BUILDER_SDK_ROOT` counts as unset. An empty `--sdk-root=` or an empty `sdk.root` fails with `sdk_root_value_invalid` before the run starts, and the message says the value is empty (`--sdk-root is empty; it must name a directory`). The run does not move on to the next source.
- **Placement.** `execute` and `new schematic`. On `execute`, put it before `<collection>:<schematic>`; after the positional it is rejected (`invalid_input`), never passed to the schematic. `info` reads neither the flag nor the variable.
- **With `--manifest`.** Both work together. An external manifest's own `sdk` block stays ignored whichever source supplies the SDK. When it declares `sdk.root`, `warn_manifest_sdk_root_ignored` names the SDK that ran instead: `external manifest declares an SDK location; ignored — the global @pbuilder/sdk was used instead`, or the working directory's installed `@pbuilder/sdk`.
- **Announcement.** A root that came from `BUILDER_SDK_ROOT` prints `warn_sdk_root_ambient`, which names the variable but never the path; a root from `--sdk-root` is not announced. To see which SDK ran, read the SDK line of the report; see [Which SDK ran](#which-sdk-ran).
- **Messages.** The `sdk_root_*` reasons of `sdk.root` apply unchanged, and each message names the source that supplied the value: `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` or `node_modules/@pbuilder/sdk`.
- **Stopping.** Unsetting the variable, or dropping the flag, does not remove the link; delete it as described in [Use an external SDK root](/guides/external-sdk-root/#go-back-to-the-workspaces-own-sdk).

### Passing inputs to the schematic

Everything **after** the `<collection>:<schematic>` positional argument is treated as a raw schematic flag, not a CLI flag. Global flags such as `--output` and `--theme` must therefore be placed **before** the positional argument.

Schematic flag tokens follow these rules:

- `--name=value`: string input; the value is kept verbatim (an `=` inside the value is not re-split).
- `--name`: boolean input set to `true`.
- `--no-name`: boolean input set to `false`.
- Tokens that do not start with `--` (bare words, single-dash flags) are skipped with a warning.
- Duplicate flag names are preserved in order, with a warning.

### External manifest (`--manifest`)

`--manifest=<path>` reads `project-builder.json`, collections, factories, schemas and templates from another directory on this machine, while generated files are still written to the working directory. The `BUILDER_MANIFEST` environment variable does the same; the flag always wins over it. See [External collections](/guides/external-collections/) for the full workflow.

- **Value.** A directory or its `project-builder.json`, absolute or relative to the working directory, canonicalised once. Local paths only: URL schemes and drive letters are rejected. Naming the working directory is the same as omitting the flag.
- **Placement.** Put it before `<collection>:<schematic>`. After the positional it is rejected (`invalid_input`), never passed to the schematic.
- **Trust.** The root, and every directory above it, must not be writable by other users or by a group (a world-writable ancestor with the sticky bit is allowed), and must be owned by you or by root. The filesystem root and your home directory itself are refused.
- **Paths in the manifest** must be relative to the manifest root and stay inside it.
- **SDK.** The run uses the working directory's own `@pbuilder/sdk`, installed in a real `node_modules` or named with [`--sdk-root` or `BUILDER_SDK_ROOT`](#--sdk-root-and-builder_sdk_root). The manifest root and its ancestors must not contain another `@pbuilder/sdk` copy, or the run fails with a split module graph. `sdk.root` and `sdk.version` in the external manifest are ignored.
- **Warnings.** A root that came from `BUILDER_MANIFEST` is announced with `warn_manifest_root_ambient`; an ignored external `sdk.root` with `warn_manifest_sdk_root_ignored`.

### Dry run

`--dry-run` (or `--commit=never`) runs the schematic, prints its plan, every operation it would apply grouped by class, and writes nothing to the workspace. It prints the `warn_dry_run` warning. It works in a fresh checkout or worktree that has no `node_modules/@pbuilder/sdk` link: the engine loads the SDK from the chosen root's own install, and the dry run never creates or repoints the link.

If the workspace already has a `node_modules/@pbuilder/sdk` link on the schematic's resolution path and it points at a different SDK than the one chosen, the dry run fails with `execute_dry_run_sdk_link_stale` (exit 4) and leaves the link as it is. Run without `--dry-run`, which repoints the link, or delete the link and run the dry run again.

The report says which SDK the dry run used, as it does for a committed run; see [Which SDK ran](#which-sdk-ran).

### Run a library without declaring it (`--fetch`)

`--fetch` runs a library the Manifest does not declare, without installing it in the project: `<library>[@<version or range>]:<schematic>` runs a schematic of its default collection and `<library>[@<version or range>]/<collection>:<schematic>` one of its other collections. See [Run a library once with `--fetch`](/guides/run-a-library-once/) for the full guide.

- **Version.** With no version, the latest stable one is used, pinned exactly. An exact version is used as typed, a range resolves to the lowest version it allows, as `builder sync` resolves it, and a prerelease is never chosen on its own. The default collection is addressed by the library's name alone: `<library>/default` does not exist.
- **What runs.** The CLI declares the library in a throwaway Manifest, runs `builder sync` on it (the registry and credentials come from npm's configuration, with the working directory as the workspace root), runs the schematic in the project and removes the throwaway directory, also when either fails.
- **SDK.** The library runs on the SDK its Lock pins. A root named with `--sdk-root` or `BUILDER_SDK_ROOT` is replaced, with `warn_sdk_root_library_pinned`, and no `node_modules/@pbuilder/sdk` is created.
- **Cache.** The shared cache keeps what the sync installed. `--force` does not refresh it.
- **Refused.** An address that names a version fails without `--fetch` (`execute_fetch_required`). With `--fetch`, a bare schematic name fails with `execute_fetch_library_required`, and `--manifest` or a Manifest in the working directory fails with `execute_fetch_manifest_conflict`. All three exit with code 2.
- **Placement.** Put it before `<collection>:<schematic>`. After the positional it is rejected, so a schematic input named `fetch` cannot be passed on the command line.

### Run a factory without a schematic (`--inline`)

CLI v0.58.8 or later. `--inline` runs a factory that no collection holds, so you can try it on the project before the schematic is created. The argument after `--inline` is the text of a `factory.ts` whose default export is the factory, or `-` to read that text from standard input. The schematic flags follow it.

```sh
builder execute --dry-run --inline "$(cat factory.ts)" --name=Ada
builder execute --inline - --name=Ada < factory.ts
```

The CLI writes the source into a throwaway Manifest outside the project, runs it with the project as the workspace and removes the directory, also when the run fails. Nothing is installed: no `builder sync` runs, no Lock is written and no registry is contacted. A Manifest in the working directory and `--manifest` are neither required nor refused. The SDK root resolves as for any run and is linked inside the throwaway directory, so no `node_modules/@pbuilder/sdk` is created in the project.

With no `schema.json`, each `--<input>=<value>` reaches the factory as a string, or as a list when the flag is repeated, and no input is required or has a default. The run prints `warn_schemaless`.

| Situation | Code | Exit |
|---|---|---|
| The source is empty | `execute_inline_source_empty` | 2 |
| `<collection>:<schematic>` or `--fetch` given with `--inline` | `execute_inline_conflict` | 2 |

`--inline` of `builder execute` and `builder validate` is not the `--inline` of `builder new schematic`: that one writes a schematic into `project-builder.json` and keeps it, while this one runs the text once and keeps nothing. See [Try a factory with --inline](/guides/try-a-factory-inline/) for the full walkthrough, and [`builder validate`](#builder-validate) for the evaluator form.

### Prompts (`--interactive`)

`execute` never prompts unless you pass `--interactive` before `<collection>:<schematic>`. With it, before the run, `execute` asks for each input in the schematic's `schema.json` that no flag gave and that has no default, in alphabetical order of input name. Without a terminal it asks nothing: if an input would be asked for, it fails with `execute_interactive_needs_terminal` and names those inputs. A schematic input named `manifest`, `sdk-root` or `interactive` cannot be passed after the positional, because those names are `execute`'s own options.

### Flags

| Flag | Effect |
|---|---|
| `--manifest=<path>` | Read the manifest, collections and schematics from this directory (or its `project-builder.json`) instead of the working directory. Must precede `<collection>:<schematic>`. See [External manifest](#external-manifest---manifest). |
| `--sdk-root=<dir>` | Run against the `@pbuilder/sdk` in this directory instead of the workspace's installed SDK or `sdk.root`. Also read from `BUILDER_SDK_ROOT`; the flag wins. Must precede `<collection>:<schematic>`. See [`--sdk-root` and `BUILDER_SDK_ROOT`](#--sdk-root-and-builder_sdk_root). |
| `--commit=<never\|always>` | Write mode. Default `always`. Any other value is rejected. |
| `--dry-run` | Alias for `--commit=never`: list the planned changes, write nothing. See [Dry run](#dry-run). Setting `--dry-run` together with a disagreeing `--commit` value is an error. |
| `--fetch` | Run a library the Manifest does not declare, downloading it for this run only. Takes `<library>[@<version>]:<schematic>`. Must precede `<collection>:<schematic>`. See [Run a library without declaring it](#run-a-library-without-declaring-it---fetch). |
| `--inline` | Run the factory given as the next argument, the text of a `factory.ts`, or read from standard input with `-`. Takes no `<collection>:<schematic>`. See [Run a factory without a schematic](#run-a-factory-without-a-schematic---inline). |
| `--interactive` | Prompt, before the run, for the schema inputs no flag gave and that have no default. Needs a terminal. Must precede `<collection>:<schematic>`. See [Prompts](#prompts---interactive). |
| `--non-interactive` | Deprecated. `execute` is non-interactive by default, so the flag only prints a warning. |
| `--strict` | Reserved and not yet implemented; emits a warning if set. |
| `--force` | Reserved and not yet implemented; emits a warning if set. |
| `--auto-install` | Reserved and not yet implemented; emits a warning if set. |

Place CLI flags **before** `<collection>:<schematic>`. After the positional, `--dry-run` is rejected with `invalid_input` (`flag --dry-run is a reserved global option and cannot be used as a schematic flag`).

### Examples

```sh
# Run a schematic from the default collection with a string input
builder execute default:my-component --name=button

# Alias form, boolean and negated inputs
builder g default:my-component --standalone --no-tests

# Global flags go BEFORE the positional; schematic flags go after
builder --output=json execute default:my-component --name=button

# Preview: list the planned changes, write nothing
builder execute --dry-run default:my-component --name=button

# Prompt on a terminal for required inputs that no flag gave
builder execute --interactive default:my-component

# Run a schematic registered in another checkout; files land in the working directory
builder execute --manifest=../app-schematics default:my-component --name=button

# Try a factory from a file before creating the schematic
builder execute --dry-run --inline "$(cat factory.ts)" --name=Ada

# Same, with the source on standard input
builder execute --inline - --name=Ada < factory.ts

# Same, against a globally installed SDK instead of one in node_modules
builder execute --manifest=../app-schematics --sdk-root=/Users/me/.bun/install/global/node_modules/@pbuilder/sdk default:my-component --name=button
```

---

## `builder new schematic`

Scaffolds a new schematic with factory and schema files. Alias: `s`. Operates on the workspace anchored by `project-builder.json`. It runs in the CLI only and does not call any engine.

### Synopsis

```sh
builder new schematic <name> --title <title> --job <job> [flags]
builder new s <name> --title <title> --job <job> [flags]
```

`<name>` is mandatory and validated against shell metacharacters, path separators, null bytes, and reserved characters.

From v0.21.0, `new schematic` creates a generator, so it also requires `--title` and at least one `--job`: they are what a schematic is chosen by. Without both it refuses with `new_selection_metadata_invalid` and writes nothing. The values go in the schematic's entry in the Collection definition, trimmed and with whitespace collapsed. An empty value, or two jobs or two keywords equal after lowercasing, trimming and collapsing whitespace, is refused the same way. See [Selection metadata](/reference/project-builder-json/#selection-metadata).

### What it does

Two modes, controlled by `--inline`.

**Path mode (default)** produces 4 outputs:

1. `schematics/<name>/factory.{ts,js}`: factory stub (TypeScript or JavaScript depending on language detection). The stub is a default export: path-mode execute resolves `factory.{ts,js}#default` by convention.
2. `schematics/<name>/schema.json`: canonical v1 shape `{"properties": {}}`. From v0.21.0 it carries no `description`, which lives in the registration entry.
3. `schematics/<name>/schema.generated.ts`: auto-generated TypeScript interface from `schema.json`'s `properties` (regardless of `--language`). Skipped with a warning only when no SDK root is present at all.
4. `project-builder.json`: adds `collections.default.<name>: { "path": "./schematics/<name>", "title": "…", "jobs": ["…"] }`, plus `keywords` and `description` when given.

**Inline mode (`--inline`)** embeds the schematic directly inside `project-builder.json` under `collections.default.schematics.<name>`; no `schematics/<name>/` files are created. Soft warnings fire when a collection accumulates 10 or more inline schematics, or when `project-builder.json` exceeds 20KB after the write. This `--inline` is not the one of `builder execute` and `builder validate`, which run a factory given on the command line and register nothing; see [Run a factory without a schematic](#run-a-factory-without-a-schematic---inline).

Type generation is delegated to `pbuilder-codegen`, which ships inside `@pbuilder/sdk`. `new schematic` takes the SDK root from the first of `--sdk-root`, `BUILDER_SDK_ROOT`, [`sdk.root`](#external-sdk-root-sdkroot) and the workspace's install, and checks it the way `execute` does. It runs the file the root's `package.json` declares as `bin.pbuilder-codegen`, with a Node.js (from `PATH` or `NODE_BINARY`) that satisfies the root's `engines.node`; the CLI holds no codegen path and no Node.js floor of its own.

From CLI v0.53.0, `new schematic` checks the dialect settings in the Manifest and the Collection definitions before it writes anything. It skips the checks that read workspace files and the SDK version floor, because it starts no Run. See [Dialect settings checks](/reference/cli-output-and-errors/#dialect-settings-checks).

Failures are strict. A root that is given but refused, or that does not declare `bin.pbuilder-codegen` (a file under the root) and `engines.node`, fails with `new_sdk_codegen_undeclared`; a Node.js outside the `engines.node` range fails with `new_node_unsupported`. Both fail before any file is written. Only when no SDK root is present at all does the codegen step skip with a warning (`warn_codegen_sdk_missing`) and leave `schema.generated.ts` stale or absent. To regenerate types later, for one schematic or every registered collection, see [Type generation](/guides/type-generation/).

`new schematic` has no `--role` flag yet (`cli_unknown_flag`). To create an evaluator, add `"role": "evaluation"` to its entry in `project-builder.json` and run codegen again; see [Write an evaluator](/guides/evaluations/#create-the-schematic).

### Flags

| Flag | Effect |
|---|---|
| `--title=<title>` | One-line title the schematic is chosen by. Required from v0.21.0. |
| `--job=<job>` | A job the schematic does, as a verb plus an object. Repeat the flag for each job; at least one is required from v0.21.0. |
| `--keyword=<keyword>` | A term that helps find the schematic. Repeat the flag for each keyword. Optional. |
| `--description=<text>` | What the schematic does, for whoever chooses it. Optional. |
| `--force` | Overwrite an existing schematic of the same name. |
| `--dry-run` | Preview planned operations without writing any files. |
| `--inline` | Embed the schematic definition in `project-builder.json` instead of creating standalone files. |
| `--language=<ts\|js>` | Force TypeScript or JavaScript factory. Auto-detect default: TS if `devDependencies.typescript` or `tsconfig.json` exists; falls back to TS with a warning otherwise. |
| `--extends=<@scope/pkg:base>` | Declare a base schematic this one extends. Grammar enforced (`@scope/pkg:collection`); path traversal rejected. |
| `--sdk-root=<dir>` | Name the SDK root codegen uses, ahead of `BUILDER_SDK_ROOT`, `sdk.root` in `project-builder.json` and the workspace's install. See [`--sdk-root` and `BUILDER_SDK_ROOT`](#--sdk-root-and-builder_sdk_root). |
| `--interactive` | Ask for `--extends` when it is not given. Needs a terminal; without it, `new schematic` never prompts. |
| `--manifest=<path>` | Accepted only when it names the working directory itself. `new schematic` always writes to the working directory: if `--manifest` or `BUILDER_MANIFEST` names another directory, it refuses with `manifest_scoped_authoring_refused` before writing; `cd` into that directory instead. |

### Examples

```sh
# Standard schematic — 3 files + project-builder.json entry, TS auto-detected
builder new schematic my-component --title "Add a component" --job "create a React component" --keyword ui

# Schematic with explicit JavaScript factory
builder new s my-helper --title "Add a helper" --job "write a helper function" --language=js

# Inline schematic — no files, embedded in project-builder.json
builder new schematic config-only --title "Add a config" --job "declare a setting" --inline

# Schematic that extends an external base (no network call at create-time)
builder new schematic feature-flags --title "Add a flag" --job "declare a feature flag" --extends=@my-org/core:base

# Preview as JSON without writing anything
builder new schematic preview-test --title "Preview" --job "preview a run" --dry-run --output=json

# Force overwrite an existing schematic
builder new schematic my-component --title "Add a component" --job "create a React component" --force
```

For a guided walkthrough, see [your first schematic](/getting-started/your-first-schematic/).

---

## `builder new collection`

Scaffolds a new schematic collection with a skeleton `collection.json`. Alias: `c`.

### Synopsis

```sh
builder new collection <name> [flags]
builder new c <name> [flags]
```

### What it does

**Default mode** produces 2 outputs:

1. `schematics/<name>/collection.json`: skeleton `{"version": 1, "schematics": {}}`. From CLI v0.58.0 it starts with a `$schema` holding the path, relative to the file, of the `schemas/collection.schema.json` of the SDK root that resolves, such as `../../node_modules/@pbuilder/sdk/schemas/collection.schema.json`. An existing `$schema` keeps its value, and when no SDK root resolves the file has none.
2. `project-builder.json`: adds `collections.<name>: { "path": "./schematics/<name>/collection.json" }`.

**Publishable mode (`--publishable`)** produces the collection skeleton plus `add/` and `remove/` lifecycle stubs (each with `factory.ts`, `schema.json`, and `schema.generated.ts`), turning the collection into a publishable npm package skeleton.

### Flags

| Flag | Effect |
|---|---|
| `--force` | Overwrite an existing collection of the same name. |
| `--dry-run` | Preview planned operations without writing any files. |
| `--publishable` | Generate `add/` and `remove/` lifecycle stubs. |
| `--inline` | Register the collection in `project-builder.json` as an empty collection, `"<name>": {}`, and write no `collection.json` (CLI v0.58.0 or later; earlier versions accepted the flag and ignored it). Conflicts with `--publishable`; combining them is a mode-conflict error. |

### Examples

```sh
# Plain collection — collection.json + project-builder.json entry only
builder new collection ui-kit

# Publishable collection — adds add/remove lifecycle stubs
builder new collection my-pkg --publishable

# Collection alias
builder new c shared-utils --publishable
```

---

## `builder info`

Inspects the current project workspace's registered collections and schematics, across all three registration shapes (path-mode, collection-mode, inline-mode).

### Synopsis

```sh
builder info [<collection>[:<schematic>]] [--manifest=<path>]
```

### What it does

The single optional argument selects one of three forms:

| Form | Result |
|---|---|
| `builder info` | List registered collections |
| `builder info <collection>` | List a collection's schematics |
| `builder info <collection>:<schematic>` | Show a schematic's full input detail |

From v0.21.0, `info` also shows each generator's selection metadata and whether it is selectable, and takes the description from the Collection definition, falling back to `schema.json`. A generator that declares no selection metadata is still registered and executable, but never selectable: `info` names every such generator in one `warn_schematic_unselectable` per request, each with the `builder describe` command that adds it.

From v0.45.0, `info` also reads the libraries the Manifest declares under `externals`, from the Lock and the cache, with no registry call. `<collection>` may be a library: `builder info @company/auth` lists the schematics of its default collection, addressed by the library's name or its alias, and `builder info @company/auth/forms` lists another collection, `<library>/<collection>`. A schematic of a library is shown the same way, for example `builder info @company/auth:login`. A declared library the Lock does not pin, or whose cache copy is missing, fails with `info_collection_not_found` and the suggestion to run `builder sync`. A local collection with an alias shows it, as `web (alias: app)`, and with `--output=json` the result carries an `aliases` map from collection name to alias, left out when no collection has one.

From v0.57.0, `builder info <collection>:<schematic>` also shows what the schematic requires of a dialect, one line for each dialect with its capabilities, so you see what the workspace must provide before a Run. A schematic that declares no `requires` shows none. With `--output=json` the result has a `requires` object, such as `{ "typescript": ["types"] }`, and omits it when the schematic requires nothing. See [Requiring types from a dialect](/guides/dialect-requirements/).

```text
app:check-types [evaluation]
  requires:
    typescript: types
```

### Flags

| Flag | Effect |
|---|---|
| `--manifest=<path>` | Inspect the manifest in this directory (or this `project-builder.json`) instead of the working directory. Also read from `BUILDER_MANIFEST`; the flag wins. Unlike `execute`, it may come before or after the argument. See [External manifest](#external-manifest---manifest). |

Pass the global `--output=json` for machine-readable output.

### Examples

```sh
# List every collection registered in project-builder.json
builder info

# List the schematics inside the default collection
builder info default

# Show a schematic's inputs (name, type, required, default, ...)
builder info default:my-component

# Machine-readable variant
builder info default:my-component --output=json

# Inspect collections registered in another directory
builder info --manifest=../app-schematics default
```

---

## `builder describe`

Available from v0.21.0. Sets the selection metadata of a generator in the working directory's Collection definition: its entry in `project-builder.json` (path or inline mode) or in the collection's `collection.json`.

```sh
builder describe <collection>:<schematic> [--title <title>] [--job <job>]... [--keyword <keyword>]... [--description <text>] [--dry-run] [--manifest <dir>]
```

- Each flag given replaces that whole field, and a field not given stays. `--job "list users" --job "delete users"` leaves exactly those two jobs and keeps the title and keywords. `--job` and `--keyword` repeat, one flag per item.
- An empty value, two jobs or two keywords equal after lowercasing, trimming and collapsing whitespace, or a result without both a title and a job is refused with `describe_selection_metadata_invalid`. `describe` never clears a field, so a generator without selection metadata needs `--title` and `--job` together.
- Only a generator carries selection metadata. An evaluation, setup or teardown schematic, and a schematic of an installed library, are refused with `describe_schematic_refused`.
- A refused `describe` changes nothing on disk. With no flag at all it refuses with `invalid_input`.
- Like `new schematic`, `describe` writes only the working directory's Collection definition. A manifest root named by `--manifest` or `BUILDER_MANIFEST` that is not the working directory is refused with `manifest_scoped_authoring_refused`. A `--manifest` that names the working directory overrides `BUILDER_MANIFEST`, so `builder describe --manifest . app:add-route ...` works in a shell where that variable points elsewhere.
- `--dry-run` reports the file it would update without writing it. With `--output=json` the result carries `name`, `title`, `jobs`, `keywords`, `description`, `file` and `dryRun`.

```sh
builder describe app:add-route --title "Add a route" --job "expose an endpoint" --keyword rest
builder describe app:add-route --job "list users" --job "delete users"
```

## `builder selection shortlist`

Available from v0.23.0. Lists the generators of the working directory's local collections, and from v0.45.0 those of the libraries the Manifest declares under `externals`, that cover at least one Goal Job, reading only what each declares: title, jobs and keywords. It executes nothing and needs no SDK. Pass one `--job` per Goal Job.

```sh
builder selection shortlist --job "expose an endpoint" --job "validate input"
```

- A declared job covers a Goal Job when both are the same phrase, ignoring case and whitespace. A keyword covers it when it appears in the Goal Job as a whole word, or as a whole phrase for a keyword of several words. There is no partial-word or word-overlap matching: the keyword `user` does not match `users`, and the job `list users` does not cover `delete users`. The title and the description are never matched.
- The list is ordered by how many Goal Jobs each schematic covers, most first, then by qualified name. It is never cut, and an empty list is a success.
- A library's collections are read from the Lock and the cache, with no registry call, and are named as `info` names them: the library's name or alias for its default collection, `<library>/<collection>` for the others. A library the Manifest does not declare itself, one that is only a dependency of another library, can be invoked but is never selectable. A declared library that is not installed fails with `info_collection_not_found` and the suggestion to run `builder sync`.
- A generator without selection metadata is never listed. One `warn_schematic_unselectable` names all of them, each with its `builder describe` command. Evaluation, setup and teardown schematics are neither listed nor named.
- With `--output=json` the result is `{"candidates": [{"name", "title", "description", "jobs", "keywords", "covers"}]}`, where `covers` holds the Goal Jobs the candidate covers. Text mode prints one line per candidate and the warning on stderr.
- No `--job`, or an empty one, is refused with `selection_goal_job_invalid`. A workspace without `project-builder.json` is refused with `selection_project_not_initialized`.

## `builder sync`

`builder sync` resolves what `project-builder.json` declares and writes the result to `project-builder-lock.json`. It resolves the external libraries, the dialects the workspace and each library declare, and the SDK every library and dialect requires, picking one version of each by Minimal Version Selection. Each chosen version is fetched from its registry into the builder cache (`BUILDER_CACHE_DIR`, or a `project-builder` folder under the user cache directory), and its runtime dependencies are installed there with npm, never into the workspace. Sync also links the SDK the Lock pins next to each cached library, so the library's schematics run on it. A library that declares or brings its own `@pbuilder/sdk` fails with `sync_library_own_sdk`. See [Setup schematics](/guides/sync-and-the-lock/#setup-schematics) for the lifecycle setup schematics it runs. See [Use and publish library schematics](/guides/library-schematics/) and [Sync and the Lock](/guides/sync-and-the-lock/). Sync also runs the conformance fixture on each local dialect that is new or has changed since the Lock was written; see [Write a local dialect](/guides/local-dialect/).

```sh
builder sync
```

`builder sync --frozen` installs what the Lock pins and never rewrites it. It fails when the workspace no longer matches the Lock, for example when a local dialect's folder changed, and names what changed.

```sh
builder sync --frozen
```

`--manifest <dir>` syncs the Manifest in another directory, given as the directory or as its `project-builder.json`, instead of the working directory's. The Lock is written next to that Manifest. Without the flag, sync reads `BUILDER_MANIFEST` when it is set, and the flag always wins over the variable.

```sh
builder sync --manifest ../app-schematics
```

From CLI v0.53.0, sync also checks the dialect settings against the Lock. For each author-defined dialect it asks the SDK runner, without running a factory, for the settings schema the dialect declares, and records it in the Lock under `dialects.<name>.settings` (published) or `localDialects.<name>.settings` (local). A dialect the runner cannot load fails with `sync_dialect_describe_failed` and no Lock is written. A setting that the pinned version of a dialect no longer declares fails the sync too. See [Dialect settings](/guides/dialect-settings/) and [Dialect settings checks](/reference/cli-output-and-errors/#dialect-settings-checks).

### Setup schematics

From v0.47.0, after it installs the closure, `builder sync` collects every lifecycle setup schematic (role `setup`, in any collection of a library, `default` first) that the Lock does not record as applied. It runs them as the roots of one run, the deepest dependency first, each with only its schema defaults, and commits once. A required setup input with no default fails with the usual missing-input error. The run prints one line per setup before the Lock line, for example `setup @company/auth:setup applied at 1.0.0`, and with `--output=json` the result gains `setups`, a list of `{library, schematic, version}` that is left out when none ran. The Lock records each setup by library and schematic; the version is for information, so an upgrade does not run it again. The record of a library that leaves the closure is dropped from the Lock.

If a setup fails, nothing is committed, the Lock bytes are restored and sync fails with `sync_setup_failed`. `builder sync --frozen` never runs a setup: it fails with `sync_setup_pending` while one is pending. The throwaway sync of `builder execute --fetch` runs none either. Nothing runs a library's teardown schematics.

## `builder add`

Declares an external library in the Manifest, then runs [`builder sync`](#builder-sync). Available from v0.42.0. See [Add and remove libraries](/guides/add-and-remove-libraries/) for the full guide.

```sh
builder add <library>[@<version or range>] [--force] [--manifest <dir>]
```

- **Version.** The version is stored as typed: `lib@0.0.2` stores `0.0.2`, `lib@^0.0.2` stores `^0.0.2`, and `lib` stores the highest stable version, exactly. A prerelease is never chosen on its own. When the library has only prereleases, the add fails and names the newest one, which you can type as a version.
- **Names.** The library name and its alias are checked against the names the Manifest already uses before anything is written. A name already taken fails with `invalid_input`.
- **Already declared.** A library is recognised by its name, whatever alias it is declared under. Adding it again with the same version, or with none, does nothing. With another version it fails with `add_spec_differs`. `--force` overwrites the declaration with the version as typed and keeps its alias.
- **Atomic.** When the sync fails, the Manifest is put back as it was.
- **Setup.** The sync it runs executes the pending lifecycle setup schematics of the libraries. See [Setup schematics](#setup-schematics).

| Flag | Effect |
|---|---|
| `--force` | Overwrite the declaration of a library that is already declared, with the version as typed. |
| `--manifest=<dir>` | Declare in the Manifest in this directory (or this `project-builder.json`) instead of the working directory's. Overrides `BUILDER_MANIFEST`. |

```sh
# Declare the highest stable version
builder add @company/auth

# Declare a range, as typed
builder add @company/auth@^1.0.0

# Replace the declared version
builder add --force @company/auth@^2.0.0
```

## `builder remove`

Takes an external library out of the Manifest, then runs [`builder sync`](#builder-sync), which drops it from the Lock. Available from v0.42.0.

```sh
builder remove <library> [--manifest <dir>]
```

It fails with `remove_not_declared` when the library is not declared. When the sync fails, the Manifest is put back as it was. The sync it runs executes pending setup schematics, but lifecycle teardown schematics are not run by anything. `--manifest=<dir>` removes from the Manifest in another directory, and overrides `BUILDER_MANIFEST`.

```sh
builder remove @company/auth
```

## `builder validate`

`builder validate` tells whether the code in the workspace is aligned with its schematics. It runs the schematic in a Dry Run and writes nothing to the workspace. The schematic's inputs follow the positional as flags, as on `builder execute`. `--manifest` and `--sdk-root` work as they do on `execute` and must precede the positional. From CLI v0.53.0 it runs the same dialect settings checks as `execute` before the Run starts; see [Dialect settings checks](/reference/cli-output-and-errors/#dialect-settings-checks).

```sh
builder validate <collection>:<schematic> [--<input>=<value> ...]
builder validate --inline <factory source | -> [--<input>=<value> ...]
```

For a generator, validate is a drift check. It reports the generator's Plan as `builder execute --dry-run` does. An empty Plan means the code is aligned. A non-empty Plan is the drift, and running the generator with `builder execute` and the same inputs applies it:

```text
✗ [CLI] drift: the generator's Dry Run plans 1 operation(s)
  validate_drift
  the Plan is the fix: run the generator with builder execute and the same inputs to apply it
```

For an evaluator, one whose entry declares `"role": "evaluation"`, validate reports every finding the schematic returned, with its rule, severity, message, path and fix. The check fails when at least one finding has the severity `error`, and passes when every finding is a warning. Evaluators need `@pbuilder/sdk` 0.20.0 or later. The entry can be in a `collection.json` or in `project-builder.json`, as a path entry or an inline registration (CLI v0.19.9 or later); see [Roles](/reference/project-builder-json/#roles). An evaluation registered only inline cannot run: `builder validate` fails with `execute_unsupported_registration`.

```text
error hello-content hello.txt — hello.txt must say hello (fix: default:greet) [evals:check]
✗ [CLI] the evaluation reported 1 finding(s) with the severity error
  validate_findings
```

Without a positional, `builder validate` runs every evaluator of the Manifest and reports their findings together. From v0.44.0 that includes the evaluators of the installed `externals`, and a Manifest with no evaluator to run fails with `validate_no_evaluators` (exit 3) instead of passing. From v0.46.0 it skips `hidden` and `private` evaluators; a `hidden` one still runs when named, and a `private` one named at the CLI is refused with `execute_schematic_not_executable`.

From v0.49.0, a name followed by a colon runs every evaluator of one group: `<collection>:` for a local collection, `<library>:` for every collection of an external, and `<library>/<collection>:` for one collection of an external. It skips `hidden` and `private` evaluators and takes `--include` and `--exclude` as validate does without a positional; any other input flag is refused with `cli_unknown_flag`, so `--output` goes before the name. A group with no evaluator to run fails with `validate_no_evaluators` (exit 3), and a name the Manifest does not hold with `execute_collection_not_found` (exit 2). See [Run one collection or library](/guides/validate/#run-one-collection-or-library).

```sh
builder validate --output=json @company/checks:
```

```sh
builder validate
```

From v0.20.1, an evaluation that fails while running does not hide the others: `result` holds the findings of every evaluation that ran, and `error` is the typed error of the first that could not run, by qualified name, with each failed evaluation and its own error under `error.evaluations`. The message is `the evaluation "<name>" could not run: <message>` for one failure, or `2 evaluations could not run: "default:silent", "default:sourced"` for several. The exit code is that first error's family, never 6. With v0.20.0 and earlier, `result` was empty and the other findings were not reported.

From v0.20.1, a finding whose `fix` names a schematic that does not resolve in the Manifest is reported unchanged and adds the warning `warn_fix_schematic_unresolved`: `a finding's fix names the schematic "default:clean-todo", which does not resolve in the Manifest`.

With `--output=json`, `result` holds the role and the Plan or the findings:

```json
{"result":{"role":"generator","plan":[{"class":"create","path":"hello.txt"}]},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

```json
{"result":{"role":"evaluation","findings":[{"rule":"hello-content","message":"hello.txt must say hello","severity":"error","path":"hello.txt","fix":{"schematic":"default:greet"},"source":"evals:check"}]},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

| Exit code | When |
|---|---|
| 0 | The Plan is empty, or no finding has the severity `error`. |
| 6 | The Plan is not empty, or at least one finding has the severity `error`. |
| 2 | A usage error, such as `--commit=always` (validate accepts only `--commit=never`) or a schematic that is not registered. |
| 5 | The schematic failed while running. |

When the check cannot run, validate exits with the code of the error, never 6.

From v0.48.0, `--fetch` checks the project with the evaluators of a library the Manifest does not declare, downloading it for this run only as `builder execute --fetch` does. It must precede the positional. `<library>[@<version or range>][/<collection>]:<evaluator>` runs one evaluator, and `<library>[@<version or range>][/<collection>]` runs every evaluator of the library, or of that collection, except the hidden and private ones. A `project-builder.json` in the working directory does not refuse it; `--manifest` does (`execute_fetch_manifest_conflict`). A generator is refused with `validate_fetch_evaluator_required` (exit 2). See [Check a project with a library's evaluators](/guides/run-a-library-once/#check-a-project-with-a-librarys-evaluators).

```sh
builder validate --fetch @company/checks@^1.0.0
```

From v0.58.8, `--inline` runs a factory given on the command line as an evaluator, so a check can be tried before the evaluator is created. It takes no name. The source, `-` for standard input, the input flags and the refusals (`execute_inline_source_empty` and `execute_inline_conflict`) are those of [`builder execute --inline`](#run-a-factory-without-a-schematic---inline), and `--include` and `--exclude` reach the factory as lists. The run never commits and runs no evaluator of the project. Its findings, outcome and exit code are those of any evaluator. See [Try a factory with --inline](/guides/try-a-factory-inline/#check-the-project-with-an-evaluator).

```sh
builder validate --inline "$(cat evaluator.ts)"
```

From v0.58.12, validate also says which SDK ran, by version and source, never by path, as `execute` does: a line `SDK <version> (source: <source>)` as text, once for the evaluations that ran on the same SDK and just before the last line, and an `sdk` object `{"version", "source"}` in `result`, next to `findings` or `plan`. It is absent when the check could not run on any SDK. See [Which SDK ran](#which-sdk-ran).

```json
{"result":{"role":"evaluation","findings":[],"sdk":{"version":"0.56.0","source":"workspace"}},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

## `builder mcp`

Available from v0.35.0. `builder mcp` starts an MCP server over stdio, so an AI client such as Claude Code, Cursor or Codex can call Project Builder's commands as tools instead of running them in a shell. `builder mcp install` writes the server's entry into the client's configuration. See [Connect the agent over MCP](/guides/ai-agents/#connect-the-agent-over-mcp) for when to use it. To have an agent follow your architecture rules, see [How do I make AI coding agents follow our architecture rules?](/guides/agents-follow-architecture-rules/).

```sh
builder mcp [--global]
builder mcp install [--agent <name>] [--global] [--manifest <dir>] [--sdk-root <dir>] [--print]
```

### Tools

The server serves one tool per command, named after the command path with `_` between words: `execute`, `validate`, `info`, `describe`, `sync`, `init`, `add`, `remove`, `new_schematic`, `new_collection`, `selection_shortlist` and `selection_dry_run`. Each tool calls the use case its command calls.

- A tool takes the command's flags as arguments, with `_` in place of `-` (`dry_run`, `sdk_root`), and its positional as `name`. `execute`, `validate` and `selection_dry_run` take the schematic's inputs as an `inputs` object: a string or a number becomes `--<key>=<value>`, `true` becomes `--<key>`, `false` becomes `--no-<key>`, an array repeats the flag and `null` is left out. An unknown argument fails with `cli_unknown_flag`.
- A tool returns the envelope the command prints under `--output=json`, both as text and as `structuredContent`. It is an error (`isError`) exactly when the command would exit non-zero, and the error carries the same code.
- No tool prompts. `--interactive`, `--non-interactive`, `--strict`, `--force`, `--auto-install` and `--mcp=prompt` have no argument. A call that misses required inputs fails as `execute` does without a terminal, and the error names the inputs.
- Every tool takes `workspace`, an absolute path. Without it, the workspace is the directory the server started in. A server started with `--global` requires it: a call without it fails with `execute_project_not_initialized`.
- The skills are not served as tools. `builder init` writes them as files.

### `builder mcp install`

`builder mcp install` writes an entry named `project-builder` into each supported client found under your home directory. `--agent <name>` picks one client, whether it is found or not. Up to v0.35, the flag was `--client`: it still works, warns with `warn_mcp_client_deprecated`, and fails with `invalid_input` when given with `--agent`.

| Client (`--agent`) | Project file | User file (`--global`) | Found when this exists under the home directory |
|---|---|---|---|
| Claude Code (`claude-code`) | `.mcp.json` | `~/.claude.json` | `.claude.json` or `.claude/` |
| Cursor (`cursor`) | `.cursor/mcp.json` | `~/.cursor/mcp.json` | `.cursor/` |
| Gemini CLI (`gemini`) | `.gemini/settings.json` | `~/.gemini/settings.json` | `.gemini/settings.json` |
| Antigravity (`antigravity`) | `.agents/mcp_config.json` | `~/.gemini/config/mcp_config.json` | `.gemini/antigravity/` |
| Codex (`codex`) | `.codex/config.toml` | `~/.codex/config.toml` | `.codex/` |
| OpenCode (`opencode`) | `opencode.json` | `~/.config/opencode/opencode.json` | `.config/opencode/` |

- By default it writes the project files, run from the project root. The entry runs `builder mcp` from the `PATH`. For Gemini CLI, Antigravity, Codex and OpenCode the entry also sets `cwd` to the project's absolute path.
- `--global` writes the user files instead. The entry runs the binary by its absolute path as `builder mcp --global`, because a client started from a desktop launcher often has no shell `PATH`. `--manifest` and `--sdk-root` are stored in the entry's environment as `BUILDER_MANIFEST` and `BUILDER_SDK_ROOT`.
- A file shared with other settings keeps every other key, its comments and its byte order mark. In a Codex `config.toml` only the `[mcp_servers.project-builder]` table and its subtables are replaced, and CRLF line endings are kept.
- Running install again is safe. It reports each file as `created`, `updated` or `unchanged`.
- Codex loads a project's `.codex/config.toml` only for a project you trust, so writing that file warns with `warn_mcp_codex_untrusted`. Claude Code asks before it starts a server from a project's `.mcp.json`.
- `--print` writes nothing. It shows the command that starts the server and an `mcpServers` block to paste into any other client. It takes no `--agent`: the combination fails with `invalid_input`.

Restart the client after install so it starts the server.

```sh
# Project files of every client found
builder mcp install

# Cursor only
builder mcp install --agent cursor

# Every project, with schematics registered in another directory
builder mcp install --global --manifest ~/schematics

# Show the block to paste, write nothing
builder mcp install --print
```

With `--output=json`, the result is `{"scope": "project" | "global", "entries": [{"client", "file", "action"}]}`, or `{"command", "mcpServers"}` with `--print`:

```json
{
  "result": {
    "scope": "project",
    "entries": [
      { "client": "claude-code", "file": "/work/app/.mcp.json", "action": "created" },
      { "client": "cursor", "file": "/work/app/.cursor/mcp.json", "action": "created" }
    ]
  },
  "warnings": []
}
```

### Errors

| Code | Exit | When |
|---|---|---|
| `mcp_install_no_client` | 2 | No supported client was found under the home directory. Pass `--agent`, or use `--print` and paste the block. |
| `mcp_install_config_invalid` | 3 | A client's configuration file cannot be parsed. The file is left as it was. |
| `mcp_install_write_failed` | 3 | A client's configuration file cannot be read or written. |
| `invalid_input` | 2 | `--agent` names a client that is not in the table above, `--agent` and `--client` are given together, or `--print` is given with `--agent`. |

### Limits

- A committed project file of Gemini CLI, Antigravity, Codex or OpenCode holds the absolute `cwd` of the machine that ran install. A relative `cwd` would not help: Codex, for example, resolves it against the directory Codex started in.
- The server inherits the environment the client starts it with. When `BUILDER_MANIFEST` or `BUILDER_SDK_ROOT` is set in that environment, every tool call uses it, as the CLI does in that shell. A tool that takes `manifest` overrides `BUILDER_MANIFEST` on each call: `describe` and `new_schematic` accept only the workspace itself, and `execute`, `validate`, `selection_dry_run`, `info` and `sync` read the directory it names.
- Before v0.35.2, the `new_schematic` tool fails with `new_codegen_failed` when the server started outside the workspace, which is the usual case with `--global`. Upgrade, or run `builder new schematic` in a terminal from the workspace.
