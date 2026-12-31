// What stays at the bottom of all the screens: the sound that is playing, the state of the network, and the new version
var dom = require('./dom.js');
var h = dom.h;
var icon = dom.icon;
var format = require('./format.js');
var player = require('./player.js');
var downloads = require('./downloads.js');

var dock = document.getElementById('dock');
var sound = document.getElementById('mini-player');
var offline = document.getElementById('offline');
var update = document.getElementById('update');
var screen = null;
var worker = null; // the new version that waits
var parts = null;

function showSound() {
    var current = player.getCurrent();
    var isHidden = !current || (screen === 'point' && location.pathname === '/app/rando/' + current.id + '/point/' + current.index);
    sound.hidden = isHidden;
    if (isHidden) return;
    var key = current.id + '/' + current.index;
    if (!parts || parts.key !== key) {
        parts = { key: key, time: h('span', { class: 'mini__time' }), play: h('button', { type: 'button', class: 'mini__button' }) };
        parts.play.addEventListener('click', function () {
            if (player.isPlaying()) player.pause();
            else player.play(current.id, current.index, current, current.walkTitle).catch(console.error);
        });
        dom.fill(sound, [
            parts.play,
            h('a', { class: 'mini__title', href: '/app/rando/' + current.id + '/point/' + current.index }, current.title),
            parts.time,
            h('button', { type: 'button', class: 'mini__button', 'aria-label': 'Arrêter le son', onclick: player.close }, icon('close'))
        ]);
    }
    var isPlaying = player.isPlaying();
    if (parts.isPlaying !== isPlaying) {
        parts.isPlaying = isPlaying;
        dom.fill(parts.play, icon(isPlaying ? 'pause' : 'play'));
        parts.play.setAttribute('aria-label', isPlaying ? 'Pause' : 'Écouter');
    }
    var duration = player.getDuration();
    parts.time.textContent = duration ? '-' + format.time(duration - player.getTime()) : '';
}

function showNetwork() {
    offline.hidden = navigator.onLine;
    document.documentElement.classList.toggle('is-offline', !navigator.onLine);
}

// Never on the map, nor during a download, which it would stop
function showUpdate() {
    update.hidden = !worker || screen === 'map' || screen === 'point' || downloads.isRunning();
}

update.querySelector('button').addEventListener('click', function () {
    navigator.serviceWorker.addEventListener('controllerchange', function () { location.reload(); });
    worker.postMessage('mettre-a-jour');
});

player.on(showSound);
downloads.on(showUpdate);
window.addEventListener('online', showNetwork);
window.addEventListener('offline', showNetwork);
showNetwork();

// The screens end above it
if (window.ResizeObserver) {
    new ResizeObserver(function () { document.documentElement.style.setProperty('--dock', dock.offsetHeight + 'px'); }).observe(dock);
}

module.exports = {
    setScreen: function (name) {
        screen = name;
        showSound();
        showUpdate();
    },
    offerUpdate: function (waiting) {
        worker = waiting;
        showUpdate();
    }
};
