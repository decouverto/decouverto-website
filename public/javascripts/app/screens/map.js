// The map of a walk: the route, its points, and where the walker is
var dom = require('../dom.js');
var h = dom.h;
var icon = dom.icon;
var router = require('../router.js');
var settings = require('../settings.js');
var walkData = require('../walk-data.js');
var position = require('../position.js');
var player = require('../player.js');
var wakeLock = require('../wake-lock.js');
var addBackground = require('../background.js');
var createWalkMap = require('../../shared/walk-map.js');
var createNumberMarker = require('../../shared/number-marker.js');
var elevation = require('../../shared/elevation.js');
var distance = require('../../shared/distance.js');
var loadOpenLayers = require('../../shared/load-ol.js');

// Metres: closer than that, the app offers to listen to the point. To adjust after tests in the forest
var NEAR = 40;
// Worse than that, the position is not good enough to say that a point is near
var MAX_ACCURACY = 100;
// The map is only drawn again after a real move
var MOVE = 3;
// After so many metres in the same direction, the app knows which way the walker goes. A bigger jump is not a walk
var SAME_WAY = 120;
var JUMP = 600;
// Where the arrow of the direction is: metres from the start, or pixels when they are more, to stay out of its marker
var ARROW = 150;
var ARROW_GAP = 46;
var CLOSE_ZOOM = 16;

var element = document.getElementById('screen-map');
var title = element.querySelector('h1');
var target = document.getElementById('walk-map');
var message = element.querySelector('.map-note');
var panel = element.querySelector('.panel');
var sheet = element.querySelector('.sheet');
var center = document.getElementById('center-map');
var showAll = document.getElementById('whole-route');
var showSheet = document.getElementById('show-profile');

var id = null;
var current = null; // { walk, info, map, background, track, ... } of the walk that the map shows
var shownWalk = null;
var isFollowing = false;
var last = null; // the last position shown
var problem = null;
var isAsking = false; // the visitor has not allowed the position yet
var refused = new Set(); // points whose suggestion was closed

/* Drawings */

function circle(radius, fill, stroke, width) {
    var ol = window.ol;
    return new ol.style.Circle({ radius: radius, fill: new ol.style.Fill({ color: fill }), stroke: new ol.style.Stroke({ color: stroke, width: width }) });
}

// The number of the point: red with a sound, grey once listened to, white without sound
function createPointStyle(point, i) {
    var ol = window.ol;
    var number = shownWalk.track.getNumber(i);
    var progress = settings.getProgress(id);
    var isHeard = progress && progress.heard.indexOf(i) !== -1;
    var fill = !point.sound ? '#fff' : isHeard ? '#5a5a5a' : '#dc3133';
    return new ol.style.Style({
        zIndex: 100 - number,
        image: createNumberMarker({ text: number ? String(number) : 'D', radius: 15, fill: fill, colour: point.sound ? '#fff' : '#000', edge: point.sound ? '#fff' : '#000', size: 16 })
    });
}

function drawArrow() {
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = 60;
    var context = canvas.getContext('2d');
    context.beginPath();
    context.moveTo(30, 6);
    context.lineTo(52, 52);
    context.lineTo(30, 41);
    context.lineTo(8, 52);
    context.closePath();
    context.lineWidth = 5;
    context.strokeStyle = '#fff';
    context.stroke();
    context.fillStyle = settings.get('colour');
    context.fill();
    return canvas;
}

// The direction of the start. Its place depends on the zoom
function createArrow(track, map) {
    var ol = window.ol;
    var canvas = drawArrow();
    var feature = new ol.Feature(map.line);
    var scale = Math.cos(map.latitude * Math.PI / 180);
    feature.setStyle(function (resolution) {
        var gap = ARROW_GAP * resolution * scale;
        var place = track.getDirection(Math.min(Math.max(ARROW, gap), track.length / 3), Math.max(ARROW / 3, gap / 2));
        return new ol.style.Style({
            geometry: new ol.geom.Point(map.project(place)),
            image: new ol.style.Icon({ img: canvas, imgSize: [60, 60], scale: 0.6, rotation: place.angle })
        });
    });
    return feature;
}

function createMap(walk, info) {
    var ol = window.ol;
    shownWalk = walk;
    var map = createWalkMap(target, walk, {
        colour: settings.get('colour'),
        createPointStyle: createPointStyle,
        onPoint: function (i) { router.go('/app/rando/' + id + '/point/' + i); }
    });
    map.map.getControls().forEach(function (control) { if (control instanceof ol.control.Zoom) map.map.removeControl(control); });
    map.view.setMinZoom(6);
    map.view.setMaxZoom(19);

    var track = walk.track;
    var accuracy = new ol.Feature();
    accuracy.setStyle(new ol.style.Style({ fill: new ol.style.Fill({ color: 'rgba(22,143,249,.18)' }), stroke: new ol.style.Stroke({ color: 'rgba(22,143,249,.6)', width: 1 }) }));
    var walker = new ol.Feature();
    walker.setStyle(new ol.style.Style({ image: circle(10, '#168ff9', '#fff', 4) }));
    map.latitude = walk.itinerary[0].latitude;
    var arrow = settings.get('hasArrow') ? [createArrow(track, map)] : [];
    map.map.addLayer(new ol.layer.Vector({ source: new ol.source.Vector({ features: arrow }) }));
    map.map.addLayer(new ol.layer.Vector({ source: new ol.source.Vector({ features: [accuracy, walker] }), updateWhileAnimating: true, updateWhileInteracting: true }));
    // The visitor looks elsewhere: the map does not come back by itself
    map.map.on('pointerdrag', function () { follow(false); });

    return {
        id: id,
        walk: walk,
        info: info,
        map: map,
        track: track,
        accuracy: accuracy,
        walker: walker,
        background: addBackground(map.map, id),
        chart: null,
        way: 1,
        mark: null,
        profile: null,
        colour: settings.get('colour'),
        hasArrow: settings.get('hasArrow')
    };
}

function close() {
    if (!current) return;
    current.background.stop();
    current.map.map.setTarget(null);
    target.textContent = '';
    current = null;
    last = null;
    isFollowing = false;
    refused.clear();
    toggleSheet(false);
}

function fitRoute() {
    follow(false);
    current.map.view.fit(current.map.line.getExtent(), { size: current.map.map.getSize(), padding: [40, 40, 40, 40], maxZoom: 17 });
}

/* The position */

function follow(isOn) {
    isFollowing = isOn;
    center.setAttribute('aria-pressed', isOn);
}

function centerMap() {
    var view = current.map.view;
    view.animate({ center: current.map.project(last.coords), zoom: Math.max(view.getZoom(), CLOSE_ZOOM), duration: 200 });
}

function onPosition(state) {
    if (!current) return;
    if (state.problem) {
        problem = state.problem;
        if (problem === 'blocked') isAsking = false;
        return showPanel();
    }
    problem = null;
    isAsking = false;
    var isFirst = !last;
    if (!isFirst && current.track.getDistance(last.coords, state.coords) < MOVE && Math.abs(last.coords.accuracy - state.coords.accuracy) < MOVE * 2) return;
    last = state;

    var ol = window.ol;
    var place = current.map.project(state.coords);
    current.walker.setGeometry(new ol.geom.Point(place));
    // The world map is stretched away from the equator
    current.accuracy.setGeometry(new ol.geom.Circle(place, state.coords.accuracy / Math.cos(state.coords.latitude * Math.PI / 180)));

    var progress = settings.getProgress(id);
    var part = current.track.find(state.coords, progress ? progress.along : 0);
    current.part = current.track.isOnRoute(part) ? part : null;
    if (current.part) {
        settings.startWalk(id, current.info.title);
        settings.updateProgress(id, { along: Math.round(part.along) });
        findWay(part.along);
    }
    if (current.chart) current.chart.setWalker(current.part ? part.index : null);
    if (isFollowing) centerMap();
    showPanel();
}

// 1 in the direction of the route, -1 for those who walk it the other way round
function findWay(along) {
    var move = current.mark === null ? 0 : along - current.mark;
    if (current.mark !== null && Math.abs(move) < SAME_WAY) return;
    if (current.mark !== null && Math.abs(move) < JUMP) current.way = move > 0 ? 1 : -1;
    current.mark = along;
}

function askPosition() {
    isAsking = false;
    position.follow(onPosition);
    showPanel();
}

center.addEventListener('click', function () {
    if (!current) return;
    if (!last) {
        follow(true);
        askPosition();
        return;
    }
    follow(true);
    centerMap();
});

/* What is under the map: a sound near the walker, a problem with the position, or the next point */

function findNear() {
    if (!last || last.coords.accuracy > MAX_ACCURACY) return -1;
    var progress = settings.getProgress(id);
    var best = -1;
    var nearest = NEAR;
    current.walk.points.forEach(function (point, i) {
        if (!point.sound || refused.has(i) || (progress && progress.heard.indexOf(i) !== -1)) return;
        var away = current.track.getDistance(last.coords, point.coords);
        if (away <= nearest) {
            nearest = away;
            best = i;
        }
    });
    return best;
}

function openPoint(i) {
    return '/app/rando/' + id + '/point/' + i;
}

function createNear(i) {
    var point = current.walk.points[i];
    player.prepare(id, point.sound); // so that the sound starts right after the touch
    return [
        h('p', { class: 'panel__text' }, 'Tout près de vous : ', h('b', null, point.title)),
        h('div', { class: 'panel__actions' },
            h('button', {
                type: 'button',
                class: 'btn',
                onclick: function () {
                    player.play(id, i, point, current.info.title).catch(console.error);
                    current.map.refreshPoints();
                    showPanel();
                }
            }, 'Écouter'),
            h('button', {
                type: 'button',
                class: 'button',
                onclick: function () {
                    refused.add(i);
                    showPanel();
                }
            }, 'Plus tard')
        )
    ];
}

function createAsk() {
    return [
        h('p', { class: 'panel__text' }, 'Votre position sert à vous voir sur la carte et à vous proposer les sons proches. Elle reste sur votre téléphone.'),
        h('button', { type: 'button', class: 'btn', onclick: function () { center.click(); } }, 'Me voir sur la carte')
    ];
}

function getProblem() {
    return {
        blocked: 'Votre position est bloquée. Autorisez-la pour ce site dans les réglages du navigateur, puis rouvrez la carte.',
        unavailable: 'Position introuvable pour le moment. Le GPS fonctionne sans réseau, mieux à ciel ouvert.',
        unsupported: 'Ce navigateur ne donne pas la position.'
    }[problem];
}

function createNext() {
    var progress = settings.getProgress(id);
    var along = current.part ? current.part.along : progress ? progress.along : 0;
    var next = current.track.getNext(along, current.way);
    if (!next && !(current.walk.points.length > 1)) return null;
    if (!next) return [h('p', { class: 'panel__text' }, 'Plus de point sur le chemin : il ne reste qu’à rejoindre l’arrivée.')];
    return [h('a', { class: 'row', href: openPoint(next.index) },
        h('span', { class: 'stop' }, next.index ? String(current.track.getNumber(next.index)) : icon('flag')),
        h('span', { class: 'row__title' }, current.walk.points[next.index].title),
        h('span', { class: 'row__facts' }, 'Prochain point' + (current.part ? ', dans ' + distance.format(next.away / 1000) : '')),
        icon('next')
    )];
}

function showPanel() {
    if (!current || element.hidden) return;
    var near = findNear();
    var text = near === -1 && !isAsking && (problem ? getProblem() : !last ? 'Recherche de votre position…' : '');
    if (text && last) text = ''; // an old position is better than a message
    var next = near === -1 && !isAsking ? createNext() : null;
    var key = [near, isAsking, text, next && next[0].textContent].join('|');
    if (key === current.panelKey) return;
    current.panelKey = key;
    dom.fill(panel, near !== -1 ? createNear(near) : isAsking ? createAsk() : [text && h('p', { class: 'panel__text', role: 'status' }, text), next]);
    panel.hidden = !panel.childNodes.length;
}

/* The profile */

function toggleSheet(isOpen) {
    sheet.hidden = !isOpen;
    showSheet.setAttribute('aria-expanded', isOpen);
    if (!isOpen && current) current.map.setCursor(null);
}

async function prepareProfile() {
    var opened = current;
    try {
        var profile = elevation.compute(await walkData.loadElevation(opened.id));
        if (!profile || current !== opened) return;
        opened.profile = profile;
        showSheet.hidden = false;
    } catch (err) {
        console.error(err);
    }
}

showSheet.addEventListener('click', function () {
    toggleSheet(sheet.hidden);
    if (sheet.hidden || current.chart) return;
    current.chart = elevation.draw(sheet.querySelector('.profile-box'), current.profile, function (point) { current.map.setCursor(point); });
    if (current.part) current.chart.setWalker(current.part.index);
});
showAll.addEventListener('click', function () { if (current) fitRoute(); });
element.querySelector('.back').addEventListener('click', function () { router.back('/app/rando/' + id + '/'); });

/* The screen */

function showNetwork() {
    var isEmpty = current && !navigator.onLine && !current.map.map.getLayers().item(0).getSource();
    message.hidden = !isEmpty;
    if (isEmpty) message.textContent = 'Pas de réseau, et cette carte n’est pas sur votre téléphone : seul le tracé s’affiche.';
}
window.addEventListener('online', showNetwork);
window.addEventListener('offline', showNetwork);

async function show(walkId) {
    id = walkId;
    if (settings.get('isScreenOn')) wakeLock.hold('map');
    if (current && (current.id !== id || current.colour !== settings.get('colour') || current.hasArrow !== settings.get('hasArrow'))) close();
    if (current) {
        // Back from a point: the map is as it was
        current.map.map.updateSize();
        current.map.refreshPoints();
        current.background.update();
    } else {
        title.textContent = '';
        message.hidden = true;
        showSheet.hidden = true;
        panel.hidden = true;
        sheet.querySelector('.profile-box').textContent = '';
        try {
            var results = await Promise.all([walkData.loadInfo(id), walkData.load(id), loadOpenLayers()]);
            if (id !== walkId || element.hidden) return;
            title.textContent = results[0].title;
            current = createMap(results[1], results[0]);
            fitRoute();
            prepareProfile();
        } catch (err) {
            console.error(err);
            message.hidden = false;
            message.textContent = 'Cette balade n’est pas sur votre téléphone. Revenez avec du réseau pour la télécharger.';
            return;
        }
    }
    document.title = current.info.title + ' | Découverto';
    current.panelKey = null;
    showNetwork();
    var permission = await position.getPermission();
    if (element.hidden || id !== walkId) return;
    problem = null;
    isAsking = permission === 'prompt' && !last;
    if (isAsking) showPanel();
    else askPosition();
}

if (window.ResizeObserver) new ResizeObserver(function () { if (current && target.clientHeight) current.map.map.updateSize(); }).observe(target);
player.on(function () { if (!element.hidden && current) showPanel(); });

module.exports = {
    element: element,
    title: 'Carte',
    show: show,
    hide: function () {
        position.leave();
        wakeLock.release('map');
    }
};
