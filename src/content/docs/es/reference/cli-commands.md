---
title: Comandos de la CLI
description: El catálogo completo de comandos de la CLI builder, sus argumentos, flags y ejemplos de uso.
sidebar:
  order: 1
---

El binario `builder` es el punto de entrada de cara al usuario de Project Builder: parsea comandos, valida la entrada y orquesta los motores de schematics. Esta página cataloga cada comando registrado. Si todavía no has instalado la CLI, comienza por la [guía de instalación](/es/getting-started/installation/).

Ejecuta `builder --help` para ver el listado de nivel superior, o `builder <command> --help` para el uso específico de cada comando. `builder --version` imprime la versión del binario.

## Resumen de comandos

| Comando | Alias | Estado | Propósito |
|---|---|---|---|
| [`builder init`](#builder-init) | — | Disponible | Inicializar un workspace de Project Builder en el repositorio actual |
| [`builder execute`](#builder-execute) | `e`, `g`, `generate` | Disponible | Ejecutar un schematic contra un workspace de proyecto existente |
| [`builder new schematic`](#builder-new-schematic) | `s` | Disponible | Crear un nuevo schematic en el workspace |
| [`builder new collection`](#builder-new-collection) | `c` | Disponible | Crear una nueva colección en el workspace |
| [`builder info`](#builder-info) | — | Disponible | Inspeccionar las colecciones y schematics registrados del proyecto y los de sus bibliotecas declaradas |
| [`builder describe`](#builder-describe) | — | Disponible | Fijar el título, los jobs, las keywords y la descripción por los que se elige un generador |
| [`builder selection shortlist`](#builder-selection-shortlist) | — | Disponible | Listar los generadores de las colecciones locales y de las bibliotecas declaradas que cubren al menos uno de los jobs de un objetivo |
| [`builder add`](#builder-add) | — | Disponible | Declarar una biblioteca externa en el Manifest y sincronizarla |
| [`builder remove`](#builder-remove) | — | Disponible | Quitar una biblioteca externa del Manifest y sincronizar |
| [`builder sync`](#builder-sync) | — | Disponible | Resolver lo que declara el Manifest y escribir el Lock |
| [`builder validate`](#builder-validate) | — | Disponible | Comprobar que el workspace está alineado con sus schematics |
| [`builder mcp`](#builder-mcp) | — | Disponible | Servir cada comando como herramienta MCP por stdio, y escribir la entrada del servidor en los clientes de IA |

## Flags globales

Estos flags persistentes son aceptados por todos los comandos:

| Flag | Valores | Efecto |
|---|---|---|
| `--output` | `pretty`, `json` | Formato de salida: `pretty` (legible para humanos) o `json`, un sobre `{result, error, warnings}` en stdout para CI, pipes y agentes de IA. Por defecto: autodetección según la terminal. |
| `--theme` | `light`, `dark`, `auto` | Esquema de color de la terminal. Por defecto `auto`, que se resuelve desde la variable de entorno `BUILDER_THEME` o por detección de la terminal. |
| `--verbose` | booleano | Imprime la salida de diagnóstico completa (sanitizada) para fallas de subprocesos/motores y habilita líneas de log de nivel debug (solo en modo texto). |
| `--help` | booleano | Muestra la ayuda del comando. |
| `--version` | booleano | Imprime la versión de la CLI (solo en el comando raíz). |

Convenciones de flags booleanos: `--flag` significa `true`, `--no-flag` significa `false`, y `--flag=value` establece el valor explícito.

Consulta [Salida y errores de la CLI](/es/reference/cli-output-and-errors/) para ver cómo `--output`, `--theme` y `--verbose` determinan lo que imprime la CLI, y para el contrato de códigos de salida.

---

## `builder init`

Inicializa un workspace de Project Builder en un repositorio existente. Se ejecuta solo en la CLI y no invoca ningún motor de schematics.

### Sinopsis

```sh
builder init [directory] [flags]
```

`directory` es opcional. Cuando se omite, `init` opera sobre el directorio de trabajo actual. El directorio elegido se toma de forma literal: `init` **no** sube por el sistema de archivos buscando `.git` o `package.json`.

### Qué hace

Un `init` exitoso produce:

1. **`project-builder.json`** en la raíz del proyecto, el archivo ancla del workspace (schema v1). Su `$schema` es la ruta, relativa al archivo, del `schemas/project-builder.schema.json` de la raíz del SDK que resuelve, como `./node_modules/@pbuilder/sdk/schemas/project-builder.schema.json`. Si aún no hay raíz del SDK, contiene esa ruta para el SDK que instala `init`, y `init --force` conserva el `$schema` de un archivo existente (CLI v0.58.0 o posterior). Ver [El schema de la definición de colección](/es/guides/collection-definition-schema/#apunta-un-archivo-a-su-schema).
2. **`schematics/.gitkeep`**, una carpeta esqueleto para la autoría de schematics locales (que luego completa `builder new schematic`).
3. **`.claude/skills/pbuilder/`**, el conjunto de artefactos de skill de IA incluido: `SKILL.md` (router) más `use.md`, `choose.md`, `create.md`. Se escribe solo para un workspace que usa Claude Code: uno con un directorio `.claude/` o un archivo `CLAUDE.md`, o cuando pasas `--agent claude-code`. Para cualquier otro workspace `init` no escribe archivos de skill. Un refresco con `--force` encuentra el directorio `.claude/` que escribió antes y conserva la skill.
4. **Un bloque de referencia delimitado en `AGENTS.md`** (preferido) o `CLAUDE.md`, idempotente y exacto línea a línea. `init` lo escribe en `AGENTS.md` cuando ese archivo existe, en `CLAUDE.md` cuando solo existe ese, y en un `AGENTS.md` nuevo cuando no existe ninguno. El bloque nombra `.claude/skills/pbuilder/SKILL.md` cuando `init` escribió la skill, y el comando de instalación de abajo cuando no la escribió.
5. **Configuración de `package.json`**: `devDependencies["@pbuilder/sdk"]` y una entrada `scripts["generate:types"]`, cada una agregada solo cuando falta su clave. Ver [Ediciones de `package.json`](#ediciones-de-packagejson).

Todo `init` que da guía (es decir, sin `--no-skill`) también informa `npx skills add Project-Builder-Schematics/project-builder-skills@v<version>`, donde `<version>` es la versión de la CLI que se ejecuta, en su salida de texto y como `install_command` en el resultado JSON. El comando instala la misma skill para cualquier agente, y `init` lo informa haya escrito o no la skill de Claude Code. Ver [Usar Project Builder con agentes de IA](/es/guides/ai-agents/#instalar-la-skill-para-otro-agente). Para que el agente respete tus reglas de arquitectura, consulta [¿Cómo hago que los agentes de IA respeten nuestras reglas de arquitectura?](/es/guides/agents-follow-architecture-rules/).

Después de las escrituras, `init` invoca el gestor de paquetes detectado para instalar el SDK (con un timeout de 120 segundos), salvo que se indique `--no-install` o `--no-sdk-dependency`. `init` nunca hace preguntas salvo que pases `--interactive`: con él, en una terminal y sin `--mcp`, pregunta por la configuración del servidor MCP. Con `--mcp=yes`, o con un sí a esa pregunta, `init` hace la misma configuración que [`builder mcp install`](#builder-mcp) para el proyecto: escribe la entrada del servidor en el archivo de proyecto de cada cliente de IA que encuentra en tu directorio personal y reporta esos archivos como `mcp` en el resultado JSON. Si no encuentra ningún cliente, muestra el comando que inicia el servidor y un bloque `mcpServers` para pegar, como `mcp_print`, y `init` termina bien igualmente. Un archivo de cliente que `init` no puede leer ni escribir tampoco lo hace fallar: `init` emite la advertencia `warn_mcp_install_failed`, conserva las entradas que escribió y muestra el bloque. Con `--dry-run`, `mcp` lista los archivos de los clientes que una ejecución real crearía o actualizaría.

Las salidas se escriben en el orden anterior. Si un paso posterior falla, las salidas anteriores quedan en disco, porque no hay rollback de todo el `init`. Corrige la causa y vuelve a ejecutar con `--force`.

### Ediciones de `package.json`

`init` agrega dos entradas a `package.json`:

| Entrada | Valor |
|---|---|
| `devDependencies["@pbuilder/sdk"]` | `>=0.1.0` |
| `scripts["generate:types"]` | Un bucle de shell que ejecuta `pbuilder-codegen` una vez por cada `schema.json` bajo `schematics/`, omitiendo los árboles de plantillas `files/` |

La edición es aditiva y sin pérdidas:

- **Solo se agregan las claves que faltan.** Una versión del SDK que ya fijaste, o tu propio script `generate:types`, nunca se sobrescribe.
- **Los bytes existentes se conservan.** Las entradas nuevas se insertan en el archivo tal como está: la indentación, los tabs, los finales de línea CRLF y el orden de claves en el resto del archivo no cambian, y las líneas insertadas siguen el estilo circundante. Si `package.json` no existe, `init` crea uno mínimo.
- **Si no hay nada que agregar, el contenido queda idéntico.** Cuando ambas entradas ya existen, el contenido del archivo queda idéntico byte a byte. `init` igualmente escribe el archivo, así que no asumas que queda intacto en disco (por ejemplo, su fecha de modificación).
- **Si no se solicita ninguna entrada, `package.json` no se toca.** Con `--no-sdk-dependency` (y su `--skip-types-script` heredado), `init` no lo lee, no lo crea y no lo escribe. `--no-skill` no cambia esto.

`init` valida los campos que va a editar:

- Un campo `devDependencies` o `scripts` presente que no sea un objeto de strings (incluido `"scripts": null`) es inválido, no un mapa vacío. `init` se detiene con [`invalid_input`](/es/reference/cli-output-and-errors/#builder-init) (`package.json scripts field is not a valid string map`) y no modifica `package.json`. Corrige el campo y vuelve a ejecutar. Cada campo se valida solo cuando se solicita su entrada.
- Un `package.json` que no es JSON válido falla de la misma forma.
- Un documento cuya raíz es `null` se trata como un objeto vacío.

Estas garantías cubren la edición de la propia CLI. El paso de instalación posterior, y cualquier instalación que ejecutes después, pertenece a tu gestor de paquetes, que puede reescribir `package.json` y el lockfile por su cuenta. Usa `--no-install` para separar ambas cosas.

### Flags

| Flag | Efecto |
|---|---|
| `--force` | Re-ejecutar sobre un proyecto existente: `project-builder.json` se lee y fusiona (`collections`, `externals`, `dialects`, `settings` y las claves desconocidas se preservan; una clave `dependencies` se mueve a `externals`), mientras que el conjunto de artefactos de skill y el bloque marcador se regeneran. |
| `--dry-run` | Previsualizar cada operación planificada sin escribir ningún archivo. |
| `--json` | Igual que `--output=json`: imprime el sobre JSON. Se combina con `--dry-run` para obtener un plan estructurado completo. |
| `--interactive` | Preguntar por la configuración de MCP cuando no se indica `--mcp`. Necesita una terminal; sin ella, `init` no pregunta nada. |
| `--non-interactive` | Obsoleto. `init` no es interactivo por defecto, así que el flag solo imprime la advertencia `warn_non_interactive_deprecated`. No se puede combinar con `--interactive`. |
| `--package-manager=<npm\|pnpm\|yarn\|bun>` | Sobrescribir la detección del gestor de paquetes. Por defecto: detección por lockfile (pnpm > yarn > bun > npm) con `npm` como fallback. |
| `--no-install` | Omitir únicamente el paso de instalación del gestor de paquetes. Las entradas solicitadas de `package.json` igual se agregan; ejecuta la instalación manualmente más tarde. |
| `--no-sdk-dependency` | No agregar `@pbuilder/sdk` a `devDependencies` y no ejecutar la instalación. Las entradas existentes se preservan, nunca se eliminan. Su valor también es el valor por defecto de `--skip-types-script`. Ver [Evaluar sin adoptar el SDK](/es/guides/evaluate-without-sdk/). |
| `--skip-types-script` | No agregar el script `generate:types`. Si se omite, toma el valor de `--no-sdk-dependency`; un valor explícito, como `--skip-types-script=false`, siempre prevalece. |
| `--agent=claude-code` | Escribe la skill de Claude Code aunque el workspace no tenga un directorio `.claude/` ni un `CLAUDE.md`. `claude-code` es el único valor aceptado: cualquier otro falla con `init_agent_unsupported` antes de escribir nada, y la sugerencia nombra `npx skills add Project-Builder-Schematics/project-builder-skills`. Combinado con `--no-skill` falla con `invalid_input`, porque ambos se contradicen. |
| `--no-skill` | Omite solo la guía para agentes: el conjunto de artefactos de skill, el comando de instalación del reporte y el bloque de referencia en AGENTS/CLAUDE. La dev-dependency del SDK y `generate:types` siguen a `--no-sdk-dependency`, la instalación sigue a `--no-install` y MCP sigue a `--mcp`. Las versiones anteriores también omitían la dev-dependency del SDK con `--no-skill`, así que un script que ejecutaba `builder init --no-skill` para dejar `package.json` intacto ahora debe agregar `--no-sdk-dependency`. |
| `--mcp=<yes\|no\|prompt>` | Configurar el servidor MCP: `yes` ejecuta `builder mcp install` para el proyecto. Por defecto: `prompt` con `--interactive` en una terminal; si no, `no`. `--mcp=prompt` pregunta por sí solo y necesita una terminal: sin ella, `init` falla con `init_prompt_needs_terminal`. |
| `--publishable` | Crea un proyecto de biblioteca en un directorio vacío, o convierte el workspace, con un solo Manifest en la raíz del workspace. Después de todo lo que hace `init`, declara e instala el SDK y ejecuta el schematic integrado `environment` del SDK, que escribe la carpeta de la biblioteca con su propio `package.json`, `tsconfig.json`, `.gitignore` y la configuración del registro. Con `--no-sdk-dependency` o `--no-install`, la raíz del SDK debe resolverse desde `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` o un SDK instalado; si no, el comando se rechaza antes de escribir nada. Consulta [Usar y publicar schematics de bibliotecas](/es/guides/library-schematics/#escribir-y-publicar-una-biblioteca). |
| `--library-folder=<dir>` | Con `--publishable`: la carpeta de la biblioteca, relativa a la raíz del workspace. Por defecto: `library`. |
| `--library-name=<name>` | Con `--publishable`: el nombre del paquete. Por defecto: el `name` del `package.json` del workspace más `-schematics`, y si no, el nombre del directorio del workspace. |
| `--registry=<npm\|github\|codeartifact\|custom>` | Con `--publishable`: dónde se publica la biblioteca. Por defecto: `github`. |
| `--registry-input=<name=value>` | Con `--publishable`: una entrada del registro, repetible: `domain`, `domain-owner`, `region` y `repository` para `codeartifact`, `url` para `custom`. |

### Flags de `package.json`

`--no-sdk-dependency` y `--skip-types-script` deciden qué le pide `init` a `package.json`. La tabla asume una ejecución real sin `--no-install`; "agregar" significa agregar cuando la clave falta.

| `--no-sdk-dependency` | `--skip-types-script` | Agregar `@pbuilder/sdk` | Agregar `generate:types` | Ejecutar instalación |
|---|---|---|---|---|
| omitido / `false` | omitido / `false` | Sí | Sí | Sí |
| omitido / `false` | `true` | Sí | No | Sí |
| `true` | omitido / `true` | No | No | No |
| `true` | `false` | No | Sí | No |

`--no-sdk-dependency=false` mantiene la configuración normal del SDK, y `--skip-types-script=false` anula el valor heredado. Esto aplica solo a estos dos flags de `init`. No es una regla general por la que un flag `--no-` niega a otro. `--no-install` quita solo la instalación de cualquier fila.

Con `--no-sdk-dependency`, `init` imprime una advertencia con las formas de proveer un SDK: usar uno que ya esté en `node_modules/@pbuilder/sdk`, o instalarlo localmente con tu gestor de paquetes.

Con `--dry-run`, `init` no escribe ni instala nada:

- Lee el `package.json` real solo cuando se solicita alguna entrada, y lista únicamente las entradas que realmente faltan (por ejemplo `Would modify: package.json (generate:types)`), más la instalación cuando se ejecutaría. Los campos inválidos hacen fallar la previsualización igual que una ejecución real.
- El conjunto de artefactos de skill y el marcador del archivo de agente aparecen como creaciones/anexos planificados según las mismas reglas que una ejecución real: la skill solo para un workspace que usa Claude Code, el marcador sin importar lo que ya exista en disco. Tómalos como un plan: la ejecución real puede diferir.

### Ejemplos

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

Ejecuta un schematic con nombre contra un workspace de proyecto. Alias: `e`, `g`, `generate`.

### Sinopsis

```sh
builder execute [CLI flags] <collection>:<schematic> [schematic flags]
builder execute [CLI flags] --inline <factory source | -> [schematic flags]
```

Indica el schematic como `<collection>:<schematic>` (por ejemplo `@schematics/angular:component`). La colección debe estar registrada en `project-builder.json`: el del directorio de trabajo (creado por `builder init`), o el indicado por [`--manifest`](#manifiesto-externo---manifest).

Para ejecutar una factory que ninguna colección contiene, da su texto a `--inline` en lugar de un nombre; consulta [Ejecutar una factory sin schematic (`--inline`)](#ejecutar-una-factory-sin-schematic---inline).

Una biblioteca declarada en `externals` y fijada por [`builder sync`](#builder-sync) se direcciona por su nombre o su `alias`: `<library>:<schematic>` ejecuta un schematic de su colección por defecto, y `<library>/<collection>:<schematic>` uno de sus otras colecciones. `<library>/default` no es una colección. Un nombre sin colección se busca en el orden de `settings.schematicCollections`, que puede incluir una biblioteca; si varias entradas contienen el nombre, gana la primera y se emite `warn_schematic_shadowed`. Una biblioteca declarada que el Lock no fija, o cuya copia en la caché falta, falla con `execute_collection_not_found` y la sugerencia de ejecutar `builder sync`. Consulta [Usar y publicar schematics de bibliotecas](/es/guides/library-schematics/).

Antes de resolver ningún nombre, `execute` compara el Manifest con el Lock. Cuando existe un Lock y se resolvió a partir de otras entradas del Manifest, la ejecución falla con `sync_lock_drift` (salida 3); ejecuta `builder sync`. Un Manifest sin Lock no se comprueba. Consulta [Drift en `builder execute`](/es/guides/sync-and-the-lock/#drift-en-builder-execute).

### Qué hace

`execute` valida el workspace (`project-builder.json` debe existir en el directorio de trabajo, o en el directorio indicado por `--manifest`), resuelve la colección y el schematic a través de todas las formas de registro, valida tus entradas contra el `schema.json` del schematic, y luego ejecuta el schematic a través del motor, transmitiendo sus eventos a la terminal. Al terminar, reporta cada operación agrupada por clase, seguida de un resumen que cuenta cada clase; consulta [Formatos de salida](/es/reference/cli-output-and-errors/#formatos-de-salida) para el formato de texto y los arrays JSON `plan` y `changes`.

Desde v0.20.0, `execute` también le pasa al motor cada schematic de cada colección que define el Manifest, como entradas de ruta o mediante un `collection.json`, para que un schematic pueda ejecutar otro con `invoke`. Las entradas inline y los schematics que la CLI no puede resolver quedan fuera, e invocar uno falla como schematic desconocido de su colección. Un schematic de una biblioteca invoca las colecciones de su propia biblioteca; consulta [Invocar un schematic de una biblioteca](/es/guides/invoke/#invocar-un-schematic-de-una-biblioteca). Un evaluador invocado corre en solo lectura. Consulta [Invocar otro schematic](/es/guides/invoke/).

Desde la CLI v0.53.0, `execute` comprueba los ajustes de dialecto de todos los niveles antes de que empiece el Run y rechaza con `invalid_input` un ajuste que no puede aplicarse; ver [Comprobaciones de los ajustes de dialecto](/es/reference/cli-output-and-errors/#comprobaciones-de-los-ajustes-de-dialecto) y la guía [Configurar cómo un dialecto lee tus archivos](/es/guides/dialect-settings/). Un Manifest que no define ninguno no cambia nada.

### Requisito del SDK

`execute` ejecuta el schematic con el `@pbuilder/sdk` instalado en `node_modules/@pbuilder/sdk` del workspace, o con un SDK fuera del proyecto (ver [Origen del SDK](#origen-del-sdk)). Una declaración en `package.json` no instala nada: el paquete debe estar presente, completo y legible. Declararlo no es obligatorio; ver [Evaluar sin adoptar el SDK](/es/guides/evaluate-without-sdk/).

Antes de inspeccionar la instalación, `execute` selecciona un requisito de versión de la **primera** de estas fuentes que esté presente:

1. `package.json` → `devDependencies["@pbuilder/sdk"]`
2. `package.json` → `dependencies["@pbuilder/sdk"]`
3. `project-builder.json` → `sdk.version`
4. Ninguna presente: `0.2.4`, el SDK más antiguo con el que se prueba la CLI. No garantiza que cualquier SDK más nuevo funcione.

El requisito se lee como npm lee un rango de versiones. Una versión sola, como `0.2.4`, es un piso; un rango de comparadores `>=`, `>`, `<=`, `<`, `=`, `^` o `~` se respeta tal como está escrito, así que `^0.15.0` acepta `0.15.x` y rechaza `0.16.0` (`sdk_version_above_ceiling`). La entrada `>=0.1.0` que agrega `builder init` acepta cualquier versión desde `0.1.0`. Un prefijo de protocolo como `workspace:` o `npm:` se rechaza con `sdk_requirement_invalid`.

El valor seleccionado debe ser válido. Un valor inválido falla con `sdk_requirement_invalid`, y la CLI no recurre a una fuente de menor prioridad. Una vez seleccionada una fuente, las siguientes no se leen. Ver [Errores del SDK](/es/reference/cli-output-and-errors/#errores-del-sdk).

Para declarar un requisito sin agregar una dependencia, defínelo en `project-builder.json`:

```json
{
  "sdk": {
    "version": "0.2.4"
  }
}
```

`init` nunca escribe este bloque, y la clave de nivel superior `dependencies` de `project-builder.json` no interviene en la selección del SDK.

El SDK y la CLI también tienen que ser compatibles entre sí. `@pbuilder/sdk` 0.24.0 envía al motor frames de hasta 64 MiB, y los motores anteriores a v0.16.0, distribuidos antes de la CLI v0.24.0, limitan un frame a 4 MiB y rechazan uno más grande. Usa el SDK 0.24.0 con la CLI v0.24.0 o posterior. Ese mismo motor sirve lecturas de hasta 8 MiB por archivo; ver [Archivos que superan el límite de lectura](/es/guides/evaluations/#archivos-que-superan-el-límite-de-lectura).

Desde v0.22.0, cuando el SDK instalado es 0.20.0 o posterior, `execute` y `validate` le pasan a un generador raíz su nombre calificado, `collection:schematic`, tal como lo nombró la petición. Con el SDK 0.23.0 o posterior, el runner nombra entonces un factory que falla y cuyo paquete está fuera del workspace como `factory <collection:schematic>` en lugar de con una ruta de la máquina. Los SDK anteriores no reciben nombre y se ejecutan como antes.

### Origen del SDK

`execute` toma el SDK de la **primera** de estas fuentes que esté presente:

1. [`--sdk-root=<dir>`](#--sdk-root-y-builder_sdk_root)
2. La variable de entorno [`BUILDER_SDK_ROOT`](#--sdk-root-y-builder_sdk_root)
3. [`sdk.root`](#sdk-externo-sdkroot) en el `project-builder.json` del directorio de trabajo
4. El `node_modules/@pbuilder/sdk` instalado en el workspace
5. El SDK instalado [de forma global](#sdk-global), que se encuentra a través del gestor de paquetes del workspace

Una fuente presente que no es válida hace fallar la ejecución antes de que empiece: `execute` nunca recurre a una fuente inferior, tampoco a la global, y el error nombra la fuente que dio el valor. Una fuente situada por debajo de la primera presente no se examina. Las tres primeras indican un SDK fuera del proyecto y comparten la misma validación, el mismo enlace y los mismos diagnósticos, descritos en `sdk.root` más abajo. El requisito de versión y la comprobación de identidad aplican a las cinco. El informe de la ejecución dice qué fuente dio el SDK; consulta [Qué SDK se ejecutó](#qué-sdk-se-ejecutó).

Un schematic de una biblioteca instalada es la excepción: se ejecuta con el SDK que el Lock fija para ella, desde su copia en la caché de builder. Si `--sdk-root` o `BUILDER_SDK_ROOT` indican otra raíz, la ejecución usa el SDK fijado y avisa con `warn_sdk_root_library_pinned`. Una raíz encontrada por defecto, como la instalación del workspace, se sustituye sin aviso.

### SDK global

CLI v0.58.10 o posterior. Cuando no está presente ninguna de las fuentes `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` ni el `node_modules/@pbuilder/sdk` del workspace, `execute` busca un `@pbuilder/sdk` instalado de forma global. Una fuente presente que no es válida nunca se sustituye por un SDK global.

Solo se consulta el gestor de paquetes propio del workspace, nunca otro como alternativa. Es el primero de estos que dé una señal:

1. El que `package.json` declara en `packageManager`.
2. El cuyo lockfile tiene el workspace.
3. npm, cuando ninguno de los dos da una señal.

A npm se le pregunta con `npm root -g` y a bun con `bun pm ls -g`. Esos dos son los únicos gestores de paquetes admitidos. El SDK que informa el gestor de paquetes pasa las mismas comprobaciones que cualquier raíz externa y se enlaza en el workspace cuando la ejecución hace commit. El informe nombra el gestor de paquetes y por qué se eligió: `SDK 0.56.0 (source: global, package manager: bun chosen from package.json)`, donde el motivo es `package.json`, `lockfile` o `default`.

La ejecución falla antes de empezar, con exit 4, cuando por esta vía no se puede obtener ningún SDK:

| Situación | Código | Reason | Reparación |
|---|---|---|---|
| Varios lockfiles y ningún `packageManager` | `execute_sdk_global_unavailable` | `sdk_global_manager_ambiguous` | Declara `packageManager` en `package.json`, o define `BUILDER_SDK_ROOT` |
| yarn, pnpm, o un valor de `packageManager` que la CLI no reconoce | `execute_sdk_global_unavailable` | `sdk_global_manager_unsupported` | Define `BUILDER_SDK_ROOT` con un directorio de `@pbuilder/sdk` instalado |
| El gestor de paquetes falló al consultarlo | `execute_sdk_global_unavailable` | `sdk_global_query_failed` | Define `BUILDER_SDK_ROOT` |
| El gestor de paquetes no informa ningún `@pbuilder/sdk` | `execute_sdk_not_installed` | | Instala el SDK de forma global con ese gestor de paquetes, o usa otra fuente. El mensaje dice a cuál se preguntó |

Consulta [Errores del SDK](/es/reference/cli-output-and-errors/#errores-del-sdk).

### Qué SDK se ejecutó

El informe de `execute` dice qué SDK se ejecutó, por versión y fuente, nunca por ruta (CLI v0.58.9 o posterior). Como texto es una línea justo antes del resumen:

```text
SDK 0.56.0 (source: workspace)
✓ done — 1 create
```

Con `--output=json`, `result.sdk` contiene `{"version", "source"}`, con `packageManager` y `chosenFrom` añadidos para la fuente `global`. Las fuentes son `flag`, `environment`, `manifest`, `workspace`, `global` y `lock`. Consulta [Qué SDK se ejecutó](/es/reference/cli-output-and-errors/#qué-sdk-se-ejecutó) para cada una. `builder validate` lo informa de la misma manera.

### SDK externo (`sdk.root`)

`sdk.root` ejecuta los schematics con un `@pbuilder/sdk` que vive fuera del proyecto, normalmente una instalación global, sin instalarlo en el proyecto ni editar `package.json`:

```json title="project-builder.json"
{
  "sdk": {
    "root": "/Users/me/.bun/install/global/node_modules/@pbuilder/sdk"
  }
}
```

Una ruta absoluta se usa tal cual; una ruta relativa se resuelve contra el directorio que contiene `project-builder.json`. La ruta se canonicaliza, así que se resuelven los enlaces simbólicos que contenga. El valor se valida cuando se ejecuta `execute` o `new schematic`, no al leer la configuración. Para la configuración, el enlace que crea `execute` y cómo deshacerlo, ver [Usar una raíz externa del SDK](/es/guides/external-sdk-root/).

**Qué debe ser la raíz.** El directorio del paquete `@pbuilder/sdk` en sí, tal como lo deja una instalación global (`~/.bun/install/global/node_modules/@pbuilder/sdk` con `bun add -g`, `<npm root -g>/@pbuilder/sdk` con `npm install -g`). Antes de enlazar nada, `execute` valida la raíz:

- **Identidad**: el `name` de su `package.json` es `@pbuilder/sdk`. Todas las fuentes pasan esta comprobación, también el `node_modules/@pbuilder/sdk` propio del workspace (CLI v0.58.11 o posterior); un paquete con otro nombre falla con `sdk_root_package_mismatch`.
- **Distribución**: existe `dist/runner-manifest.json`, indica una entrada y una lista de archivos, y la entrada y cada archivo listado existen bajo la raíz. El SDK 0.15.x movió sus archivos, así que necesita la CLI v0.12.1 o posterior; la v0.12.0 lo rechaza con `sdk_root_dist_incomplete`. Antes de que arranque cada runner, el motor además compara cada archivo listado con el digest SHA-256 que indica el runner manifest; un archivo que difiere, falta o es un enlace simbólico hace fallar la ejecución antes de que corra cualquier factory, y el error no nombra el archivo.
- **Versión**: la versión instalada cumple el [requisito del SDK](#requisito-del-sdk), seleccionado igual que para una instalación local.
- **Dependencias**: las dependencias de ejecución del propio SDK se resuelven desde un `node_modules` en la raíz o por encima de ella. Un directorio de caché de un gestor de paquetes no sirve. La instalación propia del workspace pasa por la misma comprobación.
- **Permisos**: la raíz no es escribible por su grupo ni por otros usuarios, ningún directorio por encima es escribible por todos sin el sticky bit, y la raíz y sus ancestros te pertenecen a ti o a root. Un directorio por encima de la raíz que solo es escribible por el **grupo** no hace fallar la ejecución: emite la advertencia `warn_sdk_root_group_writable` y la ejecución continúa.

**El enlace.** Cuando la ejecución hace commit, `execute` crea exactamente una entrada: `node_modules/@pbuilder/sdk`, un **enlace simbólico** a la raíz canónica. Las ejecuciones sin commit (`--dry-run` o `--commit=never`) nunca lo crean ni lo redirigen; ver [Dry run](#dry-run). Un `node_modules/@pbuilder/sdk` real que difiere de la raíz falla con `execute_sdk_link_path_conflict`, y borrar `sdk.root` deja el enlace en su sitio, así que la siguiente ejecución falla con `execute_manifest_path_escape` hasta que lo borres.

Cuando el enlace ya apunta a otra raíz, `execute` lo redirige y avisa con `warn_sdk_link_repointed`: `node_modules/@pbuilder/sdk moved from the SDK of the source workspace to the SDK of the source environment`. El mensaje nombra la entrada y las dos fuentes entre las que se movió el enlace, nunca una ruta. Crear el enlace o mantenerlo no avisa, y una raíz indicada con `--sdk-root` nunca genera aviso. El enlace que deja una ejecución es la fuente `workspace` para la siguiente ejecución que no indique raíz.

**`builder new schematic`** resuelve la raíz del SDK igual que `execute`, sin un `execute` previo y sin enlace. Valida la raíz de la misma forma, salvo el requisito de versión, que solo aplica `execute`. Una raíz indicada pero rechazada hace fallar el comando con `new_sdk_codegen_undeclared` antes de escribir ningún archivo; solo cuando no hay ninguna raíz del SDK escribe el andamiaje, advierte y omite `schema.generated.ts`. Ver [`builder new schematic`](#builder-new-schematic).

**`builder info`** ignora `sdk.root`, sea válido o no.

**Los mensajes nunca contienen la ruta.** Ningún error, advertencia, sugerencia ni campo JSON incluye la ruta de la raíz configurada. Las ubicaciones se describen respecto de la raíz: "the configured root itself", "1 level above the root", "N levels above the root".

**Regenerar tipos a mano.** Ningún gestor de paquetes instaló nada, así que no hay un shim `node_modules/.bin/pbuilder-codegen`. Ver [Generación de tipos con `sdk.root`](/es/guides/type-generation/#cuando-el-sdk-viene-de-sdkroot).

Cada código de error y reason está en [Errores del SDK](/es/reference/cli-output-and-errors/#errores-del-sdk).

### `--sdk-root` y `BUILDER_SDK_ROOT`

`--sdk-root=<dir>` indica una raíz externa del SDK para una ejecución sin tocar `project-builder.json`. La variable de entorno `BUILDER_SDK_ROOT` hace lo mismo para todas las ejecuciones; el flag siempre tiene prioridad sobre ella. Indican el mismo directorio que `sdk.root` y pasan por la misma validación, el mismo enlace y los mismos diagnósticos. La [guía](/es/guides/external-sdk-root/) recorre las tres fuentes y su precedencia.

- **Valor.** Absoluto, o relativo al **directorio de trabajo**, no a `project-builder.json`. La CLI no expande `~`: una shell lo expande al asignar la variable, pero un valor entre comillas en la shell o escrito en un archivo de configuración de un editor o agente queda literal y falla con `sdk_root_unresolvable`.
- **Solo rutas locales.** Un valor que empieza con un esquema de URL o una letra de unidad falla con `sdk_root_unsupported_scheme` antes de tocar el sistema de archivos.
- **Valores vacíos.** Un `BUILDER_SDK_ROOT` vacío cuenta como no definido. Un `--sdk-root=` vacío o un `sdk.root` vacío falla con `sdk_root_value_invalid` antes de que empiece la ejecución, y el mensaje dice que el valor está vacío (`--sdk-root is empty; it must name a directory`). La ejecución no pasa a la fuente siguiente.
- **Ubicación.** `execute` y `new schematic`. En `execute`, ponlo antes de `<collection>:<schematic>`; después del posicional se rechaza (`invalid_input`), nunca se pasa al schematic. `info` no lee ni el flag ni la variable.
- **Con `--manifest`.** Ambos funcionan juntos. El bloque `sdk` propio de un manifiesto externo se sigue ignorando sea cual sea la fuente que aporta el SDK. Cuando declara `sdk.root`, `warn_manifest_sdk_root_ignored` nombra el SDK que se ejecutó en su lugar: `external manifest declares an SDK location; ignored — the global @pbuilder/sdk was used instead`, o el `@pbuilder/sdk` instalado en el directorio de trabajo.
- **Anuncio.** Una raíz que vino de `BUILDER_SDK_ROOT` imprime `warn_sdk_root_ambient`, que nombra la variable pero nunca la ruta; una raíz de `--sdk-root` no se anuncia. Para ver qué SDK se ejecutó, lee la línea del SDK en el informe; consulta [Qué SDK se ejecutó](#qué-sdk-se-ejecutó).
- **Mensajes.** Los reasons `sdk_root_*` de `sdk.root` aplican sin cambios, y cada mensaje nombra la fuente que aportó el valor: `--sdk-root`, `BUILDER_SDK_ROOT`, `sdk.root` o `node_modules/@pbuilder/sdk`.
- **Dejar de usarlos.** Quitar la variable, o dejar de pasar el flag, no elimina el enlace; bórralo como se describe en [Usar una raíz externa del SDK](/es/guides/external-sdk-root/#volver-al-sdk-propio-del-workspace).

### Pasar entradas al schematic

Todo lo que aparece **después** del argumento posicional `<collection>:<schematic>` se trata como un flag crudo del schematic, no como un flag de la CLI. Los flags globales como `--output` y `--theme` deben por lo tanto ubicarse **antes** del argumento posicional.

Los tokens de flags de schematic siguen estas reglas:

- `--name=value`: entrada de tipo string; el valor se conserva textualmente (un `=` dentro del valor no se vuelve a dividir).
- `--name`: entrada booleana establecida en `true`.
- `--no-name`: entrada booleana establecida en `false`.
- Los tokens que no comienzan con `--` (palabras sueltas, flags de un solo guion) se omiten con una advertencia.
- Los nombres de flags duplicados se preservan en orden, con una advertencia.

### Manifiesto externo (`--manifest`)

`--manifest=<path>` lee `project-builder.json`, las colecciones, factories, schemas y plantillas desde otro directorio de esta máquina, mientras que los archivos generados se siguen escribiendo en el directorio de trabajo. La variable de entorno `BUILDER_MANIFEST` hace lo mismo; el flag siempre tiene prioridad sobre ella. Ver [Colecciones externas](/es/guides/external-collections/) para el flujo completo.

- **Valor.** Un directorio o su `project-builder.json`, absoluto o relativo al directorio de trabajo, canonicalizado una sola vez. Solo rutas locales: se rechazan los esquemas de URL y las letras de unidad. Indicar el propio directorio de trabajo equivale a omitir el flag.
- **Ubicación.** Ponlo antes de `<collection>:<schematic>`. Después del posicional se rechaza (`invalid_input`); nunca se pasa al schematic.
- **Confianza.** Ni la raíz ni ningún directorio por encima pueden ser escribibles por otros usuarios o por un grupo (se permite un ancestro escribible por todos con sticky bit), y deben pertenecerte a ti o a root. Se rechazan la raíz del sistema de archivos y tu propio directorio home.
- **Las rutas del manifiesto** deben ser relativas a la raíz del manifiesto y quedar dentro de ella.
- **SDK.** La ejecución usa el `@pbuilder/sdk` del propio directorio de trabajo, instalado en un `node_modules` real o indicado con [`--sdk-root` o `BUILDER_SDK_ROOT`](#--sdk-root-y-builder_sdk_root). La raíz del manifiesto y sus ancestros no deben contener otra copia de `@pbuilder/sdk`, o la ejecución falla con un split module graph. Se ignoran `sdk.root` y `sdk.version` del manifiesto externo.
- **Advertencias.** Una raíz que vino de `BUILDER_MANIFEST` se anuncia con `warn_manifest_root_ambient`; un `sdk.root` externo ignorado, con `warn_manifest_sdk_root_ignored`.

### Dry run

`--dry-run` (o `--commit=never`) ejecuta el schematic, imprime su plan, cada operación que aplicaría agrupada por clase, y no escribe nada en el workspace. Imprime la advertencia `warn_dry_run`. Funciona en un checkout o worktree nuevo que no tiene el enlace `node_modules/@pbuilder/sdk`: el motor carga el SDK desde la instalación propia de la raíz elegida, y el dry run nunca crea ni redirige el enlace.

Si el workspace ya tiene un enlace `node_modules/@pbuilder/sdk` en la ruta de resolución del schematic y apunta a un SDK distinto del elegido, el dry run falla con `execute_dry_run_sdk_link_stale` (exit 4) y deja el enlace como está. Ejecuta sin `--dry-run`, que redirige el enlace, o borra el enlace y vuelve a ejecutar el dry run.

El informe dice qué SDK usó el dry run, igual que en una ejecución con commit; consulta [Qué SDK se ejecutó](#qué-sdk-se-ejecutó).

### Ejecutar una biblioteca sin declararla (`--fetch`)

`--fetch` ejecuta una biblioteca que el Manifest no declara, sin instalarla en el proyecto: `<library>[@<version or range>]:<schematic>` ejecuta un schematic de su colección por defecto y `<library>[@<version or range>]/<collection>:<schematic>` uno de sus otras colecciones. Consulta [Ejecutar una biblioteca una vez con `--fetch`](/es/guides/run-a-library-once/) para la guía completa.

- **Versión.** Sin versión, se usa la última versión estable, fijada de forma exacta. Una versión exacta se usa tal como se escribe, un rango se resuelve a la versión más baja que permite, como lo resuelve `builder sync`, y una prerelease nunca se elige por sí sola. La colección por defecto se nombra solo con el nombre de la biblioteca: `<library>/default` no existe.
- **Qué se ejecuta.** La CLI declara la biblioteca en un Manifest desechable, ejecuta `builder sync` sobre él (el registro y las credenciales salen de la configuración de npm, con el directorio de trabajo como raíz del workspace), ejecuta el schematic en el proyecto y elimina el directorio desechable, también cuando algo de eso falla.
- **SDK.** La biblioteca se ejecuta con el SDK que fija su Lock. Una raíz indicada con `--sdk-root` o `BUILDER_SDK_ROOT` se reemplaza, con `warn_sdk_root_library_pinned`, y no se crea `node_modules/@pbuilder/sdk`.
- **Caché.** La caché compartida conserva lo que instaló el sync. `--force` no la refresca.
- **Rechazado.** Una dirección que nombra una versión falla sin `--fetch` (`execute_fetch_required`). Con `--fetch`, un nombre de schematic sin biblioteca falla con `execute_fetch_library_required`, y `--manifest` o un Manifest en el directorio de trabajo fallan con `execute_fetch_manifest_conflict`. Los tres terminan con código 2.
- **Ubicación.** Ponlo antes de `<collection>:<schematic>`. Después del posicional se rechaza, así que una entrada del schematic llamada `fetch` no se puede pasar por la línea de comandos.

### Ejecutar una factory sin schematic (`--inline`)

CLI v0.58.8 o posterior. `--inline` ejecuta una factory que ninguna colección contiene, de modo que puedes probarla en el proyecto antes de crear el schematic. El argumento que sigue a `--inline` es el texto de un `factory.ts` cuyo export por defecto es la factory, o `-` para leer ese texto de la entrada estándar. Los flags del schematic van después.

```sh
builder execute --dry-run --inline "$(cat factory.ts)" --name=Ada
builder execute --inline - --name=Ada < factory.ts
```

La CLI escribe el código en un Manifest temporal fuera del proyecto, lo ejecuta con el proyecto como workspace y elimina el directorio, también cuando la ejecución falla. No se instala nada: no se ejecuta `builder sync`, no se escribe ningún Lock y no se contacta con ningún registro. Un Manifest en el directorio de trabajo y `--manifest` no son obligatorios ni se rechazan. La raíz del SDK se resuelve como en cualquier ejecución y se enlaza dentro del directorio temporal, así que no se crea ningún `node_modules/@pbuilder/sdk` en el proyecto.

Sin `schema.json`, cada `--<input>=<value>` llega a la factory como string, o como lista cuando el flag se repite, y ningún input es obligatorio ni tiene valor por defecto. La ejecución imprime `warn_schemaless`.

| Situación | Código | Exit |
|---|---|---|
| La fuente está vacía | `execute_inline_source_empty` | 2 |
| Se da `<collection>:<schematic>` o `--fetch` junto con `--inline` | `execute_inline_conflict` | 2 |

El `--inline` de `builder execute` y `builder validate` no es el `--inline` de `builder new schematic`: ese escribe un schematic en `project-builder.json` y lo conserva, mientras que este ejecuta el texto una vez y no conserva nada. Consulta [Probar una factory con --inline](/es/guides/try-a-factory-inline/) para el recorrido completo, y [`builder validate`](#builder-validate) para la forma de evaluador.

### Preguntas (`--interactive`)

`execute` nunca hace preguntas salvo que pases `--interactive` antes de `<collection>:<schematic>`. Con él, antes de la ejecución, `execute` pregunta por cada entrada del `schema.json` del schematic que ningún flag indicó y que no tiene valor por defecto, en orden alfabético del nombre de la entrada. Sin una terminal no pregunta nada: si hubiera que preguntar por alguna entrada, falla con `execute_interactive_needs_terminal` y nombra esas entradas. Una entrada del schematic llamada `manifest`, `sdk-root` o `interactive` no se puede pasar después del posicional, porque esos nombres son opciones del propio `execute`.

### Flags

| Flag | Efecto |
|---|---|
| `--manifest=<path>` | Leer el manifiesto, las colecciones y los schematics desde este directorio (o su `project-builder.json`) en lugar del directorio de trabajo. Debe ir antes de `<collection>:<schematic>`. Ver [Manifiesto externo](#manifiesto-externo---manifest). |
| `--sdk-root=<dir>` | Ejecutar con el `@pbuilder/sdk` de este directorio en lugar del SDK instalado en el workspace o de `sdk.root`. También se lee de `BUILDER_SDK_ROOT`; el flag tiene prioridad. Debe ir antes de `<collection>:<schematic>`. Ver [`--sdk-root` y `BUILDER_SDK_ROOT`](#--sdk-root-y-builder_sdk_root). |
| `--commit=<never\|always>` | Modo de escritura. Por defecto `always`. Cualquier otro valor se rechaza. |
| `--dry-run` | Alias de `--commit=never`: lista los cambios planificados y no escribe nada. Ver [Dry run](#dry-run). Establecer `--dry-run` junto con un valor de `--commit` contradictorio es un error. |
| `--fetch` | Ejecutar una biblioteca que el Manifest no declara, descargándola solo para esta ejecución. Recibe `<library>[@<version>]:<schematic>`. Debe ir antes de `<collection>:<schematic>`. Consulta [Ejecutar una biblioteca sin declararla](#ejecutar-una-biblioteca-sin-declararla---fetch). |
| `--inline` | Ejecuta la factory dada como argumento siguiente, el texto de un `factory.ts`, o leída de la entrada estándar con `-`. No admite `<collection>:<schematic>`. Consulta [Ejecutar una factory sin schematic](#ejecutar-una-factory-sin-schematic---inline). |
| `--interactive` | Preguntar, antes de la ejecución, por las entradas del schema que ningún flag indicó y que no tienen valor por defecto. Necesita una terminal. Debe ir antes de `<collection>:<schematic>`. Ver [Preguntas](#preguntas---interactive). |
| `--non-interactive` | Obsoleto. `execute` no es interactivo por defecto, así que el flag solo imprime una advertencia. |
| `--strict` | Reservado y aún no implementado; emite una advertencia si se establece. |
| `--force` | Reservado y aún no implementado; emite una advertencia si se establece. |
| `--auto-install` | Reservado y aún no implementado; emite una advertencia si se establece. |

Ubica los flags de la CLI **antes** de `<collection>:<schematic>`. Después del posicional, `--dry-run` se rechaza con `invalid_input` (`flag --dry-run is a reserved global option and cannot be used as a schematic flag`).

### Ejemplos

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

Genera el andamiaje de un nuevo schematic con archivos de factory y schema. Alias: `s`. Opera sobre el workspace anclado por `project-builder.json`. Se ejecuta solo en la CLI y no invoca ningún motor.

### Sinopsis

```sh
builder new schematic <name> --title <title> --job <job> [flags]
builder new s <name> --title <title> --job <job> [flags]
```

`<name>` es obligatorio y se valida contra metacaracteres de shell, separadores de ruta, bytes nulos y caracteres reservados.

Desde v0.21.0, `new schematic` crea un generador, así que también exige `--title` y al menos un `--job`: son lo que permite elegir un schematic. Sin ambos se niega con `new_selection_metadata_invalid` y no escribe nada. Los valores van en la entrada del schematic en la definición de colección, recortados y con los espacios colapsados. Un valor vacío, o dos jobs o dos keywords iguales tras pasar a minúsculas, recortar y colapsar espacios, se rechaza de la misma forma. Ver [Metadatos de selección](/es/reference/project-builder-json/#metadatos-de-selección).

### Qué hace

Dos modos, controlados por `--inline`.

**Modo path (por defecto)** produce 4 salidas:

1. `schematics/<name>/factory.{ts,js}`: stub de factory (TypeScript o JavaScript según la detección de lenguaje). El stub es un default export: el execute en modo path resuelve `factory.{ts,js}#default` por convención.
2. `schematics/<name>/schema.json`: forma canónica v1 `{"properties": {}}`. Desde v0.21.0 no lleva `description`, que vive en la entrada de registro.
3. `schematics/<name>/schema.generated.ts`: interfaz de TypeScript autogenerada a partir de las `properties` de `schema.json` (independientemente de `--language`). Se omite con una advertencia solo cuando no hay ninguna raíz del SDK.
4. `project-builder.json`: agrega `collections.default.<name>: { "path": "./schematics/<name>", "title": "…", "jobs": ["…"] }`, más `keywords` y `description` cuando se indican.

**Modo inline (`--inline`)** incrusta el schematic directamente dentro de `project-builder.json` bajo `collections.default.schematics.<name>`; no se crean archivos en `schematics/<name>/`. Se disparan advertencias suaves cuando una colección acumula 10 o más schematics inline, o cuando `project-builder.json` supera los 20KB después de la escritura. Este `--inline` no es el de `builder execute` y `builder validate`, que ejecutan una factory dada en la línea de comandos y no registran nada; consulta [Ejecutar una factory sin schematic](#ejecutar-una-factory-sin-schematic---inline).

La generación de tipos se delega a `pbuilder-codegen`, que viene dentro de `@pbuilder/sdk`. `new schematic` toma la raíz del SDK de la primera fuente entre `--sdk-root`, `BUILDER_SDK_ROOT`, [`sdk.root`](#sdk-externo-sdkroot) y la instalación del workspace, y la comprueba igual que `execute`. Ejecuta el archivo que el `package.json` de la raíz declara como `bin.pbuilder-codegen`, con un Node.js (del `PATH` o de `NODE_BINARY`) que cumpla el `engines.node` de la raíz; la CLI no tiene una ruta de codegen ni un piso de Node.js propios.

Desde la CLI v0.53.0, `new schematic` comprueba los ajustes de dialecto del Manifest y de las definiciones de colección antes de escribir nada. Omite las comprobaciones que leen archivos del workspace y el mínimo de versión del SDK, porque no inicia ningún Run. Ver [Comprobaciones de los ajustes de dialecto](/es/reference/cli-output-and-errors/#comprobaciones-de-los-ajustes-de-dialecto).

Los fallos son estrictos. Una raíz indicada pero rechazada, o que no declara `bin.pbuilder-codegen` (un archivo bajo la raíz) y `engines.node`, falla con `new_sdk_codegen_undeclared`; un Node.js fuera del rango de `engines.node` falla con `new_node_unsupported`. Ambos fallan antes de escribir ningún archivo. Solo cuando no hay ninguna raíz del SDK el paso de codegen se omite con una advertencia (`warn_codegen_sdk_missing`) y deja `schema.generated.ts` desactualizado o ausente. Para regenerar los tipos más tarde, para un schematic o para todas las colecciones registradas, ver [Generación de tipos](/es/guides/type-generation/).

`new schematic` todavía no tiene la opción `--role` (`cli_unknown_flag`). Para crear un evaluador, añade `"role": "evaluation"` a su entrada en `project-builder.json` y vuelve a ejecutar codegen; consulta [Escribir un evaluador](/es/guides/evaluations/#crear-el-schematic).

### Flags

| Flag | Efecto |
|---|---|
| `--title=<title>` | Título de una línea por el que se elige el schematic. Obligatorio desde v0.21.0. |
| `--job=<job>` | Un job que hace el schematic, como verbo más objeto. Repite la flag para cada job; desde v0.21.0 se exige al menos uno. |
| `--keyword=<keyword>` | Un término que ayuda a encontrar el schematic. Repite la flag para cada keyword. Opcional. |
| `--description=<text>` | Qué hace el schematic, para quien lo elige. Opcional. |
| `--force` | Sobrescribir un schematic existente con el mismo nombre. |
| `--dry-run` | Previsualizar las operaciones planificadas sin escribir ningún archivo. |
| `--inline` | Incrustar la definición del schematic en `project-builder.json` en lugar de crear archivos independientes. |
| `--language=<ts\|js>` | Forzar una factory en TypeScript o JavaScript. Autodetección por defecto: TS si existe `devDependencies.typescript` o `tsconfig.json`; en caso contrario recurre a TS con una advertencia. |
| `--extends=<@scope/pkg:base>` | Declarar un schematic base que este extiende. La gramática se aplica estrictamente (`@scope/pkg:collection`); el path traversal se rechaza. |
| `--sdk-root=<dir>` | Indicar la raíz del SDK que usa el codegen, por delante de `BUILDER_SDK_ROOT`, `sdk.root` en `project-builder.json` y la instalación del workspace. Ver [`--sdk-root` y `BUILDER_SDK_ROOT`](#--sdk-root-y-builder_sdk_root). |
| `--interactive` | Preguntar por `--extends` cuando no se indica. Necesita una terminal; sin él, `new schematic` nunca pregunta. |
| `--manifest=<path>` | Solo se acepta si indica el propio directorio de trabajo. `new schematic` siempre escribe en el directorio de trabajo: si `--manifest` o `BUILDER_MANIFEST` indican otro directorio, se niega con `manifest_scoped_authoring_refused` antes de escribir; haz `cd` a ese directorio. |

### Ejemplos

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

Para un recorrido guiado, ver [tu primer schematic](/es/getting-started/your-first-schematic/).

---

## `builder new collection`

Genera el andamiaje de una nueva colección de schematics con un `collection.json` esqueleto. Alias: `c`.

### Sinopsis

```sh
builder new collection <name> [flags]
builder new c <name> [flags]
```

### Qué hace

**Modo por defecto** produce 2 salidas:

1. `schematics/<name>/collection.json`: esqueleto `{"version": 1, "schematics": {}}`. Desde CLI v0.58.0 empieza con un `$schema` que contiene la ruta, relativa al archivo, del `schemas/collection.schema.json` de la raíz del SDK que resuelve, como `../../node_modules/@pbuilder/sdk/schemas/collection.schema.json`. Un `$schema` existente conserva su valor, y si no se resuelve ninguna raíz del SDK el archivo no tiene ninguno.
2. `project-builder.json`: agrega `collections.<name>: { "path": "./schematics/<name>/collection.json" }`.

**Modo publicable (`--publishable`)** produce el esqueleto de la colección más los stubs de ciclo de vida `add/` y `remove/` (cada uno con `factory.ts`, `schema.json` y `schema.generated.ts`), convirtiendo la colección en el esqueleto de un paquete npm publicable.

### Flags

| Flag | Efecto |
|---|---|
| `--force` | Sobrescribir una colección existente con el mismo nombre. |
| `--dry-run` | Previsualizar las operaciones planificadas sin escribir ningún archivo. |
| `--publishable` | Generar los stubs de ciclo de vida `add/` y `remove/`. |
| `--inline` | Registra la colección en `project-builder.json` como una colección vacía, `"<name>": {}`, y no escribe ningún `collection.json` (CLI v0.58.0 o posterior; las versiones anteriores aceptaban el flag y lo ignoraban). Entra en conflicto con `--publishable`; combinarlos es un error de conflicto de modos. |

### Ejemplos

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

Inspecciona las colecciones y schematics registrados en el workspace de proyecto actual, a través de las tres formas de registro (modo path, modo colección, modo inline).

### Sinopsis

```sh
builder info [<collection>[:<schematic>]] [--manifest=<path>]
```

### Qué hace

El único argumento opcional selecciona una de tres formas:

| Forma | Resultado |
|---|---|
| `builder info` | Lista las colecciones registradas |
| `builder info <collection>` | Lista los schematics de una colección |
| `builder info <collection>:<schematic>` | Muestra el detalle completo de las entradas de un schematic |

Desde v0.21.0, `info` también muestra los metadatos de selección de cada generador y si es seleccionable, y toma la descripción de la definición de colección, con `schema.json` como respaldo. Un generador que no declara metadatos de selección sigue registrado y ejecutable, pero nunca es seleccionable: `info` nombra cada uno de ellos en un único `warn_schematic_unselectable` por petición, con el comando `builder describe` que los añade.

Desde v0.45.0, `info` también lee las bibliotecas que el Manifest declara en `externals`, desde el Lock y la caché, sin consultar ningún registro. `<collection>` puede ser una biblioteca: `builder info @company/auth` lista los schematics de su colección por defecto, direccionada por el nombre de la biblioteca o su alias, y `builder info @company/auth/forms` lista otra colección, `<library>/<collection>`. Un schematic de una biblioteca se muestra igual, por ejemplo `builder info @company/auth:login`. Una biblioteca declarada que el Lock no fija, o cuya copia en la caché falta, falla con `info_collection_not_found` y la sugerencia de ejecutar `builder sync`. Una colección local con alias lo muestra, como `web (alias: app)`, y con `--output=json` el resultado lleva un mapa `aliases` de nombre de colección a alias, omitido cuando ninguna colección tiene uno.

Desde v0.57.0, `builder info <collection>:<schematic>` muestra además lo que el schematic requiere de un dialecto, una línea por dialecto con sus capacidades, para que veas qué debe aportar el workspace antes de una Run. Un schematic que no declara `requires` no muestra ninguna. Con `--output=json` el resultado lleva un objeto `requires`, como `{ "typescript": ["types"] }`, y se omite cuando el schematic no requiere nada. Ver [Requerir tipos a un dialecto](/es/guides/dialect-requirements/).

```text
app:check-types [evaluation]
  requires:
    typescript: types
```

### Flags

| Flag | Efecto |
|---|---|
| `--manifest=<path>` | Inspeccionar el manifiesto de este directorio (o este `project-builder.json`) en lugar del directorio de trabajo. También se lee de `BUILDER_MANIFEST`; el flag tiene prioridad. A diferencia de `execute`, puede ir antes o después del argumento. Ver [Manifiesto externo](#manifiesto-externo---manifest). |

Pasa el flag global `--output=json` para obtener salida legible por máquinas.

### Ejemplos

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

Disponible desde v0.21.0. Fija los metadatos de selección de un generador en la definición de colección del directorio de trabajo: su entrada en `project-builder.json` (modo path o inline) o en el `collection.json` de la colección.

```sh
builder describe <collection>:<schematic> [--title <title>] [--job <job>]... [--keyword <keyword>]... [--description <text>] [--dry-run] [--manifest <dir>]
```

- Cada flag indicada reemplaza su campo entero, y un campo no indicado se mantiene. `--job "list users" --job "delete users"` deja exactamente esos dos jobs y conserva el título y las keywords. `--job` y `--keyword` se repiten, una flag por elemento.
- Un valor vacío, dos jobs o dos keywords iguales tras pasar a minúsculas, recortar y colapsar espacios, o un resultado sin título y job a la vez se rechaza con `describe_selection_metadata_invalid`. `describe` nunca vacía un campo, así que un generador sin metadatos de selección necesita `--title` y `--job` juntos.
- Solo un generador lleva metadatos de selección. Un evaluador, setup o teardown, y un schematic de una librería instalada, se rechazan con `describe_schematic_refused`.
- Un `describe` rechazado no cambia nada en disco. Sin ninguna flag se niega con `invalid_input`.
- Como `new schematic`, `describe` solo escribe la definición de colección del directorio de trabajo. Una raíz de manifiesto indicada con `--manifest` o `BUILDER_MANIFEST` que no sea el directorio de trabajo se rechaza con `manifest_scoped_authoring_refused`. Un `--manifest` que indica el directorio de trabajo tiene prioridad sobre `BUILDER_MANIFEST`, así que `builder describe --manifest . app:add-route ...` funciona en una shell donde esa variable apunta a otro lugar.
- `--dry-run` informa del archivo que actualizaría sin escribirlo. Con `--output=json` el resultado lleva `name`, `title`, `jobs`, `keywords`, `description`, `file` y `dryRun`.

```sh
builder describe app:add-route --title "Add a route" --job "expose an endpoint" --keyword rest
builder describe app:add-route --job "list users" --job "delete users"
```

## `builder selection shortlist`

Disponible desde v0.23.0. Lista los generadores de las colecciones locales del directorio de trabajo, y desde v0.45.0 los de las bibliotecas que el Manifest declara en `externals`, que cubren al menos un Goal Job, leyendo solo lo que declara cada uno: título, jobs y keywords. No ejecuta nada y no necesita el SDK. Pasa un `--job` por cada Goal Job.

```sh
builder selection shortlist --job "expose an endpoint" --job "validate input"
```

- Un job declarado cubre un Goal Job cuando ambos son la misma frase, sin importar mayúsculas ni espacios. Una keyword lo cubre cuando aparece en el Goal Job como palabra completa, o como frase completa si la keyword tiene varias palabras. No hay coincidencia parcial de palabras ni por solapamiento: la keyword `user` no coincide con `users`, y el job `list users` no cubre `delete users`. El título y la descripción nunca se comparan.
- La lista se ordena por cuántos Goal Jobs cubre cada schematic, de más a menos, y luego por nombre calificado. Nunca se recorta, y una lista vacía es un éxito.
- Las colecciones de una biblioteca se leen del Lock y de la caché, sin consultar ningún registro, y se nombran como las nombra `info`: el nombre o el alias de la biblioteca para su colección por defecto, `<library>/<collection>` para las demás. Una biblioteca que el Manifest no declara por sí mismo, una que solo es dependencia de otra, se puede invocar pero nunca es seleccionable. Una biblioteca declarada que no está instalada falla con `info_collection_not_found` y la sugerencia de ejecutar `builder sync`.
- Un generador sin metadatos de selección nunca aparece. Un único `warn_schematic_unselectable` los nombra a todos, cada uno con su comando `builder describe`. Los evaluadores, setup y teardown ni aparecen ni se nombran.
- Con `--output=json` el resultado es `{"candidates": [{"name", "title", "description", "jobs", "keywords", "covers"}]}`, donde `covers` contiene los Goal Jobs que cubre el candidato. El modo texto imprime una línea por candidato y el aviso en stderr.
- Sin `--job`, o con uno vacío, se rechaza con `selection_goal_job_invalid`. Un workspace sin `project-builder.json` se rechaza con `selection_project_not_initialized`.

## `builder sync`

`builder sync` resuelve lo que declara `project-builder.json` y escribe el resultado en `project-builder-lock.json`. Resuelve las bibliotecas externas, los dialectos que declaran el workspace y cada biblioteca, y el SDK que requiere cada biblioteca y dialecto, y elige una versión de cada uno por Minimal Version Selection. Cada versión elegida se descarga de su registro en la caché de builder (`BUILDER_CACHE_DIR`, o una carpeta `project-builder` dentro del directorio de caché del usuario), y sus dependencias de ejecución se instalan allí con npm, nunca en el workspace. Sync también enlaza el SDK que fija el Lock junto a cada biblioteca en caché, para que sus schematics se ejecuten con él. Una biblioteca que declara o trae su propio `@pbuilder/sdk` falla con `sync_library_own_sdk`. Consulta [Schematics de setup](/es/guides/sync-and-the-lock/#schematics-de-setup) para los schematics de setup del ciclo de vida que ejecuta. Consulta [Usar y publicar schematics de bibliotecas](/es/guides/library-schematics/) y [Sync y el Lock](/es/guides/sync-and-the-lock/). Sync también ejecuta el fixture de conformidad sobre cada dialecto local que es nuevo o que cambió desde que se escribió el Lock; consulta [Escribir un dialecto local](/es/guides/local-dialect/).

```sh
builder sync
```

`builder sync --frozen` instala lo que fija el Lock y nunca lo reescribe. Falla cuando el workspace ya no coincide con el Lock, por ejemplo cuando cambió la carpeta de un dialecto local, y nombra lo que cambió.

```sh
builder sync --frozen
```

`--manifest <dir>` sincroniza el Manifest de otro directorio, indicado como el directorio o como su `project-builder.json`, en lugar del directorio de trabajo. El Lock se escribe junto a ese Manifest. Sin la flag, sync lee `BUILDER_MANIFEST` cuando está definida, y la flag siempre tiene prioridad sobre la variable.

```sh
builder sync --manifest ../app-schematics
```

Desde la CLI v0.53.0, sync también comprueba los ajustes de dialecto contra el Lock. Para cada dialecto definido por un autor pide al runner del SDK, sin ejecutar ninguna factory, el schema de ajustes que declara el dialecto, y lo registra en el Lock bajo `dialects.<name>.settings` (publicado) o `localDialects.<name>.settings` (local). Un dialecto que el runner no puede cargar falla con `sync_dialect_describe_failed` y no se escribe ningún Lock. También falla el sync si la versión fijada de un dialecto ya no declara un ajuste. Ver [Configurar cómo un dialecto lee tus archivos](/es/guides/dialect-settings/) y [Comprobaciones de los ajustes de dialecto](/es/reference/cli-output-and-errors/#comprobaciones-de-los-ajustes-de-dialecto).

### Schematics de setup

Desde v0.47.0, tras instalar la clausura, `builder sync` reúne cada schematic de setup del ciclo de vida (rol `setup`, en cualquier colección de una biblioteca, `default` primero) que el Lock no registra como aplicado. Los ejecuta como raíces de una sola ejecución, primero la dependencia más profunda, cada uno solo con los valores por defecto de su schema, y hace un único commit. Un input de setup obligatorio sin valor por defecto falla con el error habitual de input faltante. La ejecución imprime una línea por setup antes de la línea del Lock, por ejemplo `setup @company/auth:setup applied at 1.0.0`, y con `--output=json` el resultado añade `setups`, una lista de `{library, schematic, version}` que se omite cuando no se ejecutó ninguno. El Lock registra cada setup por biblioteca y schematic; la versión es informativa, así que una actualización no lo vuelve a ejecutar. El registro de una biblioteca que sale de la clausura se quita del Lock.

Si un setup falla, no se hace commit, se restauran los bytes del Lock y sync falla con `sync_setup_failed`. `builder sync --frozen` nunca ejecuta un setup: falla con `sync_setup_pending` mientras haya uno pendiente. El sync desechable de `builder execute --fetch` tampoco ejecuta ninguno. Nada ejecuta los schematics de teardown de una biblioteca.

## `builder add`

Declara una biblioteca externa en el Manifest y luego ejecuta [`builder sync`](#builder-sync). Disponible desde la v0.42.0. Consulta [Agregar y quitar bibliotecas](/es/guides/add-and-remove-libraries/) para la guía completa.

```sh
builder add <library>[@<version or range>] [--force] [--manifest <dir>]
```

- **Versión.** La versión se guarda tal como se escribe: `lib@0.0.2` guarda `0.0.2`, `lib@^0.0.2` guarda `^0.0.2` y `lib` guarda la versión estable más alta, exacta. Una prerelease nunca se elige por sí sola. Cuando la biblioteca solo tiene prereleases, el add falla y nombra la más nueva, que puedes escribir como versión.
- **Nombres.** El nombre de la biblioteca y su alias se comprueban contra los nombres que el Manifest ya usa antes de escribir nada. Un nombre ocupado falla con `invalid_input`.
- **Ya declarada.** Una biblioteca se reconoce por su nombre, con el alias que tenga. Agregarla otra vez con la misma versión, o sin versión, no hace nada. Con otra versión falla con `add_spec_differs`. `--force` sobrescribe la declaración con la versión tal como se escribe y conserva su alias.
- **Atómico.** Cuando el sync falla, el Manifest vuelve a como estaba.
- **Setup.** El sync que ejecuta corre los schematics de setup pendientes de las bibliotecas. Consulta [Schematics de setup](#schematics-de-setup).

| Flag | Efecto |
|---|---|
| `--force` | Sobrescribe la declaración de una biblioteca ya declarada, con la versión tal como se escribe. |
| `--manifest=<dir>` | Declara en el Manifest de este directorio (o este `project-builder.json`) en lugar del del directorio de trabajo. Tiene prioridad sobre `BUILDER_MANIFEST`. |

```sh
# Declarar la versión estable más alta
builder add @company/auth

# Declarar un rango, tal como se escribe
builder add @company/auth@^1.0.0

# Reemplazar la versión declarada
builder add --force @company/auth@^2.0.0
```

## `builder remove`

Quita una biblioteca externa del Manifest y luego ejecuta [`builder sync`](#builder-sync), que la elimina del Lock. Disponible desde la v0.42.0.

```sh
builder remove <library> [--manifest <dir>]
```

Falla con `remove_not_declared` cuando la biblioteca no está declarada. Cuando el sync falla, el Manifest vuelve a como estaba. El sync que ejecuta corre los schematics de setup pendientes, pero nada ejecuta los schematics de teardown del ciclo de vida. `--manifest=<dir>` quita del Manifest de otro directorio y tiene prioridad sobre `BUILDER_MANIFEST`.

```sh
builder remove @company/auth
```

## `builder validate`

`builder validate` indica si el código del workspace está alineado con sus schematics. Ejecuta el schematic en un Dry Run y no escribe nada en el workspace. Las entradas del schematic van después del posicional como flags, igual que en `builder execute`. `--manifest` y `--sdk-root` funcionan como en `execute` y deben ir antes del posicional. Desde la CLI v0.53.0 ejecuta las mismas comprobaciones de ajustes de dialecto que `execute` antes de que empiece el Run; ver [Comprobaciones de los ajustes de dialecto](/es/reference/cli-output-and-errors/#comprobaciones-de-los-ajustes-de-dialecto).

```sh
builder validate <collection>:<schematic> [--<input>=<value> ...]
builder validate --inline <factory source | -> [--<input>=<value> ...]
```

Para un generador, validate es una comprobación de deriva. Informa el Plan del generador como lo hace `builder execute --dry-run`. Un Plan vacío significa que el código está alineado. Un Plan no vacío es la deriva, y ejecutar el generador con `builder execute` y las mismas entradas la aplica:

```text
✗ [CLI] drift: the generator's Dry Run plans 1 operation(s)
  validate_drift
  the Plan is the fix: run the generator with builder execute and the same inputs to apply it
```

Para un evaluador, es decir, uno cuya entrada declara `"role": "evaluation"`, validate informa cada hallazgo que devolvió el schematic, con su regla, severidad, mensaje, ruta y corrección. La comprobación falla cuando al menos un hallazgo tiene la severidad `error`, y pasa cuando todos los hallazgos son advertencias. Los evaluadores necesitan `@pbuilder/sdk` 0.20.0 o posterior. La entrada puede estar en un `collection.json` o en `project-builder.json`, como entrada de ruta o como registro inline (CLI v0.19.9 o posterior); ver [Roles](/es/reference/project-builder-json/#roles). Una evaluación registrada solo inline no puede ejecutarse: `builder validate` falla con `execute_unsupported_registration`.

```text
error hello-content hello.txt — hello.txt must say hello (fix: default:greet) [evals:check]
✗ [CLI] the evaluation reported 1 finding(s) with the severity error
  validate_findings
```

Sin posicional, `builder validate` ejecuta todos los evaluadores del Manifest e informa sus hallazgos juntos. Desde v0.44.0 eso incluye los evaluadores de los `externals` instalados, y un Manifest sin evaluadores para ejecutar falla con `validate_no_evaluators` (salida 3) en lugar de pasar. Desde v0.46.0 omite los evaluadores `hidden` y `private`; uno `hidden` igual se ejecuta cuando se nombra, y uno `private` nombrado en la CLI se rechaza con `execute_schematic_not_executable`.

Desde v0.49.0, un nombre seguido de dos puntos ejecuta todos los evaluadores de un grupo: `<collection>:` para una colección local, `<library>:` para todas las colecciones de un external y `<library>/<collection>:` para una colección de un external. Omite los evaluadores `hidden` y `private` y acepta `--include` y `--exclude` como validate sin posicional; cualquier otro flag de input se rechaza con `cli_unknown_flag`, así que `--output` va antes del nombre. Un grupo sin evaluadores para ejecutar falla con `validate_no_evaluators` (salida 3), y un nombre que el Manifest no tiene, con `execute_collection_not_found` (salida 2). Consulta [Ejecuta los evaluadores de un grupo](/es/guides/validate/#ejecuta-los-evaluadores-de-un-grupo).

```sh
builder validate --output=json @company/checks:
```

```sh
builder validate
```

Desde v0.20.1, una evaluación que falla al ejecutarse no oculta a las demás: `result` contiene los hallazgos de cada evaluación que corrió, y `error` es el error tipado de la primera que no pudo correr, por nombre calificado, con cada evaluación fallida y su propio error en `error.evaluations`. El mensaje es `the evaluation "<name>" could not run: <message>` con un solo fallo, o `2 evaluations could not run: "default:silent", "default:sourced"` con varios. El código de salida es la familia de ese primer error, nunca 6. Con v0.20.0 y anteriores, `result` quedaba vacío y no se informaban los demás hallazgos.

Desde v0.20.1, un hallazgo cuyo `fix` nombra un schematic que no se resuelve en el Manifest se informa sin cambios y añade el aviso `warn_fix_schematic_unresolved`: `a finding's fix names the schematic "default:clean-todo", which does not resolve in the Manifest`.

Con `--output=json`, `result` contiene el rol y el Plan o los hallazgos:

```json
{"result":{"role":"generator","plan":[{"class":"create","path":"hello.txt"}]},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

```json
{"result":{"role":"evaluation","findings":[{"rule":"hello-content","message":"hello.txt must say hello","severity":"error","path":"hello.txt","fix":{"schematic":"default:greet"},"source":"evals:check"}]},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

| Código de salida | Cuándo |
|---|---|
| 0 | El Plan está vacío, o ningún hallazgo tiene la severidad `error`. |
| 6 | El Plan no está vacío, o al menos un hallazgo tiene la severidad `error`. |
| 2 | Un error de uso, como `--commit=always` (validate solo acepta `--commit=never`) o un schematic que no está registrado. |
| 5 | El schematic falló durante la ejecución. |

Cuando la comprobación no puede ejecutarse, validate termina con el código del error, nunca con 6.

Desde v0.48.0, `--fetch` comprueba el proyecto con los evaluadores de una biblioteca que el Manifest no declara, y la descarga solo para esa ejecución, como `builder execute --fetch`. Debe ir antes del posicional. `<library>[@<version or range>][/<collection>]:<evaluator>` ejecuta un evaluador, y `<library>[@<version or range>][/<collection>]` ejecuta todos los evaluadores de la biblioteca, o de esa colección, salvo los ocultos y los privados. Un `project-builder.json` en el directorio de trabajo no lo rechaza; `--manifest` sí (`execute_fetch_manifest_conflict`). Un generador se rechaza con `validate_fetch_evaluator_required` (salida 2). Consulta [Comprobar un proyecto con los evaluadores de una biblioteca](/es/guides/run-a-library-once/#comprobar-un-proyecto-con-los-evaluadores-de-una-biblioteca).

```sh
builder validate --fetch @company/checks@^1.0.0
```

Desde v0.58.8, `--inline` ejecuta como evaluador una factory dada en la línea de comandos, de modo que se puede probar una comprobación antes de crear el evaluador. No admite un nombre. La fuente, `-` para la entrada estándar, los flags de input y los rechazos (`execute_inline_source_empty` y `execute_inline_conflict`) son los de [`builder execute --inline`](#ejecutar-una-factory-sin-schematic---inline), y `--include` y `--exclude` llegan a la factory como listas. La ejecución nunca escribe cambios y no corre ningún evaluador del proyecto. Sus hallazgos, su resultado y su código de salida son los de cualquier evaluador. Consulta [Probar una factory con --inline](/es/guides/try-a-factory-inline/#comprobar-el-proyecto-con-un-evaluador).

```sh
builder validate --inline "$(cat evaluator.ts)"
```

Desde v0.58.12, validate también dice qué SDK se ejecutó, por versión y fuente, nunca por ruta, como hace `execute`: una línea `SDK <version> (source: <source>)` como texto, una vez para las evaluaciones que se ejecutaron con el mismo SDK y justo antes de la última línea, y un objeto `sdk` `{"version", "source"}` en `result`, junto a `findings` o `plan`. Está ausente cuando la comprobación no pudo ejecutarse con ningún SDK. Consulta [Qué SDK se ejecutó](#qué-sdk-se-ejecutó).

```json
{"result":{"role":"evaluation","findings":[],"sdk":{"version":"0.56.0","source":"workspace"}},"warnings":[{"code":"warn_dry_run","message":"dry run: nothing is written to the workspace"}]}
```

## `builder mcp`

Disponible desde v0.35.0. `builder mcp` inicia un servidor MCP por stdio, para que un cliente de IA como Claude Code, Cursor o Codex llame a los comandos de Project Builder como herramientas en lugar de ejecutarlos en una shell. `builder mcp install` escribe la entrada del servidor en la configuración del cliente. Consulta [Conectar el agente por MCP](/es/guides/ai-agents/#conectar-el-agente-por-mcp) para saber cuándo usarlo. Para que un agente respete tus reglas de arquitectura, consulta [¿Cómo hago que los agentes de IA respeten nuestras reglas de arquitectura?](/es/guides/agents-follow-architecture-rules/).

```sh
builder mcp [--global]
builder mcp install [--agent <name>] [--global] [--manifest <dir>] [--sdk-root <dir>] [--print]
```

### Herramientas

El servidor ofrece una herramienta por comando, con el nombre de la ruta del comando y `_` entre palabras: `execute`, `validate`, `info`, `describe`, `sync`, `init`, `add`, `remove`, `new_schematic`, `new_collection`, `selection_shortlist` y `selection_dry_run`. Cada herramienta llama al mismo caso de uso que su comando.

- Una herramienta recibe los flags del comando como argumentos, con `_` en lugar de `-` (`dry_run`, `sdk_root`), y su argumento posicional como `name`. `execute`, `validate` y `selection_dry_run` reciben los inputs del schematic en un objeto `inputs`: un string o un número se convierte en `--<key>=<value>`, `true` en `--<key>`, `false` en `--no-<key>`, un array repite el flag y `null` se omite. Un argumento desconocido falla con `cli_unknown_flag`.
- Una herramienta devuelve el mismo sobre que el comando imprime con `--output=json`, como texto y como `structuredContent`. Es un error (`isError`) exactamente cuando el comando terminaría con un código distinto de cero, y el error lleva el mismo código.
- Ninguna herramienta hace preguntas. `--interactive`, `--non-interactive`, `--strict`, `--force`, `--auto-install` y `--mcp=prompt` no tienen argumento. Una llamada a la que le faltan inputs obligatorios falla como `execute` sin terminal, y el error nombra esos inputs.
- Todas las herramientas reciben `workspace`, una ruta absoluta. Sin él, el workspace es el directorio donde arrancó el servidor. Un servidor iniciado con `--global` lo exige: una llamada sin él falla con `execute_project_not_initialized`.
- Las skills no se ofrecen como herramientas. `builder init` las escribe como archivos.

### `builder mcp install`

`builder mcp install` escribe una entrada llamada `project-builder` en cada cliente compatible que encuentra en tu directorio personal. `--agent <name>` elige un solo cliente, se encuentre o no. Hasta v0.35 el flag era `--client`: sigue funcionando, emite la advertencia `warn_mcp_client_deprecated` y falla con `invalid_input` si se pasa junto con `--agent`.

| Cliente (`--agent`) | Archivo de proyecto | Archivo de usuario (`--global`) | Se detecta cuando existe en el directorio personal |
|---|---|---|---|
| Claude Code (`claude-code`) | `.mcp.json` | `~/.claude.json` | `.claude.json` o `.claude/` |
| Cursor (`cursor`) | `.cursor/mcp.json` | `~/.cursor/mcp.json` | `.cursor/` |
| Gemini CLI (`gemini`) | `.gemini/settings.json` | `~/.gemini/settings.json` | `.gemini/settings.json` |
| Antigravity (`antigravity`) | `.agents/mcp_config.json` | `~/.gemini/config/mcp_config.json` | `.gemini/antigravity/` |
| Codex (`codex`) | `.codex/config.toml` | `~/.codex/config.toml` | `.codex/` |
| OpenCode (`opencode`) | `opencode.json` | `~/.config/opencode/opencode.json` | `.config/opencode/` |

- Por defecto escribe los archivos de proyecto, y se ejecuta desde la raíz del proyecto. La entrada ejecuta `builder mcp` desde el `PATH`. Para Gemini CLI, Antigravity, Codex y OpenCode la entrada además fija `cwd` en la ruta absoluta del proyecto.
- `--global` escribe en cambio los archivos de usuario. La entrada ejecuta el binario por su ruta absoluta como `builder mcp --global`, porque un cliente abierto desde un lanzador de escritorio muchas veces no tiene el `PATH` de la shell. `--manifest` y `--sdk-root` se guardan en el entorno de la entrada como `BUILDER_MANIFEST` y `BUILDER_SDK_ROOT`.
- Un archivo que comparte otras configuraciones conserva todas sus otras claves, sus comentarios y su marca de orden de bytes. En un `config.toml` de Codex solo se reemplazan la tabla `[mcp_servers.project-builder]` y sus subtablas, y se conservan los finales de línea CRLF.
- Volver a ejecutar install es seguro. Reporta cada archivo como `created`, `updated` o `unchanged`.
- Codex carga el `.codex/config.toml` de un proyecto solo si confías en ese proyecto, así que escribir ese archivo emite la advertencia `warn_mcp_codex_untrusted`. Claude Code pregunta antes de iniciar un servidor desde el `.mcp.json` de un proyecto.
- `--print` no escribe nada. Muestra el comando que inicia el servidor y un bloque `mcpServers` para pegar en cualquier otro cliente. No acepta `--agent`: la combinación falla con `invalid_input`.

Reinicia el cliente después de install para que inicie el servidor.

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

Con `--output=json`, el resultado es `{"scope": "project" | "global", "entries": [{"client", "file", "action"}]}`, o `{"command", "mcpServers"}` con `--print`:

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

### Errores

| Código | Salida | Cuándo |
|---|---|---|
| `mcp_install_no_client` | 2 | No se encontró ningún cliente compatible en el directorio personal. Pasa `--agent`, o usa `--print` y pega el bloque. |
| `mcp_install_config_invalid` | 3 | El archivo de configuración de un cliente no se puede parsear. El archivo queda como estaba. |
| `mcp_install_write_failed` | 3 | El archivo de configuración de un cliente no se puede leer ni escribir. |
| `invalid_input` | 2 | `--agent` nombra un cliente que no está en la tabla anterior, se pasan `--agent` y `--client` juntos, o se pasa `--print` con `--agent`. |

### Límites

- Un archivo de proyecto de Gemini CLI, Antigravity, Codex u OpenCode guardado en el repositorio contiene el `cwd` absoluto de la máquina que ejecutó install. Un `cwd` relativo no ayudaría: Codex, por ejemplo, lo resuelve contra el directorio donde arrancó Codex.
- El servidor hereda el entorno con el que lo inicia el cliente. Si `BUILDER_MANIFEST` o `BUILDER_SDK_ROOT` están definidos en ese entorno, todas las llamadas los usan, igual que la CLI en esa shell. Una herramienta que recibe `manifest` reemplaza `BUILDER_MANIFEST` en cada llamada: `describe` y `new_schematic` solo aceptan el propio workspace, y `execute`, `validate`, `selection_dry_run`, `info` y `sync` leen el directorio que indica.
- Antes de v0.35.2, la herramienta `new_schematic` falla con `new_codegen_failed` cuando el servidor arrancó fuera del workspace, que es lo habitual con `--global`. Actualiza la CLI, o ejecuta `builder new schematic` en una terminal desde el workspace.
