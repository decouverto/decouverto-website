// The backgrounds of the maps: OpenTopoMap, OpenStreetMap, and the map and the photos of the IGN (Géoplateforme,
// open data without key). Their addresses are in map-sources.js, the buttons in views/includes/map-backgrounds.ejs.
//
// The maps of the IGN stop at the borders of France: a few kilometres further they have no path or forest any more,
// then white areas or no tile at all. They are therefore cut along the border, and OpenStreetMap is drawn around
// them. It is only loaded when the border is in view.
//
// public/data/france.json: mainland France and Corsica, 600 m wider and simplified, made from
// https://github.com/gregoiredavid/france-geojson
var mapSources = require('./map-sources.js');

var DEFAULT = 'topo';

var france;

// The promise of the border, or of null if it cannot be loaded: the maps of the IGN are then not cut
function loadFrance() {
    if (!france) {
        france = fetch('/data/france.json').then(function (res) {
            if (!res.ok) throw new Error('france.json: ' + res.status);
            return res.json();
        }).then(createBorder).catch(function (err) {
            console.error(err);
            return null;
        });
    }
    return france;
}

function createBorder(json) {
    var ol = window.ol;
    var geometry = new ol.format.GeoJSON().readGeometry(json, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' });
    var lines = geometry.getPolygons().map(function (polygon) {
        return new ol.geom.LineString(polygon.getLinearRing(0).getCoordinates());
    });
    return {
        geometry: geometry,
        touches: function (extent) { return geometry.intersectsExtent(extent); },
        // One corner is in France, and no border goes through the extent
        contains: function (extent) {
            return geometry.intersectsCoordinate([extent[0], extent[1]])
                && !lines.some(function (line) { return line.intersectsExtent(extent); });
        }
    };
}

function createSources() {
    var sources = {};
    Object.keys(mapSources).forEach(function (id) {
        var from = mapSources[id];
        sources[id] = {
            maxZoom: from.viewZoom,
            isIgn: from.isIgn,
            fallback: from.fallback,
            source: new window.ol.source.XYZ({ url: from.online, maxZoom: from.maxZoom, attributions: [from.credit] })
        };
    });
    return sources;
}

// map: a map without background; group: element that holds the buttons, or null
// options.selected: the first background
// options.route: extent of the only walk of the map. If it is abroad, the maps of the IGN are not offered
// options.setView(change): calls change, which zooms out to the last zoom of the new background
// Returns { select(id) }
module.exports = function (map, group, options) {
    var ol = window.ol;
    var view = map.getView();
    var backgrounds = createSources();
    var buttons = group ? Array.from(group.querySelectorAll('[data-background]')) : [];
    var world = new ol.layer.Tile();
    var ign = new ol.layer.Tile({ visible: false });
    var border = null;
    var current; // what the map shows
    var asked; // the last button used
    options = Object.assign({ setView: function (change) { change(); } }, options);

    map.getLayers().insertAt(0, world);
    map.getLayers().insertAt(1, ign);

    var invisible = new ol.style.Style({ fill: new ol.style.Fill({ color: 'rgba(0,0,0,0)' }) });
    ign.on('precompose', function (event) {
        event.context.save();
        if (!border) return;
        event.context.beginPath();
        event.vectorContext.setStyle(invisible);
        event.vectorContext.drawGeometry(border.geometry); // leaves its path in the canvas
        event.context.clip();
    });
    ign.on('postcompose', function (event) { event.context.restore(); });

    // Each layer is only shown, and loaded, where it is useful
    function update() {
        var size = map.getSize();
        if (!current.isIgn || !size) return;
        var extent = view.calculateExtent(size);
        ign.setVisible(!border || border.touches(extent));
        world.setVisible(!border || !!current.isDown || !border.contains(extent));
    }

    function show(background) {
        current = background;
        if (background.isIgn) {
            ign.setSource(background.source);
            world.setSource(backgrounds.osm.source);
            update();
        } else {
            world.setSource(background.source);
            world.setVisible(true);
            ign.setVisible(false);
        }
        if (view.getZoom() > background.maxZoom) options.setView(function () { view.setZoom(background.maxZoom); });
        view.setMaxZoom(background.maxZoom);
    }

    function select(id) {
        asked = id;
        buttons.forEach(function (button) { button.setAttribute('aria-pressed', button.dataset.background === id); });
        if (!backgrounds[id].isIgn) return show(backgrounds[id]);
        loadFrance().then(function (result) {
            border = result;
            if (border) ign.setExtent(border.geometry.getExtent());
            if (asked === id) show(backgrounds[id]); // unless another one was chosen in the meantime
        });
    }

    // If a tile of France is missing, OpenStreetMap is visible behind. Abroad, it is normal
    [backgrounds.photos, backgrounds.plan].forEach(function (background) {
        background.source.on('tileloaderror', function (event) {
            if (background.isDown || !border) return;
            if (!border.contains(background.source.getTileGrid().getTileCoordExtent(event.tile.getTileCoord()))) return;
            background.isDown = true;
            if (background === current) update();
        });
    });

    Object.keys(backgrounds).forEach(function (id) {
        if (!backgrounds[id].fallback) return;
        backgrounds[id].source.on('tileloaderror', function () {
            if (navigator.onLine && asked === id) select(backgrounds[id].fallback);
        });
    });

    buttons.forEach(function (button) {
        button.addEventListener('click', function () { select(button.dataset.background); });
    });
    map.on('moveend', update);
    // The parts of the map that failed without network are asked for again
    window.addEventListener('online', function () { if (current) current.source.refresh(); });
    select(backgrounds[options.selected] ? options.selected : DEFAULT);

    if (options.route) {
        loadFrance().then(function (result) {
            if (!result || result.touches(options.route)) return;
            buttons.forEach(function (button) { button.hidden = !!backgrounds[button.dataset.background].isIgn; });
        });
    }

    return { select: select };
};
