# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Escribe lo que quieres decir. La página, justo al lado.

**kMark es un editor de Markdown para crear documentos listos para imprimir y presentaciones.**

[Probar en el navegador](https://ki2neon.github.io/kMark/) · [Descargar la aplicación](https://github.com/Ki2Neon/kMark/releases) · [Ayuda en inglés](https://ki2neon.github.io/kMark/help.html?lang=en)

### Ver la página mientras escribes

![La vista previa se actualiza al escribir en Markdown en el panel contiguo](docs/screenshots/overview.gif)

Empieza una línea con `#` y un espacio para crear un título, o con `-` y un espacio para empezar una lista. La vista previa muestra el resultado a medida que escribes. Esa es la idea de WYSIWYM (What You See Is What You Mean).

### Ajustar la página antes de imprimir

![Cambio de A4 a B5, selección de la orientación horizontal y ajuste de los márgenes antes de imprimir](docs/screenshots/paper.gif)

Pulsa `F2` y luego `P` para pasar de A4 a B5, elegir la orientación horizontal y ajustar los márgenes. También puedes elegir A5, Letter o un tamaño propio. Los ajustes se guardan en el archivo `.md` como comentarios HTML del tipo `<!-- kmark … -->` y no se imprimen al pulsar `Ctrl+P`.

### Preparar diapositivas y presentarlas a pantalla completa

![Selección de una plantilla de diapositivas y presentación a pantalla completa](docs/screenshots/slides.gif)

Entre las 36 plantillas hay 8 presentaciones. Elige una, adapta el contenido y pulsa `F2` y luego `W` en la vista de papel. En la nueva ventana, pulsa `F` para pasar a pantalla completa y usa las flechas para cambiar de diapositiva.

[Primer documento](#primer-documento) · [Texto y párrafos](#texto-y-párrafos) · [Resaltado de código](#resaltado-de-código) · [Tablas y diagramas](#tablas-y-diagramas) · [3D e impresión](#3d-e-impresión) · [Atajos y ayuda](#atajos-y-ayuda) · [Archivos en el escritorio](#archivos-en-el-escritorio)

## Primer documento

- **[Descargar la aplicación](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` o `.msi`, requiere WebView2), macOS (`.dmg` para Apple Silicon o Intel) y Linux x64 (`.deb` o `.rpm`). Usa la aplicación de escritorio para las rutas relativas a archivos locales y la integración con REST o MCP.
  - Los instaladores para Windows x64 (`no-webview2`) no incluyen WebView2 Runtime. Si falta, obténlo de Microsoft e instálalo antes de abrir kMark. Microsoft también ofrece un instalador sin conexión.
- **[Probar en el navegador](https://ki2neon.github.io/kMark/)** No requiere instalación. Si el navegador no puede sobrescribir el original, descarga una copia al guardar.

Esta guía describe el código actual. Las versiones publicadas pueden tener menos funciones. Las capturas muestran la interfaz en japonés. En la barra lateral, abre **Language** (言語) y elige inglés, japonés, chino simplificado, coreano o vietnamita.

Pega el ejemplo en el editor y busca una línea azul en negrita y una tabla en la vista previa. Guarda el archivo `.md` con `Ctrl+S` (`⌘+S` en macOS). El borrador automático se guarda por separado.

```markdown
# Control de envíos

<!-- kmark font(size:14pt) color:#1769aa -->
**Comprueba el contenido antes de cerrar la caja.**

<!-- kmark ratio:1:2 -->
| Paso | Siguiente paso |
| --- | --- |
| Revisar | Embalar |
```

Cambia `14pt` por `18pt` para comparar tamaños. Mantén el comentario justo encima del párrafo. Una línea en blanco anula esta indicación puntual.

Busca con `Ctrl+F` y reemplaza con `Ctrl+Shift+F`. El enlace `[Ir a revisión](#revisión)` lleva a `## Revisión`. Para poder cambiar el título sin romper el enlace, usa `## Revisión {#check}` y `[Ir](#check)`.

![Fuente y vista previa de una guía costera con horario, diagrama de flujo y lista de tareas](docs/screenshots/editor.png)

## Texto y párrafos

### Aplicar el mismo formato a varios fragmentos

![Cambio del color y el tamaño del texto, ajustes avanzados y selección de un formato del historial](docs/screenshots/formatting.gif)

Selecciona un fragmento y elige el color y el tamaño de la letra. Abre **More** para ver más ajustes. En **History** puedes recuperar un formato y aplicarlo a otro fragmento.

Aplica `**negrita**`, `*cursiva*`, `_subrayado_` o `~~tachado~~` a la selección o a la siguiente entrada. Borrar el formato directo recupera el estilo heredado. Deshazlo con `Ctrl+Z`.

**Subraya con `Ctrl+U`.** De forma predeterminada, `_texto_` subraya y `__texto__` aplica negrita. Para una parte de la palabra, escribe `pre<u>visualizar</u>`. Para recuperar la cursiva de Markdown estándar, desactiva **Use underscores for underline** en **Markdown syntax**.

Si en un documento antiguo usabas `_texto_` para la cursiva, **More → Convert legacy italics** cambia esa sintaxis a `*texto*` en todo el documento.

### Insertar una sugerencia

![Apertura de las sugerencias, selección de un valor e inserción en el texto](docs/screenshots/completion.gif)

Pulsa `Ctrl+Space` dentro de un valor, elige una sugerencia con las flechas y confirma con `Enter`. En los ajustes puedes elegir `Tab` para confirmar. `font(size:14pt)` equivale a `font_size:14pt`.

## Resaltado de código

![Código TypeScript resaltado y una muestra junto a un valor de color de kMark](docs/screenshots/code.png)

La primera línea indica el lenguaje, aquí `typescript`. Usa `Ctrl+Space` para ver sugerencias de lenguaje o código. La tecla predeterminada para aceptarlas es `Enter`. En kMark, los colores distinguen claves, valores y niveles de paréntesis. Junto a cada color aparece una muestra.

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

### Insertar una tabla y colocar bloques en paralelo

![Selección de celdas en la cuadrícula y ajuste del ancho de dos bloques contiguos](docs/screenshots/layout.gif)

Elige en la cuadrícula cuántas filas y columnas tendrá la tabla. Si colocas dos bloques uno junto al otro, `ratio:1:2` hace que el derecho mida el doble de ancho que el izquierdo.

Avanza entre celdas con `Tab`. Haz clic derecho para añadir filas o columnas. Prueba `table_fit:shrink` si la tabla se sale de la página.

En la primera tabla, `ratio:1:2` hace que la segunda columna mida el doble que la primera. Usa `ratio:1:1:1` para tres columnas iguales o `ratio:80px:1:1` para fijar el ancho de la primera. El ejemplo coloca dos bloques uno al lado del otro. En la vista de papel, cambia `layout:row` por `layout:col` para repartir la altura restante de la página. El contenido que no cabe se reduce automáticamente.

```markdown
<!-- kmark { layout:row ratio:1:2 -->
Revisar

Embalar
<!-- kmark } -->
```

[Abrir el ejemplo en A5](docs/ratio-example.md)

![Altura restante dividida en uno y dos tercios con una columna de hora de 82 px](docs/screenshots/ratio.png)

### Editar un diagrama desde el código

![Código con resaltado de sintaxis y diagrama de Mermaid que se actualiza al editarlo](docs/screenshots/diagrams.gif)

El resaltado de sintaxis te ayuda a localizar cada paso en el código de Mermaid. Cambia el nombre de un paso del ejemplo y verás el resultado en la vista previa. También puedes usar PlantUML y Graphviz (`dot`) en bloques de código.

````markdown
```mermaid
flowchart LR
  A[Revisar] --> B[Embalar]
```
````

## 3D e impresión

### Girar engranajes y reproducir un vídeo

![Giro de dos engranajes en 3D y reproducción de un vídeo de un velero en la vista previa](docs/screenshots/media.gif)

Gira el modelo de los engranajes con el ratón y reproduce el vídeo del velero en la vista previa. Con fotos, vídeos, diagramas y modelos 3D locales, la aplicación de escritorio te permite escribir, revisar e imprimir sin conexión.

En el escritorio, coloca `part.glb` junto al `.md` y escribe `![Pieza](part.glb)`.

![Página horizontal con encabezado y número de página](docs/screenshots/paper.png)

Cambia la vista previa al modo papel para probar el ejemplo. Escribe `<!-- --- -->` en una línea aparte para saltar de página. Pulsa `Ctrl+P` para imprimir o guardar en PDF si está disponible.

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
| `Ctrl+Shift+B` abre el menú y `Ctrl+B` activa la negrita. Pulsa `F2` y después `K` para cambiar los atajos. En macOS utiliza `⌘` en lugar de `Ctrl`. | `F1` abre la ayuda en otra ventana o pestaña con los mismos cinco idiomas. Busca con `Ctrl+K` y copia un ejemplo. |

**Help → About kMark** muestra la versión y el autor. **Check for updates** consulta la última versión estable de escritorio en GitHub. Las actualizaciones se instalan a mano.

## Archivos en el escritorio

- **Iniciar con una nota.** En el menú, elige una nota como documento inicial y selecciona la carpeta. El próximo inicio normal crea una carpeta con fecha y hora para el nuevo `.md` y los archivos multimedia importados. Busca notas guardadas por nombre o contenido.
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
