# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Schreib, was du meinst. Die fertige Seite steht gleich daneben.

**kMark ist ein Markdown-Editor für druckfertige Dokumente und Präsentationen.**

[Im Browser testen](https://ki2neon.github.io/kMark/) · [Desktop-App herunterladen](https://github.com/Ki2Neon/kMark/releases) · [Englische Hilfe](https://ki2neon.github.io/kMark/help.html?lang=en)

### Beim Schreiben die Vorschau im Blick behalten

![Beim Bearbeiten von Markdown aktualisiert sich die Vorschau neben dem Editor](docs/screenshots/overview.gif)

Beginne eine Zeile mit `#` und einem Leerzeichen für eine Überschrift oder mit `-` und einem Leerzeichen für eine Liste. Die Vorschau zeigt sofort das Ergebnis. Das ist das Prinzip von WYSIWYM (What You See Is What You Mean).

### Das Seitenformat vor dem Druck prüfen

![Wechsel von A4 zu B5, Auswahl des Querformats und Anpassung der Seitenränder vor dem Druck](docs/screenshots/paper.gif)

Drücke `F2` und dann `P`, um von A4 auf B5 zu wechseln, das Querformat zu wählen und die Ränder anzupassen. Auch A5, Letter und eigene Formate sind möglich. Die Einstellungen stehen als HTML-Kommentare wie `<!-- kmark … -->` in der `.md`-Datei und erscheinen beim Drucken mit `Ctrl+P` nicht auf dem Papier.

### Aus einer Vorlage eine Präsentation machen

![Auswahl einer Folienvorlage und Präsentation im Vollbild](docs/screenshots/slides.gif)

Unter den 36 Vorlagen sind acht Präsentationen. Wähle eine aus, passe den Inhalt an und drücke in der Papieransicht `F2` und dann `W`. Im neuen Fenster wechselst du mit `F` ins Vollbild und blätterst mit den Pfeiltasten durch die Folien.

[Erstes Dokument](#erstes-dokument) · [Text und Absätze](#text-und-absätze) · [Syntaxhervorhebung](#syntaxhervorhebung) · [Tabellen und Diagramme](#tabellen-und-diagramme) · [3D und Druck](#3d-und-druck) · [Tastenkürzel und Hilfe](#tastenkürzel-und-hilfe) · [Dateien in der Desktop-App](#dateien-in-der-desktop-app)

## Erstes Dokument

- **[Desktop-App herunterladen](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` oder `.msi`, benötigt WebView2), macOS (`.dmg` für Apple Silicon oder Intel) und Linux x64 (`.deb` oder `.rpm`). Die Desktop-App unterstützt relative Pfade zu lokalen Dateien sowie REST und MCP.
  - Die Installationsdateien für Windows x64 (`no-webview2`) enthalten keine WebView2 Runtime. Falls sie fehlt, beziehe sie separat von Microsoft und installiere sie vor dem Start von kMark. Microsoft bietet auch ein Offline-Installationsprogramm an.
- **[Im Browser testen](https://ki2neon.github.io/kMark/)** Keine Installation nötig. Kann der Browser die Originaldatei nicht überschreiben, lädt er beim Speichern eine Kopie herunter.

Die Anleitung beschreibt den aktuellen Quellstand. Veröffentlichte Versionen können davon abweichen. Die Bildschirmfotos zeigen die japanische Oberfläche. Wähle in der Seitenleiste unter **Language** (言語) Englisch, Japanisch, vereinfachtes Chinesisch, Koreanisch oder Vietnamesisch.

Füge das Beispiel in den Editor ein. In der Vorschau erscheinen eine blaue, fett gesetzte Zeile und eine Tabelle. Speichere die `.md`-Datei mit `Ctrl+S` (macOS `⌘+S`). Automatische Entwürfe werden separat abgelegt.

```markdown
# Versandcheckliste

<!-- kmark font(size:14pt) color:#1769aa -->
**Vor dem Verschließen den Inhalt prüfen.**

<!-- kmark ratio:1:2 -->
| Schritt | Nächster Schritt |
| --- | --- |
| Prüfen | Verpacken |
```

Ändere `14pt` in `18pt`, um die Schriftgrößen zu vergleichen. Der Kommentar muss direkt über dem Absatz stehen. Eine Leerzeile hebt die einmalige Anweisung auf.

Mit `Ctrl+F` suchst du im Dokument, mit `Ctrl+Shift+F` ersetzt du Text. `[Zur Prüfung](#prüfung)` führt zur Überschrift `## Prüfung`. Nutze `## Prüfung {#check}` und `[Weiter](#check)`, wenn du die Überschrift später umbenennen möchtest.

![Quelltext und Vorschau eines Küstenführers mit Zeitplan, Ablaufdiagramm und Checkliste](docs/screenshots/editor.png)

## Text und Absätze

### Text gestalten und Formatierungen wiederverwenden

![Änderung von Schriftfarbe und Schriftgröße, weitere Einstellungen und Auswahl aus dem Verlauf](docs/screenshots/formatting.gif)

Markiere den Text und wähle Schriftfarbe und Größe. Unter **More** findest du weitere Einstellungen. Über **History** kannst du eine Formatierung auf eine andere Textstelle anwenden.

`**Fett**`, `*kursiv*`, `_unterstrichen_` und `~~durchgestrichen~~` gelten für die Auswahl oder die nächste Eingabe. Das Löschen der direkten Formatierung stellt den geerbten Stil wieder her. Mit `Ctrl+Z` machst du den letzten Schritt rückgängig.

**Unterstreichen mit `Ctrl+U`.** Standardmäßig unterstreicht `_Wort_` ein Wort und `__Wort__` setzt es fett. Mit `Vor<u>schau</u>` lässt sich ein Wortteil unterstreichen. Für die übliche Markdown-Kursivschrift deaktiviere unter **Markdown syntax** die Option **Use underscores for underline**.

Wenn du in älteren Dokumenten `_Wort_` für Kursivschrift verwendet hast, kannst du diese Schreibweise mit **More → Convert legacy italics** im ganzen Dokument in `*Wort*` umwandeln.

### Einen Vorschlag übernehmen

![Die Vorschlagsliste öffnet sich im Quelltext, ein Wert wird ausgewählt und eingefügt](docs/screenshots/completion.gif)

Setze den Cursor in einen Wert, drücke `Ctrl+Space`, wähle mit den Pfeiltasten einen Vorschlag und bestätige mit `Enter`. In den Einstellungen kannst du dafür auch `Tab` wählen. `font(size:14pt)` und `font_size:14pt` bedeuten dasselbe.

## Syntaxhervorhebung

![Hervorgehobener TypeScript-Code und ein Farbmuster neben einem kMark-Farbwert](docs/screenshots/code.png)

Das Wort `typescript` in der ersten Zeile legt die Sprache fest. `Ctrl+Space` zeigt Vorschläge für die Sprache oder den Code, mit `Enter` übernimmst du standardmäßig die Auswahl. Farben unterscheiden Schlüssel, Werte und Klammerebenen in kMark. Neben Farbwerten erscheint ein Farbmuster.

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

Die Hervorhebung bleibt im Editor, in der Vorschau, beim Drucken und im portablen HTML erhalten. Unter **Code blocks** in der Seitenleiste kannst du Eingabehilfen anpassen und eine eigenständige `.tmLanguage.json`-Datei offline importieren.

## Tabellen und Diagramme

### Tabellen einfügen und Blöcke nebeneinander anordnen

![Auswahl der Tabellengröße im Raster und Aufteilung der Breite zwischen zwei Blöcken](docs/screenshots/layout.gif)

Wähle im Raster die Zahl der Zeilen und Spalten. Für zwei Blöcke nebeneinander stellst du mit `ratio:1:2` ein, dass der rechte doppelt so breit ist wie der linke.

Mit `Tab` wechselst du zur nächsten Zelle. Per Rechtsklick fügst du Zeilen oder Spalten ein. Bei zu breiten Tabellen hilft `table_fit:shrink`.

Mit `ratio:1:2` wird die zweite Spalte der ersten Tabelle doppelt so breit wie die erste. Für drei gleich breite Spalten verwende `ratio:1:1:1`, für eine feste erste Spalte `ratio:80px:1:1`. Das Beispiel stellt zwei Blöcke nebeneinander. Ersetze in der Papieransicht `layout:row` durch `layout:col`, um die verbleibende Seitenhöhe aufzuteilen. Zu große Inhalte werden verkleinert.

```markdown
<!-- kmark { layout:row ratio:1:2 -->
Prüfen

Verpacken
<!-- kmark } -->
```

[A5-Beispiel öffnen](docs/ratio-example.md)

![Die restliche Seitenhöhe im Verhältnis 1 zu 2 mit einer 82 px breiten Zeitspalte](docs/screenshots/ratio.png)

### Diagramme direkt im Quelltext ändern

![Farbig hervorgehobener Code und ein Mermaid-Diagramm, das sich beim Bearbeiten aktualisiert](docs/screenshots/diagrams.gif)

Die Syntaxhervorhebung hilft dir, den passenden Schritt im Mermaid-Code zu finden. Benenne ihn im Beispiel unten um und beobachte die Änderung in der Vorschau. Auch PlantUML und Graphviz (`dot`) lassen sich in Codeblöcken verwenden.

````markdown
```mermaid
flowchart LR
  A[Prüfen] --> B[Verpacken]
```
````

## 3D und Druck

### Zahnräder drehen und ein Video abspielen

![Ein drehbares 3D-Modell zweier Zahnräder und ein Video eines Segelboots in der Vorschau](docs/screenshots/media.gif)

Drehe das Zahnradmodell mit der Maus und starte das Video mit dem Segelboot direkt in der Vorschau. Mit lokalen Fotos, Videos, Diagrammen und 3D-Modellen kannst du in der Desktop-App auch offline schreiben, die Vorschau prüfen und drucken.

Lege `part.glb` neben die `.md`-Datei und gib in der Desktop-App `![Bauteil](part.glb)` ein.

![Querformat mit Kopfzeile und Seitenzahl](docs/screenshots/paper.png)

Wechsle für das Beispiel zur Papieransicht. Eine eigene Zeile mit `<!-- --- -->` erzeugt einen Seitenumbruch. Mit `Ctrl+P` druckst du oder speicherst als PDF, falls verfügbar.

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# Versandcheckliste

Vor dem Verschließen den Inhalt prüfen.
<!-- kmark } -->
```

**Offline weitergeben.** Drücke in der Desktop-App `F2` und dann `X`, um Diagramme, Videos und interaktive Modelle in eine HTML-Datei zu packen. Prüfe vor dem Speichern die Liste. Auch verlinkte lokale Dateien außerhalb des Dokumentordners werden angehängt. Öffne die `.html`-Datei in einem Desktop-Browser.

## Tastenkürzel und Hilfe

| **Tastatur verwenden** | **Beispiele finden** |
| --- | --- |
| ![Tastenkürzel zum Speichern, Drucken und Exportieren als HTML](docs/screenshots/shortcuts.png) | ![Einstieg in die Hilfe mit Suche und vier Sprachen zur Auswahl](docs/screenshots/help.png) |
| `Ctrl+Shift+B` öffnet das Menü, `Ctrl+B` schaltet Fettdruck um. Drücke `F2` und danach `K`, um Kürzel zu ändern. `Ctrl` entspricht `Strg`, unter macOS verwendest du `⌘`. | `F1` öffnet die Hilfe in einem neuen Fenster oder Tab. Sie unterstützt dieselben fünf Sprachen. Suche mit `Ctrl+K` und kopiere ein Beispiel. |

**Help → About kMark** zeigt Version und Autor. **Check for updates** fragt die neueste stabile Desktop-Version bei GitHub ab. Updates installierst du selbst.

## Dateien in der Desktop-App

- **Mit einer Notiz starten.** Wähle im Menü eine Notiz als Startdokument und lege den Ordner fest. Beim nächsten normalen Start wird ein Ordner mit Zeitstempel für die neue `.md`-Datei und ihre importierten Medien angelegt. Gespeicherte Notizen findest du über Dateinamen und Inhalt.
- **Externe Änderungen prüfen.** Ohne eigene ungespeicherte Änderungen lädt kMark die Datei automatisch neu. Andernfalls kannst du die externe Version laden, sie mit deiner Bearbeitung überschreiben oder abbrechen.

## Weitere Informationen

Die folgenden Anleitungen sind auf Japanisch. Die Hilfe in der App ist auch auf Englisch verfügbar.

[Bedienung](docs/usage.md) · [Handbuch](Manual/kmark-user-manual.md) · [Parameter](Manual/kmark-parameter-reference.md) · [Migration](Manual/kmark-parameter-reference.md#旧記法からの移行)

[Externe API und MCP](docs/external-api-mcp.md) · [Entwicklung](docs/development.md) · [Tests](docs/testing.md) · [MIT-Lizenz](LICENSE) · [Hinweise zu Drittanbietern](THIRD-PARTY-NOTICES.md)

[Nutzungsbedingungen und Gewährleistung](public/licenses/terms-de.txt) · [Datenschutzhinweise](public/licenses/privacy-de.txt)

Du bearbeitest Dokumente auf deinem Gerät. Die gehostete Web-App und das Laden externer Inhalte erfordern Netzwerkzugriffe.

## Noch nicht fertig.

Ich entwickle kMark allein. Ich lerne selbst noch dazu, und ein paar Ecken und Kanten wirst du sicher entdecken.

Ich möchte das bestmögliche Werkzeug zum Schreiben entwickeln. Also mache ich weiter. Fehler für Fehler, Schritt für Schritt.
