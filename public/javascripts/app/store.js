// The walks of the phone, in IndexedDB, with a copy in memory: screens read it without waiting.
// { id, info, current, next }
//   info     what the list of the walks knows: { title, km, dist, sectorName, themeName, type, description, latitude, longitude }
//   current  the complete copy, or null: { cache, version, background, maxZoom, bytes, tiles, sounds, images, hasElevation }
//   next     the copy that is being downloaded, or null: { cache, version, background, maxZoom, bytes, progress, isNewMap }
//            isNewMap: the visitor has asked for another map, the rest is taken from the current copy
// The files themselves are in Cache Storage, in the cache whose name is `cache`
var NAME = 'decouverto';
var STORE = 'balades';

var records = new Map();
var database = null;

function toPromise(request) {
    return new Promise(function (resolve, reject) {
        request.onsuccess = function () { resolve(request.result); };
        request.onerror = function () { reject(request.error); };
    });
}

function openDatabase() {
    var request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = function () { request.result.createObjectStore(STORE, { keyPath: 'id' }); };
    return toPromise(request);
}

function getStore(mode) {
    return database.transaction(STORE, mode).objectStore(STORE);
}

module.exports = {
    // Without storage (private window of some browsers), the app works, but nothing can be downloaded
    open: async function () {
        try {
            database = await openDatabase();
            (await toPromise(getStore('readonly').getAll())).forEach(function (record) { records.set(record.id, record); });
        } catch (err) {
            console.error(err);
        }
    },
    isAvailable: function () { return !!database && 'caches' in window; },
    get: function (id) { return records.get(id) || null; },
    all: function () {
        return Array.from(records.values()).sort(function (a, b) { return a.info.title.localeCompare(b.info.title, 'fr'); });
    },
    save: function (record) {
        records.set(record.id, record);
        return toPromise(getStore('readwrite').put(record));
    },
    remove: function (id) {
        records.delete(id);
        return toPromise(getStore('readwrite').delete(id));
    }
};
