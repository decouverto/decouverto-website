// The map of the walks: one marker per walk, bubble and route on click, bubble hidden while dragging,
// change of background. It loads by itself when the visitor gets near it: OpenLayers is heavy.
// Bundled in the script of each page that shows it.
var loadScript = require('./load-script.js');

var MAX_ZOOM = 20;
var MAX_ZOOM_TOPO = 15;

function loadStyles() {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/stylesheets/ol.css';
    // Before the styles of the page, which adjust it
    document.head.insertBefore(link, document.head.firstChild);
}

function createMap(target, tileButton, walks) {
    var ol = window.ol;
    var markerStyle = new ol.style.Style({
        image: new ol.style.Icon({ anchor: [0.5, 35], anchorXUnits: 'fraction', anchorYUnits: 'pixels', opacity: 0.75, src: '/images/marker_icon.png' })
    });
    var barycentre = [0, 0];
    var features = new Map();
    walks.forEach(function (walk) {
        barycentre[0] += walk.longitude / walks.length;
        barycentre[1] += walk.latitude / walks.length;
        var feature = new ol.Feature({
            geometry: new ol.geom.Point(ol.proj.fromLonLat([walk.longitude, walk.latitude])),
            id: walk.id,
            title: walk.title + ' (' + walk.dist + ' km)'
        });
        feature.setStyle(markerStyle);
        features.set(walk.id, feature);
    });
    var markers = new ol.source.Vector({ features: Array.from(features.values()) });
    var route = new ol.source.Vector();

    var credit = '© <a href="https://www.openstreetmap.org/copyright">Contributeurs d’OpenStreetMap</a>';
    var plan = new ol.source.OSM({ attributions: [credit] });
    var topoMap = new ol.source.OSM({
        url: 'https://{a-c}.tile.opentopomap.org/{z}/{x}/{y}.png',
        attributions: [credit + ', <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)']
    });
    var background = new ol.layer.Tile({ source: plan });
    var center = ol.proj.fromLonLat(barycentre);
    var view = new ol.View({ center: center, zoom: 8, maxZoom: MAX_ZOOM });

    target.innerHTML = '';
    var map = new ol.Map({
        target: target,
        logo: false,
        layers: [
            background,
            new ol.layer.Vector({ source: route, style: new ol.style.Style({ stroke: new ol.style.Stroke({ color: '#000', width: 5 }) }) }),
            new ol.layer.Vector({ source: markers })
        ],
        view: view,
        controls: ol.control.defaults({ attribution: false }).extend([new ol.control.Attribution({ collapsible: false })])
    });

    var bubble = document.createElement('div');
    bubble.className = 'popover';
    bubble.innerHTML = '<h3>Balade</h3><a target="_blank" rel="noopener"></a>';
    var popup = new ol.Overlay({ element: bubble, positioning: 'bottom-center', offset: [0, -46] });
    map.addOverlay(popup);

    // The centre of the marker is a hole in its image: a click there counts too
    function findMarker(pixel) {
        function hasTitle(feature) { return feature.get('title') && feature; }
        return map.forEachFeatureAtPixel(pixel, hasTitle) || map.forEachFeatureAtPixel(pixel, hasTitle, { hitTolerance: 6 });
    }

    var selected;
    function unselect() {
        selected = undefined;
        route.clear();
        popup.setPosition(undefined);
    }

    map.on('click', function (event) {
        var feature = findMarker(event.pixel);
        if (!feature) {
            // The bubble stays, only the route goes away
            route.clear();
            selected = undefined;
            return;
        }
        route.clear();
        var id = selected = feature.get('id');
        var position = feature.getGeometry().getCoordinates();
        bubble.lastChild.href = '/rando/' + id;
        bubble.lastChild.textContent = feature.get('title');
        bubble.style.display = '';
        popup.setPosition(position);
        view.setCenter(position);
        fetch('/walks/' + id + '/index.json').then(function (res) { return res.json(); }).then(function (walk) {
            if (selected !== id) return; // another marker was clicked in the meantime
            var points = walk.itinerary.map(function (point) { return [point.longitude, point.latitude]; });
            var line = new ol.geom.LineString(points.concat([points[0]]));
            line.transform('EPSG:4326', 'EPSG:3857');
            route.addFeature(new ol.Feature(line));
            view.fit(route.getExtent(), { size: map.getSize(), maxZoom: view.getZoom() });
        }).catch(function () { /* the link in the bubble works without the route */ });
    });
    map.on('pointermove', function (event) {
        if (event.dragging) {
            bubble.style.display = 'none';
            return;
        }
        map.getTargetElement().style.cursor = findMarker(event.pixel) ? 'pointer' : '';
    });

    var topo = false;
    tileButton.addEventListener('click', function () {
        topo = !topo;
        background.setSource(topo ? topoMap : plan);
        if (topo && view.getZoom() > MAX_ZOOM_TOPO) view.setZoom(MAX_ZOOM_TOPO);
        view.setMaxZoom(topo ? MAX_ZOOM_TOPO : MAX_ZOOM);
    });

    return {
        // ids of the walks to show, or null for all of them
        show: function (ids) {
            unselect();
            var shown = ids ? ids.map(function (id) { return features.get(id); }).filter(Boolean) : Array.from(features.values());
            markers.clear(true);
            markers.addFeatures(shown);
            if (ids && shown.length) {
                view.fit(markers.getExtent(), { size: map.getSize(), padding: [60, 40, 30, 40], maxZoom: 13 });
            } else if (!ids) {
                view.setCenter(center);
                view.setZoom(8);
            }
        }
    };
}

// target: element of the map; tileButton: button that changes the background;
// getWalks: function that returns the promise of [{ id, title, dist, latitude, longitude }]
module.exports = function (target, tileButton, getWalks) {
    var map;
    var waiting = null;

    function load() {
        loadStyles();
        Promise.all([getWalks(), window.ol || loadScript('/javascripts/ol.js')]).then(function (results) {
            map = createMap(target, tileButton, results[0]);
            if (waiting) map.show(waiting);
        }).catch(function (err) {
            console.error(err);
            target.innerHTML = '<p class="map-message" role="status">La carte n’a pas pu être chargée. Vérifiez votre connexion et rechargez la page.</p>';
        });
    }

    if (window.IntersectionObserver) {
        var observer = new IntersectionObserver(function (entries) {
            if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
            observer.disconnect();
            load();
        }, { rootMargin: '150px' });
        observer.observe(target);
    } else {
        load();
    }

    return {
        show: function (ids) {
            waiting = ids;
            if (map) map.show(ids);
        }
    };
};
