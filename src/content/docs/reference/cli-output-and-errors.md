---
title: CLI Output & Errors
description: How the builder CLI formats its output, which environment variables and flags control it, and the complete error-code and exit-code contract.
sidebar:
  order: 2
---

The `builder` CLI is AI-first: every command has a machine-readable JSON mode, and every error carries a structured code with actionable suggestions. This page documents the user-facing output contract (formats, theming, verbosity) and the full error and exit-code reference.

## Output formats

The CLI has two output formats, selected by the global `--output` flag:

| Format | Selected by | Behaviour |
|---|---|---|
| `pretty` | `--output=pretty`, or default when stdout is a terminal | Human-readable, themed output: headings, paths, success/warning/error lines rendered with the active color theme. |
| `json` | `--output=json`, or default when stdout is **not** a terminal (pipes, CI) | One JSON envelope per command on stdout, for CI, pipes and AI agents. Human "chrome" (such as engine event rendering) is routed to stderr so stdout carries only the envelope. |

When `--output` is unset, the format is auto-detected from the terminal: an interactive TTY gets `pretty`, a piped or redirected stdout gets `json`. This makes `builder ... | jq` and CI invocations machine-readable without any extra flags.

Every command prints one envelope with the same shape, `{"result": …, "error": …, "warnings": […]}`. For example, `builder --output=json execute --dry-run default:hello --name=payments` prints:

```json
{"result":{"processed_inputs":{"name":"payments"},"plan":[{"class":"create","path":"services.txt"},{"class":"create","path":"src/services/payments.ts"}]},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

`result` holds the command's result and `error` the coded error; only one of the two is present. `warnings` is always an array of `{code, message}` objects. `builder new` and `builder init` wrap their results in `result` like every other command. Errors raised before a command runs, such as an unknown command (`cli_unknown_command`) or a wrong number of arguments (`cli_invalid_args`), use the envelope too when `--output=json` comes before the command.

For `builder execute`, `result` lists every operation of the run as `{class, path, src}`: a `plan` array for a dry run, a `changes` array for a committed run, `[]` when nothing changes. `class` is one of `create`, `copy`, `copyIn`, `modify`, `rename` and `delete`; `src` is present only for `rename`, `copy` and `copyIn`. Stderr does not repeat the operations: it keeps only the summary line, such as `✓ done — 2 create`.

In text mode, the same operations go to stdout grouped by class, in the order `create`, `copy`, `copyIn`, `modify`, `rename`, `delete`. Each group opens with its class and count, each line shows the class, the path and, after `←`, the source, and every operation is listed. The summary counts each class, or reads `✓ done — no changes`. A dry run prints the same report under a `dry run: nothing is written to the workspace` line. A dry run of a schematic that uses every class prints:

```txt
dry run: nothing is written to the workspace
create (2)
  create  page.txt
  create  src/index.ts
copy (1)
  copy    b/copy.txt  ← a/orig.txt
copyIn (1)
  copyIn  logo.svg  ← files/logo.svg
modify (1)
  modify  edit.txt
rename (1)
  rename  new.txt  ← old.txt
delete (1)
  delete  gone.txt
✓ done — 2 create, 1 copy, 1 copyIn, 1 modify, 1 rename, 1 delete
```

### Which SDK ran

`builder execute` and `builder validate` say which `@pbuilder/sdk` ran, by version and source, never by path. `execute` has done so since CLI v0.58.9 and `validate` since v0.58.12. As text, one line comes just before the summary, and for `validate` once for the evaluations that ran on the same SDK:

```text
SDK 0.56.0 (source: workspace)
✓ done — 1 create
```

With `--output=json`, `result.sdk` holds the same facts, next to `plan`, `changes` or `findings`:

```json
{"result":{"processed_inputs":{},"sdk":{"version":"0.56.0","source":"workspace"},"changes":[]},"warnings":[]}
```

`result.sdk` is absent from a `validate` whose check could not run on any SDK. `source` is one of these:

| `source` | The SDK came from |
|---|---|
| `flag` | `--sdk-root` |
| `environment` | `BUILDER_SDK_ROOT` |
| `manifest` | `sdk.root` in `project-builder.json` |
| `workspace` | `node_modules/@pbuilder/sdk`, including a link that an earlier run left |
| `global` | An SDK installed globally with npm or bun, see [Global SDK](/reference/cli-commands/#global-sdk) |
| `lock` | The Lock, for a schematic of an installed library, which runs on the SDK the Lock pins |

For `global`, the line and the object also name the package manager that was asked and why it was chosen. As text: `SDK 0.56.0 (source: global, package manager: bun chosen from package.json)`. In JSON, `packageManager` is the name and `chosenFrom` is `package.json`, `lockfile` or `default`:

```json
{"sdk":{"version":"0.56.0","source":"global","packageManager":"bun","chosenFrom":"package.json"}}
```

The report never holds the filesystem path of the SDK, in the text, in the JSON or in the logs. When a run repoints the `node_modules/@pbuilder/sdk` link to another SDK, it warns with `warn_sdk_link_repointed`; see [SDK diagnostics](#sdk-diagnostics).

`builder init` honours `--output=json`, and also accepts a local `--json` flag that does the same. Either combines with `--dry-run` for a full structured plan of every operation without writing anything.

### Flag placement with `builder execute`

`builder execute` treats every token after the `<collection>:<schematic>` positional argument as a raw schematic flag. Place `--output`, `--theme`, and `--verbose` **before** the positional:

```sh
# Correct — --output is a CLI flag
builder --output=json execute default:my-component --name=button

# Here --output=./dist is passed through to the schematic, NOT to the CLI
builder execute default:my-component --output=./dist
```

## Verbosity

`--verbose` (global, text mode only) prints full, sanitised diagnostic output for subprocess and engine failures, and enables debug-level log lines. Several error remedies suggest re-running with `--verbose` to see the full subprocess output (for example after a package-manager install failure or a codegen failure). JSON output is unaffected by `--verbose`.

## Theming

Pretty output is rendered through an 8-token semantic color palette with light and dark variants. Appearance resolves via a three-level precedence chain:

```
--theme flag  >  BUILDER_THEME env  >  auto-detect
```

| Precedence | Source | Values |
|---|---|---|
| Highest | `--theme` flag | `light`, `dark`, `auto` (default) |
| Middle | `BUILDER_THEME` environment variable | `light`, `dark` |
| Lowest | Auto-detection | Queries the terminal's background color |

```sh
# Force light via environment variable
BUILDER_THEME=light builder info

# Flag wins over env (appearance = light)
BUILDER_THEME=dark builder --theme=light info
```

Auto-detection is lazy: an explicit `--theme` or `BUILDER_THEME` skips it entirely. In unusual PTY automation setups the background-color query can stall startup for up to 5 seconds before falling back; set `BUILDER_THEME` to bypass detection. When stdout is piped or the terminal reports no color support, output falls back to plain text.

## Error contract

Every error the CLI emits includes:

- a stable, machine-readable **`code`** (e.g. `init_config_exists`),
- a human-readable **message**, and
- a non-empty **suggestions** list, where `Fix:` entries are direct remedies and `Note:` entries are context.

Some codes also carry a **`reason`** that distinguishes variants of the same code, and a short, path-free **`detail`** (for example which field failed). Both appear in JSON output; the tables below list the reason where it changes the remedy.

In text mode, errors render as a fixed block on **stderr**, independent of where stdout is redirected. In JSON mode, every command writes the error in the `error` field of its envelope on stdout instead (and the text block is suppressed), so machine consumers always find the error in the stream they are parsing.

No command prompts unless you pass `--interactive`. `builder execute --interactive` needs a terminal: without one it fails with `execute_interactive_needs_terminal`. In scripts and CI, pass every input explicitly with `builder execute <collection>:<schematic> --<name>=<value>`.

## Exit codes

Every terminating error resolves to exactly one exit family:

| Code | Family | Meaning |
|---|---|---|
| 0 | success | No error. |
| 1 | internal | Fail-closed: unclassifiable cause, `*_not_implemented` codes, and every code not otherwise assigned. |
| 2 | usage | CLI input/flag/argument/workspace-state validation. |
| 3 | config | The project's own declared configuration is missing, corrupt, or escaping the workspace. |
| 4 | sdk | SDK layer failure (`@pbuilder/sdk` missing or version mismatch). |
| 5 | engine | Engine layer failure. |
| 6 | check failed | `builder validate` only: an evaluation reported a finding with the severity `error` (`validate_findings`), or a generator's Plan is not empty (`validate_drift`). See [`builder validate`](/reference/cli-commands/#builder-validate). |
| 130 | cancelled | SIGINT (Ctrl-C), following the shell convention 128+2. |

The family is derived from the outermost CLI error in the chain, never from a wrapped subprocess's own exit code.

## Error code reference

Complete registry of error codes, grouped by area. Where one code covers several distinct situations, each variant message gets its own row.

### General

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `cancelled` | 130 | run cancelled | Note: re-run the command to try again |
| `cli_invalid_args` | 1 | wrong number of arguments | Fix: run `--help` to see the command's arguments |
| `cli_unknown_command` | 2 | unknown command | Fix: `builder --help` |
| `cli_unknown_flag` | 2 | unrecognised command-line flag | Fix: run `--help` to see the accepted flags |
| `invalid_input` | 2 | input value invalid | Note: check the input value against its expected format |
| `not_implemented` | 1 | command not yet implemented | Note: this command is not implemented yet |
| `collection_definition_invalid` | 3 | collection definition not found | Fix: check that `collection.json` exists at the registered path |
| `collection_definition_invalid` | 3 | collection definition unparseable | Note: edit `collection.json` to fix the JSON syntax error |
| `collection_definition_invalid` (`schematic_role_unknown`) | 3 | collection definition declares an unknown role | Fix: set the role to `generator`, `setup`, `teardown` or `evaluation`, or remove it for a generator. The detail names the schematic and the role. See [Roles](/reference/project-builder-json/#roles) |
| `collection_definition_invalid` (`selection_metadata_incomplete`) | 3 | collection definition declares a generator without both a title and Jobs | Fix: give the generator a title and at least one Job, or remove its title, jobs and keywords. See [Selection metadata](/reference/project-builder-json/#selection-metadata) |
| `collection_definition_invalid` (`selection_metadata_invalid`) | 3 | collection definition declares invalid selection metadata | Fix: give the generator a one-line title, a list of non-empty distinct Jobs and a list of non-empty distinct keywords |

### `builder init`

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `init_agent_file_ambiguous` | 2 | both AGENTS.md and CLAUDE.md already contain the pbuilder skill marker — ambiguous which file to update | Fix: run with `--force` to refresh the marker block in both files; or remove the marker from one file manually and re-run |
| `init_agent_unsupported` | 2 | --agent accepts only claude-code, the one agent init writes a skill for | Fix: install the skill for any other agent with: `npx skills add Project-Builder-Schematics/project-builder-skills` |
| `init_config_exists` | 2 | project-builder.json already exists | Fix: run with `--force` to safely upgrade — existing collections, dependencies, and settings are preserved; or remove `project-builder.json` manually and re-run |
| `init_dir_not_empty` | 2 | target directory is not empty | Fix: run with `--force` to initialise anyway |
| `init_install_failed` | 3 | package manager install failed | Fix: use `--no-install` to skip the install step and run it manually later; or re-run with `--verbose` to see the full subprocess output |
| `init_marker_corrupt` | 3 | the pbuilder skill marker block in the agent file is malformed | Fix: close the block with `<!-- pbuilder:skill:end -->`, remove duplicate or orphaned marker lines, then re-run |
| `init_not_implemented` | 1 | init mode not yet implemented | Note: this init mode is not implemented yet |
| `init_package_manager_not_found` | 3 | package manager not found | Fix: run with `--package-manager` to select one explicitly |
| `init_prompt_needs_terminal` | 2 | --mcp=prompt needs a terminal to ask about MCP setup | Fix: pass `--mcp=yes` or `--mcp=no` |
| `init_skill_exists` | 2 | skill artefact set already exists (`.claude/skills/pbuilder/`) | Fix: run with `--force` to overwrite the full skill artefact set |
| `invalid_input` | 2 | --agent cannot be combined with --no-skill | Fix: remove `--agent` or `--no-skill`; the two contradict each other |
| `invalid_input` | 2 | package.json is not valid JSON | Fix: fix the syntax errors in `package.json` and re-run |
| `invalid_input` | 2 | package.json `<field>` field is not a valid string map | Note: fix the `devDependencies` or `scripts` field (for example a `null` value) and re-run. See [`package.json` edits](/reference/cli-commands/#packagejson-edits) |

A failed `init` leaves the outputs written before the failure on disk. Once fixed, re-run with `--force`.

### `builder mcp install`

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `mcp_install_no_client` | 2 | no supported AI client was found | Fix: name the client with `--agent`; or run `builder mcp install --print` and paste the block into the client's configuration |
| `mcp_install_config_invalid` | 3 | a client's configuration file cannot be parsed | Fix: fix the file the error names and run install again; or run `builder mcp install --print` and add the entry by hand. The file is left as it was |
| `mcp_install_write_failed` | 3 | a client's configuration file cannot be read or written | Fix: check the permissions of the file the error names |

### `builder new`

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `new_codegen_failed` | 4 | @pbuilder/sdk installation could not be resolved for code generation | Fix: reinstall the SDK: `bun add -d @pbuilder/sdk`; or re-run with `--verbose` to see the full subprocess output |
| `new_codegen_failed` | 4 | pbuilder-codegen failed | Fix: re-run with `--verbose` to see the codegen output. If it reports `refusing symbolic-link output`, reinstalling does not help — see [Symbolic-link outputs](/guides/type-generation/#symbolic-link-outputs) |
| `new_collection_exists` | 2 | collection already exists | Fix: run with `--force` to overwrite |
| `new_collection_refused` (`manifest_unparseable`) | 2 | the collection's definition could not be parsed | Note: fix `collection.json`, then run `builder new schematic` again. The detail names the schematic and the value; see [Collection definition checks](#collection-definition-checks) |
| `new_invalid_extends` | 2 | `--extends` value does not match the required grammar | Note: `--extends` must be in the form `@scope/pkg:collection` |
| `new_invalid_language` | 2 | `--language` value is not supported | Note: `--language` accepts `ts` or `js` |
| `new_invalid_name` | 2 | schematic name is invalid | Note: names may not contain path separators, shell metacharacters, or null bytes |
| `new_mode_conflict` | 2 | incompatible flags combined | Note: `--inline`, `--force`, and `--publishable` cannot be combined in this way |
| `new_node_not_found` | 3 | no Node.js binary found | Fix: install the Node.js the SDK's `engines.node` asks for and ensure it is on PATH, or set `NODE_BINARY` |
| `new_node_unsupported` (`node_version_below_floor`, `node_version_above_ceiling`) | 3 | installed Node.js does not satisfy the SDK's engines.node | Fix: install a Node.js that satisfies the SDK's `engines.node` and put it on PATH, or set `NODE_BINARY` to it. `detail` names the version found and the range required, for example `found v22.3.0, need >=25.9.0` |
| `new_not_implemented` | 1 | new mode not yet implemented | Note: this new mode is not implemented yet |
| `new_project_not_initialized` | 3 | project-builder.json not found | Fix: run `builder init` to create `project-builder.json` |
| `new_project_not_initialized` | 3 | project-builder.json exists but could not be parsed | Note: edit `project-builder.json` to fix the JSON syntax error |
| `new_project_not_initialized` (`manifest_unreadable`) | 3 | project-builder.json exists but could not be read | Fix: check that `project-builder.json` is a regular file you have permission to read |
| `new_schematic_exists` | 2 | schematic already exists | Fix: run with `--force` to overwrite |
| `new_selection_metadata_invalid` (`selection_metadata_incomplete`) | 2 | a generator needs both a title and Jobs | Fix: pass `--title` and at least one `--job` (CLI v0.21.0 or later) |
| `new_selection_metadata_invalid` (`selection_metadata_invalid`) | 2 | invalid selection metadata | Fix: give a one-line `--title`, non-empty distinct `--job` values and non-empty distinct `--keyword` values |
| `new_sdk_codegen_undeclared` (`sdk_codegen_declaration_invalid`) | 4 | the SDK root does not declare what codegen needs | Fix: install an `@pbuilder/sdk` whose `package.json` declares `bin.pbuilder-codegen` and `engines.node`. A root that is given but refused fails the same way. See [`builder new schematic`](/reference/cli-commands/#builder-new-schematic) |

### `builder execute`

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `execute_ambiguous_registration` | 2 | registration is ambiguous | Note: resolve the collection or schematic to a single registration mode |
| `execute_collection_not_found` | 2 | collection not found in project-builder.json | Note: check `project-builder.json` for the registered collection name. `<library>/default` is not a collection: address the default collection by the library's name |
| `execute_collection_not_found` | 2 | `library "<name>" is declared in project-builder.json but not installed` | Fix: run `builder sync` to pin and install the declared libraries. The Lock does not pin the library, or its copy in the builder cache is missing. See [Use and publish library schematics](/guides/library-schematics/#errors-you-may-see) |
| `execute_dialect_cache_changed` | 3 | a dialect's cache copy changed since it was unpacked | Fix: run `builder sync` or `builder sync --frozen` to fetch the dialect's copy again. See [Publish and use a dialect package](/guides/published-dialect/#the-cache-check) |
| `execute_dry_run_sdk_link_stale` (`sdk_link_on_factory_path`) | 4 | a Dry Run cannot use the chosen SDK: the workspace's node_modules/@pbuilder/sdk link is on the schematic's resolution path and points at another SDK | Fix: run without `--dry-run`, which repoints `node_modules/@pbuilder/sdk` to the chosen SDK; or delete `node_modules/@pbuilder/sdk` and run the Dry Run again. See [Dry run](/reference/cli-commands/#dry-run) |
| `execute_fetch_library_required` | 2 | --fetch needs a library address, not a bare schematic name | Fix: address the library: `builder execute --fetch <library>[@<version>]:<schematic>` |
| `execute_fetch_manifest_conflict` | 2 | --fetch cannot run with a Manifest: it runs a library the Manifest does not declare | Fix: run from a directory with no `project-builder.json` and without `--manifest`, or declare the library under `externals`, run `builder sync` and address it by its name |
| `execute_fetch_required` | 2 | the address names a library version, so the run would download the library; --fetch allows it | Fix: add `--fetch` to download the library, or run a library that `builder sync` installed by its name. See [Run a library once](/guides/run-a-library-once/) |
| `execute_inline_conflict` | 2 | `--inline runs the factory it is given and takes no schematic name and no --fetch` | Fix: drop the `<collection>:<schematic>` name and `--fetch`, or drop `--inline` to run that schematic. Also returned by `builder validate --inline`. See [Try a factory with --inline](/guides/try-a-factory-inline/) |
| `execute_inline_source_empty` | 2 | `--inline needs the text of a factory.ts, and the source is empty` | Fix: pass the factory source after `--inline`, or `--inline -` with the source on standard input. Also returned by `builder validate --inline` |
| `execute_interactive_needs_terminal` (`terminal_absent`) | 2 | --interactive needs a terminal to prompt for inputs | Fix: pass the inputs as flags: `builder execute <collection>:<schematic> --<name>=<value>`, or run in a terminal |
| `execute_invalid_factory_pointer` | 2 | schematic's factory pointer does not parse | Note: edit `collection.json`'s factory to `<module>#<export>` |
| `execute_invalid_factory_pointer` | 2 | schematic has both factory.ts and factory.js — ambiguous | Note: remove `factory.ts` or `factory.js` so only one remains |
| `execute_invalid_factory_pointer` | 2 | schematic is missing a factory.ts or factory.js file | Note: create `factory.ts` or `factory.js` in the schematic root |
| `execute_invalid_factory_pointer` | 2 | schematic's factory pointer is empty or missing in collection.json | Note: set `collection.json`'s factory to `<module>#<export>` |
| `execute_invalid_input_value` | 2 | input value is invalid | Note: check the input's type, enum values, and whether it is scalar-typed |
| `execute_manifest_path_escape` | 3 | manifest-derived path resolves outside the workspace root | Note: check the manifest for a path that escapes the project workspace. If `sdk.root` was removed — or `--sdk-root` / `BUILDER_SDK_ROOT` is no longer set — `node_modules/@pbuilder/sdk` may be a leftover link — confirm it is a symlink, never a directory, then delete it |
| `execute_manifest_path_escape` (`path_escapes_manifest_root`) | 3 | manifest-derived path resolves outside the named manifest root | Note: check the manifest for a path that escapes the named manifest root |
| `execute_manifest_path_escape` (`sdk_node_modules_escapes_workspace`) | 3 | node_modules is a symlink that resolves outside the workspace root | Note: check whether `node_modules` is a symlink pointing outside the project workspace; the leftover `sdk.root` link note above also applies |
| `execute_missing_required_inputs` | 2 | missing required input(s) | Fix: `builder execute <collection>:<schematic> --<name>=<value>` |
| `execute_project_not_initialized` | 3 | project-builder.json not found | Fix: run `builder init` to create `project-builder.json`; or re-run with `--manifest` (or `BUILDER_MANIFEST`) naming a directory that already has one |
| `execute_project_not_initialized` | 3 | project-builder.json exists but could not be parsed | Note: edit `project-builder.json` to fix the JSON syntax error |
| `execute_project_not_initialized` (`manifest_unreadable`) | 3 | project-builder.json exists but could not be read | Fix: check that `project-builder.json` is a regular file you have permission to read |
| `execute_prompt_failed` (`terminal_unreadable`) | 1 | the answer to an --interactive prompt could not be read | Fix: pass the inputs as flags: `builder execute <collection>:<schematic> --<name>=<value>` |
| `execute_read_ceiling_exceeded` | 5 | the schematic read a file over the read ceiling and did not catch the refusal | Fix: catch the read refusal in the schematic and skip the file, or read a smaller file. CLI v0.26.0 with `@pbuilder/sdk` 0.26.0 or later; also returned by `builder validate`. See [A read over the read cap](#a-read-over-the-read-cap) |
| `execute_schema_invalid` | 3 | schema.json is present but could not be parsed | Note: edit `schema.json` to fix the JSON syntax error |
| `execute_schematic_not_executable` (`schematic_role_evaluation`) | 2 | an evaluator cannot be executed | Note: an evaluator reads the workspace and reports findings; it never changes it. Run it with `builder validate` |
| `execute_schematic_not_executable` (`schematic_role_lifecycle`) | 2 | a lifecycle schematic cannot be executed directly | Note: a setup or teardown schematic runs only at its lifecycle moment |
| `execute_schematic_not_found` | 2 | schematic not found in collection | Note: check the collection definition for the registered schematic name |
| `execute_sdk_global_unavailable` | 4 | varies by reason | See [Global SDK](#global-sdk) |
| `execute_sdk_link_failed` | 4 | varies by reason | See [SDK diagnostics](#sdk-diagnostics) |
| `execute_sdk_link_path_conflict` | 4 | varies by reason | See [SDK diagnostics](#sdk-diagnostics) |
| `execute_sdk_not_installed` | 4 | varies by reason | See [SDK diagnostics](#sdk-diagnostics) |
| `execute_sdk_root_invalid` | 4 | varies by reason | See [SDK diagnostics](#sdk-diagnostics) |
| `execute_sdk_version_mismatch` | 4 | varies by reason | See [SDK diagnostics](#sdk-diagnostics) |
| `execute_unsupported_registration` | 2 | schematic is registered in a mode execute does not support | Note: register the schematic as path-mode or collection-mode |
| `execution_failed` | 5 | schematic execution failed | Note: check the schematic's own output above for the underlying cause |
| `sync_lock_drift` | 3 | the Manifest and the Lock disagree: `builder execute` found a Lock resolved from other Manifest inputs | Fix: run `builder sync` to resolve the Manifest and rewrite `project-builder-lock.json`. See [Drift on `builder execute`](/guides/sync-and-the-lock/#drift-on-builder-execute) |

| Warning | Meaning |
|---|---|
| `warn_schematic_shadowed` | A name given without a collection is registered in more than one collection of `settings.schematicCollections`. It resolves to the first, and the message names the collections: `schematic "<name>" is registered in multiple collections (<used>, <shadowed>); resolved via "<used>"` |
| `warn_sdk_link_repointed` | CLI v0.58.9 or later. The run moved the `node_modules/@pbuilder/sdk` link from one SDK to another. The message names the entry and the two sources, never a path: `node_modules/@pbuilder/sdk moved from the SDK of the source workspace to the SDK of the source environment`. Creating the link, keeping it, or a root named with `--sdk-root` does not warn |
| `warn_sdk_root_library_pinned` | A schematic of an installed library runs on the SDK its Lock pins, not on the SDK root that `--sdk-root` or `BUILDER_SDK_ROOT` named. A root found by default is replaced without a warning |

### SDK diagnostics

`builder execute` checks the workspace's SDK before running anything (see [SDK requirement](/reference/cli-commands/#sdk-requirement) and [SDK source](/reference/cli-commands/#sdk-source)). Each reason calls for a different repair, and only `sdk_absent` means the SDK is actually missing.

#### Local installation

| Code | Reason | Exit | Message | Repair |
|---|---|---|---|---|
| `execute_sdk_not_installed` | `sdk_absent` | 4 | @pbuilder/sdk is not installed in this workspace | Provide a compatible SDK at `node_modules/@pbuilder/sdk` (see below) |
| `execute_sdk_not_installed` | `sdk_dist_incomplete` | 4 | local @pbuilder/sdk distribution is incomplete | The package is there but `dist/runner-manifest.json` or a file it lists is missing; reinstall it |
| `execute_sdk_not_installed` | `sdk_installation_unreadable` | 4 | local @pbuilder/sdk installation could not be read; check permissions and broken links | Check permissions and dangling symlinks on `node_modules/@pbuilder/sdk` |
| `execute_sdk_version_mismatch` | `sdk_requirement_invalid` | 4 | @pbuilder/sdk requirement is invalid; correct the selected declaration or configuration | Fix the value named in `detail`. Write a plain version or range, such as `^0.2.4` or `>=0.2.4 <0.3.0`, without a protocol prefix like `workspace:` or `npm:` |
| `execute_sdk_version_mismatch` | `sdk_requirement_unreadable` | 4 | @pbuilder/sdk requirement could not be read; check package.json permissions and size | Check that the workspace `package.json` is readable and not oversized |
| `execute_sdk_version_mismatch` | `sdk_version_unparseable` | 4 | installed @pbuilder/sdk version is invalid; check the local package.json | Inspect the `version` in `node_modules/@pbuilder/sdk/package.json` |
| `execute_sdk_version_mismatch` | `sdk_version_below_floor` | 4 | installed @pbuilder/sdk version is below the selected requirement; choose a compatible version | Install a version that meets the selected requirement, or correct the requirement |
| `execute_sdk_version_mismatch` | `sdk_version_above_ceiling` | 4 | installed @pbuilder/sdk version is above the selected requirement's upper bound; choose a compatible version | Install a version inside the selected range, or widen the requirement |

The CLI does not detect your package manager for these errors: its suggestions list one local installation command per manager, and you choose one. They change `package.json` and may change the lockfile:

| Package manager | Command |
|---|---|
| npm | `npm install --save-dev @pbuilder/sdk` |
| pnpm | `pnpm add -D @pbuilder/sdk` |
| Yarn | `yarn add --dev @pbuilder/sdk` |
| Bun | `bun add -D @pbuilder/sdk` |

Pin a version when you need reproducible installs. The suggestions also offer the alternative of pointing [`sdk.root`](/reference/cli-commands/#external-sdk-root-sdkroot) at an existing `@pbuilder/sdk` directory. To provide an SDK without declaring it, see [Evaluate without adopting the SDK](/guides/evaluate-without-sdk/).

#### External root

These codes appear when an external root is named by `--sdk-root`, `BUILDER_SDK_ROOT` or `sdk.root` in `project-builder.json`. From CLI v0.58.11, every refusal of a root names the source that gave it: `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` or `node_modules/@pbuilder/sdk`, as in `the directory named by node_modules/@pbuilder/sdk is not @pbuilder/sdk`. The identity check, `sdk_root_package_mismatch`, applies to the workspace's own SDK as well. `execute_sdk_version_mismatch` applies to an external root exactly as to a local install. No message, detail or JSON field ever contains the configured path: locations are reported relative to the root, such as `the configured root itself` or `2 levels above sdk.root`.

| Code | Reason | Exit | Message | Repair |
|---|---|---|---|---|
| `execute_sdk_root_invalid` | `sdk_root_value_invalid` | 4 | the value is not a non-empty string path. An empty `--sdk-root` says `--sdk-root is empty; it must name a directory` | Set `"sdk": {"root": "<directory>"}` with an absolute path or one relative to `project-builder.json`, or give `--sdk-root` a directory. An empty `BUILDER_SDK_ROOT` counts as unset and is not refused |
| `execute_sdk_root_invalid` | `sdk_root_unsupported_scheme` | 4 | sdk root is not a supported location — a URL or drive letter is not accepted | Point `--sdk-root` (or `BUILDER_SDK_ROOT`) at a local directory. Only these two can hit it |
| `execute_sdk_root_invalid` | `sdk_root_unresolvable` | 4 | sdk.root does not resolve to a readable directory | Point `sdk.root` at an existing, readable `@pbuilder/sdk` package directory |
| `execute_sdk_root_invalid` | `sdk_root_package_mismatch` | 4 | the directory named by sdk.root is not @pbuilder/sdk | Point it at the package directory whose `package.json` name is `@pbuilder/sdk`, not its parent |
| `execute_sdk_root_invalid` | `sdk_root_dist_incomplete` | 4 | the @pbuilder/sdk distribution at sdk.root is incomplete | Reinstall or rebuild the SDK so `dist/runner-manifest.json` and every file it lists are present under the root. SDK 0.15.x needs CLI v0.12.1 or later; v0.12.0 refuses every 0.15.x root with this reason |
| `execute_sdk_root_invalid` | `sdk_root_dependencies_unresolvable` | 4 | the @pbuilder/sdk at sdk.root cannot load its own dependencies | `detail` names the dependency (for example `ts-morph`). Point `sdk.root` at a complete installation, such as the one `bun add -g @pbuilder/sdk` creates, not a package-manager cache |
| `execute_sdk_root_invalid` | `sdk_root_writable_by_others` | 4 | sdk.root itself is writable by its group or by any user | `chmod go-w` the root so only its owner can write to it |
| `execute_sdk_root_invalid` | `sdk_ancestor_world_writable` | 4 | a directory above sdk.root is writable by any user and is not sticky | `detail` gives the depth. `chmod o-w` that directory, or move the SDK under a directory only you can write to |
| `execute_sdk_root_invalid` | `sdk_root_untrusted_owner` | 4 | sdk.root, or a directory above it, is owned by another user | Move the SDK under a path owned by you or by root |
| `execute_sdk_link_path_conflict` | `sdk_root_local_install_present` | 4 | a real @pbuilder/sdk is already installed at node_modules/@pbuilder/sdk and differs from the configured SDK root | Delete `node_modules/@pbuilder/sdk` to use the configured root, or stop configuring one (`--sdk-root`, `BUILDER_SDK_ROOT` or `sdk.root`) to use the installed SDK |
| `execute_sdk_link_path_conflict` | `sdk_link_path_occupied` | 4 | node_modules/@pbuilder/sdk is a regular file, so the SDK link cannot be created | Delete that file, then re-run |
| `execute_sdk_link_path_conflict` | `sdk_link_path_dangling` | 4 | node_modules/@pbuilder/sdk is a link to a target that no longer exists | Delete the broken link (confirm it is a symlink, never a directory), then re-run |
| `execute_sdk_link_path_conflict` | `sdk_link_path_invalid_package` | 4 | node_modules/@pbuilder/sdk is a directory that is not a usable @pbuilder/sdk package | Remove or reinstall `node_modules/@pbuilder/sdk`, then re-run |
| `execute_sdk_link_path_conflict` | `sdk_scope_dir_occupied` | 4 | node_modules/@pbuilder is a file or a link, so the SDK link cannot be placed inside it | Replace `node_modules/@pbuilder` with a real directory, then re-run |
| `execute_sdk_link_path_conflict` | `sdk_node_modules_not_a_directory` | 4 | node_modules is a regular file, so the SDK link cannot be created | Delete or rename that file so `node_modules` can be a directory |
| `execute_sdk_link_path_conflict` | `sdk_node_modules_unresolvable` | 4 | node_modules is a symlink that does not resolve to a directory | Delete or repair the `node_modules` symlink, then re-run |
| `execute_sdk_link_failed` | `sdk_link_write_failed` | 4 | the SDK link node_modules/@pbuilder/sdk could not be written | Check write permission on `node_modules` and `node_modules/@pbuilder`, then re-run |

| Warning | Meaning |
|---|---|
| `warn_sdk_root_group_writable` | A directory above the root is group-writable, so anyone in that group could replace the SDK. The run continues; the message names the depth and the remedy: `chmod g-w` that directory, or move the SDK under a directory only you can write to. Global installs under a shared prefix, such as Homebrew's, commonly trigger it. |
| `warn_sdk_root_ambient` | The root came from `BUILDER_SDK_ROOT`, not from `--sdk-root`. The message names the variable, never the path. The report line `SDK <version> (source: ...)` says which SDK ran. |

#### Global SDK

CLI v0.58.10 or later. When no other source is present, the SDK installed globally with the workspace's package manager is used; see [Global SDK](/reference/cli-commands/#global-sdk). Only npm and bun are supported.

| Code | Reason | Exit | Message | Repair |
|---|---|---|---|---|
| `execute_sdk_global_unavailable` | `sdk_global_manager_ambiguous` | 4 | the workspace holds the lockfiles of several package managers and package.json declares no packageManager, so no package manager can be asked for a global @pbuilder/sdk | Declare `packageManager` in `package.json`, or set `BUILDER_SDK_ROOT` |
| `execute_sdk_global_unavailable` | `sdk_global_manager_unsupported` | 4 | global discovery is not supported for the package manager "yarn" | Set `BUILDER_SDK_ROOT` to an installed `@pbuilder/sdk` directory. yarn, pnpm and any `packageManager` value the CLI does not recognise end here |
| `execute_sdk_global_unavailable` | `sdk_global_query_failed` | 4 | the package manager failed when it was asked; the message asks you to set `BUILDER_SDK_ROOT` | Set `BUILDER_SDK_ROOT` |
| `execute_sdk_not_installed` | | 4 | the package manager reports no SDK; the message says which package manager was asked | Install the SDK globally with that package manager, or use another source |

A global SDK that is found but not valid fails with the `execute_sdk_root_invalid` reasons above. For example, a directory above the global SDK of npm that other users can write to fails with `a directory above the global @pbuilder/sdk of npm is writable by its group, or by any user without the sticky bit`.

### `pbuilder-codegen` is not found, or a different version runs

This is not a `builder` error: it comes from your package runner (`npx`, `bunx`) when you regenerate types by hand. Two situations look alike:

| Situation | What happens |
|---|---|
| `@pbuilder/sdk` is not installed at all | The runner cannot find the binary. Install the SDK |
| The SDK comes from an external root (`sdk.root`, `--sdk-root` or `BUILDER_SDK_ROOT`) | `node_modules/@pbuilder/sdk` is a link that no package manager installed, so there is no `node_modules/.bin/pbuilder-codegen` shim. The runner reports the binary as missing even though the SDK works. If an SDK is installed globally, `npx` can instead silently run **that global copy**, possibly a different version. Recent pnpm versions install before `pnpm exec`, which writes a lockfile into the project |

With an external root, run the script directly; see [Type generation with `sdk.root`](/guides/type-generation/#when-the-sdk-comes-from-sdkroot). `builder new schematic` does not need the shim: it regenerates types from `sdk.root` by itself.

### Manifest root

Errors and warnings from [`--manifest` / `BUILDER_MANIFEST`](/guides/external-collections/). Locations in `detail` are relative to the manifest root, such as `2 levels above the manifest root`.

| Code | Reason | Exit | Message | Remedy |
|---|---|---|---|---|
| `manifest_root_unsupported_scheme` | `manifest_root_unsupported_scheme` | 2 | manifest root is not a supported location — a URL or drive letter is not accepted | Point `--manifest` (or `BUILDER_MANIFEST`) at a local directory or `project-builder.json` file |
| `manifest_root_unresolvable` | `manifest_root_unresolvable` | 3 | manifest root does not resolve to a usable directory or project-builder.json file | Point it at an existing, readable directory or `project-builder.json` file |
| `manifest_root_untrusted` | `manifest_root_untrusted_owner` | 3 | the manifest root is owned by another user | Move the manifest root under a path owned by you or by root |
| `manifest_root_untrusted` | `manifest_root_writable_by_others` | 3 | the manifest root itself is writable by its group or by any user | `chmod go-w` the manifest root so only its owner can write to it |
| `manifest_root_untrusted` | `manifest_root_ancestor_world_writable` | 3 | a directory above the manifest root is writable by its group, or by any user without the sticky bit | `chmod o-w` (or `g-w`) that directory, or move the manifest root under a directory only you can write to. A root under `/tmp` hits this |
| `manifest_root_untrusted` | `manifest_root_is_filesystem_root` | 3 | the filesystem root cannot be named as a manifest root | Point it at the specific directory holding `project-builder.json` |
| `manifest_root_untrusted` | `manifest_root_is_home_directory` | 3 | your home directory cannot be named as a manifest root | Point it at a directory inside your home directory, not the home directory itself |
| `manifest_root_unsupported_command` | `manifest_root_command_unsupported` | 2 | this command does not support --manifest | `--manifest` is supported on `execute`, `validate`, `selection dry-run`, `info`, `describe`, `sync` and `new schematic` only |
| `manifest_scoped_authoring_refused` | `manifest_scoped_authoring_refused` | 2 | new schematic refuses to author under a named external manifest root | `cd` into that directory and run the command (`builder new schematic` or `builder describe`) there instead |
| `collection_absolute_path` | `collection_path_absolute` | 3 | a manifest-registered path must be relative to the manifest's own root | Make the registered `path` relative to the manifest root |

| Warning | Meaning |
|---|---|
| `warn_manifest_root_ambient` | The manifest root came from `BUILDER_MANIFEST`, not from a flag. The message names the resolved directory. |
| `warn_manifest_sdk_root_ignored` | The external manifest declares an `sdk.root`; it is ignored. The message names the SDK that ran instead, such as `the global @pbuilder/sdk` or `the working directory's installed @pbuilder/sdk`. `--sdk-root` or `BUILDER_SDK_ROOT` still supply the SDK when set. |

A run that fails with `engine_native_developer_fault` and a note about a *split module graph* while using `--manifest` means the manifest root, or a directory above it, has its own `@pbuilder/sdk`. See [External collections](/guides/external-collections/#set-up-a-shared-collections-directory).

### `builder info`

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `info_ambiguous_registration` | 2 | registration is ambiguous | Note: resolve the collection to a single registration mode |
| `info_collection_not_found` | 2 | collection not found in project-builder.json | Note: check `project-builder.json` for the registered collection name. For a declared library that is not installed, the fix is to run `builder sync` |
| `info_invalid_factory_pointer` | 3 | schematic's factory pointer is empty or missing | Note: edit `collection.json`'s factory to `<module>#<export>` |
| `info_invalid_factory_pointer` (`path_escapes_manifest_root`) | 3 | schematic's registered path, factory module, or schema.json resolves outside the named manifest root | Note: keep every registered path inside the manifest root |
| `info_collection_definition_invalid` | 3 | collection definition not found | Fix: check that `collection.json` exists at the registered path |
| `info_collection_definition_invalid` | 3 | collection definition could not be parsed | Note: edit `collection.json` to fix the JSON syntax error |
| `info_collection_definition_invalid` (`schematic_role_unknown`) | 3 | collection definition declares an unknown role | Fix: set the role to `generator`, `setup`, `teardown` or `evaluation`, or remove it for a generator. The detail names the schematic and the role. See [Roles](/reference/project-builder-json/#roles) |
| `info_collection_definition_invalid` (`selection_metadata_incomplete`) | 3 | collection definition declares a generator without both a title and Jobs | Fix: give the generator a title and at least one Job, or remove its title, jobs and keywords. See [Selection metadata](/reference/project-builder-json/#selection-metadata) |
| `info_collection_definition_invalid` (`selection_metadata_invalid`) | 3 | collection definition declares invalid selection metadata | Fix: give the generator a one-line title, a list of non-empty distinct Jobs and a list of non-empty distinct keywords |
| `info_project_not_initialized` | 3 | project-builder.json not found | Fix: run `builder init` to create `project-builder.json`; or re-run with `--manifest` (or `BUILDER_MANIFEST`) naming a directory that already has one |
| `info_project_not_initialized` | 3 | project-builder.json exists but could not be parsed | Note: edit `project-builder.json` to fix the JSON syntax error |
| `info_project_not_initialized` (`manifest_unreadable`) | 3 | project-builder.json exists but could not be read | Fix: check that `project-builder.json` is a regular file you have permission to read |
| `info_schema_invalid` | 3 | schema.json is missing or could not be parsed | Note: ensure `schema.json` exists at the schematic root and is valid JSON |
| `info_schematic_not_found` | 2 | schematic not found in collection | Note: check the collection definition for the registered schematic name |

| Warning | When |
|---|---|
| `warn_schematic_unselectable` | CLI v0.21.0 or later. A generator declares no selection metadata, so it is registered and executable but never selectable. One warning per request names every such generator with its command: `generators without selection metadata are never selectable: <names>. Declare selection metadata with: builder describe <collection:schematic> --title "<title>" --job "<job>"`. `builder selection shortlist` raises it too. |

### `builder describe`

CLI v0.21.0 or later. A refused `describe` changes nothing on disk.

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `describe_collection_not_found` | 2 | collection not found in project-builder.json | Note: check `project-builder.json` for the registered collection name |
| `describe_project_not_initialized` | 3 | project-builder.json not found | Fix: run `builder init` to create `project-builder.json` |
| `describe_schematic_not_found` | 2 | schematic not found in collection | Note: check the collection definition for the registered schematic name |
| `describe_schematic_refused` (`schematic_role_evaluation`, `schematic_role_lifecycle`) | 2 | only a generator carries selection metadata, and this is an evaluator (or a lifecycle schematic) | Note: an evaluation, setup or teardown schematic is never selected for a job |
| `describe_schematic_refused` (`schematic_of_library`) | 2 | the selection metadata of an installed library's schematic is the library author's to change | Note: ask the author of the library to add it |
| `describe_selection_metadata_invalid` (`selection_metadata_incomplete`) | 2 | a generator needs both a title and Jobs | Fix: pass `--title` and at least one `--job`, unless the schematic already declares them |
| `describe_selection_metadata_invalid` (`selection_metadata_invalid`) | 2 | invalid selection metadata | Fix: give a one-line `--title`, non-empty distinct `--job` values and non-empty distinct `--keyword` values; describe never clears a field |

### `builder selection shortlist`

CLI v0.23.0 or later.

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `selection_goal_job_invalid` | 2 | a Goal Job is missing or empty | Fix: pass at least one non-empty `--job`, one per Goal Job |
| `selection_project_not_initialized` | 3 | project-builder.json not found | Fix: run `builder init` to create `project-builder.json` |
| `selection_collection_definition_invalid` | 3 | collection definition not found | Fix: check that `collection.json` exists at the registered path |
| `selection_collection_definition_invalid` | 3 | collection definition could not be parsed | Note: edit `collection.json` to fix the JSON syntax error |
| `selection_collection_definition_invalid` (`schematic_role_unknown`) | 3 | collection definition declares an unknown role | Fix: set the role to `generator`, `setup`, `teardown` or `evaluation`, or remove it for a generator |
| `selection_collection_definition_invalid` (`selection_metadata_incomplete`) | 3 | collection definition declares a generator without both a title and Jobs | Fix: give the generator a title and at least one Job, or remove its title, jobs and keywords |
| `selection_collection_definition_invalid` (`selection_metadata_invalid`) | 3 | collection definition declares invalid selection metadata | Fix: give the generator a one-line title, a list of non-empty distinct Jobs and a list of non-empty distinct keywords |

### `builder sync`

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `sync_project_not_initialized` | 3 | project-builder.json not found, cannot be parsed or cannot be read | Fix: run `builder init`, or fix the file the message names |
| `sync_resolution_conflict` | 3 | no version satisfies every requirement in the closure | Note: align the ranges the failure names, in project-builder.json or by choosing other library versions |
| `sync_registry_unavailable` | 3 | a package could not be read from its registry | Note: check the network, the registry and its credentials in the `npm_config_*` variables and the `.npmrc` files, then re-run `builder sync` |
| `sync_install_failed` | 3 | installing a package's dependencies in the cache failed | Note: re-run with `--verbose` to see the package manager's output |
| `sync_integrity_mismatch` | 3 | the registry serves bytes that differ from the Lock's pin | Note: check the registry the package comes from; run `builder sync` only if the new bytes are expected |
| `sync_library_own_sdk` | 3 | a library brings its own copy of the SDK: `the library "<name>" at version <v> fails the sync as bringing its own copy of the SDK` | Note: ask the library's author to name `@pbuilder/sdk` only as a peer dependency |
| `sync_lock_drift` | 3 | the Manifest and the Lock disagree | Fix: run `builder sync` to resolve the Manifest and rewrite `project-builder-lock.json` |
| `sync_setup_pending` | 3 | the Lock is incomplete: `builder sync --frozen` found a setup the Lock does not record as applied | Fix: run `builder sync` to run the pending setups and record them in `project-builder-lock.json` |
| `sync_setup_failed` | 3 | a library setup failed | Note: nothing was written and the Lock records no setup of this sync; fix the setup or the library, then re-run `builder sync` |
| `sync_lock_write_failed` | 3 | project-builder-lock.json could not be written | Fix: check that you can write `project-builder-lock.json` next to `project-builder.json` |
| `sync_package_invalid` | 3 | a package in the closure carries metadata sync cannot use | Note: ask the package's author to fix its `package.json` or `project-builder.json` |
| `sync_sdk_not_required` | 3 | nothing in the workspace or its closure requires the SDK, so the Lock has no SDK to pin | Fix: declare `@pbuilder/sdk` in the workspace's `package.json`, or set `sdk.version` in `project-builder.json` |
| `sync_workspace_sdk_invalid` | 3 | the workspace's SDK requirement cannot be used | Fix: make the requirement in `package.json`, or `sdk.version`, a version or a range of `>=`, `>`, `<=`, `<`, `=`, `^` or `~` comparators |

The dialect codes, such as `sync_dialect_fails_fixture` and `sync_local_dialect_changed`, are in [Sync and the Lock](/guides/sync-and-the-lock/#errors-you-may-see). Library errors are in [Use and publish library schematics](/guides/library-schematics/#errors-you-may-see).

### `builder add` and `builder remove`

Both commands return the `sync_*` codes of [`builder sync`](#builder-sync), after they put the Manifest back as it was. Their own codes:

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `add_spec_differs` | 3 | the library is already declared at another version spec | Fix: edit the declaration in `project-builder.json` and run `builder sync`, or run `builder add` again with `--force` |
| `remove_not_declared` | 2 | the library is not declared in the Manifest | Note: check the package name against the `externals` in `project-builder.json` |
| `invalid_input` | 2 | the argument is not `<library>` or `<library>@<version>`, the version is not a version or a range, or the name is already used by another collection or alias | Note: type a valid library and version, or rename the other name |

See [Add and remove libraries](/guides/add-and-remove-libraries/#errors-you-may-see).

### `builder validate`

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `execute_inline_conflict`, `execute_inline_source_empty` | 2 | `builder validate --inline` gives the same two errors as `builder execute --inline` | Note: see the [`builder execute`](#builder-execute) table. `validate` has no codes of its own for `--inline` |
| `validate_findings` | 6 | the evaluation reported N finding(s) with the severity error | Note: a finding with a fix names the schematic that would fix it |
| `validate_drift` | 6 | drift: the generator's Dry Run plans N operation(s) | Note: the Plan is the fix: run the generator with `builder execute` and the same inputs to apply it |
| `validate_no_evaluators` (CLI v0.44.0) | 3 | there is no evaluator to run: neither the local collections nor the externals of the Manifest hold one. With a group (CLI v0.49.1 or later): `there is no evaluator to run: "<group>" holds none` | Fix: add an evaluator with `builder new schematic --role=evaluation`, or install a library that ships one with `builder add` |
| `validate_fetch_evaluator_required` (CLI v0.48.0) | 2 | builder validate --fetch runs only evaluators: the schematic is a generator | Fix: name an evaluator of the library, or name only the library to run every evaluator it ships |
| the first failed evaluation's code (CLI v0.20.1) | that code's family | `the evaluation "<name>" could not run: <message>`, or `N evaluations could not run: "<name>", ...` | Note: with no positional, `result` still holds the findings of the evaluations that ran, and `error.evaluations` lists each failed evaluation with its own error |

| Warning | When |
|---|---|
| `warn_fix_schematic_unresolved` | CLI v0.20.1 or later. A finding's `fix` names a schematic that does not resolve in the Manifest: `a finding's fix names the schematic "<name>", which does not resolve in the Manifest`. The finding is reported unchanged. |

### Dialect settings checks

CLI v0.53.0 or later. These checks read `settings.dialects` and `settings.overrides` before any Run starts. `builder execute` and `builder validate` run them in their preflight, `builder new schematic` runs them without the checks that read workspace files and the SDK version floor, and `builder sync` runs them against the Lock it is about to write. A refusal stops the command before anything is written. See [Dialect settings](/guides/dialect-settings/) and [`settings.dialects`](/reference/project-builder-json/#settingsdialects).

Each refusal is `invalid_input`, exit code 2, raised at the operation `config.dialect_settings`. Its message starts with the level that holds the setting and a colon: `the workspace Manifest: `, `the override at position <n>: ` (counted from 1), `the Collection definition of "<collection>": ` or `the schematic "<name>" of the collection "<collection>": `. The remedy is always `Fix: fix the dialect settings in project-builder.json or in the Collection definition; docs/dialect-settings.md lists every setting and where it is written`. Placeholders are in angle brackets.

| What the CLI refuses | Message after the level | Fix |
|---|---|---|
| a key under `settings.dialects` that names no dialect | `settings.dialects names the dialect "<dialect>", which is neither one of the SDK nor one declared in dialects; the known dialects are <list>` | fix the spelling, or declare the dialect in `dialects` |
| a setting the dialect does not declare | `the dialect "<dialect>" declares no setting "<setting>"; it declares <list>` | use a listed setting, or remove it |
| a value outside the allowed values | `the setting "<setting>" of the dialect "<dialect>" is <value>, which is not one of the allowed values: <values>` | pick an allowed value |
| a value of the wrong type | `the setting "<setting>" of the dialect "<dialect>" must be a <type>, not <value>` | write a value of that type |
| a reading setting under `react`, `angular` or `nestjs` | `the setting "<setting>" is refused under the composed dialect "<dialect>": reading settings belong to its base dialect "<base>", so write it under "<base>"` | write it under the base dialect |
| a setting under an author-defined dialect that declares no schema | `the dialect "<dialect>" takes no settings, since it declares no settings schema` | remove the setting, or add a schema to the dialect |
| `tsconfig` in a Collection definition or a schematic entry | `the setting "<setting>" of the dialect "<dialect>" names a file of the workspace, so it belongs to the workspace Manifest; set it in settings.dialects or settings.overrides of project-builder.json` | move it to `project-builder.json` |
| `settings.overrides` in a Collection definition or a schematic entry | `overrides belong to the workspace Manifest: remove settings.overrides here and write it in project-builder.json` | move it to `project-builder.json` |
| `autoInstall`, `conflictPolicy`, `depValidation`, `schematicCollections` or `schematicsRoot` in a Collection definition or a schematic entry | `the setting "<key>" is taken only by the workspace Manifest, the level that takes it; remove it here and write it in project-builder.json` | move the key to `project-builder.json` |
| `settings.dialects` that is not an object of objects | `settings.dialects must be an object that holds, for each dialect, an object of its settings` | fix the shape |
| `settings.overrides` that is not a list | `settings.overrides must be a list of entries, each with files and dialects` | fix the shape |
| an override that is not an object | `the override at position <n> must be an object with files and dialects` | fix the entry |
| an override with no `files` | `the override at position <n> has no files; list at least one pattern` | list a pattern |
| an override pattern that is empty, absolute or leaves the workspace | `the override at position <n> has the pattern "<pattern>", which <reason>` | write a relative pattern inside the workspace |
| a settings file path that is absolute or leaves the workspace | `the setting "<setting>" of the dialect "<dialect>": the path "<path>" is absolute or leaves the workspace; write it relative to the workspace root` | write a workspace-relative path |
| a settings file that does not exist or cannot be read | `the setting "<setting>" of the dialect "<dialect>": the file "<path>" cannot be read: <cause>` | write the path of a file that exists |
| a settings file that does not parse | `the setting "<setting>" of the dialect "<dialect>": the file "<path>" does not parse as JSON: <cause>` | fix the JSON |
| a settings file whose relative `extends` is missing | `the setting "<setting>" of the dialect "<dialect>": the extends "<extends>" of the file "<file>": the file "<file>" extends "<extends>", which cannot be read: <cause>` | restore the file or fix the `extends` |
| a setting while the SDK is older than 0.31.0 (workspace check) | `the setting "<setting>" of the dialect "<dialect>" needs @pbuilder/sdk 0.31.0 or later, the first whose runner takes dialect settings, and the workspace resolves <version>; raise the SDK requirement or remove the setting` | raise the SDK requirement or remove the setting |
| a setting that reaches a Run on an SDK older than 0.31.0 (for example one in a library's Collection definition) | `a dialect setting needs @pbuilder/sdk 0.31.0 or later, the first whose runner takes dialect settings, and the Run resolves <version>; raise the SDK requirement or remove the setting` | raise the SDK requirement or remove the setting |
| a setting under an author-defined dialect while the SDK is older than 0.32.0 | `the dialect "<dialect>" takes no settings on @pbuilder/sdk <version>: its settings schema is read from SDK 0.32.0 or later, the first whose runner reports settings schemas; raise the SDK requirement or remove the settings of "<dialect>"` | raise the SDK requirement or remove the settings |

The refusal for an author-defined dialect on an SDK older than 0.32.0 and the refusal for a setting that the pinned version of a dialect no longer declares are also `invalid_input` at `config.dialect_settings`, with no level in front of the message. The second reads: `the version <version> of the dialect "<dialect>" that the workspace pins no longer declares the setting "<setting>"; remove the setting or pin a version that declares it`. It is raised by `builder sync` and by the preflight of `builder execute`; remove the setting or pin a version that declares it.

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `sync_dialect_describe_failed` | 3 | `the settings the dialect "<dialect>" declares could not be read: <runner line>`. The runner line is the runner's own, as it reported it. When the runner answers with something that is not a settings schema, the line is `the runner reported settings that are not a settings schema` | Note: `builder sync` asked the SDK runner to load an author-defined dialect and read its settings schema, and it could not. No Lock is written. Fix the dialect so that it loads, then re-run `builder sync` |

| Warning | Meaning |
|---|---|
| `warn_library_workspace_setting` | An installed library holds `settings.dialects` or `settings.overrides` in its own Manifest, because it was published without the production build or edited afterwards: `the library "<name>" holds <key> in its own Manifest, which is ignored: the settings of the workspace that runs it apply`. `<key>` is such as `settings.dialects.typescript.tsconfig` or `settings.overrides`. One warning for each library and key. The command continues with the settings of your workspace. Ask the library's author to publish with the production build, which strips both keys. |

### Requirement checks

CLI v0.57.0 or later. These checks read the `requires` of each schematic entry. `builder new schematic`, `builder sync` and the preflight of `builder execute` and `builder validate` check the entries at registration. The preflight also checks that the workspace can meet the requirement of each root schematic, and refuses a Run that carries a requirement to an SDK older than 0.36.0. A refusal stops the command before any Run starts and before anything is written. See [Requiring types from a dialect](/guides/dialect-requirements/) and [Requirements](/reference/project-builder-json/#requirements).

Each refusal is `invalid_input`, exit code 2, raised at the operation `config.requires`. The remedy is always ``Fix: fix `requires` in the Collection definition entry; docs/requires.md says what it may hold``, and the message names the specific fix. Placeholders are in angle brackets.

| What the CLI refuses | Message | Fix |
|---|---|---|
| a key of `requires` that names no dialect | `the schematic "<name>" of the collection "<collection>": requires names the dialect "<dialect>", which is neither one of the SDK nor one declared in dialects; the known dialects are <list>` | fix the spelling, or declare the dialect in `dialects` |
| a capability the dialect does not offer | `the schematic "<name>" of the collection "<collection>": requires the capability "<capability>" of the dialect "<dialect>", which the dialect does not offer; it offers <list>`. The list is `types` for `typescript` and `none` for every other dialect | use a capability the message lists, or remove the entry |
| a `requires` that is not an object of lists of strings | `the schematic "<name>" of the collection "<collection>": requires is <value>; write an object whose keys are dialect names and whose values are lists of capabilities, such as { "typescript": ["types"] }` | write the object the message shows |
| the `tsconfig` is missing, or a relative `extends` of it | `the schematic "<collection>:<schematic>" requires the capability "types" of the dialect "typescript", and the workspace cannot meet it: the file "<path>" cannot be read: <cause>; add the file, or point settings.dialects.typescript.tsconfig at the tsconfig the project uses`. For an `extends`: `the file "<file>" extends "<extends>", which cannot be read: <cause>` in place of the first reason | add the file, or point `settings.dialects.typescript.tsconfig` at the one the project uses |
| the `tsconfig` does not parse | the same start, then `the file "<path>" does not parse as JSON: <cause>; add the file, or point settings.dialects.typescript.tsconfig at the tsconfig the project uses` | fix the JSON |
| a dependency of the `package.json` at the workspace root has no folder under `node_modules` | the same start, then `the dependency "<name>" is not installed (there is no folder for it under node_modules); install the dependencies with the package manager, such as npm install` | install the dependencies |
| the `package.json` at the workspace root does not parse | the same start, then `package.json does not parse as JSON: <cause>; fix the package.json` | fix the file |
| a Run that carries a requirement on an SDK older than 0.36.0 | ``a schematic that declares `requires` needs @pbuilder/sdk 0.36.0 or later, the first whose runner takes requirements, and the Run resolves <version>; raise the SDK requirement or remove `requires` `` | raise the SDK requirement, or remove `requires` |

The workspace check comes before the SDK check, so a workspace that cannot meet the requirement is refused for that reason on any SDK. In `builder validate` a refusal of the workspace check ends the validation in `error`. Only root schematics are checked.

A factory that calls `.types()` without the declaration is refused by the SDK, not by the CLI, with `RequirementNotDeclaredError` from `@pbuilder/sdk/commons`: `the schematic "<schematic>" did not declare the requirement "types" of the dialect "typescript" — add { "typescript": ["types"] } to the "requires" of its entry in the Collection definition`. A factory that catches it goes on, and one that does not fails.

| Warning | Meaning |
|---|---|
| `warn_modules_without_types` | CLI v0.57.0 or later. A Run built the type-aware program and some modules resolved to `any` because they ship no types: `these modules ship no types, so their types resolve to any and the schematic may have checked less than expected: <module>, <module>`. One warning for the whole Run, each module once. It never fails the Run and never changes the outcome of `builder validate`. A Run that resolved every module, or that never built the program, raises none. |

### Collection definition checks

CLI v0.58.0 or later. The SDK publishes one closed schema for the Collection definition, and the CLI checks the same list of keys at registration. See [The schema of the Collection definition](/guides/collection-definition-schema/).

| Warning | Meaning |
|---|---|
| `warn_collection_definition_unknown_key` | A Collection definition, in the Manifest or in a `collection.json`, holds a key that no rule gives it. The key is kept and registration goes on. One warning for each key. The message names the key and its place: `the key "<key>" of the collection <collection> is not part of the Collection definition; it is kept, and an editor that reads the schema flags it`, or `the key "<key>" of the schematic <collection>:<schematic> is not part of the Collection definition; it is kept, and an editor that reads the schema flags it`. `builder new schematic`, `builder info` and `builder execute` report it. Fix: rename the key to the one you meant, or delete it. |

`builder new schematic` refuses a collection whose entries declare a value the CLI cannot accept, as `builder execute` already did. The error is `new_collection_refused` with reason `manifest_unparseable`, exit code 2, the message `the collection's definition could not be parsed` and the remedy `fix collection.json, then run builder new schematic again`. The detail names the schematic. One bad entry refuses the whole collection, and the first one in name order is reported.

| What an entry holds | Detail |
|---|---|
| a `role` outside the four | `schematic "<name>" declares the role "<value>"; a role is generator, setup, teardown or evaluation` |
| a generator without both a `title` and `jobs` | `schematic "<name>": a generator needs both a title and Jobs` |
| a `jobs` that is not a list of strings | `schematic "<name>": jobs must be a list of strings` |
| a keyword declared twice | `schematic "<name>": the keyword "<keyword>" is declared twice` |
| a field of the wrong type, such as a `hidden` that is not a boolean | no detail |

### Engine

| Code | Exit | Message | Remedy |
|---|---|---|---|
| `engine_not_found` | 5 | schematics engine binary not found | Fix: install the Angular Schematics CLI: `npm install -g @angular-devkit/schematics-cli` |
| `engine_native_commit_mode_unsupported` | 5 | the native engine adapter does not support this commit mode | Note: supported commit modes: `always`, `never` |
| `engine_native_developer_fault` | 5 | native engine execution failed due to a developer-facing fault in the schematic or its inputs | Note: check the schematic's file writes and inputs for the underlying cause |
| `engine_native_invalid_factory_url` | 5 | factory URL is empty or malformed | Note: this indicates an internal wiring defect in factory-pointer resolution |
| `engine_native_invalid_plan` | 5 | execute request has no pre-flight plan | Note: this indicates an internal wiring defect — pre-flight must run before the native engine adapter |
| `engine_native_invalid_sdk_anchor` | 5 | execute plan has no resolved SDK location | Note: this indicates an internal wiring defect — pre-flight must run before the native engine adapter |
| `engine_native_provisioning_failed` | 5 | the native engine's runtime could not be provisioned | Note: check network access, disk space, and binary verification for the native engine's runtime |
| `engine_native_system_fault` | 5 | native engine system fault | Note: this indicates an engine-side system failure — re-run and report if it persists |
| `engine_native_workspace_inconsistent` | 5 | the workspace may be partially written and is in an inconsistent state | Note: inspect the workspace manually before re-running this operation |
| `engine_spurious_cancellation` | 5 | engine reported a cancellation with no genuine signal behind it | Note: this indicates an engine-side defect — re-run and report if it persists |
| `engine_stream_ended_without_terminal` | 5 | engine event stream ended without a terminal event | Note: this indicates an engine-side defect — re-run and report if it persists |

#### Factory failures

When a factory throws or returns an invalid Result, the error is `engine_native_developer_fault` (reason `schematic_developer_fault`, exit 5). Its `runner_note` reads `factory at <folder> failed: <message>`, with `<folder>` relative to the workspace root, and its `log_path` names the runner log. A factory whose package lies outside the workspace is named `factory <collection:schematic>` when the runner received its name, else just `factory`; from CLI v0.22.0, a generator root gets its name when the installed SDK is 0.20.0 or later, and runners from SDK 0.23.0 use it. With `@pbuilder/sdk` 0.23.0, these are the messages that concern evaluations and invoked schematics:

| `<message>` | Cause | Remedy |
|---|---|---|
| `invalid Result: Result is undefined` | An evaluation returned nothing | Fix: return `{ items }`, `{ items: [] }` when there are no findings |
| `invalid Result: Result.items[0].source is set by the SDK, and a finding may not set it` | A finding set `source` | Fix: remove `source` |
| `invalid Result: Result.items[0].path is undefined` | A finding has `path: undefined` | Fix: omit the `path` key |
| `invalid Result: the factory declares no Result in schema.json but returned a value` | A generator returned a value without declaring `result` in `schema.json` | Fix: declare the Result, or return nothing |
| `the collection "<c>" has no schematic "<s>"; check the name, or invoke a schematic the collection declares` | `invoke` of a schematic the collection does not hold, an inline entry included | Fix: correct the name, or register the schematic as a path entry or in a `collection.json` |
| `the collection "<c>" is not declared in the Manifest of this schematic's library; declare it, or invoke a collection the library declares` | `invoke` of a collection the Manifest does not define | Fix: declare the collection, or correct the name |
| `the child schematic "<c:s>" failed (<reason>): <detail>` | The invoked child failed | Note: when `<detail>` is `the child schematic failed`, the child's own message is in the runner log |
| `the invoke would exceed the limit of 32 nested schematics on this run's stack; nothing ran` | The invoke would nest a 33rd schematic | Fix: stop the recursion |
| `this engine cannot invoke a child schematic; upgrade the Project Builder CLI` | The CLI is older than v0.20.0 | Fix: upgrade the CLI |
| `invalid params` | `invoke` got a name that is not `collection:schematic`, or inputs that are not an object | Fix: pass a qualified name and an object |
| `invoke failed` | Any other engine failure during an invoke, such as a `collection.json` factory file that does not exist | Fix: check the child's factory file |

See [Invoke another schematic](/guides/invoke/#when-an-invoke-fails) for the full behaviour.

#### A read over the read cap

A read of a file over the engine's 8 MiB read cap (engine v0.16.0, shipped in CLI v0.24.0) rejects with `ReadTooLargeError` from `@pbuilder/sdk/commons` (SDK 0.24.0). Caught, it leaves the Run going. Uncaught, it fails the factory, the Run writes nothing, and the command exits with code 5.

With CLI v0.26.0 (engine v0.17.0) and `@pbuilder/sdk` 0.26.0 or later, the error is `execute_read_ceiling_exceeded` (reason `schematic_developer_fault`, layer `engine`), from `builder execute` and from `builder validate` alike. Its message names the path, the size and the limit: `the schematic read the file "big.txt", 9000051 bytes, over the read ceiling of 8388608 bytes, and did not catch the refusal`. Its suggestion reads `catch the read refusal in the schematic and skip the file, or read a smaller file`, and its `runner_note` and `log_path` are set as for any factory failure.

With an older CLI or an older SDK, the error is `engine_native_developer_fault`, and the runner note carries this message:

| `<message>` | Cause | Remedy |
|---|---|---|
| `the file "<path>" is <size> bytes, over the read limit of 8388608 bytes` | A read of a file larger than 8 MiB that the factory did not catch | Fix: catch `ReadTooLargeError` and skip or report the file. See [Files over the read cap](/guides/evaluations/#files-over-the-read-cap) |

For example: `factory at bench/read-cost failed: the file "src/domain/bench/big.ts" is 9000051 bytes, over the read limit of 8388608 bytes`. The runner note keeps this text from CLI v0.26.0 on as well. SDK 0.24.0 and later need CLI v0.24.0 or later; an older engine caps a read at 1 MiB and a wire frame at 4 MiB.

A child schematic that fails on an uncaught read reaches its parent as a child failure, `the child schematic "<c:s>" failed (<reason>): <detail>`. A parent that does not catch it fails with `engine_native_developer_fault`, not `execute_read_ceiling_exceeded`. See [When nothing catches the read](/guides/evaluations/#when-nothing-catches-the-read).
