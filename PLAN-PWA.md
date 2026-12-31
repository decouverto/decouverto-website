# Plan d'implémentation : application web Découverto (PWA)

> Statut : **phases 1 à 6 codées** le 2026-12-31, essayées sur ordinateur avec Chrome (écran de téléphone simulé). **La phase 7 n'est pas commencée**, et les essais sur de vrais téléphones restent à faire (§9).
> Rédigé le 2026-12-31. Référence : l'application native, dépôt `les-balades-de-decouverto-ios-new`.
> Mis à jour le même jour : code partagé avec le site, OpenTopoMap par défaut, carte téléchargée à l'intérieur de la boucle, essais sur Chrome.
> Les mesures de ce document ont été faites ce jour-là sur la copie locale de `walks/` (1482 balades).

---

## 0. Objectifs

1. **Proposer l'application dans le navigateur**, à l'adresse `https://decouverto.fr/app/`, sans passer par un store. Elle peut être ajoutée à l'écran d'accueil.
2. **Télécharger une balade entière** (tracé, points d'intérêt, sons, images, altitudes, fond de carte), puis la faire **sans réseau**, avec sa position GPS sur la carte.
3. **Remplacer les onglets « Liste » et « Explorer » de l'application native par l'écran de [/rando/](https://decouverto.fr/rando/)**, amélioré : filtres, carte et liste synchronisées.
4. **Partager le plus de code possible avec le site**, côté serveur surtout (§2.2).
5. **Penser les écrans d'abord pour le téléphone.** L'application s'ouvre aussi dans un navigateur d'ordinateur, sans installation.
6. **Être très rapide et évidente à utiliser**, sans mode d'emploi (§6).
7. Compléter l'application native, qui reste disponible et n'est pas modifiée.

Hors périmètre : comptes utilisateurs, notifications, enregistrement de traces, lecture des livres et des documents hors connexion.

---

## 1. Correspondance avec l'application native

| Écran natif | Dans l'application web | Différence |
|---|---|---|
| Accueil `(tabs)/index.tsx` : balades téléchargées, balade en cours, partage de position | `/app/` | Identique, plus l'espace occupé et les téléchargements à reprendre |
| Liste `(tabs)/list.tsx` | `/app/balades/` | Remplacé par l'écran de `/rando/` (§4) |
| Explorer `(tabs)/explore.tsx` | `/app/balades/` | Fusionné avec la liste |
| Fiche `about-walk.tsx` | `/app/rando/<id>/` | Le bouton « Télécharger » est sur la fiche |
| Carte `map.tsx`, avec profil d'altitude | `/app/rando/<id>/carte` | Même contenu, OpenLayers au lieu de react-native-maps |
| Point d'intérêt `about-marker.tsx` et lecteur `player.tsx` | `/app/rando/<id>/point/<n>` | Le son continue quand on revient à la carte |
| Réglages `settings.tsx` | `/app/reglages/` | Identique |
| Informations `(tabs)/informations.tsx` | `/app/informations/` | Textes repris, plus l'aide à l'installation |

Trois comportements de l'application native **à ne pas reprendre** :
- la réduction du zoom pour les longues balades lit `data.km`, qui n'existe dans aucun `index.json` : le zoom 18 est toujours téléchargé ;
- au-delà de 5 km, la carte s'arrête au zoom 16 : les tuiles des zooms 17 et 18 sont donc téléchargées sans jamais être affichées ;
- une tuile qui échoue après trois essais est comptée comme réussie : l'utilisateur ne sait pas que sa carte est incomplète.

---

## 2. Architecture

### 2.1 Vue d'ensemble

```
Page /app/ (une seule coquille HTML, plusieurs écrans)
  ├─ Service worker /app/sw.js : coquille, liste, fichiers des balades téléchargées
  ├─ Cache Storage
  │    ├─ coquille-<empreinte>   HTML, JS, CSS, OpenLayers, polices, icônes
  │    ├─ donnees                /rando/liste.json
  │    └─ balade/<id>/<version>/<fond>   fichiers ET tuiles d'une balade
  ├─ IndexedDB « decouverto »
  │    └─ balades                fiche, version, fond de carte, état, taille
  └─ localStorage                réglages, balade en cours
```

- **Un cache par balade**, tuiles comprises : supprimer une balade revient à supprimer son cache. Une mise à jour se prépare dans un second cache, qui remplace le premier une fois complet. Deux balades voisines gardent chacune leurs tuiles, comme dans l'application native.
- **Pas de framework ni de Workbox** : JavaScript simple empaqueté par esbuild, comme le reste du site. Les règles de cache tiennent dans un petit fichier.
- **OpenLayers 4.6.5** ([public/javascripts/ol.js](public/javascripts/ol.js), 543 ko) est conservé. **Plotly (4,7 Mo) n'est pas utilisé** : le profil est dessiné en SVG.

### 2.2 Code partagé avec le site

Principe : **avec du réseau, l'application lit les mêmes adresses que le site. Sans réseau, le cache rejoue ces mêmes adresses.** Il n'y a donc ni seconde API, ni données propres à l'application.

**Côté serveur**

| Besoin | Code | État |
|---|---|---|
| Liste, thèmes, secteurs | `GET /rando/liste.json`, [libs/walks-list.js](libs/walks-list.js) | Existe, inchangé |
| Tracé, sons, images | `/walks/<id>/...` | Existe, inchangé |
| Altitudes | `GET /api/walks/<id>/elevation`, [libs/get-elevation.js](libs/get-elevation.js) | Existe, inchangé |
| Fichiers et taille d'une balade | `GET /rando/<id>/fichiers.json`, [libs/walk-files.js](libs/walk-files.js) | **Ajouté**, dans [routes/index.js](routes/index.js), utilisé aussi par la fiche publique |
| Textes, statistiques | [metas.json](metas.json), `app.stats` | Existent |

**Côté navigateur** : le code passe dans `public/javascripts/shared/`, et le site l'utilise aussi.

| Module partagé | Vient de | Utilisé par |
|---|---|---|
| `walks-browser.js` : filtres, liste, carte générale | `rando/index.js` | `/rando/`, application |
| `walks-map.js` | Existe | `/`, `/rando/`, application |
| `walk-map.js` : tracé, repères, choix du fond | `preview/index.js` | Fiche publique, application |
| `elevation.js` : calcul et dessin du profil | `preview/index.js` et application native | Fiche publique, application |
| `map-sources.js` : fonds de carte et mentions | `walks-map.js`, `preview/index.js` | Toutes les cartes |
| `distance.js` | `home/nearby.js` | Accueil du site, `/rando/`, application |
| `backgrounds.js` : choix du fond | Existe | Toutes les cartes |
| `walks-data.js`, `load-ol.js`, `number-marker.js` : lecture de la liste, chargement d'OpenLayers, repères numérotés | `rando/index.js`, nouveau | `/rando/`, application |

Les morceaux de page (`walk-card.ejs`, icônes) et les styles de `/rando/` sont partagés de la même façon.

Bénéfice pour le site : avec `elevation.js`, **la fiche publique n'a plus besoin de Plotly et charge 4,7 Mo de moins** (avant compression).

**Propre à l'application** : service worker, stockage, téléchargement, routeur, position en direct, lecteur, réglages.

### 2.3 Adresses

Node renvoie la même coquille pour toutes les pages sous `/app/`. Hors connexion, le service worker fait de même. Un petit routeur affiche l'écran demandé, avec l'API History.

### 2.4 Service worker

Portée : `/app/`. Il ne contrôle donc aucune page publique du site.

| Requête | Règle |
|---|---|
| Page sous `/app/` | Coquille en cache |
| Fichiers de la coquille | Cache |
| `/rando/liste.json` | Cache tout de suite, puis mise à jour en arrière-plan |
| `/walks/<id>/...` | Cache de la balade s'il existe, sinon réseau |
| Tout le reste | Réseau |

**Mise à jour.** Caddy fait garder les scripts et les styles trois jours par le navigateur. Les pages les demandent donc avec l'empreinte de leur contenu (`?v=...`, [libs/asset-url.js](libs/asset-url.js)). Le service worker garde les fichiers d'une seule version, et ignore ce paramètre :
- le build écrit dans `sw.js` la liste des fichiers de la coquille et **l'empreinte de leur contenu**. Un changement modifie `sw.js`, ce qui déclenche la mise à jour ;
- l'installation relit chaque fichier avec `cache: 'reload'`, pour ne pas reprendre une ancienne copie ;
- `sw.js` est envoyé avec `Cache-Control: no-cache` ;
- la nouvelle version attend. Un bandeau propose « Mettre à jour », jamais sur l'écran de la carte ;
- l'activation supprime les anciennes coquilles, **jamais** les caches `balade/*`.

### 2.5 Une seule origine

`www.decouverto.fr` et `decouverto.fr` répondent tous les deux, sans redirection. Pour un navigateur, ce sont deux sites, chacun avec son stockage : une balade téléchargée sur l'un serait invisible sur l'autre. **`www.decouverto.fr/app/*` doit être redirigé vers `decouverto.fr/app/*`** dans le [Caddyfile](Caddyfile).

`app.decouverto.fr` **n'est pas modifié pour l'instant**.

### 2.6 Écrans pensés pour le téléphone

- Conçus pour une largeur de 360 à 430 px. Sur ordinateur, le contenu reste centré, et la carte prend toute la largeur.
- Barre d'onglets en bas : Accueil, Balades, Réglages, Informations. Elle disparaît sur la carte, qui occupe tout l'écran.
- Boutons d'au moins 48 px, atteignables au pouce, lisibles en plein soleil. Encoches et barre système respectées.
- Thèmes clair et sombre : celui du téléphone par défaut, ou celui choisi dans les réglages. Le fond de carte ne change pas.
- La coquille reste légère : OpenLayers n'est lu qu'à l'ouverture d'une carte, mais il est mis en cache juste après le premier affichage.

---

## 3. Téléchargement d'une balade

### 3.1 Liste des fichiers, côté serveur

`GET /rando/<id>/fichiers.json`, à côté de `/rando/liste.json` :

```json
{
  "id": "01eTLAF",
  "version": "9c1f0a7b",
  "files": [
    { "url": "/walks/01eTLAF/index.json", "size": 48430 },
    { "url": "/walks/01eTLAF/elevation.json", "size": 91832 },
    { "url": "/walks/01eTLAF/images/XbdKq5o.jpg", "size": 167638 },
    { "url": "/walks/01eTLAF/sounds/zqB0MjS.mp3", "size": 23370 }
  ]
}
```

- Titre, longueur, thème et description viennent de `/rando/liste.json`, comme pour la liste.
- L'identifiant est cherché dans `app.walks` avant toute lecture du disque.
- `version` est une empreinte des noms, tailles et dates des fichiers, **sauf les altitudes** : elles peuvent être créées après coup, sans que la balade ait changé.
- Si un fichier cité par `index.json` manque, la réponse est une erreur 503 : pendant un « change-zip », le dossier est vidé puis rempli.
- `libs/walk-files.js` lit `index.json` avec `fs`. La fiche publique l'utilise aussi : elle le lit aujourd'hui avec `require`, qui garde l'ancienne version en mémoire jusqu'au redémarrage.

**Pourquoi pas le ZIP de l'application native ?** Il ne contient pas les altitudes, ne permet pas de reprendre un téléchargement interrompu et demanderait une bibliothèque de décompression.

### 3.2 Altitudes

399 balades sur 1482 n'ont pas de `elevation.json`. Dans ce cas, l'application appelle d'abord `/api/walks/<id>/elevation`, comme la fiche publique : cette route crée le fichier manquant. Elle dépend d'un service extérieur gratuit. S'il ne répond pas, la balade se télécharge quand même, le bouton « Altitude » est masqué, et l'application réessaie à la prochaine ouverture avec du réseau.

La route renvoie `{ itinerary: [...] }`, alors que le fichier contient directement le tableau : `elevation.js` accepte les deux.

### 3.3 Fond de carte : quelles tuiles

L'application native prend tout le rectangle qui contient la balade, des zooms 12 à 18. L'application web prend **le tracé et tout ce qu'il entoure**, pour que l'on puisse couper à travers la boucle ou s'y perdre sans perdre la carte.

**Méthode : l'enveloppe convexe du tracé.** C'est la forme d'un élastique tendu autour de la balade.
1. Calculer l'enveloppe convexe des points de `itinerary` (algorithme d'Andrew, une vingtaine de lignes, sans dépendance).
2. À chaque zoom, prendre toutes les tuiles touchées par cette enveloppe. Comme elle est convexe, chaque rangée de tuiles est un seul intervalle : le calcul est immédiat.
3. Ajouter une tuile de marge tout autour.

L'enveloppe contient toujours l'intérieur de la boucle, et aussi le creux des tracés en U. Elle convient sans cas particulier aux 14 balades dont l'arrivée est à plus de 500 m du départ.

**Zooms** : de 12 à 16 à partir de 5 km, de 12 à 17 en dessous. OpenTopoMap s'arrête au zoom 17 : au-delà, il envoie une image « max zoom layer = 17 », à ne jamais enregistrer. L'écran peut zoomer plus loin en agrandissant la dernière tuile.

| Tuiles par balade | Médiane | 90 % des balades | 99 % des balades | Maximum |
|---|---|---|---|---|
| Application native (rectangle, zoom 18) | 979 | jusqu'à 2 370 | jusqu'à 14 070 | 64 234 |
| Application web (enveloppe convexe et marge) | **138** | jusqu'à **221** | jusqu'à **747** | 3 177 |

- La marge est d'au moins 400 m autour de l'enveloppe au zoom 16, et 200 m au zoom 17.
- Au-delà, la carte agrandit la tuile disponible du zoom inférieur au lieu de laisser un carré vide.
- **Poids estimé de la carte** avec OpenTopoMap : 3,6 Mo pour une balade médiane, 16 Mo pour 99 % des balades, 69 Mo pour la plus longue (81 km). OpenStreetMap pèse environ moitié moins, CyclOSM un peu plus. L'estimation part du poids moyen des tuiles à chaque zoom : mesuré sur une balade entière (107 tuiles) pour OpenTopoMap, sur une seule tuile par zoom pour les deux autres.
- 10 balades dépassent 1 000 tuiles. L'application affiche leur taille et demande confirmation.
- Le reste de la balade pèse 0,2 Mo en médiane, 5 Mo pour 90 % des balades, et 25 Mo au maximum.

### 3.4 Fonds de carte proposés

L'utilisateur choisit entre quatre fonds : **OpenTopoMap (par défaut)**, OpenStreetMap, CyclOSM et Thunderforest. « OpenStreetMap » utilise deux serveurs, selon l'usage. Tous acceptent d'être lus par le navigateur (en-têtes CORS vérifiés).

| Fond | En ligne | Téléchargement | Conditions relues ce jour |
|---|---|---|---|
| **OpenTopoMap** (défaut) | Oui | Oui | Pas d'interdiction. Demande de ne pas surcharger le serveur et d'être informé de l'usage. CC-BY-SA |
| CyclOSM | Oui | Oui | OpenStreetMap France demande un site public, sans but lucratif et au trafic modéré. Rien n'est dit sur le téléchargement. Suspension possible sans préavis |
| OpenStreetMap, serveur `openstreetmap.org` | Oui | **Non** | Téléchargement **interdit** : « Offline use is not permitted ». Affichage en ligne autorisé |
| OpenStreetMap, serveur `openstreetmap.de` | Non | Oui | Téléchargement pour un usage hors connexion **« pas souhaité »**. Débit réduit au-delà d'une certaine quantité par adresse IP |
| Thunderforest | Oui | **Non** | Décision : rester sur l'offre gratuite (150 000 tuiles par mois), qui n'autorise pas le téléchargement en masse |

**OpenStreetMap : un seul choix, deux serveurs.** L'affichage en ligne vient de `openstreetmap.org`, le téléchargement de `openstreetmap.de`. L'application affiche seulement « OpenStreetMap » et ne mentionne pas le second serveur dans ses écrans.
- La mention « © Contributeurs d'OpenStreetMap » est la même dans les deux cas et reste toujours visible.
- `map-sources.js` a donc deux adresses par fond : `online` et `offline`. Les tuiles téléchargées ne sont jamais mélangées à celles du serveur en ligne : une balade téléchargée affiche toujours sa propre carte, même avec du réseau.
- **Différence visible** : le serveur `openstreetmap.de` ajoute les noms allemands (« Strasbourg / Straßburg » sur une tuile vérifiée). La carte change donc d'aspect après le téléchargement. L'application native a déjà ce comportement avec son fond par défaut.
- Les règles de confidentialité doivent quand même citer tous les serveurs qui reçoivent l'adresse IP des visiteurs, `openstreetmap.de` compris.

**Thunderforest en ligne seulement.** Dans les réglages, il porte la mention « En ligne uniquement ». Si c'est le fond choisi, le téléchargement prend OpenTopoMap et le dit. Sans réseau, la carte passe seule sur le fond téléchargé. La clé est visible dans le site : utiliser une clé séparée de l'application native, pour pouvoir la remplacer sans bloquer celle-ci. Si le quota est épuisé, la carte repasse sur OpenTopoMap.

**Risque accepté par cette décision** : un fournisseur peut bloquer le site. Or `decouverto.fr/rando/` affiche déjà sa carte avec OpenStreetMap et OpenTopoMap : **un blocage toucherait aussi les pages publiques**. Pour le limiter :
- la liste des fonds est dans un seul fichier, avec une adresse `offline` par fond. La retirer supprime le téléchargement sans toucher au reste du code, comme pour Thunderforest ;
- ajouter un fond ne demande qu'une entrée de plus. **Plan IGN** est la solution de repli : lecture par le navigateur vérifiée, pas de limite de débit sur ses tuiles ; licence à confirmer ;
- l'enveloppe convexe divise déjà les demandes par sept en médiane ;
- quatre téléchargements en parallèle au lieu de dix, et respect des réponses 429 et de leur délai.

La mention légale de chaque fond reste visible sur la carte, y compris hors connexion.

### 3.5 Déroulement

1. La fiche affiche la taille estimée, puis « Télécharger la balade ».
2. L'application vérifie la place libre (`navigator.storage.estimate`) et demande un stockage durable (`navigator.storage.persist`). Firefox affiche alors une question ; Chrome et Safari décident seuls.
3. Le tracé et les sons d'abord, puis la carte, et les images en dernier, avec une progression et un bouton « Annuler ».
4. La fiche passe à « Disponible hors connexion » **seulement si tout est présent**. Sinon : « 12 morceaux de carte manquent », avec « Réessayer ».
5. Un téléchargement interrompu reprend où il s'était arrêté. L'écran reste allumé pendant l'opération, car un téléphone suspend une page en arrière-plan.

**Mise à jour d'une balade** : à l'ouverture avec du réseau, l'application compare les versions et propose « Mettre à jour ». L'ancienne copie reste utilisable jusqu'à la fin. Une balade retirée du site reste sur le téléphone.

**Changer le fond de carte d'une balade** : en bas de la fiche, « Retélécharger le fond de carte » montre les fonds téléchargeables, avec un aperçu du départ et leur taille (`downloads.getMaps`, `downloads.changeMap`). Seule la carte est demandée au réseau : le reste est recopié de la copie actuelle, qui reste utilisable jusqu'à ce que la nouvelle soit complète. Choisir le fond actuel le télécharge à nouveau. Les fonds en ligne uniquement n'y sont pas.

### 3.6 Bouton sur les pages publiques

[views/preview.ejs](views/preview.ejs) reçoit un bouton **« Emporter hors connexion »**, avec la taille de la balade, qui ouvre `/app/rando/<id>/`. Le téléchargement se fait toujours dans l'application, pour une raison propre à l'iPhone (§7). Le lien actuel « Ouvrir dans l'application » reste.

---

## 4. Liste et carte des balades

L'écran reprend celui de `/rando/`. Le code est **partagé, pas copié** : une amélioration profite aux deux.

- [public/javascripts/rando/index.js](public/javascripts/rando/index.js) devient un module `shared/walks-browser.js`. Il reçoit les éléments de la page, l'adresse d'une balade et des filtres supplémentaires.
- Le HTML des filtres, de la carte et des fiches passe dans `views/includes/walks-browser.ejs`.
- [public/javascripts/shared/walks-map.js](public/javascripts/shared/walks-map.js) reçoit l'adresse des liens de la bulle, aujourd'hui fixée à `/rando/<id>` dans un nouvel onglet. Dans l'application, tout s'ouvre sur place.

**Améliorations pour les deux pages :**
- « Autour de moi » : centre la carte sur la position et trie la liste par distance du départ. Le calcul existe dans [public/javascripts/home/nearby.js](public/javascripts/home/nearby.js) ;
- filtre par longueur : moins de 5 km, 5 à 10, 10 à 15, plus de 15 ;
- regroupement des repères proches aux petits zooms, car 1482 repères se superposent aujourd'hui.

**En plus dans l'application :**
- filtre « Téléchargées » et étiquette « Hors connexion » sur les fiches ;
- sur téléphone, bascule « Carte / Liste » au lieu de deux blocs superposés ;
- sans réseau : la recherche et les filtres fonctionnent sur la dernière liste reçue, les balades téléchargées passent en premier, et la carte générale est remplacée par une explication.

---

## 5. Pendant la balade

### 5.1 Carte
- Tracé, repères des points d'intérêt, flèche du sens de départ, bouton « Dézoomer » : comme l'application native.
- **Points dans l'ordre du tracé.** 120 des 230 balades à plusieurs points les listent dans un autre ordre que celui du chemin. Les numéros, le « prochain point » et les boutons précédent et suivant suivent le chemin, y compris quand on fait la boucle à l'envers.
- Position en direct avec cercle de précision, et bouton « Me centrer ». La carte ne se recentre pas seule après un déplacement manuel.
- Écran gardé allumé (Screen Wake Lock), désactivable dans les réglages.
- Messages clairs si la position est refusée ou introuvable. Le GPS fonctionne sans réseau, mais la première position peut être longue.

### 5.2 Profil d'altitude
SVG, avec le module partagé `elevation.js` : altitudes lissées, couleur selon la pente. Toucher le profil montre l'endroit sur la carte, et la position du marcheur y est reportée. À gérer : altitudes absentes (`null`) et terrain plat, où l'étendue vaut zéro.

### 5.3 Sons et images
- Un seul lecteur pour toute l'application : lecture, pause, ±15 s, titre sur l'écran verrouillé (Media Session).
- Le son téléchargé est lu depuis une adresse `blob:` créée à partir du cache. Safari demande les sons par morceaux, et un service worker qui répond mal à ces demandes bloque la lecture.

### 5.4 Partage de position et réglages
- Partage : même message que l'application native, avec `navigator.share`. À défaut, le texte est copié.
- Réglages : apparence (automatique, claire, sombre), fond de carte, couleur du tracé (violet, rouge, rose, cyan), flèche, écran allumé, espace occupé par balade, suppression d'une ou de toutes les balades après confirmation. Changer de fond vaut pour les prochains téléchargements ; chaque balade garde le sien.

---

## 6. Rapidité et simplicité

### 6.1 Objectifs de rapidité

À mesurer sur un téléphone Android de milieu de gamme. Ce sont des cibles, pas encore des mesures : la phase 1 les confirme ou les corrige.

| Moment | Cible |
|---|---|
| Première visite en 4G, accueil utilisable | moins de 2 s |
| Ouvertures suivantes, avec ou sans réseau | moins de 1 s |
| Réaction visible à un toucher | moins de 0,1 s |
| Recherche ou filtre sur les 1482 balades | moins de 0,1 s |
| Carte d'une balade téléchargée, tracé et fond visibles | moins de 1 s |
| Lecture d'un son téléchargé | immédiate |

**Premières mesures, sur ordinateur** avec Chrome, un processeur ralenti quatre fois et une 4G simulée : première visite 0,9 à 1,1 s, ouvertures suivantes 0,5 à 0,8 s, carte d'une balade téléchargée 0,4 à 1 s, recherche et filtres 0,05 à 0,15 s. **À mesurer encore sur un vrai téléphone.**

**Poids mesurés, compressés** : liste des balades 91 ko, OpenLayers 158 ko, polices du site 54 ko. Budget pour le HTML, le CSS et le JavaScript de l'application, sans OpenLayers : **60 ko**. Il en utilise 44. Le build affiche ce poids et échoue s'il est dépassé.

### 6.2 Comment y arriver

- **Afficher d'abord, vérifier ensuite.** Chaque écran s'affiche avec ce que le téléphone connaît déjà. Le réseau complète après, sans déplacer ce qui est à l'écran. L'application n'attend jamais le réseau pour s'ouvrir.
- **Charger au bon moment.** OpenLayers est préparé pendant que l'on lit la fiche, pour que la carte s'ouvre sans attente. Le tracé d'une balade est demandé dès que le doigt touche sa carte dans la liste.
- **Liste** : 24 balades affichées d'abord, les suivantes pendant le défilement. La recherche ne bloque pas la saisie.
- **Images** : place réservée à l'avance, chargement seulement à l'approche de l'écran.
- **Profil d'altitude** : au plus un point par pixel de large, et les tronçons de même couleur regroupés. Un tracé peut avoir 4 450 points, ce qui ferait autant d'éléments à dessiner. Les distances sont calculées une seule fois.
- **Téléchargement** : tracé et sons d'abord, puis la carte, et les images en dernier. On peut continuer à utiliser l'application pendant ce temps.
- **Batterie** : le GPS s'arrête quand la carte n'est plus visible, et l'écran n'est redessiné que si la position a vraiment changé.
- **Pas d'attente muette** : après 0,3 s, un état de chargement à la forme du contenu. En dessous, rien, pour éviter un clignotement.

**Images lourdes.** Les images sont utilisées telles quelles, sans copie réduite. La moitié pèse moins de 61 ko, mais 329 dépassent 500 ko, et la plus lourde fait 12 Mo. Elles sont donc téléchargées en dernier : la balade peut commencer sans les attendre.

### 6.3 Une action principale par écran

L'utilisateur est dehors, en plein soleil, le téléphone dans une main. À chaque écran, un seul gros bouton dit quoi faire.

| Écran | Bouton principal | Vu du premier coup d'œil |
|---|---|---|
| Accueil, premier lancement | « Trouver une balade » | Trois étapes : choisir, télécharger, partir |
| Accueil, balade commencée | « Reprendre la balade » | Son titre, puis les balades téléchargées |
| Balades | Toucher une balade | Autour de moi, recherche, bascule Carte / Liste |
| Fiche | **Un seul bouton qui change** : « Télécharger (4 Mo) », puis « 45 % », puis « Démarrer » | Longueur, distance du départ, nombre de sons |
| Carte | « Me centrer » | Sa position, le tracé, le prochain point |
| Point d'intérêt | Lecture | Titre, image, temps restant |

Nombre de touches : **1 pour reprendre** une balade, **2 pour en démarrer une** déjà téléchargée, **4 depuis le premier lancement**.

### 6.4 Règles d'usage

- **Rien à apprendre** : ni compte, ni visite guidée, ni réglage obligatoire. Les réglages par défaut conviennent à tous.
- **Autorisations au bon moment.** La position est demandée en ouvrant la carte ou avec « Autour de moi », après une phrase qui dit pourquoi. Jamais au lancement.
- **« Prête à partir sans réseau »** : la fiche le confirme avec une liste courte (carte, 6 sons, 4 images).
- **Près d'un point, l'application propose le son** : « Vous êtes près de *La chapelle*. Écouter ? ». Elle ne lance jamais un son seule. Distance de départ : 40 m, à régler sur le terrain. C'est un ajout par rapport à l'application native.
- **On retrouve sa place.** Android peut fermer l'application pendant la balade : elle rouvre sur la même carte, au même endroit du son. Le bouton Retour ramène à la liste, avec ses filtres et sa position.
- **Des mots simples.** Jamais « cache », « tuile », « PWA » ou « hors ligne activé ». Chaque icône a son texte.
- **Des erreurs qui disent quoi faire** : « Pas de réseau. Vos balades téléchargées fonctionnent. » plutôt que « Erreur de chargement ».
- **L'absence de réseau n'est pas une erreur** : une petite étiquette « Hors connexion », sans fenêtre à fermer.
- **Animations courtes** (moins de 0,2 s), supprimées si le téléphone le demande.

### 6.5 Vérifier avec de vraies personnes

Avant l'ouverture au public, cinq personnes qui ne connaissent pas l'application essaient, **sans aide** :
1. trouver une balade près de chez elles ;
2. la télécharger ;
3. passer en mode avion et la démarrer ;
4. écouter le premier point ;
5. fermer l'application, la rouvrir et reprendre.

Chaque hésitation est notée. Un écran où deux personnes sur cinq hésitent est revu.

---

## 7. Limites selon le téléphone

| Sujet | Android (Chrome) | iPhone (Safari) |
|---|---|---|
| Installation | Bouton « Installer » dans l'application | Manuelle : Partager, puis « Sur l'écran d'accueil ». L'application affiche la marche à suivre |
| Stockage | Commun au navigateur et à l'application installée | **Séparé** : ce qui est téléchargé dans Safari n'apparaît pas dans l'application installée |
| Conservation | Durable si `persist()` est accordé | Dans Safari, effacement possible après sept jours d'utilisation sans visite du site. Une application installée obtient plus facilement un stockage durable |
| Place disponible | Jusqu'à 60 % du disque | Environ 60 % du disque |
| GPS écran éteint | Non garanti | Non garanti |

**iPhone sans installation : avertir et laisser télécharger.** Avant le premier téléchargement dans Safari, un message explique que :
- la balade pourra être effacée si le site n'est pas ouvert pendant plusieurs jours ;
- elle ne sera pas visible dans l'application, si on l'installe ensuite.

Deux boutons : « Voir comment installer » et « Télécharger quand même ». L'avertissement ne revient pas à chaque balade, mais un rappel discret reste sur l'accueil.

La lecture audio écran verrouillé et la durée réelle de conservation ne sont **pas confirmées par la documentation** : elles seront vérifiées pendant les essais sur iPhone (§10).

---

## 8. Modifications techniques

### 8.1 Manifeste et icônes
[public/manifest.json](public/manifest.json) est déjà lié par toutes les pages, mais désigne l'accueil du site. Il devient celui de l'application : `id`, `start_url` et `scope` à `/app/`. À ajouter : une icône `maskable`, une `apple-touch-icon` de 180 px et des captures d'écran. `background_color`, aujourd'hui rouge vif, prend la couleur de fond de l'application. Le lien vers la version Play Store reste.

### 8.2 Build ([scripts/build.mjs](scripts/build.mjs))
- `app` dans `bundles`, et `app` dans `stylesheets` ;
- une cible `sw`, **exécutée après toutes les autres**, car elle calcule l'empreinte de leurs résultats. Les cibles tournent aujourd'hui toutes en parallèle. Sortie : `public/app/sw.js`, ajoutée au `.gitignore` ;
- avec `--watch`, le service worker n'est pas enregistré, sauf avec `--watch --sw` : il masquerait les changements ;
- `THUNDERFOREST_KEY`, dans `.env`, ajoute le fond Thunderforest. Sans clé, il n'est pas proposé.

### 8.3 Serveur
- `routes/app.js` : la coquille seulement, montée avant les sessions pour ne pas en créer une par visiteur. Les données viennent des routes du site (§2.2) ;
- `/app/sw.js` servi avant `express.static`, qui le garderait trois jours ;
- Caddy transmet déjà `/app/` à Node : seule la redirection de `www` est à ajouter.

### 8.4 Statistiques
Les téléchargements de l'application native sont comptés sur les demandes de ZIP. L'application web signale la fin d'un téléchargement par `POST /rando/<id>/telechargement`, compté sous `<id>-pwa`. Le courriel hebdomadaire ([tasks/send-stats.js](tasks/send-stats.js)) reçoit une colonne. Aucune donnée personnelle, et la position ne quitte jamais le téléphone, sauf partage volontaire.

[public/regles-de-confidentialite.html](public/regles-de-confidentialite.html) est à compléter : position, stockage local, et adresse IP vue par les fournisseurs de cartes.

---

## 9. Phases

Chaque phase peut être mise en ligne seule. Le lien vers `/app/` n'apparaît sur le site qu'à la phase 7.

| Phase | Code | Reste à vérifier |
|---|---|---|
| 1. Socle | Fait | Téléphone Android en mode avion, son avec l'écran verrouillé, temps du §6.1. Il faut une adresse de test en HTTPS |
| 2. Code partagé | Fait | Rien : mêmes distances, altitudes et listes qu'avant sur les pages comparées |
| 3. Téléchargement | Fait | Un téléphone presque plein (le message est essayé avec un manque de place simulé) |
| 4. La balade | Fait | Une vraie balade en mode avion, batterie, distance de 40 m autour d'un point |
| 5. Liste et carte | Fait | Temps des filtres sur téléphone : autour de 0,1 s sur ordinateur ralenti |
| 6. Accueil, réglages, partage | Fait | Rien |
| 7. Ouverture au public | **Pas commencée** | |

### Phase 1 : socle et essai sur Android
Manifeste, coquille, service worker, build, redirection `www`. Une balade fixe est téléchargée avec sa carte et ses sons.
**Terminée quand** : en mode avion, sur un téléphone Android avec Chrome, l'application installée s'ouvre, affiche la carte et la position, et lit un son, y compris écran verrouillé. Une adresse de test est alors donnée pour les premiers essais sur iPhone, qui ne bloquent pas la suite. Les temps du §6.1 sont mesurés sur ce téléphone, et les cibles ajustées.

### Phase 2 : code partagé
Extraction des modules du §2.2, et passage de `/rando/` et de la fiche publique sur ces modules. Plotly est retiré.
**Terminée quand** : `/rando/` et les fiches publiques se comportent comme avant, et le profil donne les mêmes altitudes et la même distance qu'avec Plotly.

### Phase 3 : téléchargement
`fichiers.json`, enveloppe convexe, stockage, progression, annulation, reprise, suppression, choix des fonds.
**Terminée quand** : couper le réseau au milieu, fermer l'application, puis reprendre donne une balade complète ; tout l'intérieur de la boucle s'affiche en mode avion ; un téléphone presque plein affiche un message compréhensible.

### Phase 4 : la balade
Fiche, carte, points d'intérêt, lecteur, profil d'altitude.
**Terminée quand** : une vraie balade commentée a été faite en mode avion du début à la fin, avec un relevé de la batterie ; l'application, fermée en route, rouvre sur la carte au bon endroit.

### Phase 5 : liste et carte des balades
Écran `/rando/` dans l'application, puis améliorations du §4.
**Terminée quand** : la recherche et les filtres fonctionnent sans réseau dans l'application, en moins de 0,1 s.

### Phase 6 : accueil, réglages, partage, informations
**Terminée quand** : chaque ligne du tableau §1 est couverte, et le nombre de touches du §6.3 est respecté.

### Phase 7 : ouverture au public
Essai avec cinq personnes (§6.5) et corrections, puis bouton sur les fiches publiques, page d'installation, menu, statistiques, règles de confidentialité.

---

## 10. Vérifications

- **Application : Chrome seulement**, sur Android, dans l'onglet et installée. Entre deux essais sur téléphone, Chrome sur ordinateur avec un écran simulé de 360 et 430 px.
- **iPhone : essais faits par Cédric**, en détail. À vérifier en priorité : son avec l'écran verrouillé, position, installation, avertissement dans Safari, balades encore présentes après plusieurs jours.
- **Pages publiques modifiées par le code partagé** (`/`, `/rando/`, fiches) : Chrome, et Firefox en thème sombre, car leurs visiteurs utilisent tous les navigateurs.
- **Enveloppe convexe** : test automatique sur les 1482 balades. Chaque point du tracé et chaque tuile de l'intérieur sont couverts.
- **Rapidité** : à la fin de chaque phase, temps du §6.1 relevés sur le téléphone, et sur ordinateur avec Lighthouse, réseau et processeur ralentis. Une cible manquée est corrigée avant la phase suivante.
- **Balades types** : une courte commentée, une sans altitudes, une de plus de 20 km, la plus lourde (25 Mo), celle qui a le plus de tuiles (`94jt3LZ`, 81 km, 3 177 tuiles), une boucle large et une balade en aller simple.
- **Mise à jour** : publier une nouvelle version avec des balades téléchargées. Elles doivent toutes être encore là.
- **Accessibilité** : clavier, lecteur d'écran, textes agrandis, contraste en plein soleil.
- Le GPS et le service worker exigent HTTPS, sauf sur `localhost`. Les essais sur téléphone demandent donc une adresse de test en HTTPS.

---

## 11. Décisions et questions

### Décisions prises (2026-12-31)
- Adresse : `decouverto.fr/app/`.
- L'application web complète l'application native.
- Fonds de carte : ceux de l'application native, **OpenTopoMap par défaut**.
- OpenStreetMap : `openstreetmap.org` en ligne, `openstreetmap.de` pour le téléchargement, sous le seul nom « OpenStreetMap ».
- Thunderforest : en ligne seulement, sans téléchargement, pour rester sur l'offre gratuite.
- Carte téléchargée : enveloppe convexe du tracé, avec une tuile de marge.
- Images : les originaux, sans copie réduite.
- Code partagé avec le site autant que possible, côté serveur en priorité.
- iPhone sans installation : avertir, puis laisser télécharger.
- L'application web est utilisable dans le navigateur, sans installation. Écrans optimisés pour le téléphone.
- `app.decouverto.fr` : ne pas y toucher pour l'instant.
- Essais : Chrome sur Android pour le développement, iPhone par Cédric.
- Première version : profil d'altitude, recherche sur carte, réglages et partage de position compris.
- Liste et exploration : sur la base de `/rando/`, améliorée.

### Questions ouvertes
Aucune avant les essais sur téléphone.

---

## 12. Fichiers concernés

| Fichier | Changement |
|---|---|
| `routes/app.js` | Nouveau : coquille de l'application |
| `libs/walk-files.js`, `libs/app-shell.js` | Nouveaux : fichiers d'une balade, pour l'application et la fiche publique ; dessin de l'accueil |
| `routes/index.js` | Modifié : `fichiers.json`, lecture de `index.json`. Phase 7 : compteur de téléchargements |
| `views/app.ejs`, `views/includes/walks-browser.ejs` | Nouveaux : coquille, écran partagé |
| `public/javascripts/app/` | Nouveau : routeur, écrans, téléchargement, enveloppe convexe, stockage, lecteur |
| `public/javascripts/app/sw.js` | Nouveau : source du service worker |
| `public/javascripts/shared/` : `walks-browser.js`, `walk-map.js`, `elevation.js`, `map-sources.js`, `distance.js`, `walks-data.js`, `load-ol.js`, `number-marker.js` | Nouveaux : code partagé (§2.2) |
| `public/stylesheets/app.css`, `profile.css` | Nouveaux : application, profil d'altitude |
| `app.js`, `Caddyfile`, `scripts/build.mjs`, `.gitignore` | Modifiés |
| `public/manifest.json`, `public/icons/`, `public/images/app/` | Modifiés ; captures d'écran de l'application |
| `public/javascripts/rando/index.js`, `preview/index.js`, `home/nearby.js`, `shared/walks-map.js`, `views/walks.ejs` | Modifiés : utilisent le code partagé |
| `public/javascripts/plotly.js`, `preview/get-json.js` | Supprimés |
| `twa/` | Nouveau : application Android qui ouvre `/app/` en plein écran, voir [twa/README.md](twa/README.md) |
| `views/preview.ejs` | Modifié : profil partagé. Phase 7 : bouton vers l'application |
| `views/install-doc.ejs`, `views/includes/nav-bar.ejs` | Phase 7 : liens vers l'application |
| `bin/decouverto-website`, `tasks/send-stats.js`, `public/regles-de-confidentialite.html` | Phase 7 : statistiques, confidentialité |

---

## 13. Sources

- Cartes : [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/), [OpenStreetMap DE](https://openstreetmap.de/germanstyle/), [OpenTopoMap](https://opentopomap.org/about), [Thunderforest, conditions](https://www.thunderforest.com/terms/) et [tarifs](https://www.thunderforest.com/pricing/), [OpenStreetMap France](https://www.openstreetmap.fr/usage/), [limites d'usage IGN](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/limites-d-usage/)
- Stockage : [WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [stockage séparé sur iPhone, WebKit 181849](https://bugs.webkit.org/show_bug.cgi?id=181849)
- Sons et service worker : [web.dev](https://web.dev/articles/sw-range-requests), [WebKit 184447](https://bugs.webkit.org/show_bug.cgi?id=184447)
