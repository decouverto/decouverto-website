// What the app knows of a walk. The service worker answers with the copy of the phone when there is one
var walksData = require('../shared/walks-data.js');
var store = require('./store.js');
var createTrack = require('./track.js');

// The last walks read: their screens open at once
var KEPT = 6;
var walks = new Map();
var elevations = new Map();

async function getJSON(url) {
    var res = await fetch(url);
    if (!res.ok) {
        var err = new Error(url + ': ' + res.status);
        err.status = res.status;
        throw err;
    }
    return res.json();
}

// Keeps the promise of a value, unless it fails
function remember(map, id, load) {
    if (!map.has(id)) {
        var promise = load();
        promise.catch(function () { if (map.get(id) === promise) map.delete(id); });
        map.set(id, promise);
        if (map.size > KEPT) map.delete(map.keys().next().value);
    }
    return map.get(id);
}

// "/app/cartes/topo/14/8500/5600.png": the name of a part of the map in the copy of a walk
function getTileKey(background, z, x, y) {
    return '/app/cartes/' + background + '/' + z + '/' + x + '/' + y + '.png';
}

module.exports = {
    getTileKey: getTileKey,
    getFileAddress: function (id, folder, name) {
        return '/walks/' + id + '/' + folder + '/' + encodeURIComponent(name.split('/').pop());
    },
    // { itinerary, points, track }
    load: function (id) {
        return remember(walks, id, async function () {
            var walk = await getJSON('/walks/' + id + '/index.json');
            walk.track = createTrack(walk);
            return walk;
        });
    },
    // The points with their elevation. Asking for them also creates them on the server, when they do not exist yet
    loadElevation: function (id) {
        return remember(elevations, id, async function () {
            var record = store.get(id);
            if (record && record.current && record.current.hasElevation) return getJSON('/walks/' + id + '/elevation.json');
            var data = await getJSON('/api/walks/' + id + '/elevation');
            return Array.isArray(data) ? data : data.itinerary;
        });
    },
    // The title and the figures of a walk: from the phone, or from the list
    loadInfo: async function (id) {
        var record = store.get(id);
        if (record) return record.info;
        var walk = (await walksData.load()).walks.find(function (item) { return item.id === id; });
        if (!walk) throw Object.assign(new Error('Unknown walk: ' + id), { status: 404 });
        var info = {};
        ['title', 'km', 'dist', 'sectorName', 'themeName', 'type', 'description', 'latitude', 'longitude'].forEach(function (name) { info[name] = walk[name]; });
        return info;
    },
    forget: function (id) {
        walks.delete(id);
        elevations.delete(id);
    }
};
