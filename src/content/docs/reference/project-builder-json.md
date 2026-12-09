---
title: project-builder.json
description: Every key of the workspace configuration file builder init writes, what the CLI reads from it, and the JSON schema editors use to validate it.
sidebar:
  order: 4
---

`project-builder.json` sits at the project root and anchors the workspace. `builder init` writes it; `builder execute`, `builder new schematic`, `builder info`, `builder sync` and `builder validate` read it.

## Editor validation

`builder init` writes a `$schema` pointer to the schema that `@pbuilder/sdk` ships:

```json
{
  "$schema": "./node_modules/@pbuilder/sdk/schemas/project-builder.schema.json"
}
```

Once `@pbuilder/sdk` is installed, editors with JSON schema support (VS Code, JetBrains IDEs, and any editor running a JSON language server) validate the file and autocomplete its keys. With an [external SDK root](/reference/cli-commands/#external-sdk-root-sdkroot), `node_modules/@pbuilder/sdk` is a link to that root, so the same path still resolves.

A `collection.json` has its own schema, `collection.schema.json`, which `builder new collection` writes into the file it creates (CLI v0.58.0 and `@pbuilder/sdk` 0.37.0 or later). The Manifest and every `collection.json` share one definition of what a collection holds, and that definition is closed, so an editor flags a key that no rule gives it and the CLI warns with `warn_collection_definition_unknown_key`. [The schema of the Collection definition](/guides/collection-definition-schema/) lists every key and explains the warning.

## Example

```json title="project-builder.json"
{
  "$schema": "./node_modules/@pbuilder/sdk/schemas/project-builder.schema.json",
  "version": "1",
  "collections": {
    "widgets": { "path": "./libs/widgets/collection.json" },
    "default": {
      "api-endpoint": { "path": "./schematics/api-endpoint" }
    }
  },
  "externals": {},
  "settings": {
    "autoInstall": true,
    "conflictPolicy": "child-wins",
    "depValidation": "dev",
    "schematicCollections": ["default"]
  },
  "skill": { "enabled": true, "path": ".claude/skills/pbuilder/SKILL.md" },
  "glob": { "exclude": [".git/**", "node_modules/**"] },
  "sdk": { "version": "0.5.0" }
}
```

## Top-level keys

| Key | Type | Written by `init` | Purpose |
|---|---|---|---|
| `$schema` | string | the path above | Points editors at the schema. The CLI does not read it. From CLI v0.58.0 it is the path of the schema of the SDK root that resolves, and `builder init --force` keeps the one that is there. |
| `version` | string | `"1"` | Config format version. |
| `collections` | object | `{}` | Collections by name. See [`collections`](#collections). |
| `externals` | object | `{}` | External libraries by package name, each `{ "registry": "npm", "range": "<semver range>" }` with an optional `"alias"`. [`builder sync`](/reference/cli-commands/#builder-sync) resolves them and pins them in the Lock, and `builder execute` runs their schematics. See [`externals`](#externals). |
| `dialects` | object | not written | Dialects by name. A local dialect is `{ "path": "<base file>", "conformance": "<fixture file>" }`; a published one, keyed by its package name, is `{ "registry": "npm", "range": "<version range>" }`. `builder sync` runs the fixture and records the dialect in the Lock. See [Write a local dialect](/guides/local-dialect/) and [Publish and use a dialect package](/guides/published-dialect/). |
| `glob` | object | `{ "exclude": [".git/**", "node_modules/**"] }` | `exclude` lists glob patterns whose files `glob` from `@pbuilder/sdk/commons` never returns. `init` adds `node_modules/**` only when the workspace has a `package.json`. |
| `dependencies` | object | not written | The former name of `externals`. `init --force` moves it to `externals` with its values unchanged. `builder sync` then rejects a string value (`"externals" must be an object of declarations keyed by package name`), so rewrite each entry in the `externals` shape. |
| `settings` | object | the defaults below | See [`settings`](#settings). |
| `skill` | object | `{ "enabled": true, "path": ".claude/skills/pbuilder/SKILL.md" }` | The agent skill `init` installs. `enabled` is `true` only when `init` wrote the skill files, so it is `false` after `init --no-skill` and in a workspace that does not use Claude Code. |
| `sdk` | object | not written | See [`sdk`](#sdk). |

Keys the CLI does not know are kept as they are, including on `init --force`, so you can store your own data at the top level.

## `collections`

Each entry under `collections` takes one of two shapes.

In collection mode, the entry points at a `collection.json`:

```json
{
  "collections": {
    "widgets": { "path": "./libs/widgets/collection.json" }
  }
}
```

An entry with a `path` string is always read as collection mode.

A schematic container maps schematic names to their directories. `builder new schematic` writes this shape into `default`:

```json
{
  "collections": {
    "default": {
      "api-endpoint": { "path": "./schematics/api-endpoint" }
    }
  }
}
```

A local collection may declare one `alias`, a string, next to its `path` or among its schematics. From CLI v0.50.0 it stands for the collection name wherever a name is accepted and never replaces it, so you can rename a collection without breaking the names in use, or give a long name a short one. Once the library is published, `<library>/<alias>:<schematic>` addresses the collection from outside, and an invoke inside the library may name its own collection by name or by alias.

```json
{
  "collections": {
    "web": { "path": "./libs/web/collection.json", "alias": "app" }
  }
}
```

An alias equal to another name (a local collection, an external, an alias or a `<library>/<collection>`) is refused with `invalid_input`, by the same check as the alias of an external. The collection `default` takes no alias: `invalid_input` with `the collection "default" takes no alias; remove its alias, since the library's name already addresses it once published`. [`builder info`](/reference/cli-commands/#builder-info) shows `web (alias: app)`. A schematic named `alias` stays a schematic, because a schematic entry is always an object.

A collection that the Manifest defines itself may be empty: `builder new collection <name> --inline` registers `"<name>": {}` (CLI v0.58.0 or later). Every key that a definition, a path entry or an inline entry may hold is listed in [The schema of the Collection definition](/guides/collection-definition-schema/#the-keys-of-a-collection-definition).

Inside a schematic container, the key `schematics` is reserved for inline registrations (`{ "schematics": { "<name>": { "factory": "<module>#<export>" } } }`). `builder execute` rejects a schematic registered only inline with `execute_unsupported_registration`, and a name registered both ways with `execute_ambiguous_registration`. See [CLI output and errors](/reference/cli-output-and-errors/).

All paths are relative to the workspace and must stay inside it.

### Roles

A schematic entry the Manifest defines itself may declare a `role`. This applies to a path entry in a schematic container (`{ "path": ... }`) and to an inline registration under the reserved `schematics` key (for example `{ "inputs": {} }`). The field means the same as `role` in a `collection.json` entry. It needs CLI v0.19.9 or later: earlier versions ignored a `role` in `project-builder.json` and treated every such schematic as a generator, so `builder execute` ran an evaluator and `builder info` listed it as selectable.

| Value | What the CLI does with the schematic |
|---|---|
| `generator` | The default. `builder execute` runs it, and `builder validate` reports its Plan as a drift check. |
| `evaluation` | `builder validate` runs it and reports its findings. `builder execute` refuses it with `execute_schematic_not_executable` (reason `schematic_role_evaluation`), exit code 2. |
| `setup`, `teardown` | A lifecycle schematic. It runs only at its lifecycle moment, so `builder execute` refuses it with `execute_schematic_not_executable` (reason `schematic_role_lifecycle`), exit code 2. |

An entry without `role`, or with `"role": null`, is a generator. `builder info <collection>` lists every schematic with its role, and only generators are selectable.

The role also decides what an [`invoke`](/guides/invoke/) of the schematic returns (CLI v0.20.0 or later). An invoked evaluation runs read-only, its edits are discarded, and it returns its Findings to the caller. Any other role runs as a generator child. `builder new schematic` has no `--role` flag yet, so add the role here by hand and run codegen again; see [Write an evaluator](/guides/evaluations/#create-the-schematic).

Every path entry and every `collection.json` schematic can be invoked by another schematic of the workspace. An inline registration cannot: invoking it fails as an unknown schematic of its collection.

```json
{
  "collections": {
    "default": {
      "api-endpoint": { "path": "./schematics/api-endpoint" },
      "hex-boundaries": { "path": "./schematics/hex-boundaries", "role": "evaluation" }
    }
  }
}
```

Here `builder validate default:hex-boundaries`, or `builder validate` with no argument, runs `hex-boundaries` and reports its findings. `builder execute default:hex-boundaries` fails with `execute_schematic_not_executable`.

The value must be one of the four exact strings. Any other value, such as `""`, `"Generator"`, `"linter"`, a number, an object or an array, makes the whole collection definition invalid, so every schematic in that collection is refused, not only the one that declares the role. The CLI exits with code 3 and reason `schematic_role_unknown`. `builder execute` and `builder validate <collection>:<schematic>` report `collection_definition_invalid`; `builder info` and `builder validate` with no argument report `info_collection_definition_invalid`. The detail names the schematic and the value as written:

```text
schematic "hex-boundaries" declares the role "linter"; a role is generator, setup, teardown or evaluation
```

To fix it, set the role to `generator`, `setup`, `teardown` or `evaluation`, or remove it for a generator.

`builder execute` and `builder validate` do not run a schematic registered only inline. An inline registration declared as an evaluation therefore makes `builder validate` with no argument fail with `execute_unsupported_registration`, exit code 2, the same error `builder execute` gives for it. Register an evaluator as a path entry or in a `collection.json` instead.

### Selection metadata

From CLI v0.21.0, a generator entry carries what it is chosen by: a `title`, a list of `jobs`, and optionally `keywords` and a `description`. The fields mean the same in a path entry, an inline registration and a `collection.json` entry. `builder new schematic` writes them from its required `--title` and `--job` flags, and [`builder describe`](/reference/cli-commands/#builder-describe) changes them later.

```json
{
  "collections": {
    "default": {
      "add-route": {
        "path": "./schematics/add-route",
        "title": "Add a route",
        "jobs": ["expose an endpoint"],
        "keywords": ["rest"],
        "description": "Adds an Express route with its guard."
      }
    }
  }
}
```

| Field | Value |
|---|---|
| `title` | A one-line title. Required once `title`, `jobs` or `keywords` is present. |
| `jobs` | Non-empty, distinct jobs, each a verb plus an object. Required once `title`, `jobs` or `keywords` is present. |
| `keywords` | Optional. Non-empty, distinct terms that help find the schematic. |
| `description` | Optional. What the schematic does. `builder info` reads it here first and falls back to `schema.json`. |

Jobs and keywords are compared after lowercasing, trimming and collapsing whitespace. A generator that declares none of `title`, `jobs` and `keywords` stays executable but is never selectable, and `builder info` names it in `warn_schematic_unselectable`. A generator that declares one of them without both `title` and `jobs` makes the collection definition invalid (reason `selection_metadata_incomplete`, exit code 3), and an empty or duplicate value does too (reason `selection_metadata_invalid`). `builder execute`, `builder validate` and `builder info` refuse it. Only a generator carries selection metadata: the CLI ignores these fields on an evaluation, setup or teardown entry.

### Requirements

CLI v0.57.0 or later, with `@pbuilder/sdk` 0.36.0 or later. A schematic entry may declare `requires`, next to `role` and the selection metadata. Its keys are dialect names and its values are lists of capabilities of that dialect. A capability is something a dialect offers beyond reading and editing a file. The field means the same in a path entry, an inline registration and a `collection.json` entry.

```json
{
  "schematics": {
    "check-types": {
      "factory": "./check-types/factory.ts#default",
      "role": "evaluation",
      "requires": { "typescript": ["types"] }
    }
  }
}
```

| Dialect | Capabilities it offers |
|---|---|
| `typescript` | `types`: the factory may call `.types()` on a handle of the dialect |
| every other dialect, an author-defined one included | none |

A schematic that declares no `requires` requires nothing. The CLI refuses an unknown dialect, a capability the dialect does not offer and a value that is not an object of lists of strings, all at registration and before any Run, with `invalid_input` at the operation `config.requires`. Before a Run, `builder execute` and `builder validate` also check that the workspace can meet the requirement of each root schematic. [Requiring types from a dialect](/guides/dialect-requirements/) explains the feature, and [Requirement checks](/reference/cli-output-and-errors/#requirement-checks) lists every message.

## `externals`

`externals` lists the libraries the workspace uses, keyed by package name. A library is a package that ships collections of schematics. `builder sync` resolves each entry, installs it in the builder cache and pins it in the Lock, and `builder execute` runs its schematics.

```json
{
  "externals": {
    "@company/auth": { "registry": "npm", "range": "^1.0.0" },
    "@company/ui": { "registry": "npm", "range": "^2.0.0", "alias": "ui" }
  }
}
```

| Field | Type | Meaning |
|---|---|---|
| `registry` | string | The ecosystem id. `npm` is the one `builder sync` reads. For `npm`, the registry URL and credentials come from the npm configuration: the `npm_config_*` environment variables (including `npm_config_@scope:registry`), then the project `.npmrc` next to the Manifest, then the user `.npmrc`, then the global npmrc, else `https://registry.npmjs.org`. A credential is sent only to URLs under its host and never reaches the Lock or any message |
| `range` | string | The version range the workspace accepts. Sync takes the lowest version that satisfies it and every other requirement in the closure |
| `alias` | string | Optional. A second name that addresses the library's default collection, and `<alias>/<collection>` its others. It adds a name and never replaces the package name. A local collection has its own [`alias`](#collections). An alias that equals another addressable name is refused with `invalid_input` |

An external that holds `exclude` is refused. A library's name, or its alias, addresses its default collection: `@company/auth:login`, or `ui:button`. See [Use and publish library schematics](/guides/library-schematics/#run-a-library-schematic) for the addresses, and [Sync and the Lock](/guides/sync-and-the-lock/) for the Lock.

Older files name this key `dependencies`. It is still read, with `warn_manifest_legacy_dependencies`, and a file with both keys is refused.

## `settings`

| Key | Type | Default | Values |
|---|---|---|---|
| `autoInstall` | boolean | `true` | |
| `conflictPolicy` | string | `"child-wins"` | `child-wins`, `strict` |
| `depValidation` | string | `"dev"` | `dev`, `strict` |
| `schematicCollections` | string[] | `["default"]` | Collection names, in order |
| `astCache` | object | `evaluation` 16, `generator` unbounded | A `limit` per role. See [`astCache`](#astcache). |

`schematicCollections` is the ordered list of collections searched for a schematic given without a collection, and its first entry is the collection `builder new schematic` writes to. An absent or empty list means `["default"]`.

The CLI does not act on `autoInstall`, `conflictPolicy` or `depValidation` yet, and it does not check their values. The schema lists the documented values so editors can flag a typo.

A missing or `null` `settings` means all defaults. Unknown keys inside `settings` are dropped when `init --force` rewrites the file.

The two dialect keys are documented in [`settings.dialects`](#settingsdialects) and [`settings.overrides`](#settingsoverrides). Both need CLI v0.53.0 or later, and the SDK versions listed under [SDK versions](#sdk-versions-for-dialect-settings).

| Key | Type | Where it is accepted |
|---|---|---|
| `dialects` | object | the workspace Manifest, a Collection definition and a schematic entry |
| `overrides` | array | the workspace Manifest only |
| `autoInstall`, `conflictPolicy`, `depValidation`, `schematicCollections`, `schematicsRoot` | as above | the workspace Manifest only |

A Collection definition or a schematic entry that holds `overrides`, or any of the five keys of the last row, is refused with `invalid_input`; see [CLI output and errors](/reference/cli-output-and-errors/#dialect-settings-checks).

### `settings.dialects`

`settings.dialects` sets how a [dialect](/concepts/dialects/) reads a file. Each key is the name of a dialect, such as `typescript` or `yaml`, never the name of the AST library behind it. The value is an object of that dialect's settings. The dialect is one of the SDK or one declared in the top-level [`dialects`](#top-level-keys) key; any other name is refused.

```json
{
  "settings": {
    "dialects": {
      "typescript": { "jsx": "react-jsx", "tsconfig": "tsconfig.json" },
      "yaml": { "version": "1.1" }
    }
  }
}
```

The same shape is accepted in three places:

| Level | Where | Settings it takes |
|---|---|---|
| Workspace | `settings.dialects` in `project-builder.json` | every setting |
| Collection definition | `settings.dialects` in a `collection.json`, or the `settings` key of a collection the Manifest defines itself, next to its schematics | the settings that do not name a workspace file |
| Schematic | `settings.dialects` in the entry of a schematic | the settings that do not name a workspace file |

Without any `settings.dialects`, every dialect uses its defaults and the CLI hands the Run no settings.

#### Settings of the SDK dialects

| Dialect | Setting | Values | Default | Accepted at |
|---|---|---|---|---|
| `typescript` | `jsx` | `preserve`, `react`, `react-native`, `react-jsx`, `react-jsxdev` | `preserve` | every level |
| `typescript` | `target` | `es5`, `es2015` to `es2025`, `esnext` | `esnext` | every level |
| `typescript` | `tsconfig` | a path, relative to the workspace root, to a file of the workspace | none | the workspace Manifest and its overrides only |
| `yaml` | `version` | `1.1`, `1.2` | `1.2` | every level |

The `json` and `css` dialects declare no setting. `react`, `angular` and `nestjs` are composed on `typescript` and declare none of their own, so a TypeScript setting is written under `typescript` even for a file one of them edits; under the composed name it is refused. Every setting changes how a file is read and none changes how it is printed. An option of the AST library itself is refused like any undeclared setting.

`tsconfig` makes the TypeScript dialect take `jsx` and `target` from that file, following its relative `extends`, as defaults beneath every other level. A package name in `extends`, such as `@tsconfig/node20/tsconfig.json`, is not read. A dialect an author wrote can declare settings of its own; see [Settings for a dialect you wrote](/guides/dialect-settings/#settings-for-a-dialect-you-wrote).

### `settings.overrides`

`settings.overrides` is an ordered list of `{ "files", "dialects" }` entries that set dialect settings for the files they match. It exists only in the workspace Manifest.

```json
{
  "settings": {
    "dialects": { "typescript": { "jsx": "preserve" } },
    "overrides": [
      {
        "files": ["apps/web/**", "libs/ui/**"],
        "dialects": { "typescript": { "jsx": "react-jsx", "tsconfig": "apps/web/tsconfig.json" } }
      }
    ]
  }
}
```

| Field | Value |
|---|---|
| `files` | A non-empty list of patterns relative to the workspace root. A pattern matches path segments: `*` any characters inside one segment, `**` any number of segments, `?` one character, `{a,b}` either alternative. There is no negation. |
| `dialects` | The shape of `settings.dialects`, checked the same way. An override may set `tsconfig`. |

For one file, every override whose patterns match applies, in the order of the list, merged key by key, so the later override wins for each key. An override that matches no file is neither an error nor a warning. An override with no `files`, an empty pattern, an absolute pattern or a pattern that leaves the workspace with `..` is refused, and the message names the override by its position, counted from 1.

### Order of precedence

For each file a schematic opens, a setting resolves from the lowest priority to the highest:

1. the default the dialect declares;
2. the value read from the file `tsconfig` names;
3. `settings.dialects` of the workspace Manifest;
4. each matching entry of `settings.overrides`, in order;
5. `settings.dialects` of the Collection definition of the schematic's collection;
6. `settings.dialects` of the schematic entry.

Levels merge key by key. A setting set at any level wins over the value read from `tsconfig`. The guide [Dialect settings](/guides/dialect-settings/) explains the order with examples.

### What publishing strips

The production build of a library copies the Manifest into the package and removes all of `settings.dialects` and all of `settings.overrides`, reading settings such as `jsx` included, together with `settings.schematicCollections`, `glob.exclude`, `sdk.root` and `settings.astCache`. The workspace that installs the library applies its own settings. The `settings.dialects` of the Collection definitions it copies stay, so the defaults of a library ship with it. The Manifest of the workspace is not changed. A package whose Manifest still holds `settings.dialects` or `settings.overrides` does not stop the consumer: the CLI ignores them and raises `warn_library_workspace_setting`, once for each library and key.

### SDK versions for dialect settings

| `@pbuilder/sdk` | Effect |
|---|---|
| older than 0.31.0 | Refuses every dialect setting, at any level, before the Run starts. A Manifest that sets none keeps working. |
| 0.31.0 | Takes the settings of the SDK dialects. |
| 0.32.0 | Also reports the settings schema of a dialect an author wrote, which `builder sync` records in the Lock. Before it, a setting under an author-defined dialect is refused. |

### `astCache`

`settings.astCache` bounds how many parsed files (ASTs) a run keeps in memory at once. A dialect handle keeps the AST of its file so later ops do not parse it again. Without a bound, an evaluation that opens thousands of files holds every AST until the run ends. With a limit, the run drops the least recently used AST when it would hold more than the limit, and the handle parses its file again the next time you use it. Use it to keep the memory of a large evaluation flat. See [Evaluate a large codebase](/guides/evaluations/#evaluate-a-large-codebase).

It takes effect with CLI v0.55.0 and `@pbuilder/sdk` 0.34.0 or later.

It has one field, `limit`: a positive integer or the string `"unbounded"`. Where you write it decides its shape:

| Where | Shape |
|---|---|
| `settings.astCache` in the workspace Manifest | Keyed by role: `evaluation` and `generator` |
| `settings.astCache` in a collection definition | Keyed by role: `evaluation` and `generator` |
| `settings.astCache` in a schematic entry | Plain `{ "limit": ... }`, because a schematic has one role |

```json title="project-builder.json"
{
  "settings": {
    "astCache": {
      "evaluation": { "limit": 8 },
      "generator": { "limit": "unbounded" }
    }
  },
  "collections": {
    "default": {
      "hex-boundaries": {
        "path": "./schematics/hex-boundaries",
        "role": "evaluation",
        "settings": { "astCache": { "limit": 2 } }
      }
    }
  }
}
```

Here `hex-boundaries` keeps at most 2 live ASTs. Any other evaluation keeps at most 8, and a generator keeps all of them.

**Defaults.** With no limit at any level, an `evaluation` schematic keeps 16 live ASTs and a `generator` keeps them all (`"unbounded"`). The lifecycle roles `setup` and `teardown` use the `generator` key and its default, and have no key of their own.

**Which value wins.** A schematic gets the most specific limit that exists: its own entry, then the key of its role in its collection definition, then the key of its role in the workspace Manifest, then the default of its role. The key of one role never reaches a schematic of the other role. A schematic of a library takes its limit from its own role and levels, and a schematic that another one invokes keeps its own limit, never its caller's.

**What success looks like.** Nothing you can read changes. The limit changes the time and memory a run spends, and the same schematic writes the same bytes and reports the same findings with any limit. The AST of a handle with pending edits is never dropped, so a run can briefly hold more live ASTs than the limit. A file that was dropped keeps every edit made to it.

**Errors.** `builder execute`, `builder validate` and `builder new schematic` refuse these values with the code `invalid_input` at `config.ast_cache`. The message starts with where the value is written: `the workspace Manifest: `, `the Collection definition of "app": ` or `the schematic "check" of the collection "app": `. The examples below use the key or value of each case.

| Case | Message |
|---|---|
| A role key in a schematic entry | `a schematic entry takes a plain settings.astCache limit and no role key, so the key "evaluation" is refused; write { "limit": ... } here, or the role keys in the Collection definition or the workspace Manifest` |
| A role key other than `evaluation` and `generator` in the Manifest or a collection definition | `settings.astCache names the role key "setup", which only evaluation and generator take; the lifecycle roles setup and teardown use the key generator` |
| A `limit` that is not a positive integer or `"unbounded"`, such as `0`, `-1`, `1.5` or `"many"` | `the AST cache limit 0 is neither a positive integer nor "unbounded"; write a whole number of 1 or more, or "unbounded"` |
| `settings.astCache` is not an object keyed by role | `settings.astCache must be an object keyed by role, evaluation and generator` |
| A role key without a `limit` | `settings.astCache.evaluation needs a limit` |
| A field other than `limit` under a role key | `settings.astCache.evaluation takes only the field limit, not "size"` |
| Any level sets a limit and the SDK is older than 0.34.0. The run is refused before it starts | `settings.astCache needs @pbuilder/sdk 0.34.0 or later, the first whose runner takes an AST cache limit, and the Run resolves 0.33.0; raise the SDK requirement or remove settings.astCache` |

With an SDK older than 0.34.0 and no limit at any level, the run starts and keeps every AST, as before the setting existed.

**Limits.** A library build strips `settings.astCache` from the workspace Manifest, because that limit is sized to the machine and codebase that build the library, and a consumer sets its own. The limits in the collection definitions the build copies stay, so a library ships its own defaults.

## `sdk`

| Key | Type | Purpose |
|---|---|---|
| `version` | string | Minimum `@pbuilder/sdk` version, used when `package.json` declares none. See [SDK requirement](/reference/cli-commands/#sdk-requirement). |
| `root` | string | Absolute or config-relative path to an external `@pbuilder/sdk` package directory. See [External SDK root](/reference/cli-commands/#external-sdk-root-sdkroot). |

Both keys are optional and independent. `init` never writes `sdk`.

## `init --force`

Re-running `builder init --force` on an existing workspace rewrites the file:

- `version` and `skill` are reset to the values `init` writes. `$schema` is kept when the file has one (CLI v0.58.0 or later; earlier versions reset it).
- `collections`, `externals`, `dialects`, `glob` and `settings` keep your values.
- `dependencies` is moved to `externals`, with its values unchanged.
- `sdk` and every unknown top-level key are kept as they are.
- Unknown keys inside `settings` are dropped.
