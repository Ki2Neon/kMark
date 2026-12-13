# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Schreib, was du meinst. Die fertige Seite steht gleich daneben.

**Schreib in Markdown. Drucke direkt auf A4 oder B5.**

[Im Browser testen](https://ki2neon.github.io/kMark/) · [Desktop-App herunterladen](https://github.com/Ki2Neon/kMark/releases) · [Englische Hilfe](https://ki2neon.github.io/kMark/help.html?lang=en)

![kMark in Aktion – vom Einrichten einer A4-Seite über Textformatierung, Tabellen, Diagramme, Code und 3D-Modelle bis zur Druckvorschau](docs/screenshots/overview.gif)

**Ein Kapitel beginnt mit `#`.** Markiere Überschriften und Tabellen in Markdown. Daneben nimmt die Seite Gestalt an. Das ist WYSIWYM (What You See Is What You Mean).

**Selbst die Seitenränder stecken in deiner `.md`-Datei.** Wähle A4, A5, B5 oder Letter und stelle Ausrichtung und Ränder ein. kMark speichert diese Einstellungen und die Textfarben in HTML-Kommentaren wie `<!-- kmark … -->`. Die Kommentare bleiben beim Text und erscheinen nicht im Ausdruck.

**Komplett offline.** Mit lokalen Dateien und Medien kannst du in der Desktop-App schreiben, die Vorschau prüfen und drucken. Fotos, Videos, Diagramme und drehbare 3D-Modelle passen alle in dasselbe Dokument.

[Erstes Dokument](#erstes-dokument) · [Text und Absätze](#text-und-absätze) · [Syntaxhervorhebung](#syntaxhervorhebung) · [Tabellen und Diagramme](#tabellen-und-diagramme) · [3D und Druck](#3d-und-druck) · [Tastenkürzel und Hilfe](#tastenkürzel-und-hilfe) · [Dateien in der Desktop-App](#dateien-in-der-desktop-app)

## Erstes Dokument

- **[Desktop-App herunterladen](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` oder `.msi`, benötigt WebView2), macOS (`.dmg` für Apple Silicon oder Intel) und Linux x64 (`.deb` oder `.rpm`). Die Desktop-App unterstützt relative Pfade zu lokalen Dateien sowie REST und MCP.
  - Die Installationsdateien für Windows x64 (`no-webview2`) enthalten keine WebView2 Runtime. Falls sie fehlt, beziehe sie separat von Microsoft und installiere sie vor dem Start von kMark. Microsoft bietet auch ein Offline-Installationsprogramm an.
- **[Im Browser testen](https://ki2neon.github.io/kMark/)** Keine Installation nötig. Kann der Browser die Originaldatei nicht überschreiben, lädt er beim Speichern eine Kopie herunter.

Die Anleitung beschreibt den aktuellen Quellstand. Veröffentlichte Versionen können davon abweichen. Die Bildschirmfotos zeigen die japanische Oberfläche. Wähle in der Seitenleiste unter **Language** (言語) Englisch, Japanisch, vereinfachtes Chinesisch oder Koreanisch.

Füge das Beispiel in den Editor ein. In der Vorschau erscheinen eine blaue, fett gesetzte Zeile und eine Tabelle. Speichere die `.md`-Datei mit `Ctrl+S` (macOS `⌘+S`). Automatische Entwürfe werden separat abgelegt.

```markdown
# Versandcheckliste

<!-- kmark font(size:14pt) color:#1769aa -->
**Vor dem Verschließen den Inhalt prüfen.**

<!-- kmark ratio:1,2 -->
| Schritt | Nächster Schritt |
| --- | --- |
| Prüfen | Verpacken |
```

Ändere `14pt` in `18pt`, um die Schriftgrößen zu vergleichen. Der Kommentar muss direkt über dem Absatz stehen. Eine Leerzeile hebt die einmalige Anweisung auf.

Mit `Ctrl+F` suchst du im Dokument, mit `Ctrl+Shift+F` ersetzt du Text. `[Zur Prüfung](#prüfung)` führt zur Überschrift `## Prüfung`. Nutze `## Prüfung {#check}` und `[Weiter](#check)`, wenn du die Überschrift später umbenennen möchtest.

![Quelltext und Vorschau eines Küstenführers mit Zeitplan, Ablaufdiagramm und Checkliste](docs/screenshots/editor.png)

## Text und Absätze

| **Auswahl formatieren** | **Quelltext bearbeiten** |
| --- | --- |
| ![Markierter Satz mit geöffneter Farbpalette für die Schrift](docs/screenshots/toolbar.png) | ![Vorschläge für die Schriftstärke im Quelltext](docs/screenshots/completion.png) |
| `**Fett**`, `*kursiv*`, `_unterstrichen_` und `~~durchgestrichen~~` gelten für die Auswahl oder die nächste Eingabe. Das Löschen der direkten Formatierung stellt den geerbten Stil wieder her. Mit `Ctrl+Z` machst du den letzten Schritt rückgängig. | `font(size:14pt)` entspricht `font_size:14pt`. Klicke in einen Wert, um Alternativen zu sehen. Mit `Tab` übernimmst du einen Vorschlag. |

**Unterstreichen mit `Ctrl+U`.** Standardmäßig unterstreicht `_Wort_` ein Wort und `__Wort__` setzt es fett. Mit `Vor<u>schau</u>` lässt sich ein Wortteil unterstreichen. Für die übliche Markdown-Kursivschrift deaktiviere unter **Markdown syntax** die Option **Use underscores for underline**.

Wenn du in älteren Dokumenten `_Wort_` für Kursivschrift verwendet hast, kannst du diese Schreibweise mit **More → Convert legacy italics** im ganzen Dokument in `*Wort*` umwandeln.

## Syntaxhervorhebung

![Hervorgehobener TypeScript-Code und ein Farbmuster neben einem kMark-Farbwert](docs/screenshots/code.png)

Das Wort `typescript` in der ersten Zeile legt die Sprache fest. `Ctrl+Space` zeigt Vorschläge für die Sprache oder den Code, `Tab` übernimmt die Auswahl. Farben unterscheiden Schlüssel, Werte und Klammerebenen in kMark. Neben Farbwerten erscheint ein Farbmuster.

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

| **Tabellen anpassen** | **Diagramme als Text pflegen** |
| --- | --- |
| ![Stundenplan eines Töpferkurses und Syntax für verbundene Zellen](docs/screenshots/table.png) | ![Mermaid-Diagramm vom Rösten bis zum Versand von Kaffee mit Checkliste](docs/screenshots/diagrams.png) |
| Mit `Tab` wechselst du zur nächsten Zelle. Per Rechtsklick fügst du Zeilen oder Spalten ein. Bei zu breiten Tabellen hilft `table_fit:shrink`. | Schreibe Mermaid, PlantUML oder Graphviz (`dot`) in einen Codeblock. Füge das Beispiel ein und benenne einen Schritt um, um das Diagramm zu ändern. |

````markdown
```mermaid
flowchart LR
  A[Prüfen] --> B[Verpacken]
```
````

Mit `ratio:1,2` wird die zweite Spalte der ersten Tabelle doppelt so breit wie die erste. Für drei gleich breite Spalten verwende `ratio:1,1,1`, für eine feste erste Spalte `ratio:80px,1,1`. Das Beispiel stellt zwei Blöcke nebeneinander. Ersetze in der Papieransicht `layout:row` durch `layout:col`, um die verbleibende Seitenhöhe aufzuteilen. Zu große Inhalte werden verkleinert.

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
Prüfen

Verpacken
<!-- kmark } -->
```

[A5-Beispiel öffnen](docs/ratio-example.md)

![Die restliche Seitenhöhe im Verhältnis 1 zu 2 mit einer 82 px breiten Zeitspalte](docs/screenshots/ratio.png)

## 3D und Druck

| **3D-Bauteile betrachten** | **Druck vorbereiten** |
| --- | --- |
| ![3D-Modell zweier Zahnräder mit 16 und 24 Zähnen](docs/screenshots/model.png) | ![Querformat mit Kopfzeile und Seitenzahl](docs/screenshots/paper.png) |
| Lege `part.glb` neben die `.md`-Datei und gib in der Desktop-App `![Bauteil](part.glb)` ein. In der Vorschau kannst du das Modell drehen. | Wechsle für das Beispiel zur Papieransicht. Eine eigene Zeile mit `<!-- --- -->` erzeugt einen Seitenumbruch. Mit `Ctrl+P` druckst du oder speicherst als PDF, falls verfügbar. |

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
| `Ctrl+Shift+B` öffnet das Menü, `Ctrl+B` schaltet Fettdruck um. Drücke `F2` und danach `K`, um Kürzel zu ändern. `Ctrl` entspricht `Strg`, unter macOS verwendest du `⌘`. | `F1` öffnet die Hilfe in einem neuen Fenster oder Tab. Sie unterstützt dieselben vier Sprachen. Suche mit `Ctrl+K` und kopiere ein Beispiel. |

## Dateien in der Desktop-App

- **Mit einer Notiz starten.** Wähle im Menü eine Notiz als Startdokument und lege den Ordner fest. Beim nächsten normalen Start entsteht eine `.md`-Datei mit Zeitstempel. Gespeicherte Notizen findest du über Dateinamen und Inhalt.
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
