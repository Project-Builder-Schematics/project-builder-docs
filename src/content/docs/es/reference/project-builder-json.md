---
title: project-builder.json
description: Cada clave del archivo de configuración del workspace que escribe builder init, lo que la CLI lee de él, y el JSON schema que usan los editores para validarlo.
sidebar:
  order: 4
---

`project-builder.json` vive en la raíz del proyecto y ancla el workspace. `builder init` lo escribe; `builder execute`, `builder new schematic`, `builder info`, `builder sync` y `builder validate` lo leen.

## Validación en el editor

`builder init` escribe un puntero `$schema` al schema que distribuye `@pbuilder/sdk`:

```json
{
  "$schema": "./node_modules/@pbuilder/sdk/schemas/project-builder.schema.json"
}
```

Una vez instalado `@pbuilder/sdk`, los editores con soporte de JSON schema (VS Code, los IDE de JetBrains y cualquier editor con un language server de JSON) validan el archivo y autocompletan sus claves. Con una [raíz externa del SDK](/es/reference/cli-commands/#sdk-externo-sdkroot), `node_modules/@pbuilder/sdk` es un enlace a esa raíz, así que la misma ruta sigue resolviendo.

Un `collection.json` tiene su propio schema, `collection.schema.json`, que `builder new collection` escribe en el archivo que crea (CLI v0.58.0 y `@pbuilder/sdk` 0.37.0 o posterior). El Manifest y cada `collection.json` comparten una sola definición de lo que contiene una colección, y esa definición es cerrada: un editor marca una clave que ninguna regla le da y la CLI advierte con `warn_collection_definition_unknown_key`. [El schema de la definición de colección](/es/guides/collection-definition-schema/) lista cada clave y explica la advertencia.

## Ejemplo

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

## Claves de nivel superior

| Clave | Tipo | Lo que escribe `init` | Propósito |
|---|---|---|---|
| `$schema` | string | la ruta de arriba | Indica a los editores dónde está el schema. La CLI no lo lee. Desde CLI v0.58.0 es la ruta del schema de la raíz del SDK que resuelve, y `builder init --force` conserva el que ya está. |
| `version` | string | `"1"` | Versión del formato de configuración. |
| `collections` | object | `{}` | Colecciones por nombre. Ver [`collections`](#collections). |
| `externals` | object | `{}` | Bibliotecas externas por nombre de paquete, cada una `{ "registry": "npm", "range": "<rango semver>" }` con un `"alias"` opcional. [`builder sync`](/es/reference/cli-commands/#builder-sync) las resuelve y las fija en el Lock, y `builder execute` ejecuta sus schematics. Ver [`externals`](#externals). |
| `dialects` | object | no se escribe | Dialectos por nombre. Un dialecto local es `{ "path": "<archivo base>", "conformance": "<archivo del fixture>" }`; uno publicado, con el nombre de su paquete como clave, es `{ "registry": "npm", "range": "<rango de versiones>" }`. `builder sync` ejecuta el fixture y registra el dialecto en el Lock. Ver [Escribir un dialecto local](/es/guides/local-dialect/) y [Publicar y usar un paquete de dialecto](/es/guides/published-dialect/). |
| `glob` | object | `{ "exclude": [".git/**", "node_modules/**"] }` | `exclude` lista patrones glob cuyos archivos nunca devuelve `glob` de `@pbuilder/sdk/commons`. `init` agrega `node_modules/**` solo cuando el workspace tiene un `package.json`. |
| `dependencies` | object | no se escribe | El nombre anterior de `externals`. `init --force` lo mueve a `externals` sin cambiar sus valores. Después, `builder sync` rechaza un valor de tipo string (`"externals" must be an object of declarations keyed by package name`), así que reescribe cada entrada con la forma de `externals`. |
| `settings` | object | los valores por defecto de abajo | Ver [`settings`](#settings). |
| `skill` | object | `{ "enabled": true, "path": ".claude/skills/pbuilder/SKILL.md" }` | El skill de agente que instala `init`. `enabled` es `true` solo cuando `init` escribió los archivos de skill, así que es `false` tras `init --no-skill` y en un workspace que no usa Claude Code. |
| `sdk` | object | no se escribe | Ver [`sdk`](#sdk). |

Las claves que la CLI no conoce se conservan tal cual, también con `init --force`, así que puedes guardar tus propios datos en el nivel superior.

## `collections`

Cada entrada de `collections` adopta una de dos formas.

En modo colección, la entrada apunta a un `collection.json`:

```json
{
  "collections": {
    "widgets": { "path": "./libs/widgets/collection.json" }
  }
}
```

Una entrada con un string `path` siempre se lee como modo colección.

Un contenedor de schematics asocia nombres de schematic a sus directorios. `builder new schematic` escribe esta forma en `default`:

```json
{
  "collections": {
    "default": {
      "api-endpoint": { "path": "./schematics/api-endpoint" }
    }
  }
}
```

Una colección local puede declarar un `alias`, un string, junto a su `path` o entre sus schematics. Desde la CLI v0.50.0 sustituye el nombre de la colección donde se acepte un nombre y nunca lo reemplaza, así que puedes renombrar una colección sin romper los nombres en uso, o dar un nombre corto a uno largo. Una vez publicada la biblioteca, `<library>/<alias>:<schematic>` direcciona la colección desde fuera, y un invoke dentro de la biblioteca puede nombrar su propia colección por nombre o por alias.

```json
{
  "collections": {
    "web": { "path": "./libs/web/collection.json", "alias": "app" }
  }
}
```

Un alias igual a otro nombre (una colección local, un external, un alias o un `<library>/<collection>`) se rechaza con `invalid_input`, con la misma comprobación que el alias de un external. La colección `default` no admite alias: `invalid_input` con `the collection "default" takes no alias; remove its alias, since the library's name already addresses it once published`. [`builder info`](/es/reference/cli-commands/#builder-info) muestra `web (alias: app)`. Un schematic llamado `alias` sigue siendo un schematic, porque la entrada de un schematic siempre es un objeto.

Una colección que el Manifest define por sí mismo puede estar vacía: `builder new collection <name> --inline` registra `"<name>": {}` (CLI v0.58.0 o posterior). Cada clave que puede contener una definición, una entrada de ruta o una entrada inline está en [El schema de la definición de colección](/es/guides/collection-definition-schema/#las-claves-de-una-definición-de-colección).

Dentro de un contenedor de schematics, la clave `schematics` está reservada para registros inline (`{ "schematics": { "<name>": { "factory": "<module>#<export>" } } }`). `builder execute` rechaza un schematic registrado solo inline con `execute_unsupported_registration`, y un nombre registrado de ambas formas con `execute_ambiguous_registration`. Ver [Salida y errores de la CLI](/es/reference/cli-output-and-errors/).

Todas las rutas son relativas al workspace y deben quedar dentro de él.

### Roles

Una entrada de schematic que el propio Manifest define puede declarar un `role`. Esto vale para una entrada de ruta en un contenedor de schematics (`{ "path": ... }`) y para un registro inline bajo la clave reservada `schematics` (por ejemplo `{ "inputs": {} }`). El campo significa lo mismo que `role` en una entrada de `collection.json`. Requiere la CLI v0.19.9 o posterior: las versiones anteriores ignoraban un `role` en `project-builder.json` y trataban cada uno de esos schematics como generador, así que `builder execute` ejecutaba un evaluador y `builder info` lo listaba como seleccionable.

| Valor | Qué hace la CLI con el schematic |
|---|---|
| `generator` | El valor por defecto. `builder execute` lo ejecuta, y `builder validate` informa su Plan como comprobación de drift. |
| `evaluation` | `builder validate` lo ejecuta e informa sus hallazgos. `builder execute` lo rechaza con `execute_schematic_not_executable` (razón `schematic_role_evaluation`), código de salida 2. |
| `setup`, `teardown` | Un schematic de ciclo de vida. Solo se ejecuta en su momento del ciclo de vida, así que `builder execute` lo rechaza con `execute_schematic_not_executable` (razón `schematic_role_lifecycle`), código de salida 2. |

Una entrada sin `role`, o con `"role": null`, es un generador. `builder info <collection>` lista cada schematic con su rol, y solo los generadores son seleccionables.

El rol también decide qué devuelve un [`invoke`](/es/guides/invoke/) del schematic (CLI v0.20.0 o posterior). Una evaluación invocada corre en solo lectura, sus ediciones se descartan y devuelve sus Findings a quien la llamó. Cualquier otro rol corre como hijo generador. `builder new schematic` todavía no tiene la opción `--role`, así que añade el rol aquí a mano y vuelve a ejecutar codegen; consulta [Escribir un evaluador](/es/guides/evaluations/#crear-el-schematic).

Cada entrada de ruta y cada schematic de un `collection.json` puede ser invocado por otro schematic del workspace. Un registro inline no: invocarlo falla como schematic desconocido de su colección.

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

Aquí `builder validate default:hex-boundaries`, o `builder validate` sin argumento, ejecuta `hex-boundaries` e informa sus hallazgos. `builder execute default:hex-boundaries` falla con `execute_schematic_not_executable`.

El valor debe ser uno de los cuatro strings exactos. Cualquier otro valor, como `""`, `"Generator"`, `"linter"`, un número, un objeto o un array, invalida toda la definición de la colección, así que se rechaza cada schematic de esa colección, no solo el que declara el rol. La CLI termina con código 3 y razón `schematic_role_unknown`. `builder execute` y `builder validate <collection>:<schematic>` informan `collection_definition_invalid`; `builder info` y `builder validate` sin argumento informan `info_collection_definition_invalid`. El detalle nombra el schematic y el valor tal como está escrito:

```text
schematic "hex-boundaries" declares the role "linter"; a role is generator, setup, teardown or evaluation
```

Para corregirlo, fija el rol en `generator`, `setup`, `teardown` o `evaluation`, o quítalo para un generador.

`builder execute` y `builder validate` no ejecutan un schematic registrado solo inline. Por eso, un registro inline declarado como evaluación hace que `builder validate` sin argumento falle con `execute_unsupported_registration`, código de salida 2, el mismo error que da `builder execute` para él. Registra un evaluador como entrada de ruta o en un `collection.json`.

### Metadatos de selección

Desde la CLI v0.21.0, una entrada de generador lleva aquello por lo que se elige: un `title`, una lista de `jobs` y, de forma opcional, `keywords` y una `description`. Los campos significan lo mismo en una entrada path, un registro inline y una entrada de `collection.json`. `builder new schematic` los escribe a partir de sus flags obligatorias `--title` y `--job`, y [`builder describe`](/es/reference/cli-commands/#builder-describe) los cambia después.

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

| Campo | Valor |
|---|---|
| `title` | Un título de una línea. Obligatorio en cuanto aparece `title`, `jobs` o `keywords`. |
| `jobs` | Jobs no vacíos y distintos, cada uno un verbo más un objeto. Obligatorio en cuanto aparece `title`, `jobs` o `keywords`. |
| `keywords` | Opcional. Términos no vacíos y distintos que ayudan a encontrar el schematic. |
| `description` | Opcional. Qué hace el schematic. `builder info` la lee primero aquí y, si falta, de `schema.json`. |

Los jobs y las keywords se comparan tras pasar a minúsculas, recortar y colapsar espacios. Un generador que no declara ninguno de `title`, `jobs` y `keywords` sigue siendo ejecutable pero nunca es seleccionable, y `builder info` lo nombra en `warn_schematic_unselectable`. Un generador que declara alguno de ellos sin `title` y `jobs` a la vez invalida la definición de colección (razón `selection_metadata_incomplete`, código de salida 3), y un valor vacío o repetido también (razón `selection_metadata_invalid`). `builder execute`, `builder validate` y `builder info` la rechazan. Solo un generador lleva metadatos de selección: la CLI ignora estos campos en una entrada de evaluación, setup o teardown.

### Requisitos

CLI v0.57.0 o posterior, con `@pbuilder/sdk` 0.36.0 o posterior. Una entrada de schematic puede declarar `requires`, junto a `role` y los metadatos de selección. Sus claves son nombres de dialectos y sus valores son listas de capacidades de ese dialecto. Una capacidad es algo que un dialecto ofrece además de leer y editar un archivo. El campo significa lo mismo en una entrada de ruta, un registro inline y una entrada de `collection.json`.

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

| Dialecto | Capacidades que ofrece |
|---|---|
| `typescript` | `types`: el factory puede llamar a `.types()` sobre un handle del dialecto |
| cualquier otro dialecto, incluido uno definido por un autor | ninguna |

Un schematic que no declara `requires` no requiere nada. La CLI rechaza un dialecto desconocido, una capacidad que el dialecto no ofrece y un valor que no es un objeto de listas de strings, siempre al registrar y antes de cualquier Run, con `invalid_input` en la operación `config.requires`. Antes de una Run, `builder execute` y `builder validate` comprueban además que el workspace puede cumplir el requisito de cada schematic raíz. [Requerir tipos a un dialecto](/es/guides/dialect-requirements/) explica la función, y [Comprobaciones de requisitos](/es/reference/cli-output-and-errors/#comprobaciones-de-requisitos) lista cada mensaje.

## `externals`

`externals` lista las bibliotecas que usa el workspace, con su nombre de paquete como clave. Una biblioteca es un paquete que incluye colecciones de schematics. `builder sync` resuelve cada entrada, la instala en la caché de builder y la fija en el Lock, y `builder execute` ejecuta sus schematics.

```json
{
  "externals": {
    "@company/auth": { "registry": "npm", "range": "^1.0.0" },
    "@company/ui": { "registry": "npm", "range": "^2.0.0", "alias": "ui" }
  }
}
```

| Campo | Tipo | Significado |
|---|---|---|
| `registry` | string | El id del ecosistema. `npm` es el que lee `builder sync`. Con `npm`, la URL del registro y las credenciales salen de la configuración de npm: las variables de entorno `npm_config_*` (incluida `npm_config_@scope:registry`), luego el `.npmrc` del proyecto junto al Manifest, luego el `.npmrc` del usuario, luego el npmrc global, y si no `https://registry.npmjs.org`. Una credencial se envía solo a URLs de su host y nunca llega al Lock ni a ningún mensaje |
| `range` | string | El rango de versiones que acepta el workspace. Sync toma la versión más baja que cumple este rango y todos los demás requisitos del cierre |
| `alias` | string | Opcional. Un segundo nombre que direcciona la colección por defecto de la biblioteca, y `<alias>/<collection>` las demás. Agrega un nombre y nunca reemplaza el nombre del paquete. Una colección local tiene su propio [`alias`](#collections). Un alias igual a otro nombre direccionable se rechaza con `invalid_input` |

Un external que contiene `exclude` se rechaza. El nombre de una biblioteca, o su alias, direcciona su colección por defecto: `@company/auth:login`, o `ui:button`. Consulta [Usar y publicar schematics de bibliotecas](/es/guides/library-schematics/#ejecutar-un-schematic-de-una-biblioteca) para las direcciones, y [Sync y el Lock](/es/guides/sync-and-the-lock/) para el Lock.

Los archivos antiguos llaman `dependencies` a esta clave. Todavía se lee, con `warn_manifest_legacy_dependencies`, y un archivo con ambas claves se rechaza.

## `settings`

| Clave | Tipo | Por defecto | Valores |
|---|---|---|---|
| `autoInstall` | boolean | `true` | |
| `conflictPolicy` | string | `"child-wins"` | `child-wins`, `strict` |
| `depValidation` | string | `"dev"` | `dev`, `strict` |
| `schematicCollections` | string[] | `["default"]` | Nombres de colección, en orden |
| `astCache` | object | `evaluation` 16, `generator` sin límite | Un `limit` por rol. Consulta [`astCache`](#astcache). |

`schematicCollections` es la lista ordenada de colecciones donde se busca un schematic indicado sin colección, y su primera entrada es la colección en la que escribe `builder new schematic`. Una lista ausente o vacía equivale a `["default"]`.

La CLI todavía no actúa sobre `autoInstall`, `conflictPolicy` ni `depValidation`, y no valida sus valores. El schema lista los valores documentados para que los editores marquen un error de tipeo.

Un `settings` ausente o `null` equivale a todos los valores por defecto. Las claves desconocidas dentro de `settings` se pierden cuando `init --force` reescribe el archivo.

Las dos claves de dialecto se documentan en [`settings.dialects`](#settingsdialects) y [`settings.overrides`](#settingsoverrides). Ambas requieren la CLI v0.53.0 o posterior y las versiones del SDK de [Versiones del SDK para los ajustes de dialecto](#versiones-del-sdk-para-los-ajustes-de-dialecto).

| Clave | Tipo | Dónde se acepta |
|---|---|---|
| `dialects` | object | el Manifest del workspace, una definición de colección y una entrada de schematic |
| `overrides` | array | solo el Manifest del workspace |
| `autoInstall`, `conflictPolicy`, `depValidation`, `schematicCollections`, `schematicsRoot` | los de arriba | solo el Manifest del workspace |

Una definición de colección o una entrada de schematic que contenga `overrides`, o alguna de las cinco claves de la última fila, se rechaza con `invalid_input`; ver [Salida y errores de la CLI](/es/reference/cli-output-and-errors/#comprobaciones-de-los-ajustes-de-dialecto).

### `settings.dialects`

`settings.dialects` define cómo lee un archivo un [dialecto](/es/concepts/dialects/). Cada clave es el nombre de un dialecto, como `typescript` o `yaml`, nunca el nombre de la biblioteca AST que hay detrás. El valor es un objeto con los ajustes de ese dialecto. El dialecto es uno del SDK o uno declarado en la clave de nivel superior [`dialects`](#claves-de-nivel-superior); cualquier otro nombre se rechaza.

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

La misma forma se acepta en tres lugares:

| Nivel | Dónde | Ajustes que acepta |
|---|---|---|
| Workspace | `settings.dialects` en `project-builder.json` | todos los ajustes |
| Definición de colección | `settings.dialects` en un `collection.json`, o la clave `settings` de una colección que define el propio Manifest, junto a sus schematics | los ajustes que no nombran un archivo del workspace |
| Schematic | `settings.dialects` en la entrada de un schematic | los ajustes que no nombran un archivo del workspace |

Sin ningún `settings.dialects`, cada dialecto usa sus valores por defecto y la CLI no pasa ningún ajuste al Run.

#### Ajustes de los dialectos del SDK

| Dialecto | Ajuste | Valores | Por defecto | Se acepta en |
|---|---|---|---|---|
| `typescript` | `jsx` | `preserve`, `react`, `react-native`, `react-jsx`, `react-jsxdev` | `preserve` | todos los niveles |
| `typescript` | `target` | `es5`, `es2015` a `es2025`, `esnext` | `esnext` | todos los niveles |
| `typescript` | `tsconfig` | una ruta, relativa a la raíz del workspace, a un archivo del workspace | ninguno | solo el Manifest del workspace y sus overrides |
| `yaml` | `version` | `1.1`, `1.2` | `1.2` | todos los niveles |

Los dialectos `json` y `css` no declaran ningún ajuste. `react`, `angular` y `nestjs` se componen sobre `typescript` y no declaran ninguno propio, así que un ajuste de TypeScript se escribe bajo `typescript` incluso para un archivo que edita uno de ellos; bajo el nombre del dialecto compuesto se rechaza. Todos los ajustes cambian cómo se lee un archivo y ninguno cambia cómo se imprime. Una opción de la propia biblioteca AST se rechaza como cualquier ajuste no declarado.

`tsconfig` hace que el dialecto TypeScript tome `jsx` y `target` de ese archivo, siguiendo sus `extends` relativos, como valores por defecto por debajo de todos los demás niveles. Un nombre de paquete en `extends`, como `@tsconfig/node20/tsconfig.json`, no se lee. Un dialecto que escribió un autor puede declarar ajustes propios; ver [Ajustes para un dialecto que escribiste](/es/guides/dialect-settings/#ajustes-para-un-dialecto-que-escribiste).

### `settings.overrides`

`settings.overrides` es una lista ordenada de entradas `{ "files", "dialects" }` que definen ajustes de dialecto para los archivos que coinciden. Existe solo en el Manifest del workspace.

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

| Campo | Valor |
|---|---|
| `files` | Una lista no vacía de patrones relativos a la raíz del workspace. Un patrón se compara segmento a segmento: `*` cualquier carácter dentro de un segmento, `**` cualquier número de segmentos, `?` un carácter, `{a,b}` cualquiera de las dos alternativas. No hay negación. |
| `dialects` | La forma de `settings.dialects`, comprobada igual. Un override puede definir `tsconfig`. |

Para un archivo, se aplican todos los overrides cuyos patrones coinciden, en el orden de la lista, combinados clave por clave, de modo que el override posterior gana en cada clave. Un override que no coincide con ningún archivo no es un error ni un aviso. Un override sin `files`, con un patrón vacío, con un patrón absoluto o con un patrón que sale del workspace con `..` se rechaza, y el mensaje nombra el override por su posición, contada desde 1.

### Orden de precedencia

Para cada archivo que abre un schematic, un ajuste se resuelve de menor a mayor prioridad:

1. el valor por defecto que declara el dialecto;
2. el valor leído del archivo que nombra `tsconfig`;
3. `settings.dialects` del Manifest del workspace;
4. cada entrada coincidente de `settings.overrides`, en orden;
5. `settings.dialects` de la definición de colección de la colección del schematic;
6. `settings.dialects` de la entrada del schematic.

Los niveles se combinan clave por clave. Un ajuste definido en cualquier nivel gana sobre el valor leído de `tsconfig`. La guía [Configurar cómo un dialecto lee tus archivos](/es/guides/dialect-settings/) explica el orden con ejemplos.

### Qué quita la publicación

El build de producción de una biblioteca copia el Manifest en el paquete y quita todo `settings.dialects` y todo `settings.overrides`, incluidos los ajustes de lectura como `jsx`, junto con `settings.schematicCollections`, `glob.exclude`, `sdk.root` y `settings.astCache`. El workspace que instala la biblioteca aplica sus propios ajustes. Los `settings.dialects` de las definiciones de colección que copia se quedan, así que los valores por defecto de una biblioteca viajan con ella. El Manifest del workspace no cambia. Un paquete cuyo Manifest aún contiene `settings.dialects` o `settings.overrides` no detiene al consumidor: la CLI los ignora y emite `warn_library_workspace_setting`, una vez por biblioteca y clave.

### Versiones del SDK para los ajustes de dialecto

| `@pbuilder/sdk` | Efecto |
|---|---|
| anterior a 0.31.0 | Rechaza todo ajuste de dialecto, en cualquier nivel, antes de que empiece el Run. Un Manifest que no define ninguno sigue funcionando. |
| 0.31.0 | Acepta los ajustes de los dialectos del SDK. |
| 0.32.0 | Además informa del schema de ajustes de un dialecto que escribió un autor, que `builder sync` registra en el Lock. Antes, un ajuste bajo un dialecto definido por un autor se rechaza. |

### `astCache`

`settings.astCache` limita cuántos archivos analizados (ASTs) conserva en memoria una ejecución a la vez. Un handle de dialecto conserva el AST de su archivo para que las ops siguientes no lo analicen de nuevo. Sin límite, una evaluación que abre miles de archivos conserva todos los ASTs hasta que termina la ejecución. Con un límite, la ejecución descarta el AST usado hace más tiempo cuando conservaría más que el límite, y el handle vuelve a analizar su archivo la próxima vez que lo usas. Úsalo para mantener estable la memoria de una evaluación grande. Consulta [Evaluar una base de código grande](/es/guides/evaluations/#evaluar-una-base-de-código-grande).

Rige desde la CLI v0.55.0 y con `@pbuilder/sdk` 0.34.0 o posterior.

Tiene un solo campo, `limit`: un entero positivo o el string `"unbounded"`. Dónde lo escribes decide su forma:

| Dónde | Forma |
|---|---|
| `settings.astCache` en el Manifest del workspace | Por rol: `evaluation` y `generator` |
| `settings.astCache` en la definición de una colección | Por rol: `evaluation` y `generator` |
| `settings.astCache` en la entrada de un schematic | `{ "limit": ... }` simple, porque un schematic tiene un solo rol |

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

Aquí `hex-boundaries` conserva como máximo 2 ASTs vivos. Cualquier otra evaluación conserva como máximo 8, y un generador los conserva todos.

**Valores por defecto.** Sin límite en ningún nivel, un schematic `evaluation` conserva 16 ASTs vivos y un `generator` los conserva todos (`"unbounded"`). Los roles de ciclo de vida `setup` y `teardown` usan la clave `generator` y su valor por defecto, y no tienen clave propia.

**Qué valor gana.** Un schematic recibe el límite más específico que exista: su propia entrada, luego la clave de su rol en la definición de su colección, luego la clave de su rol en el Manifest del workspace y por último el valor por defecto de su rol. La clave de un rol nunca llega a un schematic del otro rol. Un schematic de una librería toma su límite de su propio rol y sus propios niveles, y un schematic que otro invoca conserva su propio límite, nunca el de quien lo invoca.

**Cómo se ve el éxito.** Nada de lo que puedes leer cambia. El límite cambia el tiempo y la memoria que gasta una ejecución, y el mismo schematic escribe los mismos bytes e informa los mismos hallazgos con cualquier límite. El AST de un handle con ediciones pendientes nunca se descarta, así que una ejecución puede conservar por un momento más ASTs vivos que el límite. Un archivo descartado conserva todas las ediciones hechas sobre él.

**Errores.** `builder execute`, `builder validate` y `builder new schematic` rechazan estos valores con el código `invalid_input` en `config.ast_cache`. El mensaje empieza por el lugar donde está escrito el valor: `the workspace Manifest: `, `the Collection definition of "app": ` o `the schematic "check" of the collection "app": `. Los ejemplos usan la clave o el valor de cada caso.

| Caso | Mensaje |
|---|---|
| Una clave de rol en la entrada de un schematic | `a schematic entry takes a plain settings.astCache limit and no role key, so the key "evaluation" is refused; write { "limit": ... } here, or the role keys in the Collection definition or the workspace Manifest` |
| Una clave de rol distinta de `evaluation` y `generator` en el Manifest o en la definición de una colección | `settings.astCache names the role key "setup", which only evaluation and generator take; the lifecycle roles setup and teardown use the key generator` |
| Un `limit` que no es un entero positivo ni `"unbounded"`, como `0`, `-1`, `1.5` o `"many"` | `the AST cache limit 0 is neither a positive integer nor "unbounded"; write a whole number of 1 or more, or "unbounded"` |
| `settings.astCache` no es un objeto con claves de rol | `settings.astCache must be an object keyed by role, evaluation and generator` |
| Una clave de rol sin `limit` | `settings.astCache.evaluation needs a limit` |
| Un campo distinto de `limit` bajo una clave de rol | `settings.astCache.evaluation takes only the field limit, not "size"` |
| Algún nivel fija un límite y el SDK es anterior a 0.34.0. La ejecución se rechaza antes de empezar | `settings.astCache needs @pbuilder/sdk 0.34.0 or later, the first whose runner takes an AST cache limit, and the Run resolves 0.33.0; raise the SDK requirement or remove settings.astCache` |

Con un SDK anterior a 0.34.0 y sin límite en ningún nivel, la ejecución empieza y conserva todos los ASTs, como antes de que existiera el ajuste.

**Límites.** El build de una librería quita `settings.astCache` del Manifest del workspace, porque ese límite se dimensiona para la máquina y la base de código que construyen la librería, y cada consumidor fija el suyo. Los límites de las definiciones de colección que el build copia se conservan, así que una librería publica sus propios valores por defecto.

## `sdk`

| Clave | Tipo | Propósito |
|---|---|---|
| `version` | string | Versión mínima de `@pbuilder/sdk`, usada cuando `package.json` no declara ninguna. Ver [Requisito del SDK](/es/reference/cli-commands/#requisito-del-sdk). |
| `root` | string | Ruta absoluta, o relativa a la configuración, a un directorio externo del paquete `@pbuilder/sdk`. Ver [Raíz externa del SDK](/es/reference/cli-commands/#sdk-externo-sdkroot). |

Ambas claves son opcionales e independientes. `init` nunca escribe `sdk`.

## `init --force`

Volver a ejecutar `builder init --force` sobre un workspace existente reescribe el archivo:

- `version` y `skill` vuelven a los valores que escribe `init`. `$schema` se conserva si el archivo tiene uno (CLI v0.58.0 o posterior; las versiones anteriores lo restablecían).
- `collections`, `externals`, `dialects`, `glob` y `settings` conservan tus valores.
- `dependencies` se mueve a `externals`, sin cambiar sus valores.
- `sdk` y toda clave desconocida de nivel superior se conservan tal cual.
- Las claves desconocidas dentro de `settings` se pierden.
