// The service worker of the app: it answers for the network, so that the app opens and works without it.
// scripts/build.mjs makes public/app/sw.js of it, with the list of the files of the app and a hash of their content:
// any change of these files changes this script, and browsers then install the new version
var VERSION = __VERSION__;
var FILES = __FILES__;

var PAGE = '/app/';
var SHELL = 'coquille-' + VERSION;
var DATA = 'donnees';
var LIST = '/rando/liste.json';

function isShell(name) {
    return name.indexOf('coquille-') === 0;
}

// The browser keeps scripts for days: they are asked for again here
async function install() {
    var cache = await caches.open(SHELL);
    await Promise.all(FILES.map(async function (file) {
        var res = await fetch(file, { cache: 'reload' });
        if (!res.ok) throw new Error(file + ': ' + res.status);
        // Anything else stored as the page would replace the app until the next version
        if (file === PAGE && !/^text\/html/.test(res.headers.get('Content-Type'))) throw new Error(file + ' is not a page');
        await cache.put(file, res);
    }));
    // The app is useful without it: this one can fail
    await updateList().catch(console.error);
}

async function updateList() {
    var res = await fetch(LIST, { cache: 'no-cache' });
    if (!res.ok) throw new Error(LIST + ': ' + res.status);
    await (await caches.open(DATA)).put(LIST, res.clone());
    return res;
}

self.addEventListener('install', function (event) { event.waitUntil(install()); });

self.addEventListener('activate', function (event) {
    event.waitUntil((async function () {
        // Only the old versions of the app: never the walks of the visitor
        var names = await caches.keys();
        await Promise.all(names.filter(function (name) { return isShell(name) && name !== SHELL; }).map(function (name) { return caches.delete(name); }));
        await self.clients.claim();
    })());
});

// The page has asked for it: the new version does not wait for all the windows to be closed
self.addEventListener('message', function (event) {
    if (event.data === 'mettre-a-jour') self.skipWaiting();
});

// path: without ?v=..., since this cache only holds the files of one version
async function answerShell(path, request) {
    var res = await (await caches.open(SHELL)).match(path, { ignoreVary: true });
    return res || fetch(request);
}

// The last list at once, then the new one for the next time
async function answerList(event) {
    var known = await (await caches.open(DATA)).match(LIST, { ignoreVary: true });
    if (!known) return updateList();
    event.waitUntil(updateList().catch(function () {}));
    return known;
}

// The copy of the phone, in the oldest cache of the walk: it is the complete one while a new version is downloaded
async function answerWalk(path, request) {
    var prefix = 'balade/' + path.split('/')[2] + '/';
    var names = (await caches.keys()).filter(function (name) { return name.indexOf(prefix) === 0; });
    for (var i = 0; i < names.length; i++) {
        var res = await (await caches.open(names[i])).match(path, { ignoreVary: true });
        if (res) return res;
    }
    return fetch(request);
}

self.addEventListener('fetch', function (event) {
    var request = event.request;
    var url = new URL(request.url);
    // The parts of a sound, and the downloads of the app, are for the server
    if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('Range') || request.headers.has('X-Telechargement')) return;
    if (request.mode === 'navigate') {
        if (url.pathname.indexOf(PAGE) === 0) event.respondWith(answerShell(PAGE, request));
    } else if (url.pathname === LIST) {
        event.respondWith(answerList(event));
    } else if (url.pathname.indexOf('/walks/') === 0) {
        event.respondWith(answerWalk(url.pathname, request));
    } else if (FILES.indexOf(url.pathname) !== -1) {
        event.respondWith(answerShell(url.pathname, request));
    }
});
