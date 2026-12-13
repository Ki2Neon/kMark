# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Écrivez ce que vous voulez dire. La page prend forme juste à côté.

**Écrivez en Markdown. Imprimez directement en A4 ou en B5.**

[Essayer dans le navigateur](https://ki2neon.github.io/kMark/) · [Télécharger l’application](https://github.com/Ki2Neon/kMark/releases) · [Aide en anglais](https://ki2neon.github.io/kMark/help.html?lang=en)

![Démonstration de kMark du réglage du format A4 à l’aperçu avant impression, avec mise en forme du texte, tableaux, schémas, code et modèles 3D](docs/screenshots/overview.gif)

**Un chapitre commence par `#`.** Indiquez les titres et les tableaux en Markdown. La mise en page suit, sous vos yeux. C’est le principe du WYSIWYM (What You See Is What You Mean).

**Même les marges tiennent dans votre fichier `.md`.** Choisissez un format (A4, A5, B5 ou Letter), puis réglez l’orientation et les marges. kMark conserve ces réglages et les couleurs du texte dans des commentaires HTML comme `<!-- kmark … -->`. Ces commentaires restent dans le document sans apparaître à l’impression.

**Entièrement hors ligne.** Avec vos fichiers et ressources locales, l’application de bureau vous accompagne du premier jet à l’aperçu et à l’impression. Réunissez photos, vidéos, schémas et modèles 3D à faire pivoter dans un même document.

[Premier document](#premier-document) · [Texte et paragraphes](#texte-et-paragraphes) · [Coloration syntaxique](#coloration-syntaxique) · [Tableaux et schémas](#tableaux-et-schémas) · [3D et impression](#3d-et-impression) · [Raccourcis et aide](#raccourcis-et-aide) · [Fichiers sur ordinateur](#fichiers-sur-ordinateur)

## Premier document

- **[Télécharger l’application](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` ou `.msi`, nécessite WebView2), macOS (`.dmg` pour puce Apple ou Intel) et Linux x64 (`.deb` ou `.rpm`). Utilisez l’application de bureau pour les chemins relatifs vers les fichiers locaux et l’intégration REST ou MCP.
  - Les programmes d’installation Windows x64 (`no-webview2`) ne contiennent pas WebView2 Runtime. S’il manque, installez-le séparément depuis Microsoft avant de lancer kMark. Microsoft propose aussi un programme d’installation hors ligne.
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

![Source et aperçu d’un guide du littoral avec horaires, organigramme et liste de tâches](docs/screenshots/editor.png)

## Texte et paragraphes

| **Appliquer un style** | **Modifier le texte source** |
| --- | --- |
| ![Palette de couleur du texte avec une phrase sélectionnée](docs/screenshots/toolbar.png) | ![Suggestions pour la graisse des caractères dans le texte source](docs/screenshots/completion.png) |
| Appliquez `**gras**`, `*italique*`, `_souligné_` ou `~~barré~~` à la sélection ou aux prochains caractères saisis. Effacer la mise en forme directe rétablit le style hérité. Annulez avec `Ctrl+Z`. | `font(size:14pt)` équivaut à `font_size:14pt`. Cliquez dans une valeur pour afficher les choix, puis validez avec `Tab`. |

**Soulignez avec `Ctrl+U`.** Par défaut, `_mot_` souligne et `__mot__` met en gras. Pour une partie du mot, écrivez `pré<u>visualisation</u>`. Pour retrouver l’italique Markdown classique, désactivez **Use underscores for underline** dans **Markdown syntax**.

Si vos anciens documents utilisaient `_mot_` pour l’italique, **More → Convert legacy italics** remplace cette notation par `*mot*` dans tout le document.

## Coloration syntaxique

![Code TypeScript coloré et aperçu de la couleur à côté de sa valeur dans kMark](docs/screenshots/code.png)

La première ligne indique le langage, ici `typescript`. Affichez les suggestions de langage ou de code avec `Ctrl+Space` et validez avec `Tab`. Dans kMark, les couleurs distinguent les clés, les valeurs et les niveaux de parenthèses. Une pastille accompagne chaque couleur.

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

[Conditions d’utilisation et garanties](public/licenses/terms-fr.txt) · [Politique de confidentialité](public/licenses/privacy-fr.txt)

La rédaction se fait sur votre appareil. La version web hébergée et le chargement de ressources distantes utilisent le réseau.

## Il reste du chemin.

Je développe kMark en solo. J’apprends encore et vous trouverez sûrement quelques bizarreries.

Je veux créer le meilleur outil d’écriture possible. Alors je continue à corriger et à améliorer kMark, un détail à la fois.
