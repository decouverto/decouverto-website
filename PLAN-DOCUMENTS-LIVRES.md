# Plan d'implémentation : onglet « Documents » et refonte de la page « Livres »

> Statut : **planification, rien n'est codé**. Ce document sert de feuille de route pour une implémentation future.
> Rédigé le 2026-12-21.

---

## 0. Objectifs

1. **Intégrer l'onglet « Documents » dans ce projet.** Il est aujourd'hui servi par un autre dépôt (`documents.decouverto.fr`). Il regroupera :
   - les PDF de présentation ;
   - les livres archivés, qui ne sont plus vendus en magasin ;
   - tous les documents de vulgarisation créés par l'association Découverto.
2. **Créer un objet `document`** : un PDF téléchargeable avec une courte description, consultable en ligne dans une page dédiée. La consultation en ligne est l'action par défaut ; elle utilise **pdf.js**.
3. **Refondre la page `/livres/`** : elle liste des objets `livre` (page de garde ou logo de livre, titre, courte description), chacun pouvant renvoyer vers un `document`. Les points de vente restent sur la page.
4. **pdf.js est installé en local** (aucun CDN) et passe par **sa propre tâche Gulp**.
5. **Reprendre la structure de l'objet `chanson`** (API, stockage JSON, admin AngularJS, vue EJS) pour les objets `document` et `livre`.

---

## 1. Existant à réutiliser (modèle « chanson »)

| Couche | Chanson (existant) | À reproduire pour Document / Livre |
|---|---|---|
| Stockage des métadonnées | `songs/index.json` via `json-store-list` ([bin/decouverto-website](bin/decouverto-website)) | `documents/index.json`, `books/index.json` |
| Fichiers | `songs/<hash>.mp3` (multer, nom aléatoire) | `documents/<hash>.pdf`, `books/<hash>.webp` |
| Exposition statique | `app.use('/songs', express.static(...))` ([app.js](app.js)) | voir §3 |
| API REST | [routes/songs-api.js](routes/songs-api.js) monté sur `/api/songs` | `routes/documents-api.js`, `routes/books-api.js` |
| Page publique | `GET /chansons/` dans [routes/index.js](routes/index.js) → [views/chansons.ejs](views/chansons.ejs) | `/documents/`, `/documents/:id/`, `/livres/` |
| JS public | `public/javascripts/chansons/index.js` → tâche Gulp `js-chansons` (browserify) | `js-documents` (browserify) ; la visionneuse est un module ES traité par une pipeline dédiée `js-modules` (§7.3) |
| Admin | contrôleurs `list-songs` / `publish-song` / `edit-song` et vues associées | mêmes trois écrans pour chaque objet |
| Liste de référence | [public/music_cover/music-cover.json](public/music_cover/music-cover.json) | `public/data/document-categories.json` |

Les liens vers l'ancien site, à remplacer, se trouvent à ces endroits :
- [views/includes/nav.ejs](views/includes/nav.ejs) : lien `//documents.decouverto.fr/` ;
- [views/index.ejs:39](views/index.ejs#L39) : lien `//documents.decouverto.fr/` ;
- [metas.json](metas.json) : `header_second_line_btn_link` (`//documents.decouverto.fr`) et le HTML `books`, qui contient `https://documents.decouverto.fr/#livre=balade-histoire-dabo`.

---

## 2. Modèle de données

### 2.1 Objet `document` (`documents/index.json`)

```json
{
  "id": "balade-histoire-dabo",
  "title": "Balades dans l'histoire de Dabo",
  "description": "Courte description en texte brut.",
  "category": "livre-archive",
  "file": "3f9a1c...e2.pdf",
  "size": 12873456,
  "pages": 148,
  "thumbnail": "7b2d...91.webp",
  "created_at": "2026-12-21"
}
```

| Champ | Obligatoire | Remarque |
|---|---|---|
| `id` | oui | Slug stable, utilisé dans l'URL `/documents/<id>/`. Il est généré depuis le titre comme pour les chansons, et reste modifiable à la création pour **reprendre les slugs de l'ancien site**. L'unicité est vérifiée côté serveur, ce que l'API chansons ne fait pas aujourd'hui. |
| `title` | oui | Pré-rempli depuis le nom du fichier, comme pour les chansons. |
| `description` | non | Texte brut, échappé à l'affichage (`<%= %>`). |
| `category` | oui | Une valeur de `public/data/document-categories.json` : `presentation`, `livre-archive`, `vulgarisation`. |
| `file` | oui | Nom aléatoire sur le disque. Le nom lisible n'apparaît qu'au téléchargement (§4.1). |
| `size` | auto | `req.file.size`, affiché sous la forme « PDF · 12,3 Mo ». |
| `pages` | non | Envoyé par l'admin, qui le calcule avec pdf.js lors de la génération de la vignette. |
| `thumbnail` | non | Image de la 1ʳᵉ page (§8). Sans vignette, la page affiche une icône de document. |
| `created_at` | auto | Sert au tri (du plus récent au plus ancien). |

### 2.2 Objet `livre` (`books/index.json`)

```json
{
  "id": "balades-histoire-saverne",
  "title": "Balades dans l'histoire de Saverne",
  "description": "Courte description en texte brut.",
  "cover": "a81c...04.webp",
  "document_id": null
}
```

| Champ | Obligatoire | Remarque |
|---|---|---|
| `id` | oui | Slug, sert d'ancre `#<id>` sur `/livres/`. |
| `title` | oui | Affiché **sous** le visuel, qu'il s'agisse d'une page de garde ou du logo. |
| `description` | non | Texte brut. |
| `cover` | non | Page de garde : image tirée de la 1ʳᵉ page du PDF (§8) ou image envoyée directement. |
| `document_id` | non | Lien optionnel vers un objet `document`, par exemple pour un livre archivé. |

**Visuel affiché pour un livre** (par ordre de priorité) :
1. `book.cover` ;
2. sinon, la `thumbnail` du document lié, s'il en a une ;
3. sinon, le **logo de livre** : un symbole SVG en ligne, comme `#music-note` dans `chansons.ejs`.

### 2.3 Relation Livre → Document

- La relation est de cardinalité **0..1 → 1** et ne se lit que dans ce sens : `book.document_id → document.id`. Le document ne connaît pas le livre.
- La jointure se fait **côté serveur** dans la route `/livres/`, qui ajoute `book.document` (ou `null` si l'identifiant ne correspond plus à rien).
- À la **suppression d'un document**, l'API repasse à `null` le `document_id` des livres qui le citent. La boîte de confirmation de l'admin prévient : « Ce document est lié à N livre(s) ».
- La page `/documents/<id>/` peut, en option, afficher « Voir la fiche du livre » si un livre la cite (jointure inverse au rendu).

---

## 3. Stockage et exposition des fichiers

| Dossier disque (racine du projet) | Contenu | URL publique |
|---|---|---|
| `documents/` | `index.json`, `<hash>.pdf`, `<hash>.webp` (vignettes) | `/fichiers/documents/<fichier>` |
| `books/` | `index.json`, `<hash>.webp` / `.jpg` / `.png` (pages de garde) | `/fichiers/livres/<fichier>` |

- Les fichiers ne peuvent pas être servis sous `/documents/`, car cette URL est celle de la page : ils passent par le préfixe `/fichiers/…`.
- `express.static` gère les **requêtes HTTP Range**, ce qui permet à pdf.js de charger progressivement les gros livres sans tout télécharger. À vérifier : `compression()` ne doit pas casser les Range sur `application/pdf`.
- Les dossiers sont **créés au démarrage** avec `fs.ensureDirSync` (fs-extra est déjà en dépendance), car multer ne crée pas le dossier quand `destination` est une fonction.
- Ajouter `documents/*` et `books/*` au [.gitignore](.gitignore), comme `songs/*`.
- **Persistance** : traiter ces dossiers comme `songs/` et `walks/` (sauvegardes, volumes Docker). Vérifier comment `songs/` est conservé en production, car [docker-compose.yml](docker-compose.yml) ne déclare aucun volume.

---

## 4. Back-end

### 4.1 `routes/documents-api.js` → `/api/documents`

| Méthode | Route | Auth | Rôle |
|---|---|---|---|
| GET | `/` | non | Liste |
| GET | `/:id` | non | Détail |
| POST | `/` | oui | Multipart `multer.fields([{name:'file'},{name:'thumbnail'}])` ; corps : `id`, `title`, `description`, `category`, `pages` |
| PUT | `/:id` | oui | JSON : `title`, `description`, `category` |
| PUT | `/:id/thumbnail` | oui | Remplace la vignette (multipart `thumbnail`) |
| PUT | `/:id/file` | oui | *(phase 2, optionnel)* Remplace le PDF |
| DELETE | `/:id` | oui | Supprime le PDF et la vignette, et délie les livres (§2.3) |

Contrôles :
- `fileFilter` : `application/pdf` et extension `.pdf`, plus vérification des premiers octets `%PDF-`. Images limitées à `image/webp|jpeg|png`.
- `limits.fileSize` : fixer une limite (proposition : 200 Mo, voir §12).
- L'unicité de l'`id` est vérifiée (réponse 409 en cas de doublon).

### 4.2 `routes/books-api.js` → `/api/books`

| Méthode | Route | Auth | Rôle |
|---|---|---|---|
| GET | `/` | non | Liste |
| GET | `/:id` | non | Détail |
| POST | `/` | oui | Multipart, `cover` optionnel ; corps : `id`, `title`, `description`, `document_id` |
| PUT | `/:id` | oui | JSON : `title`, `description`, `document_id` (doit exister, ou valoir `null`) |
| PUT | `/:id/cover` | oui | Remplace la page de garde |
| DELETE | `/:id/cover` | oui | Retire la page de garde (retour au logo) |
| DELETE | `/:id` | oui | Supprime le livre et sa page de garde |

### 4.3 Câblage

- **[bin/decouverto-website](bin/decouverto-website)** :
  - `app.documents = require('json-store-list')(…/documents/index.json)` et `app.books = …/books/index.json` ;
  - ajouter `documents: ''` aux valeurs par défaut des `metas` (texte d'intro de la page Documents) ;
  - ajouter des entrées à `generateStats()` : `documents`, `<id>-doc` (consultations), `<id>-dl` (téléchargements).
- **[app.js](app.js)** :
  - `app.use('/fichiers/documents', express.static(...))` et `app.use('/fichiers/livres', express.static(...))`, à côté de `/songs` ;
  - `app.use('/api/documents', ...)` et `app.use('/api/books', ...)`, à côté de `/api/songs`.
- **[routes/index.js](routes/index.js)** :
  - `GET /documents/` : passe `documents`, `categories` et `metas`, puis compte la visite (`stats.add('documents')`) ;
  - `GET /documents/:id/` : renvoie la page visionneuse, ou une 404 si l'id est inconnu, et compte la consultation (`<id>-doc`) ;
  - `GET /documents/:id/telecharger` : `res.download(fichier, '<id>.pdf')` avec stats (`<id>-dl`). Le chemin est construit à partir du nom stocké, jamais d'une saisie de l'utilisateur ;
  - `GET /livres/` : passe en plus `books`, joints à leur document (§2.3) ;
  - `sitemap.xml` : ajouter `/documents/` et chaque `/documents/<id>/`. Au passage, `/chansons/` y manque aussi.

---

## 5. Pages publiques

### 5.1 `/documents/` : liste (`views/documents.ejs`)

- Navigation avec `activePage: 'documents'`.
- Texte d'introduction : `metas.documents` (HTML modifiable dans l'admin).
- **Recherche** (titre et description), sur le modèle de `chansons-search`, et **filtre par catégorie** sous forme de puces (Tous, Présentations, Livres archivés, Vulgarisation).
- Grille de cartes, en reprenant le style de `.chansons-cards`. On peut factoriser une classe commune `.cards-grid`.
- Une **carte** contient : la vignette (ou l'icône de document), le titre, un badge de catégorie, la description, la mention « PDF · N pages · X Mo » et deux boutons :
  - **« Consulter en ligne »** : action **principale et par défaut** (toute la carte est cliquable), vers `/documents/<id>/` ;
  - « Télécharger » : action secondaire, vers `/documents/<id>/telecharger`.
- **Compatibilité avec les anciens liens** : si l'URL contient `#livre=<id>` (format de l'ancien site, conservé par le navigateur lors d'une redirection), le script de la page redirige vers `/documents/<id>/`.
- JS (ES5, browserify) : `public/javascripts/documents/index.js`.

### 5.2 `/documents/:id/` : visionneuse pdf.js (`views/document.ejs`)

- En-tête : titre, description, bouton « Télécharger » et lien « ← Tous les documents ».
- **Barre d'outils** : page précédente / suivante, champ « page X / N », zoom − / +, « Ajuster à la largeur », plein écran (optionnel). La recherche dans le texte, via `PDFFindController`, est à prévoir en phase 2.
- **Zone de lecture** : `pdfjsViewer.PDFViewer`, `EventBus` et `PDFLinkService`. Le conteneur doit être en `position: absolute`, ce que `PDFViewer` exige.
- Échelle par défaut : `page-width` (adaptée au mobile).
- Options de `getDocument` : `isEvalSupported: false` (défense en profondeur, voir CVE-2024-4367), plus `cMapUrl`, `standardFontDataUrl` et `wasmUrl` (selon la version), qui pointent vers `/vendor/pdfjs/...`.
- **Repli** : si le navigateur ne gère pas les modules ES (`<script nomodule>`), si pdf.js échoue, ou en `<noscript>`, afficher le message « Votre navigateur ne permet pas la lecture en ligne » avec le bouton de téléchargement.
- Balises meta propres au document : `og:title`, `og:description`, et `og:image` = vignette.
- JS : `public/javascripts/document-viewer/index.mjs`. C'est un **module ES** qui importe directement pdf.js et ses composants. Il passe par la pipeline dédiée, sans browserify (§7.3), qui produit `build.mjs`. La page le charge avec `<script type="module">`.

### 5.3 `/livres/` : refonte (`views/books.ejs`)

Nouvelle structure de la page :
1. **Introduction** : `metas.books`. Son contenu est à réécrire dans l'admin pour retirer les paragraphes par livre, qui passent dans les cartes.
2. **Grille de livres** : pour chaque livre,
   - le visuel (page de garde ou logo de livre, §2.2) ;
   - le **titre juste en dessous** ;
   - la courte description ;
   - si `book.document` existe, un bouton **« Lire en ligne »** vers `/documents/<document_id>/`.
3. **Points de vente** : la section actuelle (`shops`) ne change pas.

- L'image `/images/livres.png` est retirée. Si aucun livre n'est saisi, la page garde l'ancien affichage, ce qui évite une page vide pendant la transition.
- **pdf.js n'est pas nécessaire sur cette page** : les pages de garde sont des images générées une seule fois dans l'admin (§8). Charger les PDF de chaque livre à chaque visite serait trop lourd.

### 5.4 Navigation et liens existants

- [views/includes/nav.ejs](views/includes/nav.ejs) : `//documents.decouverto.fr/` devient `/documents/`, avec gestion de `activePage === 'documents'`.
- [views/index.ejs:39](views/index.ejs#L39) : même remplacement.
- [views/index.ejs:59](views/index.ejs#L59) : le bouton de la ligne secondaire a `target="_blank"`. Il faut le retirer si le lien devient interne.
- Données (à modifier via l'admin, pas dans le code) : `header_second_line_btn_link` devient `/documents/`, et le lien `#livre=balade-histoire-dabo` est retiré de `metas.books`.
- Pied de page : ajouter un lien « Documents » dans « Liens utiles » (optionnel).

---

## 6. Administration (AngularJS)

Sur le modèle exact des écrans chansons ([public/javascripts/admin/](public/javascripts/admin/) et [public/views/](public/views/)).

| Route admin | Contrôleur | Vue | Contenu |
|---|---|---|---|
| `/list-documents/` | `ListDocumentsCtrl` | `list-documents.html` | Tableau : id, titre, catégorie, livres liés, actions (supprimer, modifier, voir, télécharger) |
| `/publish-document/` | `PublishDocumentCtrl` | `publish-document.html` | Fichier PDF (`ngf-pattern="'application/pdf'"`), titre (rempli depuis le nom du fichier), id (slug modifiable), catégorie, description, **vignette générée automatiquement avec aperçu**, nombre de pages, barre de progression |
| `/edit-document/:id` | `EditDocumentCtrl` | `edit-document.html` | Titre, description, catégorie, régénérer la vignette, lien « Voir », *(phase 2)* remplacement du PDF |
| `/list-books/` | `ListBooksCtrl` | `list-books.html` | Tableau : visuel, titre, document lié, actions |
| `/publish-book/` | `PublishBookCtrl` | `publish-book.html` | Titre, id, description, document lié (`<select>` alimenté par `/api/documents`, avec l'option « Aucun »), **page de garde** (§8) |
| `/edit-book/:id` | `EditBookCtrl` | `edit-book.html` | Mêmes champs, et changement ou retrait de la page de garde |

- [public/views/home.html](public/views/home.html) : quatre boutons à ajouter (Liste des documents, Publier un document, Liste des livres, Ajouter un livre).
- [public/javascripts/admin/controllers/metas.js](public/javascripts/admin/controllers/metas.js) : ajouter la meta `documents` (type `html`, intro de la page Documents).
- **Rendu de la 1ʳᵉ page** : un petit module ES, `public/javascripts/pdf-cover/index.mjs`, passe par la même pipeline que la visionneuse (§7.3). Il expose **une seule fonction**, `window.decouvertoPdf.firstPage(source)`, qui prend un `File` ou une URL et renvoie une promesse `{ blob, pages }`. [views/admin.ejs](views/admin.ejs) le charge avec `<script type="module">`.
- **Service Angular partagé** `pdfFirstPage` (`public/javascripts/admin/services/pdf-first-page.js`) : il enveloppe cette fonction dans `$q` et affiche une erreur si le module n'est pas chargé. Il est utilisé par les écrans document et livre. L'admin restant en ES5 avec browserify, cette fonction est son **seul point de contact** avec pdf.js. La bibliothèque elle-même n'est jamais exposée globalement.

---

## 7. pdf.js : intégration locale et pipeline Gulp

### 7.1 Dépendance

- `pdfjs-dist` à **version exacte** (pas de `^`) dans `devDependencies`, car il ne sert qu'au moment du build (copie).
- **Version recommandée : la dernière version stable 5.x.** Elle est maintenue et reçoit les correctifs de sécurité.
  - Elle est distribuée **uniquement en modules ES** (`.mjs`), comme depuis la v4. Conséquences : browserify 13 ne peut pas l'empaqueter, uglify ne doit pas la traiter (elle est déjà minifiée), et les navigateurs anciens ne la gèrent pas. Ces derniers reçoivent le repli de téléchargement (§5.2). Pour la même raison, le code qui utilise pdf.js a **sa propre pipeline, sans browserify** (§7.3).
  - L'alternative `3.11.174` (dernière version UMD, avec build `legacy/`) n'est **pas recommandée** : elle n'est plus maintenue et reste exposée à la CVE-2024-4367 si `isEvalSupported` n'est pas désactivé.
- `gulp-terser` en `devDependencies`, pour minifier nos propres modules ES : `gulp-uglify` ne gère pas la syntaxe `import` / `export`.
- Le Dockerfile utilise `node:12`. La tâche Gulp ne fait que copier des fichiers, donc l'ancienneté de Node n'est pas bloquante. En revanche, `npm install` affichera un avertissement sur le champ `engines` de pdfjs-dist, et la dépendance optionnelle de rendu canvas pour Node pourra échouer sans conséquence. À vérifier lors de l'installation.

### 7.2 Tâche Gulp dédiée `vendor-pdfjs`

La tâche procède en deux temps :
1. elle vide `public/vendor/pdfjs/` avec rimraf, déjà en dépendance ;
2. elle copie les fichiers nécessaires de `node_modules/pdfjs-dist/` vers **`public/vendor/pdfjs/<version>/`**, en conservant l'arborescence (`base: 'node_modules/pdfjs-dist'`).

La version est lue dans `node_modules/pdfjs-dist/package.json`. La mettre dans le chemin évite qu'après une mise à jour, un navigateur garde en cache l'ancienne bibliothèque avec le nouveau worker. pdf.js refuse en effet une bibliothèque et un worker de versions différentes.

| Source (`node_modules/pdfjs-dist/…`) | Rôle |
|---|---|
| `build/pdf.min.mjs` | Bibliothèque principale |
| `build/pdf.worker.min.mjs` | Worker (`GlobalWorkerOptions.workerSrc`) |
| `web/pdf_viewer.mjs`, `web/pdf_viewer.css`, `web/images/**` | Composants de visionneuse (`PDFViewer`, `EventBus`, `PDFLinkService`, `PDFFindController`) |
| `cmaps/**` | Polices CJK et encodages (`cMapUrl`) |
| `standard_fonts/**` | Polices standard non embarquées (`standardFontDataUrl`) |
| `wasm/**`, `iccs/**` | Décodeurs et profils couleur, **si présents dans la version retenue** (`wasmUrl`, etc.) |
| `LICENSE` | Licence Apache-2.0 à redistribuer |

La liste exacte est à vérifier dans le paquet installé, car l'arborescence change d'une version majeure à l'autre.

À faire dans [gulpfile.js](gulpfile.js) :
- ajouter la tâche `vendor-pdfjs`, ainsi que `gulp.task('vendor', gulp.parallel(['vendor-pdfjs']))` ;
- ajouter `vendor` dans `default` ;
- ajouter la tâche browserify `js-documents` (copie de `js-chansons`) pour la liste des documents, qui n'utilise pas pdf.js ;
- ajouter la tâche **`js-modules`**, sans browserify (§7.3). Elle dépend de `vendor-pdfjs`, qui fournit la version ;
- inclure ces tâches dans `js`, et créer leurs tâches `-watch` et leurs `gulp.watch` (sur `public/javascripts/**/index.mjs` pour `js-modules`) ;
- dans [package.json](package.json), ajouter le script `"build-pdfjs": "gulp vendor-pdfjs"`.

Dans [.gitignore](.gitignore) : ignorer `public/vendor/` (fichiers générés) ainsi que les nouveaux `build.js` et `build.mjs`. À noter : `public/javascripts/chansons/build.js` est versionné alors que les autres `build.js` ne le sont pas. Il faut choisir une règle et l'appliquer partout.

### 7.3 Pipeline ESM dédiée `js-modules` (sans browserify)

Le code qui utilise pdf.js est écrit directement en **modules ES**. Il n'y a donc aucun pont entre un module et du code ES5 : ni variable globale `pdfjsLib`, ni événement « prêt », ni ordre de chargement à gérer. Ce code n'est pas empaqueté : le navigateur résout lui-même les `import` vers `/vendor/pdfjs/<version>/`.

| Source | Sortie | Chargée par |
|---|---|---|
| `public/javascripts/document-viewer/index.mjs` | `public/javascripts/document-viewer/build.mjs` | `views/document.ejs` |
| `public/javascripts/pdf-cover/index.mjs` | `public/javascripts/pdf-cover/build.mjs` | `views/admin.ejs` |

Pour chaque entrée, la tâche :
1. lit `index.mjs` ;
2. remplace le jeton `__PDFJS__` par `/vendor/pdfjs/<version>`, avec `gulp-replace` ou un petit flux `through` (déjà présent) ;
3. minifie avec `gulp-terser` (`module: true`) lors du build, mais pas en mode `serve`, comme le fait le motif `isDist` actuel ;
4. renomme le résultat en `build.mjs` et l'écrit à côté de la source.

Ce que contient un module :
- `import * as pdfjsLib from '__PDFJS__/build/pdf.min.mjs'`, puis `pdfjsLib.GlobalWorkerOptions.workerSrc = '__PDFJS__/build/pdf.worker.min.mjs'` ;
- pour la visionneuse, les composants de `__PDFJS__/web/pdf_viewer.mjs`. Ce fichier lit `globalThis.pdfjsLib` lors de son chargement. **À vérifier sur la version retenue** : si `pdf.min.mjs` ne remplit pas lui-même `globalThis.pdfjsLib`, l'affecter dans le module, puis charger `pdf_viewer.mjs` par un `import()` dynamique ;
- un traitement d'erreur : tout échec (chargement ou `getDocument`) affiche le repli de téléchargement (§5.2).

On n'ajoute pas de bundler (Rollup, esbuild) : il apporterait un outil de plus pour peu de gain, puisque pdf.js est déjà minifié et que le worker doit de toute façon rester un fichier séparé. On pourra en ajouter un si ces modules grossissent.

Les autres scripts du site (navigation, chansons, liste des documents, admin AngularJS) restent en ES5 avec browserify. L'admin n'accède à pdf.js que par la fonction `window.decouvertoPdf.firstPage` (§6).

### 7.4 Points à vérifier pour le déploiement

- **Type MIME des `.mjs`** : Express (selon la version de `send` / `mime`) et Caddy doivent servir `.mjs` en `text/javascript`, sinon le navigateur refuse le module. Si ce n'est pas le cas, forcer l'en-tête (`setHeaders` dans `express.static`, en-tête Caddy), ou renommer en `.js` dans la tâche Gulp et adapter `workerSrc`.
- **[Caddyfile](Caddyfile)** (si toujours utilisé) : `/vendor` est actuellement proxifié vers Express, ce qui fonctionne. Pour l'aligner sur `/javascripts`, ajouter `/vendor` à `except` avec un `Cache-Control` long.
- Le build (`npm run build`) doit être lancé **avant** `docker build`, comme aujourd'hui pour les fichiers minifiés.

---

## 8. Génération des pages de garde et des vignettes (1ʳᵉ page du PDF)

**Choix retenu : le rendu se fait côté navigateur, dans l'admin, avec pdf.js.** Aucune dépendance native n'est ajoutée sur le serveur : pas de `canvas` Node, de `poppler` ni de `sharp`, ce qui convient à `node:12`.

Fonctionnement :
1. L'admin choisit la source du visuel :
   - **(a) le PDF du document lié**, chargé depuis `/fichiers/documents/<file>` ;
   - **(b) un PDF local** : le PDF du livre est rendu dans le navigateur mais **n'est jamais envoyé au serveur**. C'est utile pour un livre encore en vente dont on ne veut pas publier le PDF ;
   - **(c) une image** envoyée directement ;
   - **(d) aucun visuel**, ce qui affiche le logo de livre.
2. Le module `pdf-cover` (§7.3), appelé par le service `pdfFirstPage`, rend la page 1 dans un `<canvas>` avec une largeur fixe (environ 600 px), puis appelle `canvas.toBlob('image/webp', 0.85)`. Il faut vérifier `blob.type` et repasser en `image/jpeg` si le navigateur ne sait pas encoder le WebP (Safari).
3. L'aperçu s'affiche dans le formulaire, puis l'image est envoyée avec `ng-file-upload` (champ `cover` ou `thumbnail`).
4. Le même mécanisme produit **automatiquement la vignette** à la publication d'un document (§6), ainsi que le nombre de pages.

---

## 9. Migration depuis `documents.decouverto.fr`

1. **Inventaire** de l'ancien dépôt : liste des PDF, titres, descriptions, catégories et **slugs existants** (par exemple `balade-histoire-dabo`). On les réutilise comme `id` pour garder les liens.
2. **Import** : à la main via l'admin si les documents sont peu nombreux, sinon avec un script ponctuel (par exemple `tasks/import-documents.js`) qui lit un manifeste et remplit `documents/`. Voir §12.
3. **Création des livres** (Dabo, Saverne, vallée des éclusiers, etc.) à partir du HTML actuel de `metas.books`, puis liaison aux documents archivés.
4. **Mise à jour des contenus** : `metas.books`, `header_second_line_btn_link` et la navigation (§5.4).
5. **Redirection 301** de `documents.decouverto.fr/*` vers `https://decouverto.fr/documents/`, configurée sur le serveur qui héberge l'ancien site (il n'apparaît pas dans le Caddyfile de ce dépôt). Le fragment `#livre=<id>` est conservé par le navigateur, puis traité par la page (§5.1).
6. **Décommissionnement** de l'ancien dépôt et du sous-domaine, une fois les liens vérifiés.

---

## 10. Sécurité et qualité

- Les envois sont réservés aux administrateurs authentifiés (`policies/auth.js`), avec contrôle du type et de la taille des fichiers (§4.1).
- Les champs texte sont affichés avec `<%= %>` (échappés), jamais `<%- %>`. Seules les `metas` HTML restent rendues brutes, comme aujourd'hui.
- pdf.js est configuré avec `isEvalSupported: false` et maintenu à jour (version exacte, mise à jour volontaire).
- Les chemins de fichiers sont toujours dérivés des noms stockés (`path.basename`), jamais des paramètres d'URL.
- Accessibilité : `aria-label` sur les boutons de la visionneuse, `alt` sur les visuels (titre du livre ou du document), et navigation au clavier dans la barre d'outils.

---

## 11. Plan de livraison par phases

### Phase 1 : socle pdf.js
- [ ] Ajouter `pdfjs-dist` (version exacte) et créer la tâche `vendor-pdfjs`, intégrée à `default`.
- [ ] Créer la tâche `js-modules` (jeton de version, terser) et un premier module de test.
- [ ] Vérifier le type MIME `.mjs` en local et derrière Caddy.
- **Critère de fin** : une page de test rend un PDF local sans aucune requête vers un CDN (à contrôler dans l'onglet réseau).

### Phase 2 : back-end Documents
- [ ] Créer les dossiers `documents/` (et les ignorer dans git), le store `app.documents` et le montage statique `/fichiers/documents`.
- [ ] Écrire `routes/documents-api.js` (CRUD, filtres, limite de taille, unicité de l'id).
- [ ] Ajouter les routes `/documents/`, `/documents/:id/` et `/documents/:id/telecharger`.

### Phase 3 : admin Documents
- [ ] Créer les écrans liste, publication et modification, le module `pdf-cover` et le service `pdfFirstPage` (vignette et nombre de pages).
- [ ] Ajouter les boutons sur l'accueil de l'admin et la meta `documents`.

### Phase 4 : pages publiques Documents
- [ ] Liste avec recherche et filtre par catégorie, et redirection `#livre=`.
- [ ] Visionneuse : barre d'outils, repli de téléchargement, meta OG.
- [ ] Tâche Gulp `js-documents`, module `document-viewer/index.mjs` et styles dans `index-styles.css`.
- **Critère de fin** : consultation et téléchargement OK sur ordinateur et mobile ; un gros livre s'affiche progressivement (requêtes Range).

### Phase 5 : back-end et admin Livres
- [ ] Créer les dossiers `books/`, le store `app.books`, le montage `/fichiers/livres` et `routes/books-api.js`.
- [ ] Créer les écrans admin des livres, avec les quatre sources de page de garde (§8).
- [ ] Délier les livres à la suppression d'un document.

### Phase 6 : refonte de `/livres/`
- [ ] Grille de livres (visuel par priorité, titre en dessous, description, bouton « Lire en ligne »).
- [ ] Points de vente conservés, `livres.png` retirée (repli si aucun livre).

### Phase 7 : intégration au site
- [ ] Navigation, liens de `index.ejs`, pied de page, sitemap, statistiques.

### Phase 8 : migration et mise en production
- [ ] Import des documents existants et création des livres liés.
- [ ] Réécriture de `metas.books` et mise à jour de `header_second_line_btn_link`.
- [ ] Persistance de `documents/` et `books/` en production, puis redirection 301 de l'ancien sous-domaine.

---

## 12. Questions ouvertes

1. **Navigateurs anciens** : le repli « téléchargement » suffit-il pour les navigateurs qui ne gèrent pas pdf.js 5.x en modules ES ? (Recommandation : oui.)
2. **Volume de la migration** : combien de documents y a-t-il, et où se trouve l'ancien dépôt ? Selon la réponse, on importe à la main ou par script.
3. **Taille maximale des PDF** : les livres numérisés peuvent dépasser 100 Mo. Quelle limite fixer pour multer, et faut-il revoir le délai d'expiration (`timeouts 2m`) de Caddy pour l'envoi ?
4. **Ordre des livres** : l'ordre d'insertion suffit-il, ou faut-il un champ `order` modifiable dans l'admin ?
5. **Statut des livres** : faut-il afficher un badge « Épuisé / archivé » ou « En vente », et un lien vers `boutique.decouverto.fr` pour les livres encore vendus ?
6. **Format des descriptions** : texte brut comme les chansons (recommandé), ou HTML via TinyMCE comme les `metas` ?
7. **Catégories de documents** : la liste `presentation` / `livre-archive` / `vulgarisation` est-elle complète ?

---

## 13. Récapitulatif des fichiers concernés

| Fichier | Action |
|---|---|
| `PLAN-DOCUMENTS-LIVRES.md` | ce document |
| [package.json](package.json) | + `pdfjs-dist`, `gulp-terser` (et éventuellement `gulp-replace`) en devDependencies, + script `build-pdfjs` |
| [gulpfile.js](gulpfile.js) | + `vendor-pdfjs`, `vendor`, `js-documents`, `js-modules` et leurs watch |
| [.gitignore](.gitignore) | + `documents/*`, `books/*`, `public/vendor/`, nouveaux `build.js` et `build.mjs` |
| [bin/decouverto-website](bin/decouverto-website) | + stores `documents` / `books`, création des dossiers, meta `documents`, statistiques |
| [app.js](app.js) | + montages statiques `/fichiers/*`, + `/api/documents`, `/api/books` |
| `routes/documents-api.js` | nouveau |
| `routes/books-api.js` | nouveau |
| [routes/index.js](routes/index.js) | + `/documents/`, `/documents/:id/`, `/documents/:id/telecharger`, jointure dans `/livres/`, sitemap |
| `views/documents.ejs` | nouveau |
| `views/document.ejs` | nouveau (visionneuse) |
| [views/books.ejs](views/books.ejs) | refonte |
| [views/includes/nav.ejs](views/includes/nav.ejs), [views/index.ejs](views/index.ejs), [views/includes/footer.ejs](views/includes/footer.ejs) | liens Documents |
| [views/admin.ejs](views/admin.ejs) | + `<script type="module">` vers `pdf-cover/build.mjs` |
| `public/javascripts/documents/index.js` | nouveau (ES5, browserify) |
| `public/javascripts/document-viewer/index.mjs` | nouveau (module ES, pipeline `js-modules`) |
| `public/javascripts/pdf-cover/index.mjs` | nouveau (module ES pour l'admin, pipeline `js-modules`) |
| `public/javascripts/admin/services/pdf-first-page.js` | nouveau |
| `public/javascripts/admin/controllers/{list,publish,edit}-{document,book}.js` | nouveaux (6) |
| `public/views/{list,publish,edit}-{document,book}.html` | nouvelles (6) |
| [public/javascripts/admin/index.js](public/javascripts/admin/index.js) | + 6 routes, 6 contrôleurs, 1 service |
| [public/javascripts/admin/controllers/metas.js](public/javascripts/admin/controllers/metas.js) | + meta `documents` |
| [public/views/home.html](public/views/home.html) | + 4 boutons |
| `public/data/document-categories.json` | nouveau |
| [public/stylesheets/index-styles.css](public/stylesheets/index-styles.css) | + styles grille livres/documents, visionneuse, logo de livre |
| [Caddyfile](Caddyfile) | *(optionnel)* `/vendor` en statique et cache |
| [metas.json](metas.json) | contenu mis à jour via l'admin (pas à la main) |
