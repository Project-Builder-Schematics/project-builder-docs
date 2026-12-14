---
title: Librerías AST
description: Qué librería AST respalda a cada dialecto, la versión que declara el SDK, dónde está su documentación y cómo acceder a ella desde una factory.
sidebar:
  order: 3
---

Cada [dialecto](/es/concepts/dialects/) parsea su tipo de archivo con una librería AST elegida por él. Esta página es el inventario: úsala para saber qué documentación de librería aplica al AST que recibes en `.modify()`, y cómo importar los helpers y tipos de esa librería. Para ejemplos completos, ver [Ediciones personalizadas con `.modify()`](/es/concepts/dialects/#ediciones-personalizadas-con-modify).

## Dialectos actuales

| Dialecto | Ruta de importación | Librería | Versión declarada | Documentación | Acceso desde una factory |
|---|---|---|---|---|---|
| TypeScript | `@pbuilder/sdk/typescript` | ts-morph | `28.0.0`, versión exacta en las `dependencies` del SDK | [ts-morph.com](https://ts-morph.com/) | `.modify()` recibe un `SourceFile` de ts-morph; la librería completa se exporta como `astLibrary` |
| React / TSX | `@pbuilder/sdk/react` | ts-morph | `28.0.0`, versión exacta en las `dependencies` del SDK | [ts-morph.com](https://ts-morph.com/) | `.modify()` recibe un `SourceFile` de ts-morph; la librería completa se exporta como `astLibrary` |
| NestJS | `@pbuilder/sdk/nestjs` | ts-morph | `28.0.0`, versión exacta en las `dependencies` del SDK | [ts-morph.com](https://ts-morph.com/) | `.modify()` recibe un `SourceFile` de ts-morph; la librería completa se exporta como `astLibrary` |
| Angular | `@pbuilder/sdk/angular` | ts-morph | `28.0.0`, versión exacta en las `dependencies` del SDK | [ts-morph.com](https://ts-morph.com/) | `.modify()` recibe un `SourceFile` de ts-morph; la librería completa se exporta como `astLibrary` |
| JSON / JSONC | `@pbuilder/sdk/json` | jsonc-parser | `3.3.1`, versión exacta en las `dependencies` del SDK | [jsonc-parser en GitHub](https://github.com/microsoft/node-jsonc-parser) | `.modify()` recibe un `JsonDocument` (`{ text }`); la librería completa se exporta como `astLibrary` |
| YAML | `@pbuilder/sdk/yaml` | yaml | `2.9.1`, versión exacta en las `dependencies` del SDK | [eemeli.org/yaml](https://eemeli.org/yaml/) | `.modify()` recibe un `YamlStream` (`{ documents }`) de instancias `Document`; la librería completa se exporta como `astLibrary` |
| CSS | `@pbuilder/sdk/css` | postcss | `8.5.30`, versión exacta en las `dependencies` del SDK | [postcss.org](https://postcss.org/) | `.modify()` recibe un `Root` de postcss; la librería completa se exporta como `astLibrary` |
| C# | `@pbuilder/sdk/csharp` | web-tree-sitter, con la gramática tree-sitter-c-sharp 0.24.0 incluida como WebAssembly | `0.27.2`, versión exacta en las `dependencies` del SDK | [web-tree-sitter en GitHub](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web) | `.modify()` recibe un `CsharpDocument` (`{ text }`); la librería completa se exporta como `astLibrary` y la gramática de C# como `language` |
| ASP.NET | `@pbuilder/sdk/aspnet` | web-tree-sitter, con la gramática tree-sitter-c-sharp 0.24.0 incluida como WebAssembly | `0.27.2`, versión exacta en las `dependencies` del SDK | [web-tree-sitter en GitHub](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web) | `.modify()` recibe un `CsharpDocument` (`{ text }`); la librería completa se exporta como `astLibrary` y la gramática de C# como `language` |
| PHP | `@pbuilder/sdk/php` | web-tree-sitter, con la gramática tree-sitter-php 0.24.2 incluida como WebAssembly | `0.27.2`, versión exacta en las `dependencies` del SDK | [web-tree-sitter en GitHub](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web) | `.modify()` recibe un `PhpDocument` (`{ text }`); la librería completa se exporta como `astLibrary` y la gramática de PHP como `language` |
| MSBuild | `@pbuilder/sdk/msbuild` | saxes | `6.0.0`, versión exacta en las `dependencies` del SDK | [saxes en GitHub](https://github.com/lddubeau/saxes) | `.modify()` recibe un `MsbuildDocument` (`{ text }`); la librería completa se exporta como `astLibrary` |
| Python | `@pbuilder/sdk/python` | web-tree-sitter, con la gramática tree-sitter-python 0.25.0 incluida como WebAssembly | `0.27.2`, versión exacta en las `dependencies` del SDK | [web-tree-sitter en GitHub](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web) | `.modify()` recibe un `PythonDocument` (`{ text }`); la librería completa se exporta como `astLibrary` y la gramática de Python como `language` |
| Go | `@pbuilder/sdk/go` | web-tree-sitter, con la gramática tree-sitter-go 0.25.0 incluida como WebAssembly | `0.27.2`, versión exacta en las `dependencies` del SDK | [web-tree-sitter en GitHub](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web) | `.modify()` recibe un `GoDocument` (`{ text }`); la librería completa se exporta como `astLibrary` y la gramática de Go como `language` |

La columna de versión es la dependencia que declara el `package.json` del SDK, no una comprobación en tiempo de ejecución de lo que instaló tu gestor de paquetes. Tampoco tiene relación con el compilador de TypeScript que usa el SDK para su propio desarrollo.

## Ajustes que toma cada dialecto

Un ajuste de dialecto cambia cómo lee un archivo la biblioteca y se escribe bajo el nombre del dialecto, nunca el de la biblioteca. TypeScript toma `jsx`, `target` y `tsconfig`, y YAML toma `version`. React, NestJS y Angular leen los ajustes de TypeScript, así que se escriben bajo `typescript`. JSON y CSS no declaran ninguno. La referencia lista todos los ajustes que declaran los dialectos del SDK. Ver [`settings.dialects`](/es/reference/project-builder-json/#settingsdialects) para los valores y los valores por defecto, y [Configurar cómo un dialecto lee tus archivos](/es/guides/dialect-settings/) para saber dónde escribirlos.

Hay dialectos de HTML, Vue y Svelte planificados; hasta que existan, edita esos archivos con [`find` de `@pbuilder/sdk/commons`](/es/concepts/dialects/#archivos-sin-dialecto).

## `astLibrary`

Cada dialecto exporta su librería **completa** como un namespace llamado `astLibrary`, desde el mismo punto de entrada que su `find`:

```ts
import { find, astLibrary } from "@pbuilder/sdk/typescript";

astLibrary.SyntaxKind.JsxElement;           // runtime constants
astLibrary.Node.isStringLiteral(node);       // runtime classes and helpers
type Decl = astLibrary.VariableDeclaration;  // types
```

- Es la librería entera, reexportada de forma nativa. El SDK no selecciona un subconjunto.
- El callback de `.modify()` sigue recibiendo solo el AST. `astLibrary` se importa; nunca se pasa como argumento.
- No necesitas una dependencia directa de ts-morph, jsonc-parser, yaml, postcss, web-tree-sitter ni saxes para trabajar con el AST de un dialecto.

## Pertenencia y compatibilidad

- **Cada dialecto es dueño de su librería**, de su versión y de dónde se carga. Los dialectos TypeScript y React declaran la misma librería en la misma versión, pero eso no es una regla para otros dialectos.
- **Usa el `astLibrary` del dialecto con el que estás editando.** Que coincidan el nombre de la librería o la versión no hace intercambiables los objetos de instalaciones distintas, ni de dialectos distintos.
- **Un ts-morph que instales tú es una copia separada.** Los nodos creados con él no deben mezclarse con el AST del callback.

## Mantener esta página al día

Este inventario refleja el SDK. Actualiza ambos idiomas en el mismo cambio cada vez que se agregue o elimine un dialecto, cambie su librería o su versión declarada, la declaración deje de ser una versión exacta, o cambie la superficie de `astLibrary`. Revisa tres lugares del SDK: el mapa `exports` y las `dependencies` de `package.json`, y en cada dialecto su punto de entrada (`src/dialects/<name>/index.ts`) y su adaptador de AST (`src/dialects/<name>/ast.ts`). Si en el futuro la declaración es un rango de versiones, documenta el rango en lugar de una versión única.

Para contribuidores que construyen un dialecto: la [guía de autoría de dialectos](https://github.com/Project-Builder-Schematics/project-builder-sdk/blob/main/docs/guides/authoring-a-dialect.md#mandatory-module-export-and-fixture-migration) del SDK cubre el export obligatorio de `astLibrary` y el fixture de conformance.
