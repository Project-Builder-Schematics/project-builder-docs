---
title: Salida y errores de la CLI
description: Cómo formatea su salida la CLI builder, qué variables de entorno y flags la controlan, y el contrato completo de códigos de error y códigos de salida.
sidebar:
  order: 2
---

La CLI `builder` es AI-first: cada comando tiene un modo JSON legible por máquinas, y cada error lleva un código estructurado con sugerencias accionables. Esta página documenta el contrato de salida de cara al usuario (formatos, temas, verbosidad) y la referencia completa de errores y códigos de salida.

## Formatos de salida

La CLI tiene dos formatos de salida, seleccionados por el flag global `--output`:

| Formato | Se selecciona con | Comportamiento |
|---|---|---|
| `pretty` | `--output=pretty`, o por defecto cuando stdout es una terminal | Salida legible para humanos, con tema aplicado: encabezados, rutas y líneas de éxito/advertencia/error renderizadas con el tema de color activo. |
| `json` | `--output=json`, o por defecto cuando stdout **no** es una terminal (pipes, CI) | Un envelope JSON por comando en stdout, para CI, pipes y agentes de IA. El "chrome" humano (como el renderizado de eventos del motor) se dirige a stderr para que stdout lleve únicamente el envelope. |

Cuando `--output` no se establece, el formato se autodetecta desde la terminal: una TTY interactiva recibe `pretty`, un stdout redirigido o en pipe recibe `json`. Esto hace que `builder ... | jq` y las invocaciones en CI sean legibles por máquinas sin ningún flag adicional.

Todos los comandos imprimen un envelope con la misma forma, `{"result": …, "error": …, "warnings": […]}`. Por ejemplo, `builder --output=json execute --dry-run default:hello --name=payments` imprime:

```json
{"result":{"processed_inputs":{"name":"payments"},"plan":[{"class":"create","path":"services.txt"},{"class":"create","path":"src/services/payments.ts"}]},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

`result` contiene el resultado del comando y `error` el error con código; solo uno de los dos está presente. `warnings` es siempre un array de objetos `{code, message}`. `builder new` y `builder init` envuelven sus resultados en `result` como cualquier otro comando. Los errores que ocurren antes de que corra un comando, como un comando desconocido (`cli_unknown_command`) o un número incorrecto de argumentos (`cli_invalid_args`), también usan el envelope cuando `--output=json` va antes del comando.

Para `builder execute`, `result` lista cada operación de la ejecución como `{class, path, src}`: un array `plan` para un dry run, un array `changes` para una ejecución con commit, `[]` cuando nada cambia. `class` es uno de `create`, `copy`, `copyIn`, `modify`, `rename` y `delete`; `src` aparece solo en `rename`, `copy` y `copyIn`. Stderr no repite las operaciones: solo conserva la línea de resumen, como `✓ done — 2 create`.

En modo texto, las mismas operaciones van a stdout agrupadas por clase, en el orden `create`, `copy`, `copyIn`, `modify`, `rename`, `delete`. Cada grupo empieza con su clase y su cantidad, cada línea muestra la clase, la ruta y, después de `←`, el origen, y se listan todas las operaciones. El resumen cuenta cada clase, o dice `✓ done — no changes`. Un dry run imprime el mismo reporte debajo de una línea `dry run: nothing is written to the workspace`. El dry run de un schematic que usa todas las clases imprime:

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

### Qué SDK se ejecutó

`builder execute` y `builder validate` dicen qué `@pbuilder/sdk` se ejecutó, por versión y fuente, nunca por ruta. `execute` lo hace desde la CLI v0.58.9 y `validate` desde la v0.58.12. Como texto, una línea va justo antes del resumen y, en `validate`, una sola vez para las evaluaciones que se ejecutaron con el mismo SDK:

```text
SDK 0.56.0 (source: workspace)
✓ done — 1 create
```

Con `--output=json`, `result.sdk` contiene los mismos datos, junto a `plan`, `changes` o `findings`:

```json
{"result":{"processed_inputs":{},"sdk":{"version":"0.56.0","source":"workspace"},"changes":[]},"warnings":[]}
```

`result.sdk` está ausente en un `validate` cuya comprobación no pudo ejecutarse con ningún SDK. `source` es una de estas:

| `source` | El SDK vino de |
|---|---|
| `flag` | `--sdk-root` |
| `environment` | `BUILDER_SDK_ROOT` |
| `manifest` | `sdk.root` en `project-builder.json` |
| `workspace` | `node_modules/@pbuilder/sdk`, incluido un enlace que dejó una ejecución anterior |
| `global` | Un SDK instalado de forma global con npm o bun, consulta [SDK global](/es/reference/cli-commands/#sdk-global) |
| `lock` | El Lock, para un schematic de una biblioteca instalada, que se ejecuta con el SDK que fija el Lock |

Para `global`, la línea y el objeto también nombran el gestor de paquetes al que se preguntó y por qué se eligió. Como texto: `SDK 0.56.0 (source: global, package manager: bun chosen from package.json)`. En JSON, `packageManager` es el nombre y `chosenFrom` es `package.json`, `lockfile` o `default`:

```json
{"sdk":{"version":"0.56.0","source":"global","packageManager":"bun","chosenFrom":"package.json"}}
```

El informe nunca contiene la ruta del SDK en el sistema de archivos, ni en el texto, ni en el JSON, ni en los logs. Cuando una ejecución redirige el enlace `node_modules/@pbuilder/sdk` a otro SDK, avisa con `warn_sdk_link_repointed`; consulta [Errores del SDK](#errores-del-sdk).

`builder init` respeta `--output=json` y además acepta un flag local `--json` que hace lo mismo. Cualquiera de los dos se combina con `--dry-run` para obtener un plan estructurado completo de cada operación sin escribir nada.

### Ubicación de flags con `builder execute`

`builder execute` trata cada token posterior al argumento posicional `<collection>:<schematic>` como un flag crudo del schematic. Coloca `--output`, `--theme` y `--verbose` **antes** del posicional:

```sh
# Correct — --output is a CLI flag
builder --output=json execute default:my-component --name=button

# Here --output=./dist is passed through to the schematic, NOT to the CLI
builder execute default:my-component --output=./dist
```

## Verbosidad

`--verbose` (global, solo en modo texto) imprime la salida de diagnóstico completa y sanitizada para fallas de subprocesos y del motor, y habilita líneas de log de nivel debug. Varios remedios de error sugieren re-ejecutar con `--verbose` para ver la salida completa del subproceso (por ejemplo tras una falla de instalación del gestor de paquetes o una falla de codegen). La salida JSON no se ve afectada por `--verbose`.

## Temas

La salida pretty se renderiza mediante una paleta semántica de colores de 8 tokens con variantes claras y oscuras. La apariencia se resuelve a través de una cadena de precedencia de tres niveles:

```
--theme flag  >  BUILDER_THEME env  >  auto-detect
```

| Precedencia | Fuente | Valores |
|---|---|---|
| Más alta | Flag `--theme` | `light`, `dark`, `auto` (por defecto) |
| Media | Variable de entorno `BUILDER_THEME` | `light`, `dark` |
| Más baja | Autodetección | Consulta el color de fondo de la terminal |

```sh
# Force light via environment variable
BUILDER_THEME=light builder info

# Flag wins over env (appearance = light)
BUILDER_THEME=dark builder --theme=light info
```

La autodetección es perezosa: un `--theme` o `BUILDER_THEME` explícito la omite por completo. En configuraciones inusuales de automatización con PTY, la consulta del color de fondo puede demorar el arranque hasta 5 segundos antes de recurrir al fallback; establece `BUILDER_THEME` para evitar la detección. Cuando stdout está en un pipe o la terminal no reporta soporte de color, la salida pasa a texto plano.

## Contrato de errores

Cada error que emite la CLI incluye:

- un **`code`** estable y legible por máquinas (p. ej. `init_config_exists`),
- un **mensaje** legible para humanos, y
- una lista de **suggestions** no vacía, donde las entradas `Fix:` son remedios directos y las entradas `Note:` son contexto.

Algunos códigos también incluyen un **`reason`** que distingue variantes del mismo código, y un **`detail`** breve y sin rutas (por ejemplo, qué campo falló). Ambos aparecen en la salida JSON; las tablas siguientes indican el reason cuando cambia el remedio.

En modo texto, los errores se renderizan como un bloque fijo en **stderr**, independientemente de a dónde se redirija stdout. En modo JSON, todos los comandos escriben en su lugar el error en el campo `error` de su envelope en stdout (y el bloque de texto se suprime), de modo que los consumidores automatizados siempre encuentran el error en el stream que están parseando.

Ningún comando hace preguntas salvo que pases `--interactive`. `builder execute --interactive` necesita una terminal: sin ella falla con `execute_interactive_needs_terminal`. En scripts y CI, pasa cada entrada explícitamente con `builder execute <collection>:<schematic> --<name>=<value>`.

## Códigos de salida

Cada error terminal se resuelve en exactamente una familia de salida:

| Código | Familia | Significado |
|---|---|---|
| 0 | success | Sin error. |
| 1 | internal | Fail-closed: causa no clasificable, códigos `*_not_implemented`, y todo código no asignado de otra manera. |
| 2 | usage | Validación de entrada/flag/argumento/estado del workspace en la CLI. |
| 3 | config | La configuración declarada por el propio proyecto falta, está corrupta o escapa del workspace. |
| 4 | sdk | Falla en la capa del SDK (`@pbuilder/sdk` ausente o con versión incompatible). |
| 5 | engine | Falla en la capa del motor. |
| 6 | check failed | Solo `builder validate`: una evaluación informó un hallazgo con la severidad `error` (`validate_findings`), o el Plan de un generador no está vacío (`validate_drift`). Consulta [`builder validate`](/es/reference/cli-commands/#builder-validate). |
| 130 | cancelled | SIGINT (Ctrl-C), siguiendo la convención de shell 128+2. |

La familia se deriva del error de CLI más externo en la cadena, nunca del código de salida propio de un subproceso envuelto.

## Referencia de códigos de error

Registro completo de códigos de error, agrupados por área. Cuando un código cubre varias situaciones distintas, cada variante de mensaje recibe su propia fila.

### General

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `cancelled` | 130 | run cancelled | Note: re-ejecuta el comando para intentarlo de nuevo |
| `cli_invalid_args` | 1 | wrong number of arguments | Fix: ejecuta `--help` para ver los argumentos del comando |
| `cli_unknown_command` | 2 | unknown command | Fix: `builder --help` |
| `cli_unknown_flag` | 2 | unrecognised command-line flag | Fix: ejecuta `--help` para ver los flags aceptados |
| `invalid_input` | 2 | input value invalid | Note: verifica el valor de la entrada contra su formato esperado |
| `not_implemented` | 1 | command not yet implemented | Note: este comando aún no está implementado |
| `collection_definition_invalid` | 3 | collection definition not found | Fix: verifica que `collection.json` exista en la ruta registrada |
| `collection_definition_invalid` | 3 | collection definition unparseable | Note: edita `collection.json` para corregir el error de sintaxis JSON |
| `collection_definition_invalid` (`schematic_role_unknown`) | 3 | collection definition declares an unknown role | Fix: fija el rol en `generator`, `setup`, `teardown` o `evaluation`, o quítalo para un generador. El detalle nombra el schematic y el rol. Ver [Roles](/es/reference/project-builder-json/#roles) |
| `collection_definition_invalid` (`selection_metadata_incomplete`) | 3 | collection definition declares a generator without both a title and Jobs | Fix: dale al generador un título y al menos un Job, o quita su title, jobs y keywords. Ver [Metadatos de selección](/es/reference/project-builder-json/#metadatos-de-selección) |
| `collection_definition_invalid` (`selection_metadata_invalid`) | 3 | collection definition declares invalid selection metadata | Fix: dale al generador un título de una línea, una lista de Jobs no vacíos y distintos y una lista de keywords no vacías y distintas |

### `builder init`

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `init_agent_file_ambiguous` | 2 | both AGENTS.md and CLAUDE.md already contain the pbuilder skill marker — ambiguous which file to update | Fix: ejecuta con `--force` para refrescar el bloque marcador en ambos archivos; o elimina el marcador de uno de los archivos manualmente y re-ejecuta |
| `init_agent_unsupported` | 2 | --agent accepts only claude-code, the one agent init writes a skill for | Fix: instala la skill para cualquier otro agente con: `npx skills add Project-Builder-Schematics/project-builder-skills` |
| `init_config_exists` | 2 | project-builder.json already exists | Fix: ejecuta con `--force` para actualizar de forma segura — las colecciones, dependencias y settings existentes se preservan; o elimina `project-builder.json` manualmente y re-ejecuta |
| `init_dir_not_empty` | 2 | target directory is not empty | Fix: ejecuta con `--force` para inicializar de todos modos |
| `init_install_failed` | 3 | package manager install failed | Fix: usa `--no-install` para omitir el paso de instalación y ejecutarlo manualmente más tarde; o re-ejecuta con `--verbose` para ver la salida completa del subproceso |
| `init_marker_corrupt` | 3 | the pbuilder skill marker block in the agent file is malformed | Fix: cierra el bloque con `<!-- pbuilder:skill:end -->`, elimina las líneas de marcador duplicadas o huérfanas, y luego re-ejecuta |
| `init_not_implemented` | 1 | init mode not yet implemented | Note: este modo de init aún no está implementado |
| `init_package_manager_not_found` | 3 | package manager not found | Fix: ejecuta con `--package-manager` para seleccionar uno explícitamente |
| `init_prompt_needs_terminal` | 2 | --mcp=prompt needs a terminal to ask about MCP setup | Fix: pasa `--mcp=yes` o `--mcp=no` |
| `init_skill_exists` | 2 | skill artefact set already exists (`.claude/skills/pbuilder/`) | Fix: ejecuta con `--force` para sobrescribir el conjunto completo de artefactos de skill |
| `invalid_input` | 2 | --agent and --no-skill contradict each other | Fix: quita `--agent` para no escribir la skill, o quita `--no-skill` para escribirla |
| `invalid_input` | 2 | package.json is not valid JSON | Fix: corrige los errores de sintaxis de `package.json` y re-ejecuta |
| `invalid_input` | 2 | package.json `<field>` field is not a valid string map | Note: corrige el campo `devDependencies` o `scripts` (por ejemplo, un valor `null`) y re-ejecuta. Ver [Ediciones de `package.json`](/es/reference/cli-commands/#ediciones-de-packagejson) |

Un `init` fallido deja en disco las salidas escritas antes del fallo. Una vez corregida la causa, re-ejecuta con `--force`.

### `builder mcp install`

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `mcp_install_no_client` | 2 | no supported AI client was found | Fix: nombra el cliente con `--agent`; o ejecuta `builder mcp install --print` y pega el bloque en la configuración del cliente |
| `mcp_install_config_invalid` | 3 | a client's configuration file cannot be parsed | Fix: corrige el archivo que nombra el error y vuelve a ejecutar install; o ejecuta `builder mcp install --print` y agrega la entrada a mano. El archivo queda como estaba |
| `mcp_install_write_failed` | 3 | a client's configuration file cannot be read or written | Fix: revisa los permisos del archivo que nombra el error |

### `builder new`

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `new_codegen_failed` | 4 | @pbuilder/sdk installation could not be resolved for code generation | Fix: reinstala el SDK: `bun add -d @pbuilder/sdk`; o re-ejecuta con `--verbose` para ver la salida completa del subproceso |
| `new_codegen_failed` | 4 | pbuilder-codegen failed | Fix: re-ejecuta con `--verbose` para ver la salida del codegen. Si indica `refusing symbolic-link output`, reinstalar no ayuda — ver [Salidas que son enlaces simbólicos](/es/guides/type-generation/#salidas-que-son-enlaces-simbólicos) |
| `new_collection_exists` | 2 | collection already exists | Fix: ejecuta con `--force` para sobrescribir |
| `new_collection_refused` (`manifest_unparseable`) | 2 | the collection's definition could not be parsed | Note: corrige `collection.json` y vuelve a ejecutar `builder new schematic`. El detalle nombra el schematic y el valor; ver [Comprobaciones de la definición de colección](#comprobaciones-de-la-definición-de-colección) |
| `new_invalid_extends` | 2 | `--extends` value does not match the required grammar | Note: `--extends` debe tener la forma `@scope/pkg:collection` |
| `new_invalid_language` | 2 | `--language` value is not supported | Note: `--language` acepta `ts` o `js` |
| `new_invalid_name` | 2 | schematic name is invalid | Note: los nombres no pueden contener separadores de ruta, metacaracteres de shell ni bytes nulos |
| `new_mode_conflict` | 2 | incompatible flags combined | Note: `--inline`, `--force` y `--publishable` no pueden combinarse de esta manera |
| `new_node_not_found` | 3 | no Node.js binary found | Fix: instala el Node.js que pide el `engines.node` del SDK y asegúrate de que esté en el PATH, o establece `NODE_BINARY` |
| `new_node_unsupported` (`node_version_below_floor`, `node_version_above_ceiling`) | 3 | installed Node.js does not satisfy the SDK's engines.node | Fix: instala un Node.js que cumpla el `engines.node` del SDK y ponlo en el PATH, o apunta `NODE_BINARY` a él. `detail` indica la versión encontrada y el rango requerido, por ejemplo `found v22.3.0, need >=25.9.0` |
| `new_not_implemented` | 1 | new mode not yet implemented | Note: este modo de new aún no está implementado |
| `new_project_not_initialized` | 3 | project-builder.json not found | Fix: ejecuta `builder init` para crear `project-builder.json` |
| `new_project_not_initialized` | 3 | project-builder.json exists but could not be parsed | Note: edita `project-builder.json` para corregir el error de sintaxis JSON |
| `new_project_not_initialized` (`manifest_unreadable`) | 3 | project-builder.json exists but could not be read | Fix: verifica que `project-builder.json` sea un archivo regular que tienes permiso para leer |
| `new_schematic_exists` | 2 | schematic already exists | Fix: ejecuta con `--force` para sobrescribir |
| `new_selection_metadata_invalid` (`selection_metadata_incomplete`) | 2 | a generator needs both a title and Jobs | Fix: pasa `--title` y al menos un `--job` (CLI v0.21.0 o posterior) |
| `new_selection_metadata_invalid` (`selection_metadata_invalid`) | 2 | invalid selection metadata | Fix: da un `--title` de una línea, valores de `--job` no vacíos y distintos y valores de `--keyword` no vacíos y distintos |
| `new_sdk_codegen_undeclared` (`sdk_codegen_declaration_invalid`) | 4 | the SDK root does not declare what codegen needs | Fix: instala un `@pbuilder/sdk` cuyo `package.json` declare `bin.pbuilder-codegen` y `engines.node`. Una raíz indicada pero rechazada falla de la misma forma. Ver [`builder new schematic`](/es/reference/cli-commands/#builder-new-schematic) |

### `builder execute`

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `execute_ambiguous_registration` | 2 | registration is ambiguous | Note: resuelve la colección o el schematic a un único modo de registro |
| `execute_collection_not_found` | 2 | collection not found in project-builder.json | Note: verifica en `project-builder.json` el nombre de la colección registrada. `<library>/default` no es una colección: direcciona la colección por defecto con el nombre de la biblioteca |
| `execute_collection_not_found` | 2 | `library "<name>" is declared in project-builder.json but not installed` | Fix: ejecuta `builder sync` para fijar e instalar las bibliotecas declaradas. El Lock no fija la biblioteca, o falta su copia en la caché de builder. Consulta [Usar y publicar schematics de bibliotecas](/es/guides/library-schematics/#errores-que-puedes-ver) |
| `execute_dialect_cache_changed` | 3 | a dialect's cache copy changed since it was unpacked | Fix: ejecuta `builder sync` o `builder sync --frozen` para descargar de nuevo la copia del dialecto. Ver [Publicar y usar un paquete de dialecto](/es/guides/published-dialect/#la-comprobación-de-la-caché) |
| `execute_dry_run_sdk_link_stale` (`sdk_link_on_factory_path`) | 4 | a Dry Run cannot use the chosen SDK: the workspace's node_modules/@pbuilder/sdk link is on the schematic's resolution path and points at another SDK | Fix: ejecuta sin `--dry-run`, que redirige `node_modules/@pbuilder/sdk` al SDK elegido; o borra `node_modules/@pbuilder/sdk` y vuelve a ejecutar el Dry Run. Ver [Dry run](/es/reference/cli-commands/#dry-run) |
| `execute_fetch_library_required` | 2 | --fetch needs a library address, not a bare schematic name | Fix: direcciona la biblioteca: `builder execute --fetch <library>[@<version>]:<schematic>` |
| `execute_fetch_manifest_conflict` | 2 | --fetch cannot run with a Manifest: it runs a library the Manifest does not declare | Fix: ejecuta desde un directorio sin `project-builder.json` y sin `--manifest`, o declara la biblioteca en `externals`, ejecuta `builder sync` y direcciónala por su nombre |
| `execute_fetch_required` | 2 | the address names a library version, so the run would download the library; --fetch allows it | Fix: añade `--fetch` para descargar la biblioteca, o ejecuta por su nombre una biblioteca que `builder sync` instaló. Consulta [Ejecutar una biblioteca una vez](/es/guides/run-a-library-once/) |
| `execute_inline_conflict` | 2 | `--inline runs the factory it is given and takes no schematic name and no --fetch` | Fix: quita el nombre `<collection>:<schematic>` y `--fetch`, o quita `--inline` para ejecutar ese schematic. También lo devuelve `builder validate --inline`. Consulta [Probar una factory con --inline](/es/guides/try-a-factory-inline/) |
| `execute_inline_source_empty` | 2 | `--inline needs the text of a factory.ts, and the source is empty` | Fix: pasa el código de la factory después de `--inline`, o `--inline -` con el código en la entrada estándar. También lo devuelve `builder validate --inline` |
| `execute_interactive_needs_terminal` (`terminal_absent`) | 2 | --interactive needs a terminal to prompt for inputs | Fix: pasa las entradas como flags: `builder execute <collection>:<schematic> --<name>=<value>`, o ejecuta en una terminal |
| `execute_invalid_factory_pointer` | 2 | schematic's factory pointer does not parse | Note: edita el factory de `collection.json` a `<module>#<export>` |
| `execute_invalid_factory_pointer` | 2 | schematic has both factory.ts and factory.js — ambiguous | Note: elimina `factory.ts` o `factory.js` de modo que quede solo uno |
| `execute_invalid_factory_pointer` | 2 | schematic is missing a factory.ts or factory.js file | Note: crea `factory.ts` o `factory.js` en la raíz del schematic |
| `execute_invalid_factory_pointer` | 2 | schematic's factory pointer is empty or missing in collection.json | Note: establece el factory de `collection.json` a `<module>#<export>` |
| `execute_invalid_input_value` | 2 | input value is invalid | Note: verifica el tipo de la entrada, sus valores de enum y si es de tipo escalar |
| `execute_manifest_path_escape` | 3 | manifest-derived path resolves outside the workspace root | Note: busca en el manifiesto una ruta que escape del workspace del proyecto. Si se quitó `sdk.root` — o `--sdk-root` / `BUILDER_SDK_ROOT` ya no están definidos — `node_modules/@pbuilder/sdk` puede ser un enlace sobrante — confirma que es un symlink, nunca un directorio, y bórralo |
| `execute_manifest_path_escape` (`path_escapes_manifest_root`) | 3 | manifest-derived path resolves outside the named manifest root | Note: busca en el manifiesto una ruta que escape de la raíz del manifiesto indicada |
| `execute_manifest_path_escape` (`sdk_node_modules_escapes_workspace`) | 3 | node_modules is a symlink that resolves outside the workspace root | Note: verifica si `node_modules` es un symlink que apunta fuera del workspace del proyecto; la nota anterior sobre el enlace sobrante de `sdk.root` también aplica |
| `execute_missing_required_inputs` | 2 | missing required input(s) | Fix: `builder execute <collection>:<schematic> --<name>=<value>` |
| `execute_project_not_initialized` | 3 | project-builder.json not found | Fix: ejecuta `builder init` para crear `project-builder.json`; o re-ejecuta con `--manifest` (o `BUILDER_MANIFEST`) indicando un directorio que ya tenga uno |
| `execute_project_not_initialized` | 3 | project-builder.json exists but could not be parsed | Note: edita `project-builder.json` para corregir el error de sintaxis JSON |
| `execute_project_not_initialized` (`manifest_unreadable`) | 3 | project-builder.json exists but could not be read | Fix: verifica que `project-builder.json` sea un archivo regular que tienes permiso para leer |
| `execute_prompt_failed` (`terminal_unreadable`) | 1 | the answer to an --interactive prompt could not be read | Fix: pasa las entradas como flags: `builder execute <collection>:<schematic> --<name>=<value>` |
| `execute_read_ceiling_exceeded` | 5 | the schematic read a file over the read ceiling and did not catch the refusal | Fix: captura el rechazo de la lectura en el schematic y salta el archivo, o lee un archivo más pequeño. CLI v0.26.0 con `@pbuilder/sdk` 0.26.0 o posterior; `builder validate` también lo devuelve. Ver [Una lectura que supera el límite de lectura](#una-lectura-que-supera-el-límite-de-lectura) |
| `execute_schema_invalid` | 3 | schema.json is present but could not be parsed | Note: edita `schema.json` para corregir el error de sintaxis JSON |
| `execute_schematic_not_executable` (`schematic_role_evaluation`) | 2 | an evaluator cannot be executed | Note: un evaluador lee el workspace e informa hallazgos; nunca lo cambia. Ejecútalo con `builder validate` |
| `execute_schematic_not_executable` (`schematic_role_lifecycle`) | 2 | a lifecycle schematic cannot be executed directly | Note: un schematic de setup o teardown solo se ejecuta en su momento del ciclo de vida |
| `execute_schematic_not_found` | 2 | schematic not found in collection | Note: verifica en la definición de la colección el nombre del schematic registrado |
| `execute_sdk_global_unavailable` | 4 | varía según el reason | Ver [SDK global](#sdk-global) |
| `execute_sdk_link_failed` | 4 | varía según el reason | Ver [Errores del SDK](#errores-del-sdk) |
| `execute_sdk_link_path_conflict` | 4 | varía según el reason | Ver [Errores del SDK](#errores-del-sdk) |
| `execute_sdk_not_installed` | 4 | varía según el reason | Ver [Errores del SDK](#errores-del-sdk) |
| `execute_sdk_root_invalid` | 4 | varía según el reason | Ver [Errores del SDK](#errores-del-sdk) |
| `execute_sdk_version_mismatch` | 4 | varía según el reason | Ver [Errores del SDK](#errores-del-sdk) |
| `execute_unsupported_registration` | 2 | schematic is registered in a mode execute does not support | Note: registra el schematic en modo path o modo colección |
| `execution_failed` | 5 | schematic execution failed | Note: revisa la salida propia del schematic más arriba para encontrar la causa subyacente |
| `sync_lock_drift` | 3 | el Manifest y el Lock no coinciden: `builder execute` encontró un Lock resuelto a partir de otras entradas del Manifest | Fix: ejecuta `builder sync` para resolver el Manifest y reescribir `project-builder-lock.json`. Consulta [Drift en `builder execute`](/es/guides/sync-and-the-lock/#drift-en-builder-execute) |

| Advertencia | Significado |
|---|---|
| `warn_schematic_shadowed` | Un nombre dado sin colección está registrado en más de una colección de `settings.schematicCollections`. Se resuelve a la primera, y el mensaje nombra las colecciones: `schematic "<name>" is registered in multiple collections (<used>, <shadowed>); resolved via "<used>"` |
| `warn_sdk_link_repointed` | CLI v0.58.9 o posterior. La ejecución movió el enlace `node_modules/@pbuilder/sdk` de un SDK a otro. El mensaje nombra la entrada y las dos fuentes, nunca una ruta: `node_modules/@pbuilder/sdk moved from the SDK of the source workspace to the SDK of the source environment`. Crear el enlace, mantenerlo o una raíz indicada con `--sdk-root` no avisa |
| `warn_sdk_root_library_pinned` | Un schematic de una biblioteca instalada se ejecuta con el SDK que fija su Lock, no con la raíz del SDK que indicó `--sdk-root` o `BUILDER_SDK_ROOT`. Una raíz encontrada por defecto se sustituye sin aviso |

### Errores del SDK

`builder execute` verifica el SDK del workspace antes de ejecutar nada (ver [Requisito del SDK](/es/reference/cli-commands/#requisito-del-sdk) y [Origen del SDK](/es/reference/cli-commands/#origen-del-sdk)). Cada reason requiere una reparación distinta, y solo `sdk_absent` significa que el SDK realmente falta.

#### Instalación local

| Código | Reason | Salida | Mensaje | Reparación |
|---|---|---|---|---|
| `execute_sdk_not_installed` | `sdk_absent` | 4 | @pbuilder/sdk is not installed in this workspace | Provee un SDK compatible en `node_modules/@pbuilder/sdk` (ver más abajo) |
| `execute_sdk_not_installed` | `sdk_dist_incomplete` | 4 | local @pbuilder/sdk distribution is incomplete | El paquete está, pero falta `dist/runner-manifest.json` o un archivo que lista; reinstálalo |
| `execute_sdk_not_installed` | `sdk_installation_unreadable` | 4 | local @pbuilder/sdk installation could not be read; check permissions and broken links | Revisa los permisos y los symlinks rotos en `node_modules/@pbuilder/sdk` |
| `execute_sdk_version_mismatch` | `sdk_requirement_invalid` | 4 | @pbuilder/sdk requirement is invalid; correct the selected declaration or configuration | Corrige el valor indicado en `detail`. Escribe una versión o un rango simple, como `^0.2.4` o `>=0.2.4 <0.3.0`, sin un prefijo de protocolo como `workspace:` o `npm:` |
| `execute_sdk_version_mismatch` | `sdk_requirement_unreadable` | 4 | @pbuilder/sdk requirement could not be read; check package.json permissions and size | Verifica que el `package.json` del workspace sea legible y no exceda el tamaño permitido |
| `execute_sdk_version_mismatch` | `sdk_version_unparseable` | 4 | installed @pbuilder/sdk version is invalid; check the local package.json | Inspecciona el `version` de `node_modules/@pbuilder/sdk/package.json` |
| `execute_sdk_version_mismatch` | `sdk_version_below_floor` | 4 | installed @pbuilder/sdk version is below the selected requirement; choose a compatible version | Instala una versión que cumpla el requisito seleccionado, o corrige el requisito |
| `execute_sdk_version_mismatch` | `sdk_version_above_ceiling` | 4 | installed @pbuilder/sdk version is above the selected requirement's upper bound; choose a compatible version | Instala una versión dentro del rango seleccionado, o amplía el requisito |

La CLI no detecta tu gestor de paquetes para estos errores: sus sugerencias listan un comando de instalación local por gestor, y tú eliges uno. Estos comandos modifican `package.json` y pueden modificar el lockfile:

| Gestor de paquetes | Comando |
|---|---|
| npm | `npm install --save-dev @pbuilder/sdk` |
| pnpm | `pnpm add -D @pbuilder/sdk` |
| Yarn | `yarn add --dev @pbuilder/sdk` |
| Bun | `bun add -D @pbuilder/sdk` |

Fija una versión cuando necesites instalaciones reproducibles. Las sugerencias también ofrecen la alternativa de apuntar [`sdk.root`](/es/reference/cli-commands/#sdk-externo-sdkroot) a un directorio `@pbuilder/sdk` existente. Para proveer un SDK sin declararlo, ver [Evaluar sin adoptar el SDK](/es/guides/evaluate-without-sdk/).

#### Raíz externa

Estos códigos aparecen cuando se indica una raíz externa con `--sdk-root`, `BUILDER_SDK_ROOT` o `sdk.root` en `project-builder.json`. Desde la CLI v0.58.11, toda negativa de una raíz nombra la fuente que la dio: `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` o `node_modules/@pbuilder/sdk`, como en `the directory named by node_modules/@pbuilder/sdk is not @pbuilder/sdk`. La comprobación de identidad, `sdk_root_package_mismatch`, aplica también al SDK propio del workspace. `execute_sdk_version_mismatch` aplica a una raíz externa igual que a una instalación local. Ningún mensaje, detail ni campo JSON contiene la ruta configurada: las ubicaciones se reportan relativas a la raíz, como `the configured root itself` o `2 levels above sdk.root`.

| Código | Reason | Salida | Mensaje | Reparación |
|---|---|---|---|---|
| `execute_sdk_root_invalid` | `sdk_root_value_invalid` | 4 | el valor no es una ruta de texto no vacía. Un `--sdk-root` vacío dice `--sdk-root is empty; it must name a directory` | Define `"sdk": {"root": "<directory>"}` con una ruta absoluta o relativa a `project-builder.json`, o da un directorio a `--sdk-root`. Un `BUILDER_SDK_ROOT` vacío cuenta como no definido y no se rechaza |
| `execute_sdk_root_invalid` | `sdk_root_unsupported_scheme` | 4 | sdk root is not a supported location — a URL or drive letter is not accepted | Apunta `--sdk-root` (o `BUILDER_SDK_ROOT`) a un directorio local. Solo esas dos fuentes pueden producirlo |
| `execute_sdk_root_invalid` | `sdk_root_unresolvable` | 4 | sdk.root does not resolve to a readable directory | Apunta `sdk.root` a un directorio de paquete `@pbuilder/sdk` existente y legible |
| `execute_sdk_root_invalid` | `sdk_root_package_mismatch` | 4 | the directory named by sdk.root is not @pbuilder/sdk | Apúntalo al directorio del paquete cuyo `package.json` tiene `name` `@pbuilder/sdk`, no a su padre |
| `execute_sdk_root_invalid` | `sdk_root_dist_incomplete` | 4 | the @pbuilder/sdk distribution at sdk.root is incomplete | Reinstala o recompila el SDK para que `dist/runner-manifest.json` y cada archivo que lista existan bajo la raíz. El SDK 0.15.x necesita la CLI v0.12.1 o posterior; la v0.12.0 rechaza toda raíz 0.15.x con este motivo |
| `execute_sdk_root_invalid` | `sdk_root_dependencies_unresolvable` | 4 | the @pbuilder/sdk at sdk.root cannot load its own dependencies | `detail` nombra la dependencia (por ejemplo `ts-morph`). Apunta `sdk.root` a una instalación completa, como la que crea `bun add -g @pbuilder/sdk`, no a una caché del gestor de paquetes |
| `execute_sdk_root_invalid` | `sdk_root_writable_by_others` | 4 | sdk.root itself is writable by its group or by any user | Aplica `chmod go-w` a la raíz para que solo su dueño pueda escribir |
| `execute_sdk_root_invalid` | `sdk_ancestor_world_writable` | 4 | a directory above sdk.root is writable by any user and is not sticky | `detail` indica la profundidad. Aplica `chmod o-w` a ese directorio, o mueve el SDK bajo un directorio en el que solo tú puedas escribir |
| `execute_sdk_root_invalid` | `sdk_root_untrusted_owner` | 4 | sdk.root, or a directory above it, is owned by another user | Mueve el SDK bajo una ruta que te pertenezca a ti o a root |
| `execute_sdk_link_path_conflict` | `sdk_root_local_install_present` | 4 | a real @pbuilder/sdk is already installed at node_modules/@pbuilder/sdk and differs from the configured SDK root | Borra `node_modules/@pbuilder/sdk` para usar la raíz configurada, o deja de configurarla (`--sdk-root`, `BUILDER_SDK_ROOT` o `sdk.root`) para usar el SDK instalado |
| `execute_sdk_link_path_conflict` | `sdk_link_path_occupied` | 4 | node_modules/@pbuilder/sdk is a regular file, so the SDK link cannot be created | Borra ese archivo y vuelve a ejecutar |
| `execute_sdk_link_path_conflict` | `sdk_link_path_dangling` | 4 | node_modules/@pbuilder/sdk is a link to a target that no longer exists | Borra el enlace roto (confirma que es un symlink, nunca un directorio) y vuelve a ejecutar |
| `execute_sdk_link_path_conflict` | `sdk_link_path_invalid_package` | 4 | node_modules/@pbuilder/sdk is a directory that is not a usable @pbuilder/sdk package | Elimina o reinstala `node_modules/@pbuilder/sdk` y vuelve a ejecutar |
| `execute_sdk_link_path_conflict` | `sdk_scope_dir_occupied` | 4 | node_modules/@pbuilder is a file or a link, so the SDK link cannot be placed inside it | Reemplaza `node_modules/@pbuilder` por un directorio real y vuelve a ejecutar |
| `execute_sdk_link_path_conflict` | `sdk_node_modules_not_a_directory` | 4 | node_modules is a regular file, so the SDK link cannot be created | Borra o renombra ese archivo para que `node_modules` pueda ser un directorio |
| `execute_sdk_link_path_conflict` | `sdk_node_modules_unresolvable` | 4 | node_modules is a symlink that does not resolve to a directory | Borra o repara el symlink `node_modules` y vuelve a ejecutar |
| `execute_sdk_link_failed` | `sdk_link_write_failed` | 4 | the SDK link node_modules/@pbuilder/sdk could not be written | Verifica los permisos de escritura en `node_modules` y `node_modules/@pbuilder` y vuelve a ejecutar |

| Advertencia | Significado |
|---|---|
| `warn_sdk_root_group_writable` | Un directorio por encima de la raíz es escribible por el grupo, así que cualquiera de ese grupo podría reemplazar el SDK. La ejecución continúa; el mensaje indica la profundidad y el remedio: `chmod g-w` a ese directorio, o mover el SDK bajo un directorio en el que solo tú puedas escribir. Las instalaciones globales bajo un prefijo compartido, como el de Homebrew, suelen dispararla. |
| `warn_sdk_root_ambient` | La raíz vino de `BUILDER_SDK_ROOT`, no de `--sdk-root`. El mensaje nombra la variable, nunca la ruta. La línea `SDK <version> (source: ...)` del informe dice qué SDK se ejecutó. |

#### SDK global

CLI v0.58.10 o posterior. Cuando no hay ninguna otra fuente, se usa el SDK instalado de forma global con el gestor de paquetes del workspace; consulta [SDK global](/es/reference/cli-commands/#sdk-global). Solo se admiten npm y bun.

| Código | Reason | Exit | Mensaje | Reparación |
|---|---|---|---|---|
| `execute_sdk_global_unavailable` | `sdk_global_manager_ambiguous` | 4 | the workspace holds the lockfiles of several package managers and package.json declares no packageManager, so no package manager can be asked for a global @pbuilder/sdk | Declara `packageManager` en `package.json`, o define `BUILDER_SDK_ROOT` |
| `execute_sdk_global_unavailable` | `sdk_global_manager_unsupported` | 4 | global discovery is not supported for the package manager "yarn" | Define `BUILDER_SDK_ROOT` con un directorio de `@pbuilder/sdk` instalado. yarn, pnpm y cualquier valor de `packageManager` que la CLI no reconoce terminan aquí |
| `execute_sdk_global_unavailable` | `sdk_global_query_failed` | 4 | el gestor de paquetes falló al consultarlo; el mensaje pide definir `BUILDER_SDK_ROOT` | Define `BUILDER_SDK_ROOT` |
| `execute_sdk_not_installed` | | 4 | el gestor de paquetes no informa ningún SDK; el mensaje dice a qué gestor de paquetes se preguntó | Instala el SDK de forma global con ese gestor de paquetes, o usa otra fuente |

Un SDK global que se encuentra pero no es válido falla con los reasons de `execute_sdk_root_invalid` de arriba. Por ejemplo, un directorio por encima del SDK global de npm en el que otros usuarios pueden escribir falla con `a directory above the global @pbuilder/sdk of npm is writable by its group, or by any user without the sticky bit`.

### `pbuilder-codegen` no se encuentra o se ejecuta otra versión

No es un error de `builder`: viene de tu ejecutor de paquetes (`npx`, `bunx`) cuando regeneras tipos a mano. Dos situaciones se parecen:

| Situación | Qué pasa |
|---|---|
| `@pbuilder/sdk` no está instalado | El ejecutor no encuentra el binario. Instala el SDK |
| El SDK viene de una raíz externa (`sdk.root`, `--sdk-root` o `BUILDER_SDK_ROOT`) | `node_modules/@pbuilder/sdk` es un enlace que ningún gestor de paquetes instaló, así que no hay shim `node_modules/.bin/pbuilder-codegen`. El ejecutor reporta que falta el binario aunque el SDK funciona. Si hay un SDK instalado globalmente, `npx` puede ejecutar en silencio **esa copia global** en su lugar, posiblemente de otra versión. Las versiones recientes de pnpm instalan antes de `pnpm exec`, lo que escribe un lockfile en el proyecto |

Con una raíz externa, ejecuta el script directamente; ver [Generación de tipos con `sdk.root`](/es/guides/type-generation/#cuando-el-sdk-viene-de-sdkroot). `builder new schematic` no necesita el shim: regenera los tipos desde `sdk.root` por su cuenta.

### Raíz del manifiesto

Errores y advertencias de [`--manifest` / `BUILDER_MANIFEST`](/es/guides/external-collections/). Las ubicaciones en `detail` son relativas a la raíz del manifiesto, como `2 levels above the manifest root`.

| Código | Reason | Salida | Mensaje | Remedio |
|---|---|---|---|---|
| `manifest_root_unsupported_scheme` | `manifest_root_unsupported_scheme` | 2 | manifest root is not a supported location — a URL or drive letter is not accepted | Apunta `--manifest` (o `BUILDER_MANIFEST`) a un directorio local o a un archivo `project-builder.json` |
| `manifest_root_unresolvable` | `manifest_root_unresolvable` | 3 | manifest root does not resolve to a usable directory or project-builder.json file | Apúntalo a un directorio o archivo `project-builder.json` existente y legible |
| `manifest_root_untrusted` | `manifest_root_untrusted_owner` | 3 | the manifest root is owned by another user | Mueve la raíz del manifiesto bajo una ruta que te pertenezca a ti o a root |
| `manifest_root_untrusted` | `manifest_root_writable_by_others` | 3 | the manifest root itself is writable by its group or by any user | Aplica `chmod go-w` a la raíz del manifiesto para que solo su dueño pueda escribir |
| `manifest_root_untrusted` | `manifest_root_ancestor_world_writable` | 3 | a directory above the manifest root is writable by its group, or by any user without the sticky bit | Aplica `chmod o-w` (o `g-w`) a ese directorio, o mueve la raíz del manifiesto bajo un directorio en el que solo tú puedas escribir. Una raíz bajo `/tmp` cae aquí |
| `manifest_root_untrusted` | `manifest_root_is_filesystem_root` | 3 | the filesystem root cannot be named as a manifest root | Apúntalo al directorio concreto que contiene `project-builder.json` |
| `manifest_root_untrusted` | `manifest_root_is_home_directory` | 3 | your home directory cannot be named as a manifest root | Apúntalo a un directorio dentro de tu home, no al home en sí |
| `manifest_root_unsupported_command` | `manifest_root_command_unsupported` | 2 | this command does not support --manifest | `--manifest` solo se admite en `execute`, `validate`, `selection dry-run`, `info`, `describe`, `sync` y `new schematic` |
| `manifest_scoped_authoring_refused` | `manifest_scoped_authoring_refused` | 2 | new schematic refuses to author under a named external manifest root | Haz `cd` a ese directorio y ejecuta el comando (`builder new schematic` o `builder describe`) allí |
| `collection_absolute_path` | `collection_path_absolute` | 3 | a manifest-registered path must be relative to the manifest's own root | Haz que el `path` registrado sea relativo a la raíz del manifiesto |

| Advertencia | Significado |
|---|---|
| `warn_manifest_root_ambient` | La raíz del manifiesto vino de `BUILDER_MANIFEST`, no de un flag. El mensaje indica el directorio resuelto. |
| `warn_manifest_sdk_root_ignored` | El manifiesto externo declara un `sdk.root`; se ignora. El mensaje nombra el SDK que se ejecutó en su lugar, como `the global @pbuilder/sdk` o `the working directory's installed @pbuilder/sdk`. `--sdk-root` o `BUILDER_SDK_ROOT` siguen aportando el SDK cuando están definidos. |

Una ejecución que falla con `engine_native_developer_fault` y una nota sobre un *split module graph* al usar `--manifest` significa que la raíz del manifiesto, o un directorio por encima, tiene su propio `@pbuilder/sdk`. Ver [Colecciones externas](/es/guides/external-collections/#prepara-un-directorio-compartido-de-colecciones).

### `builder info`

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `info_ambiguous_registration` | 2 | registration is ambiguous | Note: resuelve la colección a un único modo de registro |
| `info_collection_not_found` | 2 | collection not found in project-builder.json | Note: verifica en `project-builder.json` el nombre de la colección registrada. Si es una biblioteca declarada que no está instalada, ejecuta `builder sync` |
| `info_invalid_factory_pointer` | 3 | schematic's factory pointer is empty or missing | Note: edita el factory de `collection.json` a `<module>#<export>` |
| `info_invalid_factory_pointer` (`path_escapes_manifest_root`) | 3 | schematic's registered path, factory module, or schema.json resolves outside the named manifest root | Note: mantén cada ruta registrada dentro de la raíz del manifiesto |
| `info_collection_definition_invalid` | 3 | collection definition not found | Fix: verifica que `collection.json` exista en la ruta registrada |
| `info_collection_definition_invalid` | 3 | collection definition could not be parsed | Note: edita `collection.json` para corregir el error de sintaxis JSON |
| `info_collection_definition_invalid` (`schematic_role_unknown`) | 3 | collection definition declares an unknown role | Fix: fija el rol en `generator`, `setup`, `teardown` o `evaluation`, o quítalo para un generador. El detalle nombra el schematic y el rol. Ver [Roles](/es/reference/project-builder-json/#roles) |
| `info_collection_definition_invalid` (`selection_metadata_incomplete`) | 3 | collection definition declares a generator without both a title and Jobs | Fix: dale al generador un título y al menos un Job, o quita su title, jobs y keywords. Ver [Metadatos de selección](/es/reference/project-builder-json/#metadatos-de-selección) |
| `info_collection_definition_invalid` (`selection_metadata_invalid`) | 3 | collection definition declares invalid selection metadata | Fix: dale al generador un título de una línea, una lista de Jobs no vacíos y distintos y una lista de keywords no vacías y distintas |
| `info_project_not_initialized` | 3 | project-builder.json not found | Fix: ejecuta `builder init` para crear `project-builder.json`; o re-ejecuta con `--manifest` (o `BUILDER_MANIFEST`) indicando un directorio que ya tenga uno |
| `info_project_not_initialized` | 3 | project-builder.json exists but could not be parsed | Note: edita `project-builder.json` para corregir el error de sintaxis JSON |
| `info_project_not_initialized` (`manifest_unreadable`) | 3 | project-builder.json exists but could not be read | Fix: verifica que `project-builder.json` sea un archivo regular que tienes permiso para leer |
| `info_schema_invalid` | 3 | schema.json is missing or could not be parsed | Note: asegúrate de que `schema.json` exista en la raíz del schematic y sea JSON válido |
| `info_schematic_not_found` | 2 | schematic not found in collection | Note: verifica en la definición de la colección el nombre del schematic registrado |

| Aviso | Cuándo |
|---|---|
| `warn_schematic_unselectable` | CLI v0.21.0 o posterior. Un generador no declara metadatos de selección, así que está registrado y es ejecutable pero nunca es seleccionable. Un único aviso por petición nombra cada uno de esos generadores con su comando: `generators without selection metadata are never selectable: <names>. Declare selection metadata with: builder describe <collection:schematic> --title "<title>" --job "<job>"`. `builder selection shortlist` también lo emite. |

### `builder describe`

CLI v0.21.0 o posterior. Un `describe` rechazado no cambia nada en disco.

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `describe_collection_not_found` | 2 | collection not found in project-builder.json | Note: verifica en `project-builder.json` el nombre de la colección registrada |
| `describe_project_not_initialized` | 3 | project-builder.json not found | Fix: ejecuta `builder init` para crear `project-builder.json` |
| `describe_schematic_not_found` | 2 | schematic not found in collection | Note: verifica en la definición de la colección el nombre del schematic registrado |
| `describe_schematic_refused` (`schematic_role_evaluation`, `schematic_role_lifecycle`) | 2 | only a generator carries selection metadata, and this is an evaluator (or a lifecycle schematic) | Note: un evaluador, setup o teardown nunca se elige para un job |
| `describe_schematic_refused` (`schematic_of_library`) | 2 | the selection metadata of an installed library's schematic is the library author's to change | Note: pide al autor de la librería que los añada |
| `describe_selection_metadata_invalid` (`selection_metadata_incomplete`) | 2 | a generator needs both a title and Jobs | Fix: pasa `--title` y al menos un `--job`, salvo que el schematic ya los declare |
| `describe_selection_metadata_invalid` (`selection_metadata_invalid`) | 2 | invalid selection metadata | Fix: da un `--title` de una línea, valores de `--job` no vacíos y distintos y valores de `--keyword` no vacíos y distintos; describe nunca vacía un campo |

### `builder selection shortlist`

CLI v0.23.0 o posterior.

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `selection_goal_job_invalid` | 2 | a Goal Job is missing or empty | Fix: pasa al menos un `--job` no vacío, uno por Goal Job |
| `selection_project_not_initialized` | 3 | project-builder.json not found | Fix: ejecuta `builder init` para crear `project-builder.json` |
| `selection_collection_definition_invalid` | 3 | collection definition not found | Fix: verifica que `collection.json` exista en la ruta registrada |
| `selection_collection_definition_invalid` | 3 | collection definition could not be parsed | Note: edita `collection.json` para corregir el error de sintaxis JSON |
| `selection_collection_definition_invalid` (`schematic_role_unknown`) | 3 | collection definition declares an unknown role | Fix: fija el rol en `generator`, `setup`, `teardown` o `evaluation`, o quítalo para un generador |
| `selection_collection_definition_invalid` (`selection_metadata_incomplete`) | 3 | collection definition declares a generator without both a title and Jobs | Fix: dale al generador un título y al menos un Job, o quita su title, jobs y keywords |
| `selection_collection_definition_invalid` (`selection_metadata_invalid`) | 3 | collection definition declares invalid selection metadata | Fix: dale al generador un título de una línea, una lista de Jobs no vacíos y distintos y una lista de keywords no vacías y distintas |

### `builder sync`

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `sync_project_not_initialized` | 3 | project-builder.json no se encuentra, no se puede interpretar o no se puede leer | Fix: ejecuta `builder init`, o corrige el archivo que nombra el mensaje |
| `sync_resolution_conflict` | 3 | ninguna versión cumple todos los requisitos del cierre | Note: alinea los rangos que nombra el fallo, en project-builder.json o eligiendo otras versiones de bibliotecas |
| `sync_registry_unavailable` | 3 | no se pudo leer un paquete de su registro | Note: revisa la red, el registro y sus credenciales en las variables `npm_config_*` y los archivos `.npmrc`, y vuelve a ejecutar `builder sync` |
| `sync_install_failed` | 3 | falló la instalación de las dependencias de un paquete en la caché | Note: vuelve a ejecutar con `--verbose` para ver la salida del gestor de paquetes |
| `sync_integrity_mismatch` | 3 | el registro sirve bytes distintos de los que fija el Lock | Note: revisa el registro del que viene el paquete; ejecuta `builder sync` solo si esperabas los bytes nuevos |
| `sync_library_own_sdk` | 3 | una biblioteca trae su propia copia del SDK: `the library "<name>" at version <v> fails the sync as bringing its own copy of the SDK` | Note: pide al autor de la biblioteca que nombre `@pbuilder/sdk` solo como peer dependency |
| `sync_lock_drift` | 3 | el Manifest y el Lock no coinciden | Fix: ejecuta `builder sync` para resolver el Manifest y reescribir `project-builder-lock.json` |
| `sync_setup_pending` | 3 | the Lock is incomplete: a setup is still pending | Fix: ejecuta `builder sync` para ejecutar los setups pendientes y registrarlos en `project-builder-lock.json` |
| `sync_setup_failed` | 3 | a library setup failed | Note: no se escribió nada y el Lock no registra ningún setup de este sync; corrige el setup o la biblioteca y vuelve a ejecutar `builder sync` |
| `sync_lock_write_failed` | 3 | no se pudo escribir project-builder-lock.json | Fix: comprueba que puedes escribir `project-builder-lock.json` junto a `project-builder.json` |
| `sync_package_invalid` | 3 | un paquete del cierre trae metadatos que sync no puede usar | Note: pide al autor del paquete que corrija su `package.json` o `project-builder.json` |
| `sync_sdk_not_required` | 3 | nada en el workspace ni en su cierre requiere el SDK, así que el Lock no tiene un SDK que fijar | Fix: declara `@pbuilder/sdk` en el `package.json` del workspace, o define `sdk.version` en `project-builder.json` |
| `sync_workspace_sdk_invalid` | 3 | no se puede usar el requisito de SDK del workspace | Fix: haz que el requisito en `package.json`, o `sdk.version`, sea una versión o un rango de comparadores `>=`, `>`, `<=`, `<`, `=`, `^` o `~` |

Los códigos de dialectos, como `sync_dialect_fails_fixture` y `sync_local_dialect_changed`, están en [Sync y el Lock](/es/guides/sync-and-the-lock/#errores-que-puedes-ver). Los errores de bibliotecas están en [Usar y publicar schematics de bibliotecas](/es/guides/library-schematics/#errores-que-puedes-ver).

### `builder add` y `builder remove`

Ambos comandos devuelven los códigos `sync_*` de [`builder sync`](#builder-sync), después de devolver el Manifest a como estaba. Sus códigos propios:

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `add_spec_differs` | 3 | the library is already declared at another version spec | Fix: edita la declaración en `project-builder.json` y ejecuta `builder sync`, o vuelve a ejecutar `builder add` con `--force` |
| `remove_not_declared` | 2 | the library is not declared in the Manifest | Note: revisa el nombre del paquete contra los `externals` de `project-builder.json` |
| `invalid_input` | 2 | el argumento no es `<library>` ni `<library>@<version>`, la versión no es una versión ni un rango, o otra colección o alias ya usa el nombre | Note: escribe una biblioteca y una versión válidas, o renombra el otro nombre |

Consulta [Agregar y quitar bibliotecas](/es/guides/add-and-remove-libraries/#errores-que-puedes-ver).

### `builder validate`

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `execute_inline_conflict`, `execute_inline_source_empty` | 2 | `builder validate --inline` da los mismos dos errores que `builder execute --inline` | Note: consulta la tabla de [`builder execute`](#builder-execute). `validate` no tiene códigos propios para `--inline` |
| `validate_findings` | 6 | the evaluation reported N finding(s) with the severity error | Note: un hallazgo con fix nombra el schematic que lo corregiría |
| `validate_drift` | 6 | drift: the generator's Dry Run plans N operation(s) | Note: el Plan es la corrección: ejecuta el generador con `builder execute` y las mismas entradas para aplicarlo |
| `validate_no_evaluators` (CLI v0.44.0) | 3 | there is no evaluator to run: neither the local collections nor the externals of the Manifest hold one. Con un grupo (CLI v0.49.1 o posterior): `there is no evaluator to run: "<group>" holds none` | Fix: agrega un evaluador con `builder new schematic --role=evaluation`, o instala con `builder add` una biblioteca que traiga uno |
| `validate_fetch_evaluator_required` (CLI v0.48.0) | 2 | builder validate --fetch runs only evaluators: the schematic is a generator | Fix: nombra un evaluador de la biblioteca, o nombra solo la biblioteca para ejecutar todos los evaluadores que trae |
| el código de la primera evaluación fallida (CLI v0.20.1) | la familia de ese código | `the evaluation "<name>" could not run: <message>`, o `N evaluations could not run: "<name>", ...` | Note: sin argumento posicional, `result` conserva los hallazgos de las evaluaciones que corrieron, y `error.evaluations` lista cada evaluación fallida con su propio error |

| Aviso | Cuándo |
|---|---|
| `warn_fix_schematic_unresolved` | CLI v0.20.1 o posterior. El `fix` de un hallazgo nombra un schematic que no se resuelve en el Manifest: `a finding's fix names the schematic "<name>", which does not resolve in the Manifest`. El hallazgo se informa sin cambios. |

### Comprobaciones de los ajustes de dialecto

CLI v0.53.0 o posterior. Estas comprobaciones leen `settings.dialects` y `settings.overrides` antes de que empiece cualquier Run. `builder execute` y `builder validate` las ejecutan en su preflight, `builder new schematic` las ejecuta sin las comprobaciones que leen archivos del workspace ni el mínimo de versión del SDK, y `builder sync` las ejecuta contra el Lock que va a escribir. Un rechazo detiene el comando antes de escribir nada. Ver [Configurar cómo un dialecto lee tus archivos](/es/guides/dialect-settings/) y [`settings.dialects`](/es/reference/project-builder-json/#settingsdialects).

Cada rechazo es `invalid_input`, código de salida 2, en la operación `config.dialect_settings`. Su mensaje empieza con el nivel que contiene el ajuste y dos puntos: `the workspace Manifest: `, `the override at position <n>: ` (contado desde 1), `the Collection definition of "<collection>": ` o `the schematic "<name>" of the collection "<collection>": `. El remedio es siempre `Fix: fix the dialect settings in project-builder.json or in the Collection definition; docs/dialect-settings.md lists every setting and where it is written`. Los marcadores van entre corchetes angulares.

| Qué rechaza la CLI | Mensaje tras el nivel | Fix |
|---|---|---|
| una clave bajo `settings.dialects` que no nombra ningún dialecto | `settings.dialects names the dialect "<dialect>", which is neither one of the SDK nor one declared in dialects; the known dialects are <list>` | corrige la ortografía, o declara el dialecto en `dialects` |
| un ajuste que el dialecto no declara | `the dialect "<dialect>" declares no setting "<setting>"; it declares <list>` | usa un ajuste de la lista, o quítalo |
| un valor fuera de los valores permitidos | `the setting "<setting>" of the dialect "<dialect>" is <value>, which is not one of the allowed values: <values>` | elige un valor permitido |
| un valor de tipo incorrecto | `the setting "<setting>" of the dialect "<dialect>" must be a <type>, not <value>` | escribe un valor de ese tipo |
| un ajuste de lectura bajo `react`, `angular` o `nestjs` | `the setting "<setting>" is refused under the composed dialect "<dialect>": reading settings belong to its base dialect "<base>", so write it under "<base>"` | escríbelo bajo el dialecto base |
| un ajuste bajo un dialecto definido por un autor que no declara schema | `the dialect "<dialect>" takes no settings, since it declares no settings schema` | quita el ajuste, o añade un schema al dialecto |
| `tsconfig` en una definición de colección o en una entrada de schematic | `the setting "<setting>" of the dialect "<dialect>" names a file of the workspace, so it belongs to the workspace Manifest; set it in settings.dialects or settings.overrides of project-builder.json` | muévelo a `project-builder.json` |
| `settings.overrides` en una definición de colección o en una entrada de schematic | `overrides belong to the workspace Manifest: remove settings.overrides here and write it in project-builder.json` | muévelo a `project-builder.json` |
| `autoInstall`, `conflictPolicy`, `depValidation`, `schematicCollections` o `schematicsRoot` en una definición de colección o en una entrada de schematic | `the setting "<key>" is taken only by the workspace Manifest, the level that takes it; remove it here and write it in project-builder.json` | mueve la clave a `project-builder.json` |
| un `settings.dialects` que no es un objeto de objetos | `settings.dialects must be an object that holds, for each dialect, an object of its settings` | corrige la forma |
| un `settings.overrides` que no es una lista | `settings.overrides must be a list of entries, each with files and dialects` | corrige la forma |
| un override que no es un objeto | `the override at position <n> must be an object with files and dialects` | corrige la entrada |
| un override sin `files` | `the override at position <n> has no files; list at least one pattern` | indica al menos un patrón |
| un patrón de override vacío, absoluto o que sale del workspace | `the override at position <n> has the pattern "<pattern>", which <reason>` | escribe un patrón relativo dentro del workspace |
| la ruta de un archivo de ajustes que es absoluta o sale del workspace | `the setting "<setting>" of the dialect "<dialect>": the path "<path>" is absolute or leaves the workspace; write it relative to the workspace root` | escribe una ruta relativa al workspace |
| un archivo de ajustes que no existe o no se puede leer | `the setting "<setting>" of the dialect "<dialect>": the file "<path>" cannot be read: <cause>` | escribe la ruta de un archivo que exista |
| un archivo de ajustes que no se interpreta | `the setting "<setting>" of the dialect "<dialect>": the file "<path>" does not parse as JSON: <cause>` | corrige el JSON |
| un archivo de ajustes cuyo `extends` relativo no existe | `the setting "<setting>" of the dialect "<dialect>": the extends "<extends>" of the file "<file>": the file "<file>" extends "<extends>", which cannot be read: <cause>` | restaura el archivo o corrige el `extends` |
| un ajuste con un SDK anterior a 0.31.0 (comprobación del workspace) | `the setting "<setting>" of the dialect "<dialect>" needs @pbuilder/sdk 0.31.0 or later, the first whose runner takes dialect settings, and the workspace resolves <version>; raise the SDK requirement or remove the setting` | sube el requisito del SDK o quita el ajuste |
| un ajuste que llega a un Run con un SDK anterior a 0.31.0 (por ejemplo uno de la definición de colección de una biblioteca) | `a dialect setting needs @pbuilder/sdk 0.31.0 or later, the first whose runner takes dialect settings, and the Run resolves <version>; raise the SDK requirement or remove the setting` | sube el requisito del SDK o quita el ajuste |
| un ajuste bajo un dialecto definido por un autor con un SDK anterior a 0.32.0 | `the dialect "<dialect>" takes no settings on @pbuilder/sdk <version>: its settings schema is read from SDK 0.32.0 or later, the first whose runner reports settings schemas; raise the SDK requirement or remove the settings of "<dialect>"` | sube el requisito del SDK o quita los ajustes |

El rechazo de un dialecto definido por un autor con un SDK anterior a 0.32.0 y el de un ajuste que la versión fijada de un dialecto ya no declara también son `invalid_input` en `config.dialect_settings`, sin el nivel delante del mensaje. El segundo dice: `the version <version> of the dialect "<dialect>" that the workspace pins no longer declares the setting "<setting>"; remove the setting or pin a version that declares it`. Lo emiten `builder sync` y el preflight de `builder execute`; quita el ajuste o fija una versión que lo declare.

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `sync_dialect_describe_failed` | 3 | `the settings the dialect "<dialect>" declares could not be read: <runner line>`. La línea del runner es la del propio runner, tal como la informó. Cuando el runner responde algo que no es un schema de ajustes, la línea es `the runner reported settings that are not a settings schema` | Note: `builder sync` pidió al runner del SDK que cargara un dialecto definido por un autor y leyera su schema de ajustes, y no pudo. No se escribe ningún Lock. Corrige el dialecto para que cargue y vuelve a ejecutar `builder sync` |

| Advertencia | Significado |
|---|---|
| `warn_library_workspace_setting` | Una biblioteca instalada contiene `settings.dialects` o `settings.overrides` en su propio Manifest, porque se publicó sin el build de producción o se editó después: `the library "<name>" holds <key> in its own Manifest, which is ignored: the settings of the workspace that runs it apply`. `<key>` es, por ejemplo, `settings.dialects.typescript.tsconfig` o `settings.overrides`. Una advertencia por biblioteca y clave. El comando continúa con los ajustes de tu workspace. Pide al autor de la biblioteca que publique con el build de producción, que quita ambas claves. |

### Comprobaciones de requisitos

CLI v0.57.0 o posterior. Estas comprobaciones leen el `requires` de cada entrada de schematic. `builder new schematic`, `builder sync` y el preflight de `builder execute` y `builder validate` comprueban las entradas al registrar. El preflight comprueba además que el workspace puede cumplir el requisito de cada schematic raíz, y rechaza una Run que lleva un requisito a un SDK anterior a 0.36.0. Un rechazo detiene el comando antes de que empiece cualquier Run y antes de escribir nada. Ver [Requerir tipos a un dialecto](/es/guides/dialect-requirements/) y [Requisitos](/es/reference/project-builder-json/#requisitos).

Cada rechazo es `invalid_input`, código de salida 2, en la operación `config.requires`. El remedio es siempre ``Fix: fix `requires` in the Collection definition entry; docs/requires.md says what it may hold``, y el mensaje nombra la corrección concreta. Los marcadores van entre corchetes angulares.

| Qué rechaza la CLI | Mensaje | Fix |
|---|---|---|
| una clave de `requires` que no nombra ningún dialecto | `the schematic "<name>" of the collection "<collection>": requires names the dialect "<dialect>", which is neither one of the SDK nor one declared in dialects; the known dialects are <list>` | corrige la ortografía, o declara el dialecto en `dialects` |
| una capacidad que el dialecto no ofrece | `the schematic "<name>" of the collection "<collection>": requires the capability "<capability>" of the dialect "<dialect>", which the dialect does not offer; it offers <list>`. La lista es `types` para `typescript` y `none` para cualquier otro dialecto | usa una capacidad que el mensaje lista, o quita la entrada |
| un `requires` que no es un objeto de listas de strings | `the schematic "<name>" of the collection "<collection>": requires is <value>; write an object whose keys are dialect names and whose values are lists of capabilities, such as { "typescript": ["types"] }` | escribe el objeto que muestra el mensaje |
| falta el `tsconfig`, o un `extends` relativo suyo | `the schematic "<collection>:<schematic>" requires the capability "types" of the dialect "typescript", and the workspace cannot meet it: the file "<path>" cannot be read: <cause>; add the file, or point settings.dialects.typescript.tsconfig at the tsconfig the project uses`. Para un `extends`: `the file "<file>" extends "<extends>", which cannot be read: <cause>` en lugar del primer motivo | añade el archivo, o apunta `settings.dialects.typescript.tsconfig` al que usa el proyecto |
| el `tsconfig` no se analiza | el mismo inicio, y después `the file "<path>" does not parse as JSON: <cause>; add the file, or point settings.dialects.typescript.tsconfig at the tsconfig the project uses` | corrige el JSON |
| una dependencia del `package.json` de la raíz del workspace no tiene carpeta bajo `node_modules` | el mismo inicio, y después `the dependency "<name>" is not installed (there is no folder for it under node_modules); install the dependencies with the package manager, such as npm install` | instala las dependencias |
| el `package.json` de la raíz del workspace no se analiza | el mismo inicio, y después `package.json does not parse as JSON: <cause>; fix the package.json` | corrige el archivo |
| una Run que lleva un requisito a un SDK anterior a 0.36.0 | ``a schematic that declares `requires` needs @pbuilder/sdk 0.36.0 or later, the first whose runner takes requirements, and the Run resolves <version>; raise the SDK requirement or remove `requires` `` | sube el requisito del SDK, o quita `requires` |

La comprobación del workspace va antes que la del SDK, así que un workspace que no puede cumplir el requisito se rechaza por ese motivo en cualquier SDK. En `builder validate`, un rechazo de la comprobación del workspace termina la validación en `error`. Solo se comprueban los schematics raíz.

Un factory que llama a `.types()` sin la declaración lo rechaza el SDK, no la CLI, con `RequirementNotDeclaredError` de `@pbuilder/sdk/commons`: `the schematic "<schematic>" did not declare the requirement "types" of the dialect "typescript" — add { "typescript": ["types"] } to the "requires" of its entry in the Collection definition`. Un factory que lo captura sigue adelante, y uno que no lo captura falla.

| Advertencia | Significado |
|---|---|
| `warn_modules_without_types` | CLI v0.57.0 o posterior. Una Run construyó el programa con tipos y algunos módulos se resolvieron a `any` porque no incluyen tipos: `these modules ship no types, so their types resolve to any and the schematic may have checked less than expected: <module>, <module>`. Una advertencia para toda la Run, cada módulo una vez. Nunca hace fallar la Run y nunca cambia el resultado de `builder validate`. Una Run que resolvió todos los módulos, o que nunca construyó el programa, no muestra ninguna. |

### Comprobaciones de la definición de colección

CLI v0.58.0 o posterior. El SDK publica un schema cerrado para la definición de colección, y la CLI comprueba la misma lista de claves al registrar. Ver [El schema de la definición de colección](/es/guides/collection-definition-schema/).

| Advertencia | Significado |
|---|---|
| `warn_collection_definition_unknown_key` | Una definición de colección, en el Manifest o en un `collection.json`, contiene una clave que ninguna regla le da. La clave se conserva y el registro continúa. Una advertencia por cada clave. El mensaje nombra la clave y su lugar: `the key "<key>" of the collection <collection> is not part of the Collection definition; it is kept, and an editor that reads the schema flags it`, o `the key "<key>" of the schematic <collection>:<schematic> is not part of the Collection definition; it is kept, and an editor that reads the schema flags it`. `builder new schematic`, `builder info` y `builder execute` la informan. Corrección: renombra la clave a la que querías, o bórrala. |

`builder new schematic` rechaza una colección cuyas entradas declaran un valor que la CLI no puede aceptar, como ya hacía `builder execute`. El error es `new_collection_refused` con motivo `manifest_unparseable`, código de salida 2, el mensaje `the collection's definition could not be parsed` y el remedio `fix collection.json, then run builder new schematic again`. El detalle nombra el schematic. Una entrada incorrecta rechaza la colección entera, y se informa de la primera por orden de nombre.

| Qué contiene una entrada | Detalle |
|---|---|
| un `role` fuera de los cuatro | `schematic "<name>" declares the role "<value>"; a role is generator, setup, teardown or evaluation` |
| un generador sin `title` y `jobs` a la vez | `schematic "<name>": a generator needs both a title and Jobs` |
| un `jobs` que no es una lista de strings | `schematic "<name>": jobs must be a list of strings` |
| una keyword declarada dos veces | `schematic "<name>": the keyword "<keyword>" is declared twice` |
| un campo de tipo incorrecto, como un `hidden` que no es booleano | sin detalle |

### Motor

| Código | Salida | Mensaje | Remedio |
|---|---|---|---|
| `engine_not_found` | 5 | schematics engine binary not found | Fix: instala la CLI de Angular Schematics: `npm install -g @angular-devkit/schematics-cli` |
| `engine_native_commit_mode_unsupported` | 5 | the native engine adapter does not support this commit mode | Note: modos de commit soportados: `always`, `never` |
| `engine_native_developer_fault` | 5 | native engine execution failed due to a developer-facing fault in the schematic or its inputs | Note: revisa las escrituras de archivos y las entradas del schematic para encontrar la causa subyacente |
| `engine_native_invalid_factory_url` | 5 | factory URL is empty or malformed | Note: esto indica un defecto interno de cableado en la resolución del factory pointer |
| `engine_native_invalid_plan` | 5 | execute request has no pre-flight plan | Note: esto indica un defecto interno de cableado — el pre-flight debe ejecutarse antes del adaptador del motor nativo |
| `engine_native_invalid_sdk_anchor` | 5 | execute plan has no resolved SDK location | Note: esto indica un defecto interno de cableado — el pre-flight debe ejecutarse antes del adaptador del motor nativo |
| `engine_native_provisioning_failed` | 5 | the native engine's runtime could not be provisioned | Note: verifica el acceso a la red, el espacio en disco y la verificación de binarios para el runtime del motor nativo |
| `engine_native_system_fault` | 5 | native engine system fault | Note: esto indica una falla de sistema del lado del motor — re-ejecuta y repórtala si persiste |
| `engine_native_workspace_inconsistent` | 5 | the workspace may be partially written and is in an inconsistent state | Note: inspecciona el workspace manualmente antes de re-ejecutar esta operación |
| `engine_spurious_cancellation` | 5 | engine reported a cancellation with no genuine signal behind it | Note: esto indica un defecto del lado del motor — re-ejecuta y repórtalo si persiste |
| `engine_stream_ended_without_terminal` | 5 | engine event stream ended without a terminal event | Note: esto indica un defecto del lado del motor — re-ejecuta y repórtalo si persiste |

#### Fallos de un factory

Cuando un factory lanza un error o devuelve un Result no válido, el error es `engine_native_developer_fault` (razón `schematic_developer_fault`, salida 5). Su `runner_note` dice `factory at <folder> failed: <message>`, con `<folder>` relativo a la raíz del workspace, y su `log_path` nombra el log del runner. Un factory cuyo paquete está fuera del workspace se nombra `factory <collection:schematic>` cuando el runner recibió su nombre, y si no solo `factory`; desde la CLI v0.22.0, un generador raíz recibe su nombre cuando el SDK instalado es 0.20.0 o posterior, y los runners desde el SDK 0.23.0 lo usan. Con `@pbuilder/sdk` 0.23.0, estos son los mensajes que tienen que ver con evaluaciones y schematics invocados:

| `<message>` | Causa | Remedio |
|---|---|---|
| `invalid Result: Result is undefined` | Una evaluación no devolvió nada | Fix: devuelve `{ items }`, `{ items: [] }` cuando no hay hallazgos |
| `invalid Result: Result.items[0].source is set by the SDK, and a finding may not set it` | Un hallazgo fijó `source` | Fix: quita `source` |
| `invalid Result: Result.items[0].path is undefined` | Un hallazgo tiene `path: undefined` | Fix: omite la clave `path` |
| `invalid Result: the factory declares no Result in schema.json but returned a value` | Un generador devolvió un valor sin declarar `result` en `schema.json` | Fix: declara el Result, o no devuelvas nada |
| `the collection "<c>" has no schematic "<s>"; check the name, or invoke a schematic the collection declares` | `invoke` de un schematic que la colección no tiene, incluida una entrada inline | Fix: corrige el nombre, o registra el schematic como entrada de ruta o en un `collection.json` |
| `the collection "<c>" is not declared in the Manifest of this schematic's library; declare it, or invoke a collection the library declares` | `invoke` de una colección que el Manifest no define | Fix: declara la colección, o corrige el nombre |
| `the child schematic "<c:s>" failed (<reason>): <detail>` | El hijo invocado falló | Note: cuando `<detail>` es `the child schematic failed`, el mensaje propio del hijo está en el log del runner |
| `the invoke would exceed the limit of 32 nested schematics on this run's stack; nothing ran` | El invoke anidaría un schematic número 33 | Fix: corta la recursión |
| `this engine cannot invoke a child schematic; upgrade the Project Builder CLI` | La CLI es anterior a v0.20.0 | Fix: actualiza la CLI |
| `invalid params` | `invoke` recibió un nombre que no es `collection:schematic`, o entradas que no son un objeto | Fix: pasa un nombre calificado y un objeto |
| `invoke failed` | Cualquier otro fallo del motor durante un invoke, como un archivo de factory de `collection.json` que no existe | Fix: comprueba el archivo de factory del hijo |

Consulta [Invocar otro schematic](/es/guides/invoke/#cuando-un-invoke-falla) para ver el comportamiento completo.

#### Una lectura que supera el límite de lectura

La lectura de un archivo que supera el límite de lectura de 8 MiB del motor (motor v0.16.0, incluido en la CLI v0.24.0) se rechaza con `ReadTooLargeError` de `@pbuilder/sdk/commons` (SDK 0.24.0). Si se captura, el Run sigue. Si no, hace fallar el factory, el Run no escribe nada y el comando sale con el código 5.

Con la CLI v0.26.0 (motor v0.17.0) y `@pbuilder/sdk` 0.26.0 o posterior, el error es `execute_read_ceiling_exceeded` (razón `schematic_developer_fault`, capa `engine`), tanto en `builder execute` como en `builder validate`. Su mensaje nombra la ruta, el tamaño y el límite: `the schematic read the file "big.txt", 9000051 bytes, over the read ceiling of 8388608 bytes, and did not catch the refusal`. Su sugerencia dice `catch the read refusal in the schematic and skip the file, or read a smaller file`, y su `runner_note` y su `log_path` se rellenan como en cualquier fallo de un factory.

Con una CLI o un SDK anteriores, el error es `engine_native_developer_fault`, y la nota del runner lleva este mensaje:

| `<message>` | Causa | Remedio |
|---|---|---|
| `the file "<path>" is <size> bytes, over the read limit of 8388608 bytes` | Una lectura de un archivo de más de 8 MiB que el factory no capturó | Fix: captura `ReadTooLargeError` y salta o informa el archivo. Ver [Archivos que superan el límite de lectura](/es/guides/evaluations/#archivos-que-superan-el-límite-de-lectura) |

Por ejemplo: `factory at bench/read-cost failed: the file "src/domain/bench/big.ts" is 9000051 bytes, over the read limit of 8388608 bytes`. La nota del runner conserva este texto también desde la CLI v0.26.0. El SDK 0.24.0 y posteriores necesitan la CLI v0.24.0 o posterior; un motor anterior limita una lectura a 1 MiB y un frame a 4 MiB.

Un schematic hijo que falla por una lectura sin capturar llega a su padre como el fallo de un hijo, `the child schematic "<c:s>" failed (<reason>): <detail>`. Un padre que no lo captura falla con `engine_native_developer_fault`, no con `execute_read_ceiling_exceeded`. Ver [Cuando nada captura la lectura](/es/guides/evaluations/#cuando-nada-captura-la-lectura).
