# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Escribe lo que quieres decir. La página, justo al lado.

**Escribe en Markdown. Imprime directamente en A4 o B5.**

[Probar en el navegador](https://ki2neon.github.io/kMark/) · [Descargar la aplicación](https://github.com/Ki2Neon/kMark/releases) · [Ayuda en inglés](https://ki2neon.github.io/kMark/help.html?lang=en)

![Demostración de kMark desde la configuración de una página A4 hasta la vista previa de impresión, con formato de texto, tablas, diagramas, código y modelos 3D](docs/screenshots/overview.gif)

**Un capítulo empieza con `#`.** Marca títulos y tablas en Markdown y mira cómo va tomando forma la página. Es la idea de WYSIWYM (What You See Is What You Mean).

**Hasta los márgenes caben en tu archivo `.md`.** Elige A4, A5, B5 o Letter y ajusta la orientación y los márgenes. kMark guarda estos ajustes y los colores del texto en comentarios HTML como `<!-- kmark … -->`. Los comentarios quedan en el documento y no se imprimen.

**Todo sin conexión.** Con archivos y recursos locales, la aplicación de escritorio te lleva del borrador a la vista previa y a la impresión. Combina fotos, vídeos, diagramas y modelos 3D que puedes girar en un mismo documento.

[Primer documento](#primer-documento) · [Texto y párrafos](#texto-y-párrafos) · [Resaltado de código](#resaltado-de-código) · [Tablas y diagramas](#tablas-y-diagramas) · [3D e impresión](#3d-e-impresión) · [Atajos y ayuda](#atajos-y-ayuda) · [Archivos en el escritorio](#archivos-en-el-escritorio)

## Primer documento

- **[Descargar la aplicación](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` o `.msi`, requiere WebView2), macOS (`.dmg` para Apple Silicon o Intel) y Linux x64 (`.deb` o `.rpm`). Usa la aplicación de escritorio para las rutas relativas a archivos locales y la integración con REST o MCP.
  - Los instaladores para Windows x64 (`no-webview2`) no incluyen WebView2 Runtime. Si falta, obténlo de Microsoft e instálalo antes de abrir kMark. Microsoft también ofrece un instalador sin conexión.
- **[Probar en el navegador](https://ki2neon.github.io/kMark/)** No requiere instalación. Si el navegador no puede sobrescribir el original, descarga una copia al guardar.

Esta guía describe el código actual. Las versiones publicadas pueden tener menos funciones. Las capturas muestran la interfaz en japonés. En la barra lateral, abre **Language** (言語) y elige inglés, japonés, chino simplificado o coreano.

Pega el ejemplo en el editor y busca una línea azul en negrita y una tabla en la vista previa. Guarda el archivo `.md` con `Ctrl+S` (`⌘+S` en macOS). El borrador automático se guarda por separado.

```markdown
# Control de envíos

<!-- kmark font(size:14pt) color:#1769aa -->
**Comprueba el contenido antes de cerrar la caja.**

<!-- kmark ratio:1,2 -->
| Paso | Siguiente paso |
| --- | --- |
| Revisar | Embalar |
```

Cambia `14pt` por `18pt` para comparar tamaños. Mantén el comentario justo encima del párrafo. Una línea en blanco anula esta indicación puntual.

Busca con `Ctrl+F` y reemplaza con `Ctrl+Shift+F`. El enlace `[Ir a revisión](#revisión)` lleva a `## Revisión`. Para poder cambiar el título sin romper el enlace, usa `## Revisión {#check}` y `[Ir](#check)`.

![Fuente y vista previa de una guía costera con horario, diagrama de flujo y lista de tareas](docs/screenshots/editor.png)

## Texto y párrafos

| **Dar formato a la selección** | **Editar el código** |
| --- | --- |
| ![Paleta de color de texto abierta con una frase seleccionada](docs/screenshots/toolbar.png) | ![Opciones de autocompletado para el grosor de letra](docs/screenshots/completion.png) |
| Aplica `**negrita**`, `*cursiva*`, `_subrayado_` o `~~tachado~~` a la selección o a la siguiente entrada. Borrar el formato directo recupera el estilo heredado. Deshazlo con `Ctrl+Z`. | `font(size:14pt)` equivale a `font_size:14pt`. Haz clic dentro de un valor para ver las alternativas y pulsa `Tab` para confirmar. |

**Subraya con `Ctrl+U`.** De forma predeterminada, `_texto_` subraya y `__texto__` aplica negrita. Para una parte de la palabra, escribe `pre<u>visualizar</u>`. Para recuperar la cursiva de Markdown estándar, desactiva **Use underscores for underline** en **Markdown syntax**.

Si en un documento antiguo usabas `_texto_` para la cursiva, **More → Convert legacy italics** cambia esa sintaxis a `*texto*` en todo el documento.

## Resaltado de código

![Código TypeScript resaltado y una muestra junto a un valor de color de kMark](docs/screenshots/code.png)

La primera línea indica el lenguaje, aquí `typescript`. Usa `Ctrl+Space` para ver sugerencias de lenguaje o código y `Tab` para aceptarlas. En kMark, los colores distinguen claves, valores y niveles de paréntesis. Junto a cada color aparece una muestra.

````markdown
<!-- kmark font(size:13pt weight:bold) color:#117464 -->
TypeScript

```typescript
function total(prices: number[]): number {
  return prices.reduce((sum, price) => sum + price, 0)
}

console.log(total([450, 1200, 800])) // 2450
```
````

El resaltado se conserva en el editor, la vista previa, la impresión y el HTML portátil. En **Code blocks** de la barra lateral puedes ajustar las ayudas de escritura e importar sin conexión un archivo `.tmLanguage.json` autónomo.

## Tablas y diagramas

| **Ajustar una tabla** | **Dibujar con texto** |
| --- | --- |
| ![Horario de un taller de cerámica y sintaxis para combinar celdas](docs/screenshots/table.png) | ![Diagrama Mermaid del tueste al envío del café y lista de control](docs/screenshots/diagrams.png) |
| Avanza entre celdas con `Tab`. Haz clic derecho para añadir filas o columnas. Prueba `table_fit:shrink` si la tabla se sale de la página. | Escribe Mermaid, PlantUML o Graphviz (`dot`) en un bloque de código. Pega este ejemplo y renombra un paso para actualizar el diagrama. |

````markdown
```mermaid
flowchart LR
  A[Revisar] --> B[Embalar]
```
````

En la primera tabla, `ratio:1,2` hace que la segunda columna mida el doble que la primera. Usa `ratio:1,1,1` para tres columnas iguales o `ratio:80px,1,1` para fijar el ancho de la primera. El ejemplo coloca dos bloques uno al lado del otro. En la vista de papel, cambia `layout:row` por `layout:col` para repartir la altura restante de la página. El contenido que no cabe se reduce automáticamente.

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
Revisar

Embalar
<!-- kmark } -->
```

[Abrir el ejemplo en A5](docs/ratio-example.md)

![Altura restante dividida en uno y dos tercios con una columna de hora de 82 px](docs/screenshots/ratio.png)

## 3D e impresión

| **Examinar una pieza en 3D** | **Preparar la impresión** |
| --- | --- |
| ![Modelo 3D de dos engranajes de 16 y 24 dientes](docs/screenshots/model.png) | ![Página horizontal con encabezado y número de página](docs/screenshots/paper.png) |
| En el escritorio, coloca `part.glb` junto al `.md` y escribe `![Pieza](part.glb)`. Gira el modelo en la vista previa. | Cambia la vista previa al modo papel para probar el ejemplo. Escribe `<!-- --- -->` en una línea aparte para saltar de página. Pulsa `Ctrl+P` para imprimir o guardar en PDF si está disponible. |

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# Control de envíos

Comprueba el contenido antes de cerrar la caja.
<!-- kmark } -->
```

**Compartir sin conexión.** En el escritorio, pulsa `F2` y luego `X` para reunir diagramas, vídeos y modelos interactivos en un solo archivo HTML. Revisa la lista antes de guardar. Se adjuntan los archivos locales enlazados, incluso los que están fuera de la carpeta del documento. Abre el `.html` en un navegador de escritorio.

## Atajos y ayuda

| **Usar el teclado** | **Buscar un ejemplo** |
| --- | --- |
| ![Atajos para guardar, imprimir y exportar HTML](docs/screenshots/shortcuts.png) | ![Primeros pasos en la ayuda con buscador y selector de cuatro idiomas](docs/screenshots/help.png) |
| `Ctrl+Shift+B` abre el menú y `Ctrl+B` activa la negrita. Pulsa `F2` y después `K` para cambiar los atajos. En macOS utiliza `⌘` en lugar de `Ctrl`. | `F1` abre la ayuda en otra ventana o pestaña con los mismos cuatro idiomas. Busca con `Ctrl+K` y copia un ejemplo. |

## Archivos en el escritorio

- **Iniciar con una nota.** En el menú, elige una nota como documento inicial y selecciona la carpeta. El próximo inicio normal crea un `.md` con fecha y hora. Busca notas guardadas por nombre o contenido.
- **Resolver cambios externos.** Si no hay ediciones pendientes, el archivo se recarga automáticamente. Si las hay, puedes cargar la versión externa, sobrescribirla con tus cambios o cancelar.

## Recursos

Las guías detalladas están en japonés. La ayuda de la aplicación también está en inglés.

[Guía de uso](docs/usage.md) · [Manual](Manual/kmark-user-manual.md) · [Parámetros](Manual/kmark-parameter-reference.md) · [Migración](Manual/kmark-parameter-reference.md#旧記法からの移行)

[API externa y MCP](docs/external-api-mcp.md) · [Desarrollo](docs/development.md) · [Pruebas](docs/testing.md) · [Licencia MIT](LICENSE) · [Avisos de terceros](THIRD-PARTY-NOTICES.md)

[Condiciones de uso y garantías](public/licenses/terms-es.txt) · [Aviso de privacidad](public/licenses/privacy-es.txt)

La edición se realiza en tu dispositivo. La aplicación web alojada y los recursos remotos de los documentos usan la red.

## Aún queda camino.

Desarrollo kMark por mi cuenta. Sigo aprendiendo y seguro que encontrarás algún detalle extraño.

Quiero crear la mejor herramienta posible para escribir. Por eso seguiré corrigiendo errores y mejorándola, paso a paso.
