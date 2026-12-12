# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

**Transformez vos notes Markdown en un document paginé avec tableaux et schémas.**

Dans kMark, la mise en page imprimée apparaît à côté du texte source. La barre d’outils inscrit `**gras**` dans le fichier `.md` et conserve les couleurs et les réglages du papier dans des commentaires kMark. Vous pouvez ainsi ajuster une valeur ou comparer deux versions.

[Essayer dans le navigateur](https://ki2neon.github.io/kMark/) · [Télécharger l’application](https://github.com/Ki2Neon/kMark/releases) · [Aide en anglais](https://ki2neon.github.io/kMark/help.html?lang=en)

![Source et aperçu d’un guide du littoral avec horaires, organigramme et liste de tâches](docs/screenshots/editor.png)

[Premier document](#premier-document) · [Texte et paragraphes](#texte-et-paragraphes) · [Tableaux et schémas](#tableaux-et-schémas) · [3D et impression](#3d-et-impression) · [Raccourcis et aide](#raccourcis-et-aide) · [Fichiers sur ordinateur](#fichiers-sur-ordinateur)

## Premier document

- **[Télécharger l’application](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` ou `.msi`, nécessite WebView2), macOS (`.dmg` pour puce Apple ou Intel) et Linux x64 (`.AppImage`, `.deb` ou `.rpm`). Utilisez l’application de bureau pour les chemins relatifs vers les fichiers locaux et l’intégration REST ou MCP.
- **[Essayer dans le navigateur](https://ki2neon.github.io/kMark/)** Aucune installation. Si le navigateur ne peut pas modifier le fichier d’origine, il télécharge une copie à l’enregistrement.

Ce guide décrit le code actuel. Les versions publiées peuvent proposer moins de fonctions. Les captures montrent l’interface en japonais. Dans la barre latérale, ouvrez **Language** (言語) et sélectionnez l’anglais, le japonais, le chinois simplifié ou le coréen.

Collez cet exemple dans l’éditeur. L’aperçu affiche une ligne bleue en gras et un tableau. Enregistrez le fichier `.md` avec `Ctrl+S` (`⌘+S` sous macOS). Le brouillon automatique est conservé séparément.

```markdown
# Préparation des envois

<!-- kmark font(size:14pt) color:#1769aa -->
**Vérifier le contenu avant de fermer le colis.**

<!-- kmark ratio:1,2 -->
| Étape | Étape suivante |
| --- | --- |
| Vérifier | Emballer |
```

Remplacez `14pt` par `18pt` pour comparer les tailles. Gardez le commentaire juste au-dessus du paragraphe. Une ligne vide annule cette instruction ponctuelle.

Utilisez `Ctrl+F` pour rechercher et `Ctrl+Shift+F` pour remplacer. Le lien `[Aller au contrôle](#contrôle)` mène au titre `## Contrôle`. Pour pouvoir renommer le titre, utilisez `## Contrôle {#check}` et `[Voir](#check)`.

## Texte et paragraphes

| **Appliquer un style** | **Modifier le texte source** |
| --- | --- |
| ![Palette de couleur du texte avec une phrase sélectionnée](docs/screenshots/toolbar.png) | ![Suggestions pour la graisse des caractères dans le texte source](docs/screenshots/completion.png) |
| `**Gras**`, `*italique*` et `~~barré~~` s’appliquent à la sélection ou aux prochains caractères saisis. Effacer la mise en forme directe retire ces marques et les styles kMark en ligne pour rétablir le style hérité. Annulez avec `Ctrl+Z`. | `font(size:14pt)` équivaut à `font_size:14pt`. Cliquez dans une valeur pour afficher les choix, puis validez avec `Tab`. |

## Tableaux et schémas

| **Ajuster un tableau** | **Décrire un schéma** |
| --- | --- |
| ![Horaires d’un atelier de poterie et syntaxe des cellules fusionnées](docs/screenshots/table.png) | ![Schéma Mermaid de la torréfaction à l’expédition du café et liste de contrôle](docs/screenshots/diagrams.png) |
| Passez à la cellule suivante avec `Tab`. Un clic droit permet d’ajouter des lignes ou des colonnes. Essayez `table_fit:shrink` si le tableau dépasse de la page. | Saisissez du Mermaid, du PlantUML ou du Graphviz (`dot`) dans un bloc de code. Collez cet exemple et changez le nom d’une étape pour mettre à jour le schéma. |

````markdown
```mermaid
flowchart LR
  A[Vérifier] --> B[Emballer]
```
````

Dans le premier tableau, `ratio:1,2` donne à la deuxième colonne le double de la largeur de la première. Pour trois colonnes égales, utilisez `ratio:1,1,1`. Pour fixer la première, utilisez `ratio:80px,1,1`. Cet exemple juxtapose deux blocs. En mode papier, remplacez `layout:row` par `layout:col` pour répartir la hauteur restante de la page. Le contenu trop grand est réduit automatiquement.

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
Vérifier

Emballer
<!-- kmark } -->
```

[Ouvrir le modèle A5](docs/ratio-example.md)

![Hauteur restante répartie en un tiers et deux tiers avec une colonne horaire de 82 px](docs/screenshots/ratio.png)

## 3D et impression

| **Examiner une pièce en 3D** | **Préparer l’impression** |
| --- | --- |
| ![Modèle 3D de deux roues dentées de 16 et 24 dents](docs/screenshots/model.png) | ![Page en paysage avec en-tête et numéro de page](docs/screenshots/paper.png) |
| Sur ordinateur, placez `part.glb` à côté du fichier `.md` et saisissez `![Pièce](part.glb)`. Faites pivoter le modèle dans l’aperçu. | Passez en mode papier pour essayer l’exemple. Ajoutez `<!-- --- -->` sur une ligne distincte pour insérer un saut de page. Appuyez sur `Ctrl+P` pour imprimer ou enregistrer en PDF si cette option existe. |

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# Préparation des envois

Vérifier le contenu avant de fermer le colis.
<!-- kmark } -->
```

**Partager hors ligne.** Dans l’application de bureau, appuyez sur `F2` puis `X` pour réunir schémas, vidéos et modèles interactifs dans un fichier HTML autonome. Vérifiez la liste avant d’enregistrer. Les fichiers locaux liés sont joints, même en dehors du dossier du document. Ouvrez le `.html` dans le navigateur d’un ordinateur.

## Raccourcis et aide

| **Utiliser le clavier** | **Trouver un exemple** |
| --- | --- |
| ![Raccourcis pour enregistrer, imprimer et exporter en HTML](docs/screenshots/shortcuts.png) | ![Premiers pas dans l’aide avec recherche et sélection de quatre langues](docs/screenshots/help.png) |
| `Ctrl+Shift+B` ouvre le menu et `Ctrl+B` active le gras. Appuyez sur `F2` puis `K` pour modifier les raccourcis. Sous macOS, remplacez `Ctrl` par `⌘`. | `F1` ouvre l’aide dans une autre fenêtre ou un nouvel onglet. Les quatre mêmes langues sont disponibles. Recherchez avec `Ctrl+K` et copiez un exemple. |

## Fichiers sur ordinateur

- **Démarrer avec une note.** Dans le menu, choisissez une note comme document de démarrage et indiquez son dossier. Au prochain lancement normal, un `.md` horodaté sera créé. Retrouvez vos notes par nom ou contenu.
- **Traiter les changements externes.** Un fichier sans modification en attente est rechargé automatiquement. Sinon, vous pouvez charger la version externe, l’écraser avec vos modifications ou annuler.

## Ressources

Les guides détaillés sont en japonais. L’aide de l’application existe aussi en anglais.

[Guide pratique](docs/usage.md) · [Manuel](Manual/kmark-user-manual.md) · [Paramètres](Manual/kmark-parameter-reference.md) · [Migration](Manual/kmark-parameter-reference.md#旧記法からの移行)

[API externe et MCP](docs/external-api-mcp.md) · [Développement](docs/development.md) · [Tests](docs/testing.md) · [Licence MIT](LICENSE) · [Mentions relatives aux tiers](THIRD-PARTY-NOTICES.md)
