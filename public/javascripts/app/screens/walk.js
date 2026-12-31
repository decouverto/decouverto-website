// The page of a walk: its only main button downloads it, then starts it
var dom = require('../dom.js');
var h = dom.h;
var icon = dom.icon;
var format = require('../format.js');
var router = require('../router.js');
var store = require('../store.js');
var settings = require('../settings.js');
var downloads = require('../downloads.js');
var walkData = require('../walk-data.js');
var position = require('../position.js');
var install = require('../install.js');
var ask = require('../dialog.js');
var share = require('../share.js');
var elevation = require('../../shared/elevation.js');
var distance = require('../../shared/distance.js');
var mapSources = require('../../shared/map-sources.js');
var loadOpenLayers = require('../../shared/load-ol.js');

var element = document.getElementById('screen-walk');
var title = element.querySelector('h1');
var ridge = element.querySelector('.ridge');
var content = element.querySelector('.content');

// The ridge is drawn in a box of this size, and stretched to the width of the screen
var RIDGE = { width: 400, height: 90, points: 100 };
// Without elevations: gentle hills
var HILLS = [[0, 60], [40, 48], [90, 56], [150, 26], [190, 34], [240, 18], [290, 40], [340, 30], [400, 46]];

var id = null;
var plan = null; // what the download would take
var view = null; // the parts of the screen that change

element.querySelector('.back').addEventListener('click', function () { router.back('/app/balades/'); });

function drawRidge(points) {
    var line = points.map(function (point) { return point[0] + ' ' + (point[1] + 8); }).join('L');
    ridge.querySelectorAll('path').forEach(function (path) {
        path.setAttribute('d', 'M' + line + 'L' + RIDGE.width + ' ' + (RIDGE.height + 10) + 'L0 ' + (RIDGE.height + 10) + 'Z');
    });
}

// The part of the ridge that is green: what is already on the phone
function fillRidge(share) {
    ridge.style.setProperty('--share', share);
}

/* The main button and what is under it */

async function download() {
    var walk = id;
    if (plan && plan.isLarge) {
        var answer = await ask({
            title: 'Une très longue balade',
            text: ['Sa carte est grande : environ ' + format.size(plan.bytes) + ' en tout. Le téléchargement prendra plusieurs minutes. Faites-le plutôt en Wi-Fi.'],
            actions: [{ label: 'Télécharger', value: 'yes', isMain: true }, { label: 'Annuler', value: '' }]
        });
        if (!answer) return;
    }
    if (await install.warn()) downloads.start(walk);
}

function start() {
    settings.startWalk(id, view.info.title);
    router.go('/app/rando/' + id + '/carte');
}

async function remove() {
    var walk = id;
    var answer = await ask({
        title: 'Supprimer de ce téléphone ?',
        text: ['Il faudra du réseau pour télécharger à nouveau « ' + view.info.title + ' ».'],
        actions: [{ label: 'Supprimer', value: 'yes', isDanger: true }, { label: 'Garder', value: '', isMain: true }]
    });
    if (answer) downloads.remove(walk);
}

// Shows the maps that can be downloaded, each with an image of the start of the walk
async function changeMap() {
    var walk = id;
    if (!navigator.onLine) {
        await ask({
            title: 'Pas de réseau',
            text: ['Il faut du réseau pour télécharger une carte. Celle de votre téléphone reste utilisable.'],
            actions: [{ label: 'Compris', value: '', isMain: true }]
        });
        return;
    }
    var maps = await downloads.getMaps(walk);
    if (walk !== id || !store.get(walk)) return;
    var current = store.get(walk).current.background;
    var background = await ask({
        title: 'Quel fond de carte\u00a0?',
        text: ['Seule la carte est téléchargée : les sons et les images restent sur le téléphone.', maps[0].isLarge && 'Cette balade est très longue : faites-le plutôt en Wi-Fi.'],
        actions: maps.map(function (map) {
            return {
                value: map.background,
                class: 'map-choice',
                label: [
                    h('img', { src: map.sample, alt: '', width: 104, height: 88, referrerpolicy: 'strict-origin-when-cross-origin', onerror: function (event) { event.target.style.visibility = 'hidden'; } }),
                    h('span', null, mapSources[map.background].name, h('small', null, 'environ ' + format.size(map.bytes)), map.background === current && h('small', null, 'Carte actuelle'))
                ]
            };
        }).concat({ label: 'Annuler', value: '' })
    });
    if (!background) return;
    downloads.changeMap(walk, background);
    // The progress is at the top of the page, and the button that was touched is hidden
    if (walk !== id || element.hidden) return;
    window.scrollTo(0, 0);
    view.action.querySelector('.btn').focus({ preventScroll: true });
}

function explain(state) {
    var record = store.get(id);
    if (state.name === 'incomplete') {
        var missing = [];
        if (state.missingTiles) missing.push(format.plural(state.missingTiles, 'morceau').replace('morceaus', 'morceaux') + ' de carte');
        if (state.missingFiles) missing.push(format.plural(state.missingFiles, 'fichier'));
        return missing.join(' et ') + (state.missingTiles + state.missingFiles > 1 ? ' manquent.' : ' manque.') + ' Réessayez, avec un meilleur réseau si possible.';
    }
    if (state.name === 'interrupted') {
        return {
            offline: 'Pas de réseau. Le téléchargement reprendra tout seul.',
            closed: 'Le téléchargement s’est arrêté à ' + Math.round(state.progress * 100) + '\u00a0%. Il reprend où il en était.',
            full: 'Il n’y a plus assez de place sur le téléphone' + (state.needed ? ' : la balade prend environ ' + format.size(state.needed) + ', il reste ' + format.size(state.free) : '') + '. Supprimez une balade dans les réglages, puis réessayez.',
            busy: 'Cette balade est en cours de mise à jour sur le site. Réessayez dans quelques minutes.',
            removed: 'Cette balade n’est plus sur le site.',
            error: 'Le téléchargement s’est arrêté. Réessayez dans un moment.'
        }[state.reason];
    }
    if (state.name === 'running' && state.isNewMap) return 'La nouvelle carte se télécharge. La balade reste utilisable.';
    if (state.name === 'running') return state.isReady ? 'Mise à jour en cours. La balade reste utilisable.' : 'Vous pouvez continuer à utiliser l’application. Gardez-la ouverte.';
    if (state.name === 'waiting') return 'Ce téléchargement commencera après le précédent.';
    if (state.hasUpdate) return 'Cette balade a changé sur le site.';
    if (state.isReady && record && !record.current.hasElevation) return 'Le profil d’altitude n’a pas pu être téléchargé. Il le sera à la prochaine ouverture avec du réseau.';
    if (state.name === 'absent' && !navigator.onLine) return 'Pas de réseau. Cette balade n’est pas sur votre téléphone.';
    if (state.name === 'absent' && !mapSources[settings.get('background')].offline) {
        return 'La carte téléchargée sera ' + mapSources[settings.getDownloadBackground()].name + ' : ' + mapSources[settings.get('background')].name + ' ne fonctionne qu’avec du réseau.';
    }
    return '';
}

function createReady() {
    var copy = store.get(id).current;
    return h('div', { class: 'ready' },
        h('p', { class: 'ready__title' }, icon('check'), 'Prête à partir sans réseau'),
        h('ul', null,
            h('li', null, 'Carte ' + mapSources[copy.background].name),
            copy.sounds > 0 && h('li', null, format.plural(copy.sounds, 'son')),
            copy.images > 0 && h('li', null, format.plural(copy.images, 'image')),
            h('li', null, format.size(copy.bytes))
        )
    );
}

function button(name, label, onclick) {
    return h('button', { type: 'button', class: 'button', onclick: onclick }, icon(name), label);
}

function showState() {
    if (!view) return;
    var state = downloads.getState(id);
    var isMoving = state.name === 'running' || state.name === 'waiting';
    var percent = Math.round(state.progress * 100);
    fillRidge(isMoving || (!state.isReady && state.progress) ? state.progress : state.isReady ? 1 : 0);

    // While it moves, the same button stays in place: only its number changes
    var key = [state.name, state.isReady, state.hasUpdate, state.isNewMap, state.reason, state.missingTiles, state.missingFiles, plan && plan.bytes, navigator.onLine, state.isReady && store.get(id).current.hasElevation].join();
    if (view.key === key) {
        if (isMoving && view.percent) view.percent.textContent = percent + '\u00a0%';
        return;
    }
    view.key = key;
    view.percent = null;

    var isStopped = state.name === 'interrupted' || state.name === 'incomplete';
    var again = state.name === 'incomplete' || state.reason === 'error' || state.reason === 'full' ? 'Réessayer' : 'Reprendre le téléchargement';
    var main;
    if (state.isReady) {
        main = h('button', { type: 'button', class: 'btn', onclick: start }, settings.getProgress(id) ? 'Reprendre la balade' : 'Démarrer');
    } else if (isMoving) {
        view.percent = h('span', { role: 'status' }, state.name === 'waiting' ? 'En attente' : percent + '\u00a0%');
        main = h('p', { class: 'btn btn--moving' }, view.percent);
    } else {
        main = h('button', { type: 'button', class: 'btn', onclick: download, disabled: !navigator.onLine },
            isStopped ? again : 'Télécharger' + (plan ? ' (' + format.size(plan.bytes) + ')' : ''));
    }
    var text = explain(state);
    if (state.isReady && state.name === 'running') view.percent = h('span', null, percent + '\u00a0%');
    dom.fill(view.action, [
        main,
        text && h('p', { class: 'action__text', role: 'status' }, text, state.isReady && view.percent && [' ', view.percent]),
        view.directions,
        state.isReady && createReady(),
        h('div', { class: 'action__more' },
            state.isReady && (state.hasUpdate || isStopped) && !isMoving && navigator.onLine && button('download', state.isNewMap ? again : 'Mettre à jour', download),
            (isMoving || isStopped) && button('close', 'Annuler le téléchargement', function () { downloads.cancel(id); }),
            !state.isReady && h('a', { class: 'button', href: '/app/rando/' + id + '/carte' }, icon('map'), 'Voir la carte')
        )
    ]);
    view.changeMap.hidden = !state.isReady || isMoving;
    view.remove.hidden = !state.isReady;
}

/* The rest of the page */

function createStops(walk) {
    var progress = settings.getProgress(id);
    return h('ol', { class: 'stops' }, walk.track.order.map(function (i, number) {
        var point = walk.points[i];
        var facts = [point.sound && 'son', point.images && point.images.length && format.plural(point.images.length, 'image')].filter(Boolean).join(', ');
        var isHeard = progress && progress.heard.indexOf(i) !== -1;
        return h('li', null, h('a', { class: 'row', href: '/app/rando/' + id + '/point/' + i },
            h('span', { class: 'stop' + (isHeard ? ' stop--heard' : '') }, number ? String(number) : icon('flag')),
            h('span', { class: 'row__title' }, point.title),
            h('span', { class: 'row__facts' }, facts + (isHeard ? ', écouté' : '')),
            icon('next')
        ));
    }));
}

function createWarnings() {
    return h('details', { class: 'fold' },
        h('summary', null, 'Avertissements'),
        h('p', null, 'La marche est considérée comme un sport : assurez-vous d’avoir les conditions physiques nécessaires pour la pratiquer.'),
        h('p', null, 'L’association Découverto, ses auteurs et ses collaborateurs déclinent toute responsabilité quant à l’utilisation, l’exactitude et la manipulation de l’application.'),
        h('p', null, 'Un téléphone peut à tout moment tomber en panne. N’ayez pas une foi aveugle en lui : munissez-vous toujours d’une carte lorsque vous allez en forêt.')
    );
}

async function showAway(info, target) {
    if (info.latitude === null || await position.getPermission() !== 'granted') return;
    var result = await position.get({ maximumAge: 600000, enableHighAccuracy: false });
    target.textContent = 'Départ à ' + distance.format(distance.between(result.coords, info)) + ' de vous';
    target.hidden = false;
}

async function showProfile(walk, target) {
    try {
        var profile = elevation.compute(await walkData.loadElevation(walk));
        if (!profile || walk !== id) return;
        drawRidge(elevation.getOutline(profile, RIDGE.width, RIDGE.height, RIDGE.points));
        ridge.classList.add('is-real');
        target.hidden = false;
        elevation.draw(target.querySelector('.profile-box'), profile);
        target.querySelector('.profile-facts').textContent = 'De ' + Math.round(profile.min) + ' à ' + Math.round(profile.max) + '\u00a0m d’altitude.';
    } catch (err) {
        console.error(err); // the walk can be done without its profile
    }
}

function render(info) {
    title.textContent = info.title;
    document.title = info.title + ' | Découverto';
    view = {
        info: info,
        key: null,
        action: h('div', { class: 'action' }),
        directions: info.latitude !== null && h('a', { class: 'button', href: 'https://www.google.com/maps/dir/?api=1&destination=' + info.latitude + ',' + info.longitude, target: '_blank', rel: 'noopener' }, icon('car'), 'Aller au départ'),
        changeMap: button('map', 'Retélécharger le fond de carte', function () { changeMap().catch(console.error); }),
        remove: h('button', { type: 'button', class: 'button button--danger', onclick: remove, hidden: true }, icon('trash'), 'Supprimer du téléphone')
    };
    var facts = h('ul', { class: 'facts' },
        h('li', null, h('b', null, info.dist + '\u00a0km')),
        h('li', null, info.type === 'commentee' ? 'Balade commentée' : 'Tracé uniquement'),
        h('li', null, info.sectorName),
        h('li', null, info.themeName)
    );
    var away = h('p', { class: 'away', hidden: true });
    var profile = h('section', { hidden: true }, h('h2', null, 'Altitude'), h('p', { class: 'profile-facts' }), h('div', { class: 'profile-box' }));
    var stops = h('section', { hidden: true });
    dom.fill(content, [
        facts,
        away,
        view.action,
        info.description && h('p', { class: 'description' }, info.description),
        profile,
        stops,
        h('div', { class: 'buttons' },
            button('share', 'Partager cette balade', function () { share({ title: info.title, text: info.title, url: 'https://decouverto.fr/rando/' + id }); }),
            view.changeMap,
            view.remove
        ),
        createWarnings()
    ]);
    showState();
    showAway(info, away).catch(console.error);
    showProfile(id, profile);
    return stops;
}

async function show(walkId) {
    var isSame = walkId === id && view;
    id = walkId;
    if (!isSame) {
        view = null;
        plan = null;
        title.textContent = '';
        ridge.classList.remove('is-real');
        drawRidge(HILLS);
        fillRidge(0);
        dom.fill(content, h('p', { class: 'loading', role: 'status' }, 'Chargement de la balade…'));
    }
    var info;
    var stops;
    try {
        info = await walkData.loadInfo(walkId);
        if (id !== walkId) return;
        stops = render(info);
        var walk = await walkData.load(walkId);
        if (id !== walkId) return;
        if (walk.points.length > 1 || walk.points[0].sound || (walk.points[0].images || []).length) {
            stops.hidden = false;
            dom.fill(stops, [h('h2', null, 'Sur le chemin'), createStops(walk)]);
        }
    } catch (err) {
        console.error(err);
        if (!view) showProblem(err);
        return;
    }
    loadOpenLayers().catch(console.error); // the map then opens at once
    downloads.check(walkId).catch(console.error);
    prepareDownload(walkId);
}

function prepareDownload(walkId) {
    if (!navigator.onLine || downloads.getState(walkId).isReady) return;
    downloads.getPlan(walkId).then(function (result) {
        if (id !== walkId) return;
        plan = result;
        showState();
    }).catch(console.error); // the button works without the size
}

function showProblem(err) {
    title.textContent = 'Balade introuvable';
    dom.fill(content, [
        h('p', { class: 'action__text' }, err.status === 404 ?
            'Cette balade n’est plus sur le site.' :
            'Pas de réseau. Vos balades téléchargées fonctionnent.'),
        h('a', { class: 'btn', href: '/app/' }, 'Voir mes balades')
    ]);
}

downloads.on(function (walkId) {
    if (walkId !== id || element.hidden) return;
    showState();
    if (!plan) prepareDownload(id); // the walk was just deleted: its size is on the button again
});
window.addEventListener('online', function () {
    if (element.hidden) return;
    if (view) {
        showState();
        prepareDownload(id);
    } else {
        show(id);
    }
});
window.addEventListener('offline', function () { if (!element.hidden) showState(); });

module.exports = { element: element, title: 'Balade', show: show };
