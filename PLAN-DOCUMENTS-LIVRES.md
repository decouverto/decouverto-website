# Plan d'implémentation : onglet « Documents » et refonte de la page « Livres »

> Statut : **phases 0a et 0b codées** (reste, pour la 0a, l'installation de Node 26 sur les postes et la recette avec les vrais mots de passe, §11) ; les autres phases ne sont pas commencées. Ce document sert de feuille de route pour une implémentation future.
> Rédigé le 2026-12-21. Mis à jour le même jour : ajout des phases préalables 0a (mise à jour de Node.js) et 0b (passage de Gulp à esbuild).
> Mis à jour le 2026-12-22 : base MongoDB de test `tmp/decouverto-mongo.gz` et remplacement de waterline (§7.1), reprise des données de l'ancien site `decouverto-reader` (§9).

---

## 0. Objectifs

1. **Intégrer l'onglet « Documents » dans ce projet.** Il est aujourd'hui servi par un autre dépôt, [decouverto/decouverto-reader](https://github.com/decouverto/decouverto-reader), publié sur GitHub Pages à l'adresse https://documents.decouverto.fr/. Les données de cet ancien site sont téléchargées et intégrées à ce site (§9). L'onglet regroupera :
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
  "listed": true,
  "downloadable": true,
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
| `listed` | oui (défaut `true`) | Le document apparaît dans la liste `/documents/` et dans le sitemap. À `false`, il reste consultable par son lien direct. C'est le champ `public` de l'ancien site, pensé pour partager un document avec certaines personnes seulement (§9.1). |
| `downloadable` | oui (défaut `true`) | Affiche le bouton « Télécharger » et autorise `/documents/<id>/telecharger`. Il vaut `true` aussi pour les 10 documents repris de l'ancien site, qui n'offrait pourtant aucun téléchargement (décision du 2026-12-22, §12). L'admin peut le désactiver document par document. Ce n'est pas une vraie protection : pour afficher le PDF, le navigateur le télécharge de toute façon. |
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
- **Sauvegarde** : ajouter `documents/` et `books/` au script [save-windows.ps1](save-windows.ps1), qui copie aujourd'hui `walks/`, `songs/` et les fichiers JSON.

---

## 4. Back-end

### 4.1 `routes/documents-api.js` → `/api/documents`

| Méthode | Route | Auth | Rôle |
|---|---|---|---|
| GET | `/` | non | Liste (les documents dont `listed` est faux ne sont renvoyés qu'aux administrateurs) |
| GET | `/:id` | non | Détail |
| POST | `/` | oui | Multipart `multer.fields([{name:'file'},{name:'thumbnail'}])` ; corps : `id`, `title`, `description`, `category`, `pages`, `listed`, `downloadable` |
| PUT | `/:id` | oui | JSON : `title`, `description`, `category`, `listed`, `downloadable` |
| PUT | `/:id/thumbnail` | oui | Remplace la vignette (multipart `thumbnail`) et, s'il est fourni, le nombre de pages `pages` |
| PUT | `/:id/file` | oui | Remplace le PDF, sa vignette et son nombre de pages |
| DELETE | `/:id` | oui | Supprime le PDF et la vignette, et délie les livres (§2.3) |

Contrôles :
- `fileFilter` : `application/pdf` et extension `.pdf`, plus vérification des premiers octets `%PDF-`. Images limitées à `image/webp|jpeg|png`.
- `limits.fileSize` : fixer une limite. Proposition : 100 Mo, sachant que le plus gros PDF de l'ancien site fait 24,5 Mo (§9.2, §12).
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
  - `app.use('/fichiers/documents', ...)` et `app.use('/fichiers/livres', ...)`, à côté de `/songs`. Seuls les fichiers envoyés depuis l'admin sont servis : `index.json` nomme aussi les documents non listés ;
  - `app.use('/api/documents', ...)` et `app.use('/api/books', ...)`, à côté de `/api/songs`.
- **[routes/index.js](routes/index.js)** :
  - `GET /documents/` : passe les documents dont `listed` est vrai, ainsi que `categories` et `metas`, puis compte la visite (`stats.add('documents')`) ;
  - `GET /documents/:id/` : renvoie la page visionneuse, que le document soit listé ou non, ou une 404 si l'id est inconnu. Compte la consultation (`<id>-doc`) ;
  - `GET /documents/:id/telecharger` : `res.download(fichier, '<id>.pdf')` avec stats (`<id>-dl`). Renvoie une 404 si `downloadable` est faux. Le chemin est construit à partir du nom stocké, jamais d'une saisie de l'utilisateur ;
  - `GET /livres/` : passe en plus `books`, joints à leur document (§2.3) ;
  - `sitemap.xml` : ajouter `/documents/` et chaque `/documents/<id>/` dont `listed` est vrai. Au passage, `/chansons/` y manque aussi.

---

## 5. Pages publiques

### 5.1 `/documents/` : liste (`views/documents.ejs`)

- Navigation avec `activePage: 'documents'`.
- Texte d'introduction : `metas.documents` (HTML modifiable dans l'admin).
- **Recherche** (titre et description), sur le modèle de `chansons-search`, et **filtre par catégorie** sous forme de puces (Tous, Présentations, Livres archivés, Vulgarisation).
- Grille de cartes, en reprenant le style de `.chansons-cards`. On peut factoriser une classe commune `.cards-grid`.
- Une **carte** contient : la vignette (ou l'icône de document), le titre, un badge de catégorie, la description, la mention « PDF · N pages · X Mo » et deux boutons :
  - **« Consulter en ligne »** : action **principale et par défaut** (toute la carte est cliquable), vers `/documents/<id>/` ;
  - « Télécharger » : action secondaire, vers `/documents/<id>/telecharger`, affichée seulement si `downloadable` est vrai.
- **Compatibilité avec les anciens liens** : si l'URL contient `#livre=<id>` ou `#doc=<id>` (les deux formats de l'ancien site, §9.4), le script de la page redirige vers `/documents/<id>/`.
- JS : `public/javascripts/documents/index.js`, compilé par esbuild comme les autres scripts classiques du site (§7.2).

### 5.2 `/documents/:id/` : visionneuse pdf.js (`views/document.ejs`)

- En-tête : bouton « ← Tous les documents », boutons « Voir la fiche du livre » et « Télécharger » (si `downloadable`), titre, catégorie et description.
- **Visionneuse : celle de Mozilla, complète** (la même que dans Firefox), dans une `<iframe>` qui prend toute la largeur de la fenêtre (décision du 2026-12-22, à la place d'une barre d'outils maison). Elle est en français et suit le thème clair ou sombre du navigateur. La recherche ne trouve rien dans un PDF scanné sans texte, comme « Balades dans l'histoire de Dabo ».
- **Réglages**, dans `document-viewer/index.mjs`, sans modifier les fichiers de Mozilla : la page reçoit l'événement `webviewerloaded`, puis remplit `PDFViewerApplicationOptions`. « Ouvrir » est masqué. Si `downloadable` est faux, « Enregistrer » et « Imprimer » le sont aussi.
- **Un seul défilement** : la page fait exactement la hauteur de la fenêtre et seul le document défile. Elle n'a donc pas le grand pied de page, seulement le bandeau des mentions légales. Sur un petit écran, le bandeau rouge « Découverto » est masqué, pour laisser la place au document.
- Échelle par défaut : « Zoom automatique », comme dans Firefox.
- Options de `getDocument` : `disableStream` et `disableAutoFetch`, pour ne télécharger que les pages lues (environ 0,5 Mo sur 13,7 à l'ouverture), plus `cMapUrl`, `standardFontDataUrl`, `wasmUrl` et `iccUrl`, qui pointent vers `/vendor/pdfjs/<version>/...` (§7.5).
- **Repli** : si le navigateur ne gère pas les modules ES (`<script nomodule>`), si pdf.js échoue, ou en `<noscript>`, afficher le message « Votre navigateur ne permet pas la lecture en ligne », avec le bouton de téléchargement si le document est téléchargeable.
- Balises meta propres au document : `og:title`, `og:description`, et `og:image` = vignette.
- JS : `public/javascripts/document-viewer/index.mjs`. C'est un **module ES** qui ouvre et règle la visionneuse. esbuild le compile au format ESM en `build.js` (§7.5), et la page le charge avec `<script type="module">`.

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
| `/list-documents/` | `ListDocumentsCtrl` | `list-documents.html` | Tableau : id, titre, catégorie, listé / téléchargeable, livres liés, actions (supprimer, modifier, voir, télécharger). Bouton « Générer les vignettes manquantes » (§8) |
| `/publish-document/` | `PublishDocumentCtrl` | `publish-document.html` | Fichier PDF (`ngf-pattern="'application/pdf'"`), titre (rempli depuis le nom du fichier), id (slug modifiable), catégorie, description, cases « Visible dans la liste » et « Téléchargement autorisé », **vignette générée automatiquement avec aperçu**, nombre de pages, barre de progression |
| `/edit-document/:id` | `EditDocumentCtrl` | `edit-document.html` | Titre, description, catégorie, les deux cases, régénérer la vignette, lien « Voir » (utile pour partager un document non listé), *(phase 2)* remplacement du PDF |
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
| `decompress-zip` 0.3 | Moyen | Publication et remplacement du ZIP d'une randonnée |
| `multer` 1.x, `nodemailer` 4, `node-schedule` 1, `helmet` 3, `passport` 0.4 | Faible (avertissements de dépréciation possibles) | Envois de fichiers ; mail de statistiques (`/api/force-tasks`) ; tâche hebdomadaire |

L'accès à MongoDB n'apparaît pas dans ce tableau : il est remplacé (voir ci-dessous).

#### Accès à MongoDB : remplacement de waterline (décision du 2026-12-22)

Garder `waterline` 0.10, `sails-mongo` 0.12 et `connect-mongodb-session` 1.4, qui reposent sur le pilote `mongodb` 2.2 (2017), **n'est pas un objectif**. Ce qui compte, c'est que la base garde les mêmes fonctionnalités. On remplace donc ces bibliothèques directement pendant la phase 0a, sans tester d'abord l'ancienne pile.

**Version du serveur MongoDB : ne pas la changer.** Le serveur reste en `mongo:4.4` dans [docker-compose.yml](docker-compose.yml) et [docker-compose-dev.yml](docker-compose-dev.yml). Seules les bibliothèques Node changent, et elles doivent être compatibles avec ce serveur.

**Contrat fonctionnel** (critères d'acceptation) :
1. **Premier démarrage, base vide** : le serveur crée la base `decouverto`, la collection `users` et un index unique sur `email`. La collection `sessions` est créée par le gestionnaire de sessions.
2. **Base existante** (démarrages suivants, ou base restaurée depuis le dump) : rien n'est créé, modifié ni supprimé. La structure existante est utilisée telle quelle.
3. **Données existantes** : les comptes du dump fonctionnent sans migration. Les documents gardent la même forme, et les mots de passe actuels restent valides.
4. **Mêmes fonctionnalités** :
   - création du premier compte quand il n'en existe aucun (`/admin/users/new`) ;
   - connexion et déconnexion ;
   - liste, création, modification et suppression des comptes (on ne peut pas supprimer son propre compte) ;
   - envoi du mail de statistiques à tous les comptes.

**Structure observée dans le dump** (serveur MongoDB 4.4.4) :

| Collection | Documents | Forme | Index |
|---|---|---|---|
| `users` | 3 | `{ _id: ObjectId, email: string, password: string }` | `_id_` seulement |

- **Il n'y a aucun index unique sur `email`**, car waterline, en mode `migrate: 'safe'`, n'a jamais créé d'index. L'unicité de l'e-mail est donc vérifiée **dans le code**, par une recherche avant chaque création ou modification. Le comportement est ainsi le même, que l'index existe (base créée par le nouveau code) ou non (base du dump).
- Il n'y a pas de collection `sessions` dans le dump : elle se crée à la première connexion.
- Les mots de passe sont au format de `password-hash-and-salt`. On **garde cette bibliothèque** pour vérifier les hachages existants.

**Remplacement**

| Avant | Après |
|---|---|
| `waterline` 0.10 + `sails-mongo` 0.12 + dossier [models/](models/) | pilote officiel `mongodb` 7.x (7.10.1 au 2026-12-22, Node ≥ 20.19) et un module `libs/db.js` |
| `connect-mongodb-session` 1.4 | `connect-mongo` 6.x, branché sur le même client MongoDB : un seul pilote, une seule connexion |

- On écarte `connect-mongodb-session` 5 parce qu'il dépend de `mongodb` 5.x ou 6.x : deux pilotes cohabiteraient.
- **Compatibilité serveur** : vérifier dans la matrice de compatibilité du pilote que la version 7.x gère MongoDB 4.4. Sinon, épingler la dernière 6.x (on adapte le pilote, jamais le serveur). Faire la même vérification pour `connect-mongo`.

**Le module `libs/db.js`**
- **Connexion** : il se connecte à `mongodb://<hôte>:27017/decouverto`, avec l'hôte `mongo` sous Docker et `localhost` sinon (`libs/is-docker.js`, comme aujourd'hui).
- **Au démarrage** : si la collection `users` n'existe pas, il la crée avec l'index unique sur `email`. Sinon, il ne touche à rien.
- **Opérations exposées** (celles qu'utilise le code actuel) :
  - `list()`, `count()` et `findByEmail(email)` ;
  - `create({ email, password })` : hache le mot de passe, et refuse un e-mail déjà pris ;
  - `update(email, { email, password })` : hache le mot de passe s'il est fourni, et refuse un nouvel e-mail déjà pris ;
  - `remove(email)`.
- **Forme des documents** : elle reste `{ _id, email, password }`.

**Appels à adapter** (tous les usages actuels de `app.models.users`) :
- [bin/decouverto-website](bin/decouverto-website) : `models.waterline.initialize(...)` devient `db.connect()`, puis le serveur démarre. La tâche hebdomadaire récupère la liste des comptes pour le mail.
- [app.js](app.js) : le gestionnaire de sessions, ainsi que `deserializeUser` et la stratégie locale de passport (recherche par e-mail).
- [policies/auth.js](policies/auth.js) : nombre de comptes (détection du premier démarrage).
- [routes/admin.js](routes/admin.js) : liste, lecture, création, modification et suppression.
- [routes/users-api.js](routes/users-api.js) : liste, lecture, création et suppression.
- [routes/force-tasks-api.js](routes/force-tasks-api.js) : liste des comptes pour le mail.
- Supprimer [models/](models/), ainsi que les dépendances `waterline`, `sails-mongo` et `connect-mongodb-session`.

**Bascule** : les sessions ouvertes au moment du changement sont perdues. Il suffit de se reconnecter.

**Hors périmètre** (à traiter plus tard, dans une mise à jour de sécurité) : `ejs` 2, `multer` 1, `helmet` 3 et `passport` 0.4. La version du serveur MongoDB ne change pas (voir ci-dessus), même si la 4.4 n'est plus maintenue.

**À noter** : si Gulp 4.0.1 ne fonctionne plus sous Node 26, enchaîner directement avec la phase 0b, qui le supprime.

#### Base MongoDB de test : `tmp/decouverto-mongo.gz`

- **Contenu** : un dump de la base MongoDB `decouverto`, au format archive de `mongodump` compressé en gzip (`--archive --gzip`). Il est petit (environ 1 Ko) : une seule collection, `users`, avec 3 comptes, et aucune session (structure détaillée ci-dessus). Les randonnées, chansons, documents et livres sont stockés dans des fichiers JSON, pas dans MongoDB.
- **Usage** : base de test pour toutes les phases, en particulier pour vérifier le contrat fonctionnel de l'accès à MongoDB (ci-dessus). Les 3 comptes doivent pouvoir se connecter avec leur mot de passe actuel.
- **Restauration en dev**, sur la base de dev uniquement (`--drop` remplace les collections existantes). Ces commandes fonctionnent aussi bien sous PowerShell que sous bash :
  ```sh
  docker compose -f docker-compose-dev.yml cp tmp/decouverto-mongo.gz mongo:/tmp/decouverto-mongo.gz
  docker compose -f docker-compose-dev.yml exec mongo mongorestore --gzip --archive=/tmp/decouverto-mongo.gz --drop
  ```
  Sans Docker, avec les MongoDB Database Tools installés : `mongorestore --gzip --archive=tmp/decouverto-mongo.gz --drop`.
- **Données sensibles** : le dump contient les e-mails et les mots de passe hachés des administrateurs.
  - Il est bien ignoré par git (ligne `tmp/decouverto-mongo.gz` du [.gitignore](.gitignore)). Il faut remplacer cette ligne par `tmp/`, qui couvrira aussi la copie de l'ancien dépôt (§9.3).
  - En revanche, **[.dockerignore](.dockerignore) n'exclut pas `tmp/`** : le `COPY . .` du Dockerfile copierait le dump dans l'image `cedced19/decouverto-website`. Il faut ajouter `tmp` à `.dockerignore`, ainsi que `.env`, qui n'y figure pas non plus.
  - Ne jamais le restaurer sur la base de production.

### 7.2 Build avec esbuild + Lightning CSS (phase 0b)

[gulpfile.js](gulpfile.js) est remplacé par **un seul script Node, `scripts/build.mjs`**. Il fonctionne aussi bien sous Windows que sous Linux, contrairement aux scripts npm qui utilisent `&`.

| Aujourd'hui (Gulp) | Demain | Sortie (inchangée) |
|---|---|---|
| `js-index`, `js-admin`, `js-preview`, `js-gpx-download`, `js-walks`, `js-chansons`, `js-nav` (browserify + uglify) | esbuild, bundles au format `iife` | `public/javascripts/<nom>/build.js` |
| `css-index`, `css-admin` (csso + autoprefixer) | Lightning CSS (minification et préfixes navigateur) | `public/stylesheets/*-styles.min.css` |
| `license` (gulp-htmlmin) | html-minifier-terser (mêmes options) | `public/mentions-legales.html` |
| `serve` (browser-sync + `gulp.watch`) | mode `--watch` : esbuild en veille + browser-sync (proxy vers le port 8000) | — |
| *(nouveau)* | copie versionnée de pdf.js (§7.4) | `public/vendor/pdfjs/<version>/` |
| *(nouveau)* | entrées ESM (§7.5) | `public/javascripts/<nom>/build.js` |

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
  - `legacy/` contient une version pour navigateurs plus anciens, toujours en modules ES. **C'est elle qui est utilisée** : la version standard emploie des fonctions JavaScript trop récentes.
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
| `legacy/build/pdf.min.mjs` | Bibliothèque principale |
| `legacy/build/pdf.worker.min.mjs` | Worker (`GlobalWorkerOptions.workerSrc`) |
| `vendor/pdfjs-viewer/` (dans git, hors du paquet npm) | Visionneuse complète de Mozilla, copiée dans `viewer/` avec sa propre bibliothèque `pdf.mjs`. Le build s'arrête si sa version n'est pas celle de `pdfjs-dist` |
| `cmaps/**` | Polices CJK et encodages (`cMapUrl`) |
| `standard_fonts/**` | Polices standard non embarquées (`standardFontDataUrl`) |
| `wasm/**` | Décodeurs d'images (JBIG2, OpenJPEG…) (`wasmUrl`) |
| `iccs/**` | Profils couleur (`iccUrl`) |
| `LICENSE` | Licence Apache-2.0 à redistribuer |

Deux fichiers ne sont pas copiés par défaut :
- `build/pdf.sandbox.min.mjs` sert aux scripts intégrés dans les PDF, que l'on n'active pas ;
- `build/pdf.renderer.min.mjs` est un worker de rendu optionnel, utilisé seulement si `GlobalWorkerOptions.rendererSrc` est défini.

Dans [.gitignore](.gitignore), ignorer `public/vendor/` ainsi que tous les `build.js`.

### 7.5 Entrées ESM : visionneuse et page de garde

| Source | Sortie | Chargée par |
|---|---|---|
| `public/javascripts/document-viewer/index.mjs` | `public/javascripts/document-viewer/build.js` | `views/document.ejs` |
| `public/javascripts/pdf-cover/index.mjs` | `public/javascripts/pdf-cover/build.js` | `views/admin.ejs` |

**Compilation** : esbuild avec `format: 'esm'` et `bundle: true`, plus un petit plugin `pdfjs-vendor`.
- **Le plugin réécrit les imports de pdf.js.** Tout import `pdfjs-dist/...` devient un import **externe** vers `/vendor/pdfjs/<version>/...`. Le code source importe donc le paquet par son nom, ce qui donne les types dans l'éditeur. Le navigateur, lui, charge la copie versionnée, que son cache garde indépendamment de notre code.
- **Un `define` fournit la base des URL** : `__PDFJS_BASE__` vaut `"/vendor/pdfjs/<version>"`. Il sert pour les adresses utilisées à l'exécution : `workerSrc`, `cMapUrl`, `standardFontDataUrl`, `wasmUrl` et `iccUrl`.

**Contenu d'un module**
- `import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.min.mjs'`, puis `pdfjsLib.GlobalWorkerOptions.workerSrc`. Les adresses communes aux deux modules sont dans `public/javascripts/shared/pdfjs.mjs`.
- `pdf-cover` utilise directement la bibliothèque. `document-viewer` ne fait qu'ouvrir et régler la visionneuse de Mozilla dans l'`<iframe>`. Il ne faut **pas** charger `pdf_viewer.css` dans une page du site : elle contient `:root { color-scheme: light dark }`, qui rend toute la page noire dans un navigateur au thème sombre.
- Un traitement d'erreur : tout échec (chargement ou `getDocument`) affiche le repli de téléchargement (§5.2).

L'admin n'accède à pdf.js que par la fonction `window.decouvertoPdf.firstPage` (§6).

### 7.6 Points à vérifier pour le déploiement

- **Type MIME des `.mjs`** : Express (selon la version de `send` / `mime`) et Caddy doivent servir `.mjs` en `text/javascript`, sinon le navigateur refuse le module. Vérifié : Express le fait, mais **Caddy 1 (1.0.3) envoie les `.mjs` en `text/plain`**, or il sert lui-même `/javascripts`. Nos deux modules sont donc compilés en `build.js`, et le Caddyfile n'a pas besoin de changer.
- **[Caddyfile](Caddyfile)** (si toujours utilisé) : `/vendor` est actuellement proxifié vers Express, ce qui fonctionne. Pour l'aligner sur `/javascripts`, ajouter `/vendor` à `except` avec un `Cache-Control` long, **et** `mime .mjs text/javascript`, sans quoi pdf.js ne se charge plus.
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
5. **Rattrapage** : le bouton « Générer les vignettes manquantes » de la liste des documents traite un par un les documents sans vignette, par exemple ceux importés de l'ancien site (§9.3). Pour chacun, il génère la vignette et le nombre de pages, puis les envoie avec `PUT /api/documents/:id/thumbnail`.

---

## 9. Reprise de l'ancien site `decouverto-reader` (documents.decouverto.fr)

### 9.1 L'existant

- **Dépôt** : [decouverto/decouverto-reader](https://github.com/decouverto/decouverto-reader), branche `main`, dernier push en février 2024.
- **Hébergement** : **GitHub Pages**, sous `documents.decouverto.fr` (fichier `CNAME`). Il ne passe donc pas par le Caddyfile de ce dépôt.
- **Objectif** affiché dans son README : un lecteur **sans droit de téléchargement**, avec des liens à transmettre aux personnes à qui l'on veut montrer un document.
- **Fonctionnement** :
  - `documents.json` décrit chaque document sous la forme `"<clé>": { "public": true, "url": "/documents/<fichier>.pdf", "name": "<Type>: <Titre>" }` ;
  - `index.html` affiche la liste des documents dont `public` vaut `true`, et un lecteur sur `<canvas>` avec pdf.js **3.6.19**, une version touchée par la CVE-2024-4367 ;
  - les liens ont la forme `#livre=<clé>` ou `#doc=<clé>`.
- **Données** : 10 PDF, environ 125 Mo au total, le plus gros faisant 24,5 Mo. Il n'y a ni description, ni vignette, ni date.

### 9.2 Inventaire et correspondance

| Clé (= `id` conservé) | Titre (sans préfixe) | Catégorie proposée | Fichier d'origine | Taille |
|---|---|---|---|---|
| `balade-histoire-dabo` | Balades dans l'histoire de Dabo | `livre-archive` | `balades_histoire_dabo.pdf` | 13,7 Mo |
| `conference-culture-alamane` | Culture Alamane | `presentation` | `conference_culture_alamane.pdf` | 16,1 Mo |
| `conference-la-foret` | La Forêt | `presentation` | `conference_la_foret.pdf` | 17,0 Mo |
| `conference-noel-2023` | Noël (2023) | `presentation` | `conference_noel_2023.pdf` | 24,5 Mo |
| `conference-eau` | L'Eau | `presentation` | `conference_eau.pdf` | 8,2 Mo |
| `conference-transport-et-energies` | Transport et Energies | `presentation` | `conference_transport_et_energies.pdf` | 11,3 Mo |
| `conference-le-loup` | Le Loup | `presentation` | `conference_le_loup.pdf` | 11,3 Mo |
| `conference-le-corbeau` | Le Corbeau | `presentation` | `conference_le_corbeau.pdf` | 10,2 Mo |
| `conference-livre-lieux-religieux` | Livre Lieux Religieux | `presentation` | `conference_livre_lieux_religieux.pdf` | 8,8 Mo |
| `conference-les-oiseaux` | Les Oiseaux | `presentation` | `conference_oiseaux.pdf` | 3,4 Mo |

Règles de conversion :
- `id` = la clé d'origine, pour que les anciens liens restent valides.
- `title` = `name` sans son préfixe (`Livre:`, `Conférence:`). Les titres pourront être retouchés dans l'admin (accents, majuscules : « Transport et énergies »…).
- `category` dépend du préfixe : `Livre` donne `livre-archive`, `Conférence` donne `presentation` (à confirmer, §12).
- `listed` = la valeur `public` d'origine (toutes valent `true` aujourd'hui).
- `downloadable` = `true` : le téléchargement est autorisé pour les 10 documents repris, contrairement à l'ancien site (décision du 2026-12-22, §12).
- `description` est vide ; `pages` et `thumbnail` valent `null`. Ils sont complétés ensuite dans l'admin (§8, point 5).
- `created_at` = date de l'import.

### 9.3 Import : `scripts/import-reader.mjs`

Le script est ponctuel mais rejouable. Il se lance **serveur arrêté** : `json-store-list` garde la liste en mémoire, donc un serveur en marche écraserait les ajouts à sa prochaine écriture.

1. **Téléchargement** : `git clone --depth 1 https://github.com/decouverto/decouverto-reader.git tmp/decouverto-reader`. Le dépôt pèse environ 130 Mo, ancien pdf.js compris, mais seuls `documents.json` et `documents/*.pdf` servent.
2. **Pour chaque entrée** de `documents.json` :
   - ignorer l'entrée si un document avec cet `id` existe déjà, ce qui rend le script rejouable ;
   - vérifier que le PDF existe et commence par `%PDF-` ;
   - le copier sous un nom aléatoire dans `documents/`, comme le fait l'API (§4.1) ;
   - créer l'entrée dans `documents/index.json` selon les règles du §9.2, avec `size` lue sur le disque.
3. **Option `--dry-run`** : affiche ce qui serait fait, sans rien écrire.
4. **Vignettes et nombre de pages** : dans l'admin, avec le bouton « Générer les vignettes manquantes » (§8, point 5).
5. **Livres** : créer dans l'admin le livre « Balades dans l'histoire de Dabo », lié au document `balade-histoire-dabo`, puis les autres livres décrits dans `metas.books` (Saverne, vallée des éclusiers…), sans document. Le document `conference-livre-lieux-religieux` pourra être lié à un livre s'il en existe un sur ce sujet.

En production, deux possibilités :
- lancer le script sur le serveur après le déploiement, d'abord avec `--dry-run`. Le clone depuis GitHub y est rapide ;
- ou bien l'exécuter en local, puis copier `documents/` sur le serveur avec scp, dans le sens inverse de [save-windows.ps1](save-windows.ps1).

### 9.4 Redirection et fermeture de l'ancien site

GitHub Pages ne permet pas de redirection 301 côté serveur. La redirection se fait donc **dans le dépôt `decouverto-reader`** :
1. **`index.html` devient une page de redirection** :
   - avec `#livre=<id>` ou `#doc=<id>`, elle envoie vers `https://decouverto.fr/documents/<id>/` ;
   - sinon, elle envoie vers `https://decouverto.fr/documents/` ;
   - elle utilise `location.replace` en JS, avec une balise `<meta http-equiv="refresh">` et un lien visible en secours.
2. **Une page `404.html`**, que GitHub Pages sert pour toute adresse inconnue, renvoie les anciens liens directs vers un PDF (`/documents/<fichier>.pdf`) vers la page du document correspondant, grâce à une petite table fichier → `id`.
3. **Suppression des PDF et de l'ancien pdf.js** (3.6.19, vulnérable) du dépôt.
4. **Archivage du dépôt** sur GitHub, en lecture seule. Vérifier que GitHub Pages sert toujours la redirection une fois le dépôt archivé.
5. *(Plus tard, optionnel)* Faire pointer le DNS de `documents.decouverto.fr` vers le serveur principal, ajouter un bloc `redir` dans le Caddyfile, puis désactiver GitHub Pages.

Dans ce dépôt-ci, il faut aussi remplacer les liens vers l'ancien site (§5.4) : la navigation, `index.ejs`, `header_second_line_btn_link` et le lien `#livre=balade-histoire-dabo` de `metas.books`.

---

## 10. Sécurité et qualité

- Les envois sont réservés aux administrateurs authentifiés (`policies/auth.js`), avec contrôle du type et de la taille des fichiers (§4.1).
- Les champs texte sont affichés avec `<%= %>` (échappés), jamais `<%- %>`. Seules les `metas` HTML restent rendues brutes, comme aujourd'hui.
- pdf.js est maintenu à jour (version exacte, mise à jour volontaire). L'option `isEvalSupported` n'existe plus en version 6, qui n'évalue plus de code.
- Les chemins de fichiers sont toujours dérivés des noms stockés (`path.basename`), jamais des paramètres d'URL.
- Accessibilité : `aria-label` sur les boutons de la visionneuse, `alt` sur les visuels (titre du livre ou du document), et navigation au clavier dans la barre d'outils.
- Le passage à Node 26 LTS (phase 0a) remet le serveur sur une version qui reçoit des correctifs de sécurité.
- La base de test (`tmp/decouverto-mongo.gz`) contient des données personnelles. Elle reste hors de git et hors de l'image Docker (§7.1).
- L'ancien site embarque pdf.js 3.6.19, qui est vulnérable : il faut le retirer lors de sa fermeture (§9.4).

---

## 11. Plan de livraison par phases

### Phase 0a : mise à jour de Node.js et de l'accès à MongoDB (§7.1)
- [x] Protéger le dump : ajouter `tmp` et `.env` à `.dockerignore`, et remplacer la ligne `tmp/decouverto-mongo.gz` du `.gitignore` par `tmp/`.
- [x] Restaurer la base de test `tmp/decouverto-mongo.gz` dans le MongoDB de dev, **avant** la montée de version, pour disposer d'un point de comparaison.
- [x] Ajouter `.nvmrc` (`26`) et le champ `engines`.
- [ ] Installer Node 26 en local.
- [x] Passer le Dockerfile en `node:26` et reconstruire l'image ; ajouter le volume anonyme `node_modules` dans `docker-compose-dev.yml`.
- [x] Ne garder qu'un fichier de verrouillage, `package-lock.json`, régénéré ; supprimer `npm-shrinkwrap.json`.
- [x] Remplacer `waterline`, `sails-mongo` et `connect-mongodb-session` par le pilote `mongodb` et `connect-mongo`, via `libs/db.js` ; adapter les 6 fichiers appelants et supprimer `models/`.
- [ ] Recette de l'accès à MongoDB (contrat fonctionnel, §7.1) :
  - [x] **base vide** : la structure est créée (collection `users`, index unique sur `email`) et `/admin` propose de créer le premier compte ;
  - [x] **base du dump** : un second démarrage ne modifie rien, `users` n'a toujours que l'index `_id_`. Un mot de passe haché par l'ancienne version (Node 12) est accepté ;
  - [ ] **base du dump** : les 3 comptes se connectent avec leur mot de passe actuel (à faire par leurs propriétaires) ;
  - [x] liste, création, modification et suppression des comptes ; un e-mail déjà pris est refusé ; impossible de supprimer son propre compte ;
  - [x] session conservée après un redémarrage du serveur.
- [x] Recette du reste du serveur :
  - [x] publication du ZIP d'une randonnée et envoi d'une chanson ;
  - [x] mail de statistiques (vers un faux serveur SMTP) ;
  - [x] mise à jour de la carte (`/api/force-tasks/update-map`) : les 1 482 requêtes simultanées échouaient sous Node 26, elles sont maintenant limitées à 20 à la fois ;
  - [x] build Gulp : il fonctionne encore sous Node 26, la phase 0b peut donc attendre.
- [ ] Mettre Node à jour sur l'hôte systemd, si ce mode de déploiement est encore utilisé.
- **Critère de fin** : le site et l'admin fonctionnent sous Node 26, en dev (Docker) comme en production, sans erreur au démarrage. Le contrat fonctionnel de la base est respecté.

### Phase 0b : passage de Gulp à esbuild + Lightning CSS (§7.2)
- [x] Écrire `scripts/build.mjs` : bundles classiques, CSS, HTML, et modes `build` / `--watch` / `--only`.
- [x] Mettre à jour les scripts npm et les dépendances ; supprimer `gulpfile.js`.
- [x] Retirer de git les `build.js` générés et les ignorer. **Au déploiement**, `git pull` supprime donc `public/javascripts/chansons/build.js` : lancer `npm install` puis `npm run build` juste après.
- [x] Recette, page par page (sous Edge, comparée à la version Gulp) :
  - [x] accueil (carte), liste des randonnées, aperçu d'une randonnée (graphique de dénivelé), téléchargement GPX ;
  - [x] chansons (lecteur, recherche, mode aléatoire) et menu mobile ;
  - [x] admin : connexion, éditeur TinyMCE, envoi de fichiers, QR code.
- **Critère de fin** : toutes les pages fonctionnent sans erreur dans la console, le rendu CSS est identique, et le rechargement automatique marche en dev.

### Phase 1 : socle pdf.js
- [x] Ajouter `pdfjs-dist` (version exacte) et l'étape de copie versionnée (§7.4).
- [x] Ajouter les entrées ESM, le plugin `pdfjs-vendor` et un module de test (§7.5).
- [x] Vérifier le type MIME `.mjs` en local et derrière Caddy.
- **Critère de fin** : une page de test rend un PDF local sans aucune requête vers un CDN (à contrôler dans l'onglet réseau).

### Phase 2 : back-end Documents
- [x] Créer les dossiers `documents/` (et les ignorer dans git), le store `app.documents` et le montage statique `/fichiers/documents`.
- [x] Écrire `routes/documents-api.js` (CRUD, filtres, limite de taille, unicité de l'id, champs `listed` et `downloadable`).
- [x] Ajouter les routes `/documents/`, `/documents/:id/` et `/documents/:id/telecharger`.

### Phase 3 : admin Documents
- [x] Créer les écrans liste, publication et modification, le module `pdf-cover` et le service `pdfFirstPage` (vignette et nombre de pages).
- [x] Ajouter les boutons sur l'accueil de l'admin et la meta `documents`.

### Phase 4 : pages publiques Documents
- [x] Liste avec recherche et filtre par catégorie, et redirection `#livre=`.
- [x] Visionneuse : barre d'outils, repli de téléchargement, meta OG.
- [x] Entrée esbuild `documents`, module `document-viewer/index.mjs` et styles dans `index-styles.css`.
- **Critère de fin** : consultation et téléchargement OK sur ordinateur et mobile ; un gros livre s'affiche progressivement (requêtes Range).

### Phase 5 : back-end et admin Livres
- [x] Créer les dossiers `books/`, le store `app.books`, le montage `/fichiers/livres` et `routes/books-api.js`.
- [x] Créer les écrans admin des livres, avec les quatre sources de page de garde (§8).
- [x] Délier les livres à la suppression d'un document.

### Phase 6 : refonte de `/livres/`
- [x] Grille de livres (visuel par priorité, titre en dessous, description, bouton « Lire en ligne »).
- [x] Points de vente conservés, `livres.png` retirée (repli si aucun livre).

### Phase 7 : intégration au site
- [x] Navigation, liens de `index.ejs`, pied de page, sitemap, statistiques.

### Phase 8 : reprise de l'ancien site et mise en production (§9)
- [x] Écrire `scripts/import-reader.mjs` et le tester en local sur un clone de `decouverto-reader` : d'abord `--dry-run`, puis l'import réel, puis une relance qui ne doit rien changer.
- [x] Générer les vignettes manquantes dans l'admin.
- [ ] Compléter les descriptions des documents, et retoucher les titres si besoin.
- [x] Créer les livres et les lier (Dabo → `balade-histoire-dabo`). La conférence `conference-livre-lieux-religieux` n'est pas liée au livre sur les lieux religieux : « Lire en ligne » ouvrirait la présentation, pas le livre.
- [x] Réécrire `metas.books` et mettre à jour `header_second_line_btn_link`.
- [x] Persistance de `documents/` et `books/` (`docker-compose.yml`), ajout de ces dossiers à `save-windows.ps1`.
- [ ] En production : déployer, puis copier `documents/` et `books/` depuis le poste local, serveur arrêté. Ils contiennent déjà l'import, les vignettes et les livres.
- [x] Préparer et tester les fichiers de redirection de `decouverto-reader` (dans `tmp/decouverto-reader-redirection/`).
- [ ] **Une fois le nouveau site en ligne** : remplacer tout le contenu de `decouverto-reader` par ces fichiers, ce qui supprime les PDF et l'ancien pdf.js, puis archiver le dépôt (§9.4).
- **Critère de fin** : chaque ancien lien (`#livre=`, `#doc=`, lien direct vers un PDF) mène à la bonne page du nouveau site.

---

## 12. Décisions et questions ouvertes

### Décisions prises

- **2026-12-22 — Version de MongoDB : inchangée.** Le serveur reste en `mongo:4.4`. Le pilote et `connect-mongo` sont choisis pour être compatibles avec cette version (§7.1).

- **2026-12-22 — Téléchargement des documents repris : autorisé.** Les 10 documents de l'ancien site sont importés avec `downloadable: true`, alors que l'ancien site était conçu pour empêcher le téléchargement (§9.1). Les nouveaux documents ont aussi `true` par défaut, comme le prévoit la demande initiale. L'admin peut désactiver le téléchargement document par document.
- **2026-12-22 — Accès à MongoDB : pas d'obligation de garder waterline.** On peut remplacer `waterline`, `sails-mongo` et `connect-mongodb-session` (pilote `mongodb` 2.2) à deux conditions. D'abord, la base et sa structure sont créées au premier démarrage seulement. Ensuite, tout fonctionne avec les données du dump. Le plan les remplace directement par le pilote `mongodb` et `connect-mongo` (§7.1).

- **2026-12-22 — Recommandations appliquées, à corriger si besoin** : bundles en ES2017, PDF limités à 100 Mo, livres dans l'ordre d'ajout, pas de badge de statut, descriptions en texte brut, trois catégories. Le `timeouts 2m` de Caddy peut couper l'envoi d'un gros PDF sur une connexion lente.

### Questions ouvertes

1. **Navigateurs anciens.** pdf.js 6 n'existe qu'en modules ES, et les bundles esbuild ciblent ES2017. Le repli « téléchargement » suffit-il ? Le commit « Go back to ES5 » visait-il des navigateurs anciens, ou seulement la compatibilité avec uglify ? (Recommandation : ES2017 suffit.)
2. **Déploiement en production** : Docker ([docker-compose.yml](docker-compose.yml)) ou service systemd ([decouverto-website.service](decouverto-website.service)) ? La réponse indique où mettre Node à jour.
3. **Taille maximale des PDF** : le plus gros PDF actuel fait 24,5 Mo. Une limite de 100 Mo pour multer convient-elle ? Faut-il revoir le délai d'expiration (`timeouts 2m`) de Caddy pour l'envoi ?
4. **Ordre des livres** : l'ordre d'insertion suffit-il, ou faut-il un champ `order` modifiable dans l'admin ?
5. **Statut des livres** : faut-il afficher un badge « Épuisé / archivé » ou « En vente », et un lien vers `boutique.decouverto.fr` pour les livres encore vendus ?
6. **Format des descriptions** : texte brut comme les chansons (recommandé), ou HTML via TinyMCE comme les `metas` ?
7. **Catégories de documents** : la liste `presentation` / `livre-archive` / `vulgarisation` est-elle complète ? Les 9 conférences de l'ancien site sont classées en `presentation` : faut-il plutôt une catégorie `conference` dédiée ?

---

## 13. Récapitulatif des fichiers concernés

| Fichier | Action |
|---|---|
| `PLAN-DOCUMENTS-LIVRES.md` | ce document |
| `.nvmrc` | nouveau (`26`) |
| [dockerfile](dockerfile) | `FROM node:26` |
| [docker-compose-dev.yml](docker-compose-dev.yml) | + volume anonyme `/usr/src/app/node_modules` |
| [decouverto-website.service](decouverto-website.service) | Node de l'hôte à mettre à jour (si ce mode est utilisé) |
| [package.json](package.json) | + `engines`, `browserslist` ; scripts `build` / `serve` / `--only` ; − Gulp et browserify ; − `waterline`, `sails-mongo`, `connect-mongodb-session` ; + `mongodb`, `connect-mongo`, `esbuild`, `lightningcss`, `browserslist`, `html-minifier-terser`, `pdfjs-dist` |
| [npm-shrinkwrap.json](npm-shrinkwrap.json) | supprimé |
| [package-lock.json](package-lock.json) | régénéré (npm de Node 26) |
| [gulpfile.js](gulpfile.js) | supprimé |
| `scripts/build.mjs` | nouveau (esbuild, Lightning CSS, HTML, copie de pdf.js, entrées ESM, mode watch) |
| [.gitignore](.gitignore) | + `documents/*`, `books/*`, `public/vendor/`, tous les `build.js` (retirer `chansons/build.js` de git) ; `tmp/` à la place de `tmp/decouverto-mongo.gz` |
| [.dockerignore](.dockerignore) | + `tmp`, `.env`, `documents`, `books` |
| [docker-compose.yml](docker-compose.yml) | + montage de `.env`, qui n'est plus dans l'image, et de `documents/` et `books/` |
| [libs/get-all-first-points.js](libs/get-all-first-points.js) | 20 requêtes à la fois au lieu de toutes ; − `then-request` |
| `tmp/decouverto-mongo.gz` | dump MongoDB de test (§7.1), jamais versionné ni copié dans l'image |
| `scripts/import-reader.mjs` | nouveau : import ponctuel des documents de l'ancien site (§9.3) |
| [save-windows.ps1](save-windows.ps1) | + `documents/`, `books/` |
| Dépôt [decouverto/decouverto-reader](https://github.com/decouverto/decouverto-reader) | `index.html` de redirection, `404.html`, suppression des PDF et de pdf.js 3.6.19, puis archivage (§9.4) |
| `libs/db.js` | nouveau : connexion MongoDB, création de la structure au premier démarrage seulement, opérations sur `users` (§7.1) |
| [models/](models/) | supprimé (waterline) |
| [routes/admin.js](routes/admin.js), [routes/users-api.js](routes/users-api.js), [routes/force-tasks-api.js](routes/force-tasks-api.js), [policies/auth.js](policies/auth.js) | appels à `libs/db.js` au lieu de `app.models.users` |
| [bin/decouverto-website](bin/decouverto-website) | `db.connect()` au lieu de `waterline.initialize` ; + stores `documents` / `books`, création des dossiers, meta `documents`, statistiques |
| [app.js](app.js) | sessions via `connect-mongo`, passport via `libs/db.js` ; + montages statiques `/fichiers/*`, + `/api/documents`, `/api/books` |
| `libs/uploads.js` | nouveau : réception et contrôle des fichiers, communs aux deux API |
| `routes/documents-api.js` | nouveau |
| `routes/books-api.js` | nouveau |
| [routes/index.js](routes/index.js) | + `/documents/`, `/documents/:id/`, `/documents/:id/telecharger`, jointure dans `/livres/`, sitemap |
| `views/includes/icons.ejs` | nouveau : icônes de document et de livre |
| `views/documents.ejs` | nouveau |
| `views/document.ejs` | nouveau (visionneuse) |
| [views/books.ejs](views/books.ejs) | refonte |
| [views/includes/nav.ejs](views/includes/nav.ejs), [views/index.ejs](views/index.ejs), [views/includes/footer.ejs](views/includes/footer.ejs) | liens Documents |
| [views/admin.ejs](views/admin.ejs) | + `<script type="module">` vers `pdf-cover/build.js` |
| `public/javascripts/documents/index.js` | nouveau (bundle classique esbuild) |
| `public/javascripts/document-viewer/index.mjs` | nouveau (entrée ESM esbuild) |
| `public/javascripts/pdf-cover/index.mjs` | nouveau (entrée ESM esbuild, admin) |
| `vendor/pdfjs-viewer/` | nouveau : visionneuse de Mozilla, non modifiée (voir son `README.md`) |
| `public/javascripts/shared/pdfjs.mjs` | nouveau : adresses des fichiers de pdf.js |
| `public/javascripts/admin/services/{pdf-first-page,cover-picker,slug,show-upload-error}.js` | nouveaux (4) |
| `public/javascripts/admin/controllers/{list,publish,edit}-{document,book}.js` | nouveaux (6) |
| `public/views/{list,publish,edit}-{document,book}.html` | nouvelles (6), + `cover-picker.html` |
| [public/javascripts/admin/index.js](public/javascripts/admin/index.js) | + 6 routes, 6 contrôleurs, 4 services |
| [public/javascripts/admin/controllers/metas.js](public/javascripts/admin/controllers/metas.js) | + meta `documents` |
| [public/views/home.html](public/views/home.html) | + 4 boutons |
| `public/data/document-categories.json` | nouveau |
| [public/stylesheets/index-styles.css](public/stylesheets/index-styles.css) | + styles grille livres/documents, visionneuse, logo de livre |
| [Caddyfile](Caddyfile) | *(optionnel)* `/vendor` en statique et cache |
| [metas.json](metas.json) | contenu mis à jour via l'admin (pas à la main) |
