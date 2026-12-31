// The background of the map of a walk: the copy of the phone, or the server of the chosen map
var mapSources = require('../shared/map-sources.js');
var settings = require('./settings.js');
var store = require('./store.js');
var walkData = require('./walk-data.js');
var MIN_ZOOM = require('./tiles.js').MIN_ZOOM;

var SIZE = 256;

// Part of a less detailed tile, enlarged: around the downloaded area, the map gets blurred instead of white
async function enlarge(blob, depth, x, y) {
    var image = await createImageBitmap(blob);
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    var parts = Math.pow(2, depth);
    var side = image.width / parts;
    canvas.getContext('2d').drawImage(image, (x % parts) * side, (y % parts) * side, side, side, 0, 0, SIZE, SIZE);
    return new Promise(function (resolve) { canvas.toBlob(resolve); });
}

async function readTile(cache, background, z, x, y) {
    for (var depth = 0; z - depth >= MIN_ZOOM; depth++) {
        var parts = Math.pow(2, depth);
        var res = await cache.match(walkData.getTileKey(background, z - depth, Math.floor(x / parts), Math.floor(y / parts)));
        if (res) return depth ? enlarge(await res.blob(), depth, x, y) : res.blob();
    }
    return null;
}

// copy: { cache, background, maxZoom }
function createOffline(copy) {
    var opening = caches.open(copy.cache);
    return new window.ol.source.XYZ({
        url: '/app/cartes/{z}/{x}/{y}',
        minZoom: MIN_ZOOM,
        maxZoom: copy.maxZoom,
        transition: 0, // these images are already here: no fade
        attributions: [mapSources[copy.background].credit],
        tileLoadFunction: async function (tile, address) {
            var image = tile.getImage();
            var place = address.split('/').slice(-3).map(Number);
            try {
                var blob = await readTile(await opening, copy.background, place[0], place[1], place[2]);
                if (!blob) throw new Error('No map here');
                var url = URL.createObjectURL(blob);
                var release = function () { URL.revokeObjectURL(url); };
                image.addEventListener('load', release);
                image.addEventListener('error', release);
                image.src = url;
            } catch (err) {
                image.src = 'data:,'; // an error for the map, which leaves this part empty
            }
        }
    });
}

function createOnline(id, onError) {
    var source = new window.ol.source.XYZ({ url: mapSources[id].online, maxZoom: mapSources[id].maxZoom, attributions: [mapSources[id].credit] });
    if (onError) source.on('tileloaderror', onError);
    return source;
}

// Puts the right background under the map of a walk, again each time that the network comes or goes.
// Returns { update, stop }
module.exports = function (map, id) {
    var ol = window.ol;
    var layer = new ol.layer.Tile();
    var shown = null;
    var isDown = false; // the chosen server refuses to answer
    map.getLayers().insertAt(0, layer);

    // { key, create } of the best background for now
    function choose() {
        var record = store.get(id);
        var chosen = settings.get('background');
        var isOnlineOnly = !mapSources[chosen].offline;
        if (isOnlineOnly && isDown) chosen = mapSources[chosen].fallback;
        function online() {
            return {
                key: chosen,
                create: function () {
                    return createOnline(chosen, mapSources[chosen].fallback && function () {
                        if (!navigator.onLine || isDown) return;
                        isDown = true;
                        update();
                    });
                }
            };
        }
        function offline(copy) {
            return { key: copy.cache, create: function () { return createOffline(copy); } };
        }
        if (isOnlineOnly && !isDown && navigator.onLine) return online();
        if (record && record.current) return offline(record.current);
        if (navigator.onLine) return online();
        if (record && record.next) return offline(record.next);
        return null;
    }

    function update() {
        var choice = choose();
        var key = choice && choice.key;
        if (key === shown) {
            if (navigator.onLine && layer.getSource()) layer.getSource().refresh();
            return;
        }
        shown = key;
        layer.setSource(choice ? choice.create() : null);
    }

    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
    return {
        update: update,
        stop: function () {
            window.removeEventListener('online', update);
            window.removeEventListener('offline', update);
        }
    };
};
