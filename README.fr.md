# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Écrivez ce que vous voulez dire. La page prend forme juste à côté.

**kMark est un éditeur Markdown pour créer des documents prêts à imprimer et des diaporamas.**

[Essayer dans le navigateur](https://ki2neon.github.io/kMark/) · [Télécharger l’application](https://github.com/Ki2Neon/kMark/releases) · [Aide en anglais](https://ki2neon.github.io/kMark/help.html?lang=en)

### Voir le résultat au fil de la saisie

![L’aperçu s’actualise à côté de l’éditeur au fil de la saisie en Markdown](docs/screenshots/overview.gif)

En début de ligne, tapez `#` suivi d’une espace pour un titre ou `-` suivi d’une espace pour une liste. L’aperçu se met à jour à chaque frappe. C’est le principe du WYSIWYM (What You See Is What You Mean).

### Ajuster la page avant l’impression

![Passage du format A4 au B5, choix du mode paysage et réglage des marges avant impression](docs/screenshots/paper.gif)

Appuyez sur `F2` puis sur `P` pour passer de l’A4 au B5, choisir le mode paysage et ajuster les marges. Vous pouvez aussi choisir A5, Letter ou un format personnalisé. Les réglages figurent dans le fichier `.md` sous forme de commentaires HTML comme `<!-- kmark … -->`, invisibles à l’impression avec `Ctrl+P`.

### Préparer un diaporama et le présenter en plein écran

![Sélection d’un modèle de diaporama et défilement des diapositives en plein écran](docs/screenshots/slides.gif)

Parmi les 36 modèles, choisissez l’un des 8 diaporamas et adaptez son contenu. En mode papier, appuyez sur `F2` puis sur `W`. Dans la nouvelle fenêtre, appuyez sur `F` pour passer en plein écran et utilisez les flèches pour changer de diapositive.

[Premier document](#premier-document) · [Texte et paragraphes](#texte-et-paragraphes) · [Coloration syntaxique](#coloration-syntaxique) · [Tableaux et schémas](#tableaux-et-schémas) · [3D et impression](#3d-et-impression) · [Raccourcis et aide](#raccourcis-et-aide) · [Fichiers sur ordinateur](#fichiers-sur-ordinateur)

## Premier document

- **[Télécharger l’application](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` ou `.msi`, nécessite WebView2), macOS (`.dmg` pour puce Apple ou Intel) et Linux x64 (`.deb` ou `.rpm`). Utilisez l’application de bureau pour les chemins relatifs vers les fichiers locaux et l’intégration REST ou MCP.
  - Les programmes d’installation Windows x64 (`no-webview2`) ne contiennent pas WebView2 Runtime. S’il manque, installez-le séparément depuis Microsoft avant de lancer kMark. Microsoft propose aussi un programme d’installation hors ligne.
- **[Essayer dans le navigateur](https://ki2neon.github.io/kMark/)** Aucune installation. Si le navigateur ne peut pas modifier le fichier d’origine, il télécharge une copie à l’enregistrement.

Ce guide décrit le code actuel. Les versions publiées peuvent proposer moins de fonctions. Les captures montrent l’interface en japonais. Dans la barre latérale, ouvrez **Language** (言語) et sélectionnez l’anglais, le japonais, le chinois simplifié, le coréen ou le vietnamien.

Collez cet exemple dans l’éditeur. L’aperçu affiche une ligne bleue en gras et un tableau. Enregistrez le fichier `.md` avec `Ctrl+S` (`⌘+S` sous macOS). Le brouillon automatique est conservé séparément.

```markdown
# Préparation des envois

<!-- kmark font(size:14pt) color:#1769aa -->
**Vérifier le contenu avant de fermer le colis.**

<!-- kmark ratio:1:2 -->
| Étape | Étape suivante |
| --- | --- |
| Vérifier | Emballer |
```

Remplacez `14pt` par `18pt` pour comparer les tailles. Gardez le commentaire juste au-dessus du paragraphe. Une ligne vide annule cette instruction ponctuelle.

Utilisez `Ctrl+F` pour rechercher et `Ctrl+Shift+F` pour remplacer. Le lien `[Aller au contrôle](#contrôle)` mène au titre `## Contrôle`. Pour pouvoir renommer le titre, utilisez `## Contrôle {#check}` et `[Voir](#check)`.

![Source et aperçu d’un guide du littoral avec horaires, organigramme et liste de tâches](docs/screenshots/editor.png)

## Texte et paragraphes

### Réutiliser une mise en forme

![Réglage de la couleur et de la taille du texte, options avancées et historique de mise en forme](docs/screenshots/formatting.gif)

Sélectionnez du texte, puis choisissez sa couleur et sa taille. Ouvrez **More** pour affiner les réglages. Dans **History**, retrouvez une mise en forme pour l’appliquer à un autre passage.

Appliquez `**gras**`, `*italique*`, `_souligné_` ou `~~barré~~` à la sélection ou aux prochains caractères saisis. Effacer la mise en forme directe rétablit le style hérité. Annulez avec `Ctrl+Z`.

**Soulignez avec `Ctrl+U`.** Par défaut, `_mot_` souligne et `__mot__` met en gras. Pour une partie du mot, écrivez `pré<u>visualisation</u>`. Pour retrouver l’italique Markdown classique, désactivez **Use underscores for underline** dans **Markdown syntax**.

Si vos anciens documents utilisaient `_mot_` pour l’italique, **More → Convert legacy italics** remplace cette notation par `*mot*` dans tout le document.

### Insérer une valeur proposée

![Ouverture de la liste de suggestions, sélection d’une valeur et insertion dans le texte source](docs/screenshots/completion.gif)

Placez le curseur dans une valeur et appuyez sur `Ctrl+Space`. Choisissez une suggestion avec les flèches et validez avec `Enter`. Vous pouvez remplacer cette touche par `Tab` dans les réglages. `font(size:14pt)` équivaut à `font_size:14pt`.

## Coloration syntaxique

![Code TypeScript coloré et aperçu de la couleur à côté de sa valeur dans kMark](docs/screenshots/code.png)

La première ligne indique le langage, ici `typescript`. Affichez les suggestions de langage ou de code avec `Ctrl+Space`. Par défaut, `Enter` valide votre choix. Dans kMark, les couleurs distinguent les clés, les valeurs et les niveaux de parenthèses. Une pastille accompagne chaque couleur.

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

La coloration est visible dans l’éditeur, l’aperçu, la version imprimée et le HTML portable. Dans **Code blocks** de la barre latérale, réglez les aides à la saisie ou importez hors ligne un fichier `.tmLanguage.json` autonome.

## Tableaux et schémas

### Insérer un tableau et juxtaposer deux blocs

![Choix des dimensions d’un tableau dans la grille et réglage de la largeur de deux blocs côte à côte](docs/screenshots/layout.gif)

Sélectionnez le nombre de lignes et de colonnes dans la grille. Pour deux blocs côte à côte, `ratio:1:2` donne au bloc de droite deux fois la largeur de celui de gauche.

Passez à la cellule suivante avec `Tab`. Un clic droit permet d’ajouter des lignes ou des colonnes. Essayez `table_fit:shrink` si le tableau dépasse de la page.

Dans le premier tableau, `ratio:1:2` donne à la deuxième colonne le double de la largeur de la première. Pour trois colonnes égales, utilisez `ratio:1:1:1`. Pour fixer la première, utilisez `ratio:80px:1:1`. Cet exemple juxtapose deux blocs. En mode papier, remplacez `layout:row` par `layout:col` pour répartir la hauteur restante de la page. Le contenu trop grand est réduit automatiquement.

```markdown
<!-- kmark { layout:row ratio:1:2 -->
Vérifier

Emballer
<!-- kmark } -->
```

[Ouvrir le modèle A5](docs/ratio-example.md)

![Hauteur restante répartie en un tiers et deux tiers avec une colonne horaire de 82 px](docs/screenshots/ratio.png)

### Modifier un schéma à partir du code

![Code coloré et mise à jour du schéma Mermaid dans l’aperçu pendant la saisie](docs/screenshots/diagrams.gif)

La coloration syntaxique aide à repérer les étapes dans le code Mermaid. Renommez une étape de l’exemple ci-dessous pour voir le schéma se redessiner. Les blocs de code acceptent aussi PlantUML et Graphviz (`dot`).

````markdown
```mermaid
flowchart LR
  A[Vérifier] --> B[Emballer]
```
````

## 3D et impression

### Faire tourner des engrenages et lire une vidéo

![Rotation de deux roues dentées en 3D et lecture d’une vidéo de voilier dans l’aperçu](docs/screenshots/media.gif)

Faites pivoter les engrenages à la souris et lancez la vidéo du voilier dans l’aperçu. Avec des photos, vidéos, schémas et modèles 3D locaux, l’application de bureau permet de rédiger, de prévisualiser et d’imprimer le document hors ligne.

Sur ordinateur, placez `part.glb` à côté du fichier `.md` et saisissez `![Pièce](part.glb)`.

![Page en paysage avec en-tête et numéro de page](docs/screenshots/paper.png)

Passez en mode papier pour essayer l’exemple. Ajoutez `<!-- --- -->` sur une ligne distincte pour insérer un saut de page. Appuyez sur `Ctrl+P` pour imprimer ou enregistrer en PDF si cette option existe.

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
| `Ctrl+Shift+B` ouvre le menu et `Ctrl+B` active le gras. Appuyez sur `F2` puis `K` pour modifier les raccourcis. Sous macOS, remplacez `Ctrl` par `⌘`. | `F1` ouvre l’aide dans une autre fenêtre ou un nouvel onglet. Les cinq mêmes langues sont disponibles. Recherchez avec `Ctrl+K` et copiez un exemple. |

**Help → About kMark** affiche la version et l’auteur. **Check for updates** interroge GitHub pour connaître la dernière version stable de l’application de bureau. Les mises à jour sont manuelles.

## Fichiers sur ordinateur

- **Démarrer avec une note.** Dans le menu, choisissez une note comme document de démarrage et indiquez son dossier. Au prochain lancement normal, un dossier horodaté sera créé pour le nouveau `.md` et les médias importés. Retrouvez vos notes par nom ou contenu.
- **Traiter les changements externes.** Un fichier sans modification en attente est rechargé automatiquement. Sinon, vous pouvez charger la version externe, l’écraser avec vos modifications ou annuler.

## Ressources

Les guides détaillés sont en japonais. L’aide de l’application existe aussi en anglais.

[Guide pratique](docs/usage.md) · [Manuel](Manual/kmark-user-manual.md) · [Paramètres](Manual/kmark-parameter-reference.md) · [Migration](Manual/kmark-parameter-reference.md#旧記法からの移行)

[API externe et MCP](docs/external-api-mcp.md) · [Développement](docs/development.md) · [Tests](docs/testing.md) · [Licence MIT](LICENSE) · [Mentions relatives aux tiers](THIRD-PARTY-NOTICES.md)

[Conditions d’utilisation et garanties](public/licenses/terms-fr.txt) · [Politique de confidentialité](public/licenses/privacy-fr.txt)

La rédaction se fait sur votre appareil. La version web hébergée et le chargement de ressources distantes utilisent le réseau.

## Il reste du chemin.

Je développe kMark en solo. J’apprends encore et vous trouverez sûrement quelques bizarreries.

Je veux créer le meilleur outil d’écriture possible. Alors je continue à corriger et à améliorer kMark, un détail à la fois.
