// The only player of the app: the sound goes on from one screen to the next
var store = require('./store.js');
var settings = require('./settings.js');
var walkData = require('./walk-data.js');

var JUMP = 15;
// Seconds between two savings of the place in the sound
var SAVING = 3;

var audio = new Audio();
var listeners = [];
// What is in the player: { id, index, title, sound, walkTitle }
var current = null;
var savedTime = 0;
// The last sounds read from the phone: 'id/name' -> promise of { url, isBlob }
var ready = new Map();

function notify() {
    listeners.forEach(function (listener) { listener(); });
}

// The sound of the phone is given to the player in one piece: Safari asks for sounds in parts,
// which a service worker cannot answer well
async function findSound(id, name) {
    var address = walkData.getFileAddress(id, 'sounds', name);
    var record = store.get(id);
    var copies = record ? [record.current, record.next].filter(Boolean) : [];
    for (var i = 0; i < copies.length; i++) {
        var res = await (await caches.open(copies[i].cache)).match(address);
        if (res) return { url: URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: 'audio/mpeg' })), isBlob: true };
    }
    return { url: address, isBlob: false };
}

function prepare(id, name) {
    var key = id + '/' + name;
    if (!ready.has(key)) {
        ready.set(key, findSound(id, name));
        if (ready.size > 3) {
            var oldest = ready.keys().next().value;
            ready.get(oldest).then(function (sound) { if (sound.isBlob && audio.src !== sound.url) URL.revokeObjectURL(sound.url); });
            ready.delete(oldest);
        }
    }
    return ready.get(key);
}

function saveTime() {
    if (!current) return;
    savedTime = audio.currentTime;
    settings.updateProgress(current.id, { sound: { point: current.index, time: audio.ended ? 0 : audio.currentTime } });
}

function showOnLockScreen() {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.walkTitle,
        album: 'Découverto',
        artwork: [{ src: '/icons/512.png', sizes: '512x512', type: 'image/png' }]
    });
}

function setHandler(name, handler) {
    try {
        navigator.mediaSession.setActionHandler(name, handler);
    } catch (err) {
        // This browser does not have this button
    }
}

function jump(seconds) {
    if (!current) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + seconds));
    saveTime();
    notify();
}

audio.addEventListener('timeupdate', function () {
    if (Math.abs(audio.currentTime - savedTime) > SAVING) saveTime();
    notify();
});
['play', 'pause', 'loadedmetadata', 'waiting', 'playing', 'error'].forEach(function (name) { audio.addEventListener(name, notify); });
audio.addEventListener('pause', saveTime);
audio.addEventListener('ended', function () {
    saveTime();
    notify();
});
// The phone can close the app without another word
window.addEventListener('pagehide', saveTime);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') saveTime(); });
if ('mediaSession' in navigator) {
    setHandler('play', function () { audio.play(); });
    setHandler('pause', function () { audio.pause(); });
    setHandler('seekbackward', function () { jump(-JUMP); });
    setHandler('seekforward', function () { jump(JUMP); });
}

module.exports = {
    JUMP: JUMP,
    on: function (listener) { listeners.push(listener); },
    prepare: prepare,
    getCurrent: function () { return current; },
    isCurrent: function (id, index) { return !!current && current.id === id && current.index === index; },
    isPlaying: function () { return !!current && !audio.paused; },
    hasFailed: function () { return !!audio.error; },
    getTime: function () { return audio.currentTime; },
    getDuration: function () { return isFinite(audio.duration) ? audio.duration : 0; },
    // point: a point of the walk that has a sound
    play: async function (id, index, point, walkTitle) {
        if (!module.exports.isCurrent(id, index) || audio.error) {
            var sound = await prepare(id, point.sound);
            audio.pause();
            current = { id: id, index: index, title: point.title, sound: point.sound, walkTitle: walkTitle };
            audio.src = sound.url;
            var progress = settings.getProgress(id);
            // Where the visitor stopped the last time
            if (progress && progress.sound && progress.sound.point === index && progress.sound.time > 2) audio.currentTime = progress.sound.time;
            showOnLockScreen();
        } else if (audio.ended) {
            audio.currentTime = 0;
        }
        settings.startWalk(id, walkTitle);
        var heard = settings.getProgress(id).heard;
        if (heard.indexOf(index) === -1) settings.updateProgress(id, { heard: heard.concat(index) });
        notify();
        await audio.play();
    },
    pause: function () { audio.pause(); },
    jump: jump,
    seek: function (time) {
        audio.currentTime = time;
        saveTime();
        notify();
    },
    close: function () {
        audio.pause();
        current = null;
        audio.removeAttribute('src');
        notify();
    }
};
