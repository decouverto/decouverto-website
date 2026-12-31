// Downloads whole walks: their route, their elevations, their sounds, their map and their pictures.
// Each copy has its own cache, tiles included: to delete a walk is to delete its cache.
// A new version of a walk goes to another cache, and replaces the first one only once it is complete
var mapSources = require('../shared/map-sources.js');
var store = require('./store.js');
var settings = require('./settings.js');
var tilesOf = require('./tiles.js');
var walkData = require('./walk-data.js');
var wakeLock = require('./wake-lock.js');

// Requests at the same time: the servers of the maps are run by volunteers
var PARALLEL = 4;
var ATTEMPTS = 3;
// Milliseconds before the second attempt, then twice as long each time
var DELAY = 1000;
// When a server asks to wait without saying how long, and the longest wait that is accepted
var BUSY_DELAY = 10000;
var MAX_BUSY_DELAY = 60000;
// The server of the map is given up after so many failures in a row
var MAX_FAILURES = 8;
var TILE_TIMEOUT = 30000;
var FILE_TIMEOUT = 300000;
// More tiles than that: the visitor confirms
var MANY_TILES = 1000;
// Zoom of the sample of each map
var SAMPLE_ZOOM = 15;
// The service worker lets these requests go to the server
var HEADER = { 'X-Telechargement': '1' };

var listeners = [];
// id -> { name, progress, message, missing, isAuto }: what is not in the store
var states = new Map();
var updates = new Set();
// id -> the background that the visitor has asked for, until its download begins
var newMaps = new Map();
var plans = new Map();
var queue = [];
var running = null;

function notify(id) {
    listeners.forEach(function (listener) { listener(id); });
}

function setState(id, state) {
    if (state) states.set(id, state);
    else states.delete(id);
    notify(id);
}

function wait(ms, signal) {
    return new Promise(function (resolve, reject) {
        var timer = setTimeout(resolve, ms);
        signal.addEventListener('abort', function () {
            clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
        }, { once: true });
    });
}

function getPrefix(id) {
    return 'balade/' + id + '/';
}

/* What there is to download */

// In bytes, about
function getWeight(background, tile) {
    return mapSources[background].weights[tile[0] - tilesOf.MIN_ZOOM] * 1024;
}

function getTileAddress(background, tile) {
    return mapSources[background].offline
        .replace('{a-c}', 'abc'[(tile[1] + tile[2]) % 3]).replace('{z}', tile[0]).replace('{x}', tile[1]).replace('{y}', tile[2]);
}

// Nothing is downloaded here, except the route: the size is shown on the button
async function createPlan(id, background) {
    var results = await Promise.all([
        fetch('/rando/' + id + '/fichiers.json', { cache: 'no-store' }),
        walkData.load(id),
        walkData.loadInfo(id)
    ]);
    if (!results[0].ok) throw Object.assign(new Error('fichiers.json: ' + results[0].status), { status: results[0].status });
    var list = await results[0].json();
    var tiles = tilesOf.getTiles(results[1].itinerary, results[2].km);
    var bytes = list.files.reduce(function (sum, file) { return sum + file.size; }, 0);
    function count(folder) { return list.files.filter(function (file) { return file.url.indexOf('/' + folder + '/') !== -1; }).length; }
    return {
        id: id,
        info: results[2],
        version: list.version,
        background: background,
        files: list.files,
        tiles: tiles,
        hasElevation: list.files.some(isElevation),
        sounds: count('sounds'),
        images: count('images'),
        bytes: tiles.reduce(function (sum, tile) { return sum + getWeight(background, tile); }, bytes),
        isLarge: tiles.length > MANY_TILES
    };
}

function isElevation(file) {
    return file.url.slice(-15) === '/elevation.json';
}

function getPlan(id, background) {
    var key = id + '/' + background;
    if (!plans.has(key)) {
        var promise = createPlan(id, background);
        plans.set(key, promise);
        promise.catch(function () { plans.delete(key); });
    }
    return plans.get(key);
}

/* One request, tried again when it fails */

async function fetchOnce(url, options, timeout, signal) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeout);
    function stop() { controller.abort(); }
    signal.addEventListener('abort', stop);
    try {
        var res = await fetch(url, Object.assign({ signal: controller.signal }, options));
        if (!res.ok) {
            throw Object.assign(new Error(url + ': ' + res.status), { status: res.status, retryAfter: parseInt(res.headers.get('Retry-After'), 10) });
        }
        // Read to the end before it is kept: a request that is cut never leaves half a file
        return await res.blob();
    } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
    }
}

async function fetchBlob(job, url, options, timeout) {
    var delay = DELAY;
    for (var attempt = 1; ; attempt++) {
        while (job.busyUntil > Date.now()) await wait(job.busyUntil - Date.now(), job.signal);
        try {
            return await fetchOnce(url, options, timeout, job.signal);
        } catch (err) {
            if (job.signal.aborted) throw new DOMException('Aborted', 'AbortError');
            if (attempt >= ATTEMPTS || err.status === 404 || err.status === 403 || err.status === 410) throw err;
            if (err.status === 429 || err.status === 503) {
                // All the requests wait, not only this one
                job.busyUntil = Date.now() + Math.min(MAX_BUSY_DELAY, err.retryAfter > 0 ? err.retryAfter * 1000 : BUSY_DELAY * attempt);
            } else {
                await wait(delay, job.signal);
                delay *= 2;
            }
        }
    }
}

async function keep(job, key, blob) {
    await job.cache.put(key, new Response(blob, { headers: { 'Content-Type': blob.type || 'application/octet-stream', 'Content-Length': String(blob.size) } }));
    job.present.add(key);
    job.next.bytes += blob.size;
}

/* The three kinds of things to download */

async function downloadFile(job, file) {
    var last = job.lastFiles && await job.lastFiles.match(file.url);
    if (last) return keep(job, file.url, await last.blob());
    var blob = await fetchBlob(job, file.url, { cache: 'reload', headers: HEADER }, FILE_TIMEOUT);
    // The walk is being replaced on the server
    if (blob.size !== file.size) throw new Error(file.url + ': ' + blob.size + ' instead of ' + file.size);
    await keep(job, file.url, blob);
}

async function downloadTile(job, tile) {
    var z = tile[0], x = tile[1], y = tile[2];
    var key = walkData.getTileKey(job.plan.background, z, x, y);
    // An update takes again the map that is already on the phone
    var last = job.lastTiles && await job.lastTiles.match(key);
    if (last) return keep(job, key, await last.blob());
    var url = getTileAddress(job.plan.background, tile);
    try {
        var blob = await fetchBlob(job, url, { credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' }, TILE_TIMEOUT);
        if (!blob.size || blob.type.indexOf('image/') !== 0) throw new Error(url + ': ' + blob.type);
        await keep(job, key, blob);
    } catch (err) {
        // The server has no map there: the less detailed one is enlarged
        if (err.status !== 404 && err.status !== 410) throw err;
        job.absent.add(key);
    }
}

// Older walks have no elevations yet: the server creates them, with the help of another service that can be down.
// The walk is complete without them
async function downloadElevation(job) {
    var key = '/walks/' + job.plan.id + '/elevation.json';
    if (job.present.has(key)) return true;
    try {
        // The page of the walk asks for them too: it is the same request
        var data = await Promise.race([walkData.loadElevation(job.plan.id), wait(TILE_TIMEOUT, job.signal)]);
        if (!data) throw new Error('No elevations');
        await keep(job, key, new Blob([JSON.stringify(data)], { type: 'application/json' }));
        return true;
    } catch (err) {
        if (isFull(err)) throw err;
        if (err.name !== 'AbortError') console.error(err);
        return false;
    }
}

function isFull(err) {
    return err.name === 'QuotaExceededError';
}

// Runs the tasks, a few at the same time. Returns those that failed
async function runAll(job, tasks) {
    var failed = [];
    var inARow = 0;
    var position = 0;
    async function work() {
        while (position < tasks.length) {
            var task = tasks[position++];
            // Too many failures: the rest is not even tried
            if (inARow >= MAX_FAILURES) {
                failed.push(task);
                continue;
            }
            try {
                await task.run();
                inARow = 0;
            } catch (err) {
                if (err.name === 'AbortError' || isFull(err)) throw err;
                console.error(err);
                failed.push(task);
                inARow++;
            }
            if (!task.isDone) {
                task.isDone = true;
                job.done += task.weight;
                showProgress(job);
            }
        }
    }
    var workers = [];
    for (var i = 0; i < PARALLEL; i++) workers.push(work());
    await Promise.all(workers);
    return failed;
}

function showProgress(job) {
    var percent = Math.min(99, Math.floor(job.done / job.total * 100));
    if (percent === job.percent) return;
    job.percent = percent;
    job.next.progress = percent / 100;
    if (percent % 5 === 0) store.save(job.record).catch(console.error);
    setState(job.plan.id, { name: 'running', progress: percent / 100 });
}

/* One walk, from the beginning or from where it stopped */

// present: what is already on the phone, in bytes
async function checkSpace(plan, present) {
    if (!navigator.storage || !navigator.storage.estimate) return;
    var estimate = await navigator.storage.estimate();
    var free = estimate.quota - estimate.usage;
    if (free < plan.bytes * 1.1 - present) throw Object.assign(new Error('Not enough space'), { name: 'QuotaExceededError', free: free, needed: plan.bytes });
}

// Just after the network comes back, the first requests can still fail
async function insist(get, signal) {
    for (var attempt = 1; ; attempt++) {
        try {
            return await get();
        } catch (err) {
            if (err.status || attempt >= ATTEMPTS || !navigator.onLine) throw err;
            await wait(DELAY * attempt, signal);
        }
    }
}

async function run(id, controller) {
    var record = store.get(id);
    var asked = newMaps.get(id);
    // A walk keeps its background when it is updated or resumed
    var background = asked || (record && (record.next || record.current) ? (record.next || record.current).background : settings.getDownloadBackground());
    if (!mapSources[background] || !mapSources[background].offline) background = settings.getDownloadBackground();
    plans.delete(id + '/' + background); // the version can have changed since the screen was opened
    var plan = await insist(function () { return getPlan(id, background); }, controller.signal);
    if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');

    var started = record && record.next;
    var last = record && record.current;
    var isResumed = !!started && !asked && started.version === plan.version && started.background === background;
    var isNewMap = !!asked || !!(started && started.isNewMap);
    var name = isResumed ? started.cache : getPrefix(id) + plan.version + '/' + background;
    // The same map again: the last copy stays complete until the end
    if (isNewMap && last && last.cache === name) name += '/' + Date.now().toString(36);
    if (!isResumed) await clean(id, last && last.cache); // what an older download has left
    await checkSpace(plan, isResumed ? record.next.bytes : 0);
    // Asks the browser not to delete the walks when the phone is full. The answer does not change anything here
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(console.error);

    record = Object.assign({ id: id, current: null }, record, { info: plan.info });
    if (!isResumed) {
        record.next = { cache: name, version: plan.version, background: background, maxZoom: tilesOf.getMaxZoom(plan.info.km), bytes: 0, progress: 0, isNewMap: isNewMap };
    }
    await store.save(record);
    newMaps.delete(id);

    var cache = await caches.open(name);
    var job = {
        plan: plan,
        record: record,
        next: record.next,
        cache: cache,
        // What is taken from the last copy instead of the network
        lastTiles: last && last.background === background && !isNewMap ? await caches.open(last.cache) : null,
        lastFiles: last && last.version === plan.version && isNewMap ? await caches.open(last.cache) : null,
        present: new Set((await cache.keys()).map(function (request) { return new URL(request.url).pathname; })),
        absent: new Set(),
        signal: controller.signal,
        busyUntil: 0,
        total: 0,
        done: 0,
        percent: -1
    };

    function createFileTask(file) {
        return { key: file.url, weight: job.lastFiles ? 0 : file.size, run: function () { return downloadFile(job, file); } };
    }
    var isImage = function (file) { return file.url.indexOf('/images/') !== -1; };
    // The route and the sounds first, then the map, and the pictures, which can be heavy, at the end:
    // the walk can start without waiting for them
    var steps = [
        plan.files.filter(function (file) { return !isImage(file); }).map(createFileTask),
        plan.tiles.map(function (tile) {
            return { key: walkData.getTileKey(background, tile[0], tile[1], tile[2]), weight: getWeight(background, tile), isTile: true, run: function () { return downloadTile(job, tile); } };
        }),
        plan.files.filter(isImage).map(createFileTask)
    ];
    var left = steps.map(function (tasks) {
        return tasks.filter(function (task) {
            job.total += task.weight;
            if (!job.present.has(task.key)) return true;
            job.done += task.weight;
            return false;
        });
    });
    showProgress(job);

    var elevation = plan.hasElevation ? Promise.resolve(true) : downloadElevation(job);
    elevation.catch(function () {}); // read below
    var failed = [];
    for (var i = 0; i < left.length; i++) failed = failed.concat(await runAll(job, left[i]));
    var hasElevation = await elevation;
    if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');

    if (failed.length) {
        await store.save(record);
        var tiles = failed.filter(function (task) { return task.isTile; }).length;
        setState(id, { name: 'incomplete', progress: job.next.progress, missingTiles: tiles, missingFiles: failed.length - tiles });
        return;
    }

    // Everything is there: the new copy replaces the last one
    record.current = {
        cache: name,
        version: plan.version,
        background: background,
        maxZoom: record.next.maxZoom,
        bytes: record.next.bytes,
        tiles: plan.tiles.length,
        sounds: plan.sounds,
        images: plan.images,
        hasElevation: hasElevation
    };
    record.next = null;
    await store.save(record);
    if (last && last.cache !== name) await caches.delete(last.cache);
    updates.delete(id);
    walkData.forget(id);
    setState(id, null);
}

async function runNext() {
    if (running || !queue.length) return;
    var id = queue.shift();
    var controller = new AbortController();
    running = { id: id, controller: controller };
    setState(id, { name: 'running', progress: getSavedProgress(id) });
    wakeLock.hold('download');
    try {
        await run(id, controller);
    } catch (err) {
        await fail(id, controller, err);
    }
    running = null;
    if (!queue.length) wakeLock.release('download');
    if (controller.after) await controller.after();
    notify(id);
    runNext();
}

async function fail(id, controller, err) {
    var record = store.get(id);
    if (record && record.next) await store.save(record).catch(console.error);
    var state = { name: 'interrupted', progress: getSavedProgress(id) };
    if (controller.after) return setState(id, null); // cancelled by the visitor
    if (controller.isOffline || !navigator.onLine) {
        state.reason = 'offline';
        state.isAuto = true;
    } else if (isFull(err)) {
        state.reason = 'full';
        state.free = err.free;
        state.needed = err.needed;
    } else {
        state.reason = err.status === 503 ? 'busy' : err.status === 404 ? 'removed' : 'error';
        state.isAuto = !err.status; // no answer: the network is probably too weak
        console.error(err);
    }
    setState(id, state);
}

function getSavedProgress(id) {
    var record = store.get(id);
    return record && record.next ? record.next.progress : 0;
}

function start(id) {
    if (running && running.id === id || queue.indexOf(id) !== -1) return;
    queue.push(id);
    setState(id, { name: 'waiting', progress: getSavedProgress(id) });
    runNext();
}

// Deletes every cache of a walk, except one
async function clean(id, except) {
    var names = await caches.keys();
    await Promise.all(names.map(function (name) {
        return name.indexOf(getPrefix(id)) === 0 && name !== except ? caches.delete(name) : null;
    }));
}

// Stops the download of this walk, then calls after()
function stop(id, after) {
    queue = queue.filter(function (item) { return item !== id; });
    if (!running || running.id !== id) return after();
    running.controller.after = after;
    running.controller.abort();
    return null;
}

window.addEventListener('offline', function () {
    if (!running) return;
    running.controller.isOffline = true;
    running.controller.abort();
});

window.addEventListener('online', function () {
    states.forEach(function (state, id) { if (state.isAuto) start(id); });
});

module.exports = {
    on: function (listener) { listeners.push(listener); },
    // { name, progress, ... }. name: absent, waiting, running, interrupted, incomplete, ready.
    // isReady: a complete copy can be used, even while a new version is downloaded
    getState: function (id) {
        var record = store.get(id);
        var isReady = !!(record && record.current);
        var state = states.get(id);
        // Started before the app was closed
        if (!state && record && record.next) state = { name: 'interrupted', reason: 'closed', progress: record.next.progress };
        return Object.assign({
            name: isReady ? 'ready' : 'absent',
            isReady: isReady,
            hasUpdate: updates.has(id),
            isNewMap: newMaps.has(id) || !!(record && record.next && record.next.isNewMap)
        }, state);
    },
    isRunning: function () { return !!running; },
    // What a download would take, for the background of the settings: { bytes, sounds, images, tiles, isLarge, background }
    getPlan: function (id) { return getPlan(id, settings.getDownloadBackground()); },
    start: start,
    // The maps that this walk can have on the phone: [{ background, bytes, sample: address of an image, isLarge }]
    getMaps: async function (id) {
        var walk = await walkData.load(id);
        var tiles = tilesOf.getTiles(walk.itinerary, (await walkData.loadInfo(id)).km);
        return settings.BACKGROUNDS.filter(function (background) { return mapSources[background].offline; }).map(function (background) {
            return {
                background: background,
                bytes: tiles.reduce(function (sum, tile) { return sum + getWeight(background, tile); }, 0),
                sample: getTileAddress(background, tilesOf.getTile(walk.itinerary[0], SAMPLE_ZOOM)),
                isLarge: tiles.length > MANY_TILES
            };
        });
    },
    // Downloads the map of a walk again, with this background. The sounds and the pictures stay
    changeMap: function (id, background) {
        newMaps.set(id, background);
        start(id);
    },
    // Gives up what is not complete. The last complete copy stays
    cancel: function (id) {
        return stop(id, async function () {
            newMaps.delete(id);
            var record = store.get(id);
            if (record) {
                record.next = null;
                await clean(id, record.current && record.current.cache);
                if (record.current) await store.save(record);
                else await store.remove(id);
            }
            setState(id, null);
        });
    },
    remove: function (id) {
        return stop(id, async function () {
            newMaps.delete(id);
            if (store.get(id)) await store.remove(id);
            await clean(id);
            updates.delete(id);
            walkData.forget(id);
            setState(id, null);
        });
    },
    // Asks the server whether the walk has changed since its download, and gets the elevations that were missing
    check: async function (id) {
        var record = store.get(id);
        if (!record || !record.current || record.next || !navigator.onLine) return;
        var res = await fetch('/rando/' + id + '/fichiers.json', { cache: 'no-store' });
        if (!res.ok) return; // removed from the site, or being replaced: the copy of the phone stays
        var list = await res.json();
        if (list.version !== record.current.version) {
            updates.add(id);
            notify(id);
        } else if (!record.current.hasElevation) {
            var data = await walkData.loadElevation(id);
            var cache = await caches.open(record.current.cache);
            await cache.put('/walks/' + id + '/elevation.json', new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
            record.current.hasElevation = true;
            await store.save(record);
            notify(id);
        }
    }
};
