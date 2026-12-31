// A point of the walk: its sound and its pictures
var dom = require('../dom.js');
var h = dom.h;
var icon = dom.icon;
var format = require('../format.js');
var router = require('../router.js');
var player = require('../player.js');
var walkData = require('../walk-data.js');

var element = document.getElementById('screen-point');
var title = element.querySelector('h1');
var content = element.querySelector('.content');

var shown = null; // { id, index, point, info, parts }

element.querySelector('.back').addEventListener('click', function () { router.back('/app/rando/' + shown.id + '/carte'); });

function play() {
    if (player.isCurrent(shown.id, shown.index) && player.isPlaying()) return player.pause();
    player.play(shown.id, shown.index, shown.point, shown.info.title).catch(function (err) {
        if (err.name !== 'AbortError') console.error(err);
        update();
    });
}

function createPlayer() {
    var parts = {
        play: h('button', { type: 'button', class: 'btn play', onclick: play }),
        place: h('input', {
            type: 'range', min: 0, max: 100, value: 0, step: 1, 'aria-label': 'Place dans le son',
            oninput: function (event) { player.seek(+event.target.value); }
        }),
        time: h('span', { class: 'player__time' }),
        left: h('span', { class: 'player__time' }),
        error: h('p', { class: 'action__text', role: 'status', hidden: true }, 'Le son n’a pas pu être lu. Vérifiez votre réseau, ou téléchargez la balade.')
    };
    parts.jumps = [-player.JUMP, player.JUMP].map(function (seconds) {
        return h('button', {
            type: 'button',
            class: 'button',
            onclick: function () { player.jump(seconds); }
        }, icon(seconds < 0 ? 'rewind' : 'forward'), (seconds < 0 ? 'Recul ' : 'Avance ') + Math.abs(seconds) + '\u00a0s');
    });
    parts.element = h('div', { class: 'player' },
        parts.play,
        parts.error,
        h('div', { class: 'player__bar' }, parts.time, parts.place, parts.left),
        h('div', { class: 'player__jumps' }, parts.jumps)
    );
    return parts;
}

function update() {
    if (!shown || !shown.parts || element.hidden) return;
    var parts = shown.parts;
    var isCurrent = player.isCurrent(shown.id, shown.index);
    var isPlaying = isCurrent && player.isPlaying();
    var duration = isCurrent ? player.getDuration() : 0;
    var time = isCurrent ? player.getTime() : 0;
    if (parts.isPlaying !== isPlaying) {
        parts.isPlaying = isPlaying;
        dom.fill(parts.play, [icon(isPlaying ? 'pause' : 'play'), isPlaying ? 'Pause' : 'Écouter']);
    }
    parts.error.hidden = !(isCurrent && player.hasFailed());
    parts.place.disabled = !isCurrent;
    parts.jumps.forEach(function (button) { button.disabled = !isCurrent; });
    parts.place.max = Math.ceil(duration) || 100;
    parts.place.value = time;
    parts.place.setAttribute('aria-valuetext', format.time(time) + ' sur ' + format.time(duration));
    parts.time.textContent = isCurrent ? format.time(time) : '';
    parts.left.textContent = duration ? '-' + format.time(duration - time) : '';
}

function createImage(id, image, i, name) {
    var address = walkData.getFileAddress(id, 'images', image.path);
    // The place of the picture is kept before it arrives
    return h('img', { src: address, width: image.width, height: image.height, loading: i ? 'lazy' : null, decoding: 'async', alt: name + ', image ' + (i + 1) });
}

function createLinks(walk) {
    var links = [[-1, 'Point précédent'], [1, 'Point suivant']].map(function (way) {
        var next = walk.track.order[walk.track.getNumber(shown.index) + way[0]];
        if (next === undefined) return h('span');
        return h('button', {
            type: 'button', class: 'button',
            // Not one more page in the history: the way back is the map
            onclick: function () { router.go('/app/rando/' + shown.id + '/point/' + next, { isReplaced: true }); }
        }, way[1]);
    });
    return h('div', { class: 'player__jumps' }, links);
}

async function show(id, number) {
    var index = Number(number);
    shown = { id: id, index: index };
    title.textContent = '';
    content.textContent = '';
    try {
        var results = await Promise.all([walkData.loadInfo(id), walkData.load(id)]);
        if (shown.id !== id || shown.index !== index) return;
        var walk = results[1];
        var point = walk.points[index];
        if (!point) return router.go('/app/rando/' + id + '/', { isReplaced: true });
        shown.info = results[0];
        shown.point = point;
        title.textContent = point.title;
        document.title = point.title + ' | Découverto';
        if (point.sound) {
            shown.parts = createPlayer();
            player.prepare(id, point.sound);
        }
        var images = point.images || [];
        dom.fill(content, [
            shown.parts && shown.parts.element,
            images.length > 0 && h('div', { class: 'images' }, images.map(function (image, i) { return createImage(id, image, i, point.title); })),
            !point.sound && !images.length && h('p', null, 'Ce point n’a ni son ni image.'),
            h('a', { class: 'button button--wide', href: '/app/rando/' + id + '/carte', onclick: goToMap }, icon('map'), 'Voir la carte'),
            walk.points.length > 1 && createLinks(walk)
        ]);
        update();
    } catch (err) {
        console.error(err);
        title.textContent = 'Point introuvable';
        dom.fill(content, [
            h('p', { class: 'action__text' }, 'Pas de réseau, et cette balade n’est pas sur votre téléphone.'),
            h('a', { class: 'btn', href: '/app/' }, 'Voir mes balades')
        ]);
    }
}

// The map is often the page before
function goToMap(event) {
    if (!history.state || !/\/carte$/.test(history.state.from || '')) return;
    event.preventDefault();
    history.back();
}

player.on(update);

module.exports = { element: element, title: 'Point', show: show };
