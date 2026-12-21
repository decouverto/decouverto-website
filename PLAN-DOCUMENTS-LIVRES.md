# Plan d'implémentation : onglet « Documents » et refonte de la page « Livres »

> Statut : **planification, rien n'est codé**. Ce document sert de feuille de route pour une implémentation future.
> Rédigé le 2026-12-21. Mis à jour le même jour : ajout des phases préalables 0a (mise à jour de Node.js) et 0b (passage de Gulp à esbuild).

---

## 0. Objectifs

1. **Intégrer l'onglet « Documents » dans ce projet.** Il est aujourd'hui servi par un autre dépôt (`documents.decouverto.fr`). Il regroupera :
   - les PDF de présentation ;
   - les livres archivés, qui ne sont plus vendus en magasin ;
   - tous les documents de vulgarisation créés par l'association Découverto.
2. **Créer un objet `document`** : un PDF téléchargeable avec une courte description, consultable en ligne dans une page dédiée. La consultation en ligne est l'action par défaut ; elle utilise **pdf.js**.
3. **Refondre la page `/livres/`** : elle liste des objets `livre` (page de garde ou logo de livre, titre, courte description), chacun pouvant renvoyer vers un `document`. Les points de vente restent sur la page.
4. **pdf.js est installé en local** (aucun CDN) et a **sa propre étape de build** (§7.4 et §7.5).
5. **Reprendre la structure de l'objet `chanson`** (API, stockage JSON, admin AngularJS, vue EJS) pour les objets `document` et `livre`.
6. **Moderniser le socle avant de commencer** :
   - passer de Node.js 12 à **Node.js 26 LTS** (phase 0a) ;
   - remplacer Gulp et browserify par **esbuild + Lightning CSS** (phase 0b).

---

## 1. Existant à réutiliser (modèle « chanson »)

| Couche | Chanson (existant) | À reproduire pour Document / Livre |
|---|---|---|
| Stockage des métadonnées | `songs/index.json` via `json-store-list` ([bin/decouverto-website](bin/decouverto-website)) | `documents/index.json`, `books/index.json` |
| Fichiers | `songs/<hash>.mp3` (multer, nom aléatoire) | `documents/<hash>.pdf`, `books/<hash>.webp` |
| Exposition statique | `app.use('/songs', express.static(...))` ([app.js](app.js)) | voir §3 |
| API REST | [routes/songs-api.js](routes/songs-api.js) monté sur `/api/songs` | `routes/documents-api.js`, `routes/books-api.js` |
| Page publique | `GET /chansons/` dans [routes/index.js](routes/index.js) → [views/chansons.ejs](views/chansons.ejs) | `/documents/`, `/documents/:id/`, `/livres/` |
| JS public | `public/javascripts/chansons/index.js` → `build.js` (aujourd'hui browserify via Gulp, esbuild après la phase 0b) | entrée classique `documents` ; entrées ESM `document-viewer` et `pdf-cover` (§7.5) |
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
- JS : `public/javascripts/documents/index.js`, compilé par esbuild comme les autres scripts classiques du site (§7.2).

### 5.2 `/documents/:id/` : visionneuse pdf.js (`views/document.ejs`)

- En-tête : titre, description, bouton « Télécharger » et lien « ← Tous les documents ».
- **Barre d'outils** : page précédente / suivante, champ « page X / N », zoom − / +, « Ajuster à la largeur », plein écran (optionnel). La recherche dans le texte, via `PDFFindController`, est à prévoir en phase 2.
- **Zone de lecture** : `PDFViewer`, `EventBus` et `PDFLinkService` de `pdf_viewer.mjs`. Le conteneur doit être en `position: absolute`, ce que `PDFViewer` exige.
- Échelle par défaut : `page-width` (adaptée au mobile).
- Options de `getDocument` : `isEvalSupported: false` (défense en profondeur, voir CVE-2024-4367), plus `cMapUrl`, `standardFontDataUrl`, `wasmUrl` et `iccUrl`, qui pointent vers `/vendor/pdfjs/<version>/...` (§7.5).
- **Repli** : si le navigateur ne gère pas les modules ES (`<script nomodule>`), si pdf.js échoue, ou en `<noscript>`, afficher le message « Votre navigateur ne permet pas la lecture en ligne » avec le bouton de téléchargement.
- Balises meta propres au document : `og:title`, `og:description`, et `og:image` = vignette.
- JS : `public/javascripts/document-viewer/index.mjs`. C'est un **module ES** qui importe pdf.js. esbuild le compile au format ESM en `build.mjs` (§7.5), et la page le charge avec `<script type="module">`.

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
- **Rendu de la 1ʳᵉ page** : un petit module ES, `public/javascripts/pdf-cover/index.mjs`, est compilé comme la visionneuse (§7.5). Il expose **une seule fonction**, `window.decouvertoPdf.firstPage(source)`, qui prend un `File` ou une URL et renvoie une promesse `{ blob, pages }`. [views/admin.ejs](views/admin.ejs) le charge avec `<script type="module">`.
- **Service Angular partagé** `pdfFirstPage` (`public/javascripts/admin/services/pdf-first-page.js`) : il enveloppe cette fonction dans `$q` et affiche une erreur si le module n'est pas chargé. Il est utilisé par les écrans document et livre. L'admin reste un bundle classique (CommonJS, format IIFE), donc cette fonction est son **seul point de contact** avec pdf.js. La bibliothèque elle-même n'est jamais exposée globalement.

---

## 7. Socle technique : Node.js, build esbuild et pdf.js

### 7.1 Node.js 12 → 26 LTS (phase 0a)

**Situation actuelle**
- [dockerfile](dockerfile) part de `FROM node:12`. Node 12 ne reçoit plus de correctifs de sécurité depuis avril 2022.
- [decouverto-website.service](decouverto-website.service) lance `/usr/bin/node`, c'est-à-dire le Node installé sur l'hôte.
- La machine de développement a déjà Node 24.18.

**Pourquoi c'est un prérequis** : esbuild 0.28 exige Node ≥ 18, et pdfjs-dist 6.5 déclare Node ≥ 22.13.

**Cible : Node 26 LTS** (« Lithium », 26.15.1 au 2026-12-21). C'est la LTS active, celle qui a la plus longue période de support. Node 24 (« Krypton ») fonctionnerait aussi, mais elle est plus avancée dans son cycle. On utilise **la même version majeure partout** : poste local, image Docker et hôte de production.

**Actions**
- Ajouter un fichier `.nvmrc` contenant `26`, et `"engines": { "node": ">=26" }` dans [package.json](package.json).
- Dans [dockerfile](dockerfile), passer à `FROM node:26`. Une variante `-slim` est possible après vérification. Reconstruire ensuite l'image `cedced19/decouverto-website`, utilisée par les deux fichiers compose.
- Dans [docker-compose-dev.yml](docker-compose-dev.yml), ajouter un volume anonyme `/usr/src/app/node_modules`. Sans lui, le montage `.:/usr/src/app` masquerait les modules du conteneur par ceux de l'hôte Windows. Or esbuild, Lightning CSS et `@napi-rs/canvas` ont des binaires propres à chaque système.
- Hôte systemd : y mettre Node à jour si ce mode de déploiement est encore utilisé (§12).
- **Fichiers de verrouillage** : `package-lock.json` (format v1) et `npm-shrinkwrap.json` (format v2) coexistent aujourd'hui, et npm ne lit que le second. Il faut n'en garder qu'un, `package-lock.json`, régénéré avec le npm fourni avec Node 26.

**Risques côté serveur**

| Dépendance | Risque | Comment vérifier |
|---|---|---|
| `waterline` 0.10 + `sails-mongo` 0.12, qui embarquent le pilote `mongodb` 2.2 (2017) | **Élevé** : sert au modèle `users`, donc à la connexion à l'admin | Connexion ; création, modification et suppression d'un utilisateur |
| `connect-mongodb-session` 1.4, qui embarque le pilote `mongodb` ~2.2 | **Élevé** : sessions de l'admin | Connexion ; la session est conservée après un redémarrage |
| `decompress-zip` 0.3 | Moyen | Publication et remplacement du ZIP d'une randonnée |
| `multer` 1.x, `nodemailer` 4, `node-schedule` 1, `helmet` 3, `passport` 0.4 | Faible (avertissements de dépréciation possibles) | Envois de fichiers ; mail de statistiques (`/api/force-tasks`) ; tâche hebdomadaire |

**Plan B si la partie MongoDB ne fonctionne plus**
1. Mettre `connect-mongodb-session` à jour vers sa dernière version, qui utilise un pilote récent.
2. Remplacer `waterline` + `sails-mongo` par le pilote officiel `mongodb`. Il n'y a qu'un modèle (`users` : e-mail et mot de passe haché), donc la réécriture reste petite. Elle touche [models/](models/) et les appels dans `app.js`, `routes/admin.js`, `policies/auth.js` et la tâche planifiée de `bin/decouverto-website`.
3. Garder `password-hash-and-salt` pour que les mots de passe existants restent valides.

**Hors périmètre** (à traiter plus tard, dans une mise à jour de sécurité) : `ejs` 2, `multer` 1, `helmet` 3, `passport` 0.4 et le serveur `mongo:4.4`, qui n'est plus maintenu.

**À noter** : si Gulp 4.0.1 ne fonctionne plus sous Node 26, enchaîner directement avec la phase 0b, qui le supprime.

### 7.2 Build avec esbuild + Lightning CSS (phase 0b)

[gulpfile.js](gulpfile.js) est remplacé par **un seul script Node, `scripts/build.mjs`**. Il fonctionne aussi bien sous Windows que sous Linux, contrairement aux scripts npm qui utilisent `&`.

| Aujourd'hui (Gulp) | Demain | Sortie (inchangée) |
|---|---|---|
| `js-index`, `js-admin`, `js-preview`, `js-gpx-download`, `js-walks`, `js-chansons`, `js-nav` (browserify + uglify) | esbuild, bundles au format `iife` | `public/javascripts/<nom>/build.js` |
| `css-index`, `css-admin` (csso + autoprefixer) | Lightning CSS (minification et préfixes navigateur) | `public/stylesheets/*-styles.min.css` |
| `license` (gulp-htmlmin) | html-minifier-terser (mêmes options) | `public/mentions-legales.html` |
| `serve` (browser-sync + `gulp.watch`) | mode `--watch` : esbuild en veille + browser-sync (proxy vers le port 8000) | — |
| *(nouveau)* | copie versionnée de pdf.js (§7.4) | `public/vendor/pdfjs/<version>/` |
| *(nouveau)* | entrées ESM (§7.5) | `public/javascripts/<nom>/build.mjs` |

Les chemins de sortie ne changent pas : **ni les vues EJS ni le Caddyfile ne sont à modifier**.

**Modes du script**
- `npm run build`, qui lance `node scripts/build.mjs` : fichiers minifiés, sans sourcemap.
- `npm run serve`, qui lance `node scripts/build.mjs --watch` : pas de minification, sourcemaps en ligne (comme `debug: true` dans browserify), recompilation et rechargement automatiques. Le CSS est recompilé par le watcher de browser-sync, et la page se recharge quand `views/**/*.ejs` ou `public/views/*.html` changent.
- `--only=<nom>` construit une seule cible. Il remplace les scripts `build-js-index` (`--only=index`) et `build-gpx-download` (`--only=gpx-download`), et sert pour `build-pdfjs` (`--only=pdfjs`).
- Dans les scripts `code` et `code-client`, `gulp serve` devient `npm run serve`.

**Réglages**
- esbuild, pour les bundles classiques : `bundle: true`, `format: 'iife'`, `target: 'es2017'` (§12), `define: { 'process.env.NODE_ENV': '"production"', global: 'window' }`.
- Lightning CSS : les navigateurs cibles viennent de `browserslist`. Le champ `"browserslist": ["last 2 versions", "not dead"]` de package.json reproduit le réglage actuel d'autoprefixer.

**Pièges de la migration**
1. **Modules Node dans le navigateur.** browserify injectait automatiquement `process`, `Buffer`, `global` et les modules de base (`events`, `util`…), ce qu'esbuild ne fait pas. Un module manquant fait échouer le build, ce qui se voit tout de suite. En revanche, `process` ou `global` ne cassent qu'au moment de l'exécution. Par exemple, `gps-to-gpx` (page de téléchargement GPX) dépend de `loose-envify`, signe qu'il lit `process.env.NODE_ENV` : c'est la raison du `define`. Il faut tester chaque page.
2. **Pas de sortie ES5.** esbuild ne sait pas convertir le code en ES5. Le code source peut rester en ES5, mais le bundle produit contient du code ES2015+ (§12, commit « Go back to ES5 »).
3. **TinyMCE.** L'admin l'importe avec `require('./tinymce/tinymce.min.js')` : vérifier que l'éditeur des descriptions fonctionne toujours.
4. **Fichiers générés dans git.** `public/javascripts/chansons/build.js` est versionné, alors que les autres `build.js` ne le sont pas. Il faut le retirer de git (`git rm --cached`) et ignorer tous les fichiers générés.

**Dépendances**
- Retirer : `gulp`, `gulp-cli`, `gulp-autoprefixer`, `gulp-csso`, `gulp-rename`, `gulp-uglify`, `gulplog`, `through`, `vinyl-buffer`, `vinyl-source-stream` et `browserify`. Retirer aussi `gulp-htmlmin`, placé à tort dans `dependencies`.
- Ajouter : `esbuild` (version exacte), `lightningcss`, `browserslist` et `html-minifier-terser`.
- Conserver `browser-sync` (passer en 3.x) et `nodemon`.
- Supprimer [gulpfile.js](gulpfile.js).

### 7.3 pdf.js : dépendance

- `pdfjs-dist` en **version exacte** (pas de `^`) dans `devDependencies`, car il ne sert qu'au moment du build.
- **Version recommandée : la dernière version stable 6.x** (6.5.438 au 2026-12-21). Elle est maintenue et reçoit les correctifs de sécurité. Depuis la v4, elle est distribuée **uniquement en modules ES**. Les navigateurs qui ne gèrent pas les modules ES reçoivent le repli de téléchargement (§5.2).
- Arborescence vérifiée sur la 6.5.438 : `build/`, `web/`, `cmaps/`, `standard_fonts/`, `wasm/`, `iccs/`, `legacy/`, `image_decoders/` et `types/`.
  - `legacy/` contient une version pour navigateurs plus anciens, toujours en modules ES. C'est une option si la compatibilité pose problème.
  - `types/` donne l'autocomplétion dans l'éditeur, puisque les sources importent le paquet par son nom (§7.5).
- L'alternative `3.11.174` (dernière version UMD) n'est **pas recommandée** : elle n'est plus maintenue et reste exposée à la CVE-2024-4367 si `isEvalSupported` n'est pas désactivé.
- La dépendance optionnelle `@napi-rs/canvas` sert au rendu côté Node, inutile ici. Elle s'installe sans gêner. **Ne pas utiliser `--omit=optional`**, qui retirerait aussi les binaires d'esbuild et de Lightning CSS.

### 7.4 pdf.js : copie versionnée (`--only=pdfjs`)

L'étape procède en deux temps :
1. elle vide `public/vendor/pdfjs/` (`fs.rmSync`) ;
2. elle copie les fichiers nécessaires de `node_modules/pdfjs-dist/` vers **`public/vendor/pdfjs/<version>/`** (`fs.cpSync`), en conservant l'arborescence.

La version est lue dans `node_modules/pdfjs-dist/package.json`. La mettre dans le chemin évite qu'après une mise à jour, un navigateur garde en cache l'ancienne bibliothèque avec le nouveau worker. pdf.js refuse en effet une bibliothèque et un worker de versions différentes.

| Source (`node_modules/pdfjs-dist/…`) | Rôle |
|---|---|
| `build/pdf.min.mjs` | Bibliothèque principale |
| `build/pdf.worker.min.mjs` | Worker (`GlobalWorkerOptions.workerSrc`) |
| `web/pdf_viewer.mjs`, `web/pdf_viewer.css`, `web/images/**` | Composants de visionneuse (`PDFViewer`, `EventBus`, `PDFLinkService`, `PDFFindController`) |
| `cmaps/**` | Polices CJK et encodages (`cMapUrl`) |
| `standard_fonts/**` | Polices standard non embarquées (`standardFontDataUrl`) |
| `wasm/**` | Décodeurs d'images (JBIG2, OpenJPEG…) (`wasmUrl`) |
| `iccs/**` | Profils couleur (`iccUrl`) |
| `LICENSE` | Licence Apache-2.0 à redistribuer |

Deux fichiers ne sont pas copiés par défaut :
- `build/pdf.sandbox.min.mjs` sert aux scripts intégrés dans les PDF, que l'on n'active pas ;
- `build/pdf.renderer.min.mjs` est présent en 6.5 et son rôle reste à vérifier dans la documentation. On le copiera si la visionneuse en a besoin.

Dans [.gitignore](.gitignore), ignorer `public/vendor/` ainsi que tous les `build.js` et `build.mjs`.

### 7.5 Entrées ESM : visionneuse et page de garde

| Source | Sortie | Chargée par |
|---|---|---|
| `public/javascripts/document-viewer/index.mjs` | `public/javascripts/document-viewer/build.mjs` | `views/document.ejs` |
| `public/javascripts/pdf-cover/index.mjs` | `public/javascripts/pdf-cover/build.mjs` | `views/admin.ejs` |

**Compilation** : esbuild avec `format: 'esm'` et `bundle: true`, plus un petit plugin `pdfjs-vendor`.
- **Le plugin réécrit les imports de pdf.js.** Tout import `pdfjs-dist/...` devient un import **externe** vers `/vendor/pdfjs/<version>/...`. Le code source importe donc le paquet par son nom, ce qui donne les types dans l'éditeur. Le navigateur, lui, charge la copie versionnée, que son cache garde indépendamment de notre code.
- **Un `define` fournit la base des URL** : `__PDFJS_BASE__` vaut `"/vendor/pdfjs/<version>"`. Il sert pour les adresses utilisées à l'exécution : `workerSrc`, `cMapUrl`, `standardFontDataUrl`, `wasmUrl` et `iccUrl`.

**Contenu d'un module**
- `import * as pdfjsLib from 'pdfjs-dist/build/pdf.min.mjs'`, puis `pdfjsLib.GlobalWorkerOptions.workerSrc = __PDFJS_BASE__ + '/build/pdf.worker.min.mjs'`.
- Pour la visionneuse, les composants de `pdfjs-dist/web/pdf_viewer.mjs`. Ce fichier lit `globalThis.pdfjsLib` au moment où il se charge. **À vérifier sur la version retenue** : si `pdf.min.mjs` ne remplit pas lui-même `globalThis.pdfjsLib`, l'affecter dans le module, puis charger `pdf_viewer.mjs` avec un `import()` dynamique.
- Un traitement d'erreur : tout échec (chargement ou `getDocument`) affiche le repli de téléchargement (§5.2).

L'admin n'accède à pdf.js que par la fonction `window.decouvertoPdf.firstPage` (§6).

### 7.6 Points à vérifier pour le déploiement

- **Type MIME des `.mjs`** : Express (selon la version de `send` / `mime`) et Caddy doivent servir `.mjs` en `text/javascript`, sinon le navigateur refuse le module. Si ce n'est pas le cas, deux solutions :
  - forcer l'en-tête (`setHeaders` dans `express.static`, ou en-tête Caddy) ;
  - produire des `.js` dans le script de build et adapter `workerSrc`.
- **[Caddyfile](Caddyfile)** (si toujours utilisé) : `/vendor` est actuellement proxifié vers Express, ce qui fonctionne. Pour l'aligner sur `/javascripts`, ajouter `/vendor` à `except` avec un `Cache-Control` long.
- Le build (`npm run build`) doit être lancé **avant** `docker build`, comme aujourd'hui pour les fichiers minifiés.

---

## 8. Génération des pages de garde et des vignettes (1ʳᵉ page du PDF)

**Choix retenu : le rendu se fait côté navigateur, dans l'admin, avec pdf.js.** Aucune dépendance native n'est ajoutée sur le serveur : pas de `canvas` Node, de `poppler` ni de `sharp`.

Fonctionnement :
1. L'admin choisit la source du visuel :
   - **(a) le PDF du document lié**, chargé depuis `/fichiers/documents/<file>` ;
   - **(b) un PDF local** : le PDF du livre est rendu dans le navigateur mais **n'est jamais envoyé au serveur**. C'est utile pour un livre encore en vente dont on ne veut pas publier le PDF ;
   - **(c) une image** envoyée directement ;
   - **(d) aucun visuel**, ce qui affiche le logo de livre.
2. Le module `pdf-cover` (§7.5), appelé par le service `pdfFirstPage`, rend la page 1 dans un `<canvas>` avec une largeur fixe (environ 600 px), puis appelle `canvas.toBlob('image/webp', 0.85)`. Il faut vérifier `blob.type` et repasser en `image/jpeg` si le navigateur ne sait pas encoder le WebP (Safari).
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
- Le passage à Node 26 LTS (phase 0a) remet le serveur sur une version qui reçoit des correctifs de sécurité.

---

## 11. Plan de livraison par phases

### Phase 0a : mise à jour de Node.js (§7.1)
- [ ] Ajouter `.nvmrc` (`26`) et le champ `engines` ; installer Node 26 en local.
- [ ] Passer le Dockerfile en `node:26` et reconstruire l'image ; ajouter le volume anonyme `node_modules` dans `docker-compose-dev.yml`.
- [ ] Ne garder qu'un fichier de verrouillage, `package-lock.json`, régénéré ; supprimer `npm-shrinkwrap.json`.
- [ ] Recette serveur :
  - [ ] connexion à l'admin, et session conservée après un redémarrage ;
  - [ ] gestion des utilisateurs ;
  - [ ] publication du ZIP d'une randonnée et envoi d'une chanson ;
  - [ ] mail de statistiques.
- [ ] Si la partie MongoDB ne fonctionne plus : appliquer le plan B (§7.1).
- [ ] Mettre Node à jour sur l'hôte systemd, si ce mode de déploiement est encore utilisé.
- **Critère de fin** : le site et l'admin fonctionnent sous Node 26, en dev (Docker) comme en production, sans erreur au démarrage.

### Phase 0b : passage de Gulp à esbuild + Lightning CSS (§7.2)
- [ ] Écrire `scripts/build.mjs` : bundles classiques, CSS, HTML, et modes `build` / `--watch` / `--only`.
- [ ] Mettre à jour les scripts npm et les dépendances ; supprimer `gulpfile.js`.
- [ ] Retirer de git les `build.js` générés et les ignorer.
- [ ] Recette, page par page :
  - [ ] accueil (carte), liste des randonnées, aperçu d'une randonnée (graphique de dénivelé), téléchargement GPX ;
  - [ ] chansons (lecteur, recherche, mode aléatoire) et menu mobile ;
  - [ ] admin : connexion, éditeur TinyMCE, envoi de fichiers, QR code.
- **Critère de fin** : toutes les pages fonctionnent sans erreur dans la console, le rendu CSS est identique, et le rechargement automatique marche en dev.

### Phase 1 : socle pdf.js
- [ ] Ajouter `pdfjs-dist` (version exacte) et l'étape de copie versionnée (§7.4).
- [ ] Ajouter les entrées ESM, le plugin `pdfjs-vendor` et un module de test (§7.5).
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
- [ ] Entrée esbuild `documents`, module `document-viewer/index.mjs` et styles dans `index-styles.css`.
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

1. **Navigateurs anciens.** pdf.js 6 n'existe qu'en modules ES, et les bundles esbuild ciblent ES2017. Le repli « téléchargement » suffit-il ? Le commit « Go back to ES5 » visait-il des navigateurs anciens, ou seulement la compatibilité avec uglify ? (Recommandation : ES2017 suffit.)
2. **Déploiement en production** : Docker ([docker-compose.yml](docker-compose.yml)) ou service systemd ([decouverto-website.service](decouverto-website.service)) ? La réponse indique où mettre Node à jour.
3. **Volume de la migration** : combien de documents y a-t-il, et où se trouve l'ancien dépôt ? Selon la réponse, on importe à la main ou par script.
4. **Taille maximale des PDF** : les livres numérisés peuvent dépasser 100 Mo. Quelle limite fixer pour multer, et faut-il revoir le délai d'expiration (`timeouts 2m`) de Caddy pour l'envoi ?
5. **Ordre des livres** : l'ordre d'insertion suffit-il, ou faut-il un champ `order` modifiable dans l'admin ?
6. **Statut des livres** : faut-il afficher un badge « Épuisé / archivé » ou « En vente », et un lien vers `boutique.decouverto.fr` pour les livres encore vendus ?
7. **Format des descriptions** : texte brut comme les chansons (recommandé), ou HTML via TinyMCE comme les `metas` ?
8. **Catégories de documents** : la liste `presentation` / `livre-archive` / `vulgarisation` est-elle complète ?

---

## 13. Récapitulatif des fichiers concernés

| Fichier | Action |
|---|---|
| `PLAN-DOCUMENTS-LIVRES.md` | ce document |
| `.nvmrc` | nouveau (`26`) |
| [dockerfile](dockerfile) | `FROM node:26` |
| [docker-compose-dev.yml](docker-compose-dev.yml) | + volume anonyme `/usr/src/app/node_modules` |
| [decouverto-website.service](decouverto-website.service) | Node de l'hôte à mettre à jour (si ce mode est utilisé) |
| [package.json](package.json) | + `engines`, `browserslist` ; scripts `build` / `serve` / `--only` ; − Gulp et browserify ; + `esbuild`, `lightningcss`, `browserslist`, `html-minifier-terser`, `pdfjs-dist` |
| [npm-shrinkwrap.json](npm-shrinkwrap.json) | supprimé |
| [package-lock.json](package-lock.json) | régénéré (npm de Node 26) |
| [gulpfile.js](gulpfile.js) | supprimé |
| `scripts/build.mjs` | nouveau (esbuild, Lightning CSS, HTML, copie de pdf.js, entrées ESM, mode watch) |
| [.gitignore](.gitignore) | + `documents/*`, `books/*`, `public/vendor/`, tous les `build.js` et `build.mjs` (retirer `chansons/build.js` de git) |
| [models/](models/), [app.js](app.js), [routes/admin.js](routes/admin.js), [policies/auth.js](policies/auth.js) | *(plan B seulement)* remplacement de waterline par le pilote `mongodb` |
| [bin/decouverto-website](bin/decouverto-website) | + stores `documents` / `books`, création des dossiers, meta `documents`, statistiques |
| `routes/documents-api.js` | nouveau |
| `routes/books-api.js` | nouveau |
| [routes/index.js](routes/index.js) | + `/documents/`, `/documents/:id/`, `/documents/:id/telecharger`, jointure dans `/livres/`, sitemap |
| `views/documents.ejs` | nouveau |
| `views/document.ejs` | nouveau (visionneuse) |
| [views/books.ejs](views/books.ejs) | refonte |
| [views/includes/nav.ejs](views/includes/nav.ejs), [views/index.ejs](views/index.ejs), [views/includes/footer.ejs](views/includes/footer.ejs) | liens Documents |
| [views/admin.ejs](views/admin.ejs) | + `<script type="module">` vers `pdf-cover/build.mjs` |
| `public/javascripts/documents/index.js` | nouveau (bundle classique esbuild) |
| `public/javascripts/document-viewer/index.mjs` | nouveau (entrée ESM esbuild) |
| `public/javascripts/pdf-cover/index.mjs` | nouveau (entrée ESM esbuild, admin) |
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
