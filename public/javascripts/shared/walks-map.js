// The map of the walks: one marker per walk, bubble and route on click, bubble hidden while dragging,
// change of background. It loads by itself when the visitor gets near it: OpenLayers is heavy.
// Bundled in the script of each page that shows it.
var loadScript = require('./load-script.js');

var MAX_ZOOM = 20;
var MAX_ZOOM_TOPO = 15;
// A walk shown from the list: first its surroundings, then its route
var WALK_ZOOM = 13;
var ROUTE_ZOOM = 15;
// Around them, in pixels. BUBBLE_GAP: from the start of the walk to the bottom of its bubble
var MARGIN = 20;
var MARGIN_TOP = 65;
var BUBBLE_GAP = 46;

function loadStyles() {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/stylesheets/ol.css';
    // Before the styles of the page, which adjust it
    document.head.insertBefore(link, document.head.firstChild);
}

function createMap(target, tileButton, walks, on) {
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
    // The wheel zooms over the bubble too: OpenLayers keeps its events away from the map
    bubble.addEventListener('wheel', function (event) {
        event.preventDefault();
        map.getViewport().dispatchEvent(new WheelEvent('wheel', event));
    });

    // The centre of the marker is a hole in its image: a click there counts too
    function findMarker(pixel) {
        function hasTitle(feature) { return feature.get('title') && feature; }
        return map.forEachFeatureAtPixel(pixel, hasTitle) || map.forEachFeatureAtPixel(pixel, hasTitle, { hitTolerance: 6 });
    }

    // The last view that the page has set: any other one comes from the visitor
    var ownView;
    function getKey() {
        return view.getCenter().join() + ' ' + view.getResolution();
    }
    function setView(change) {
        change();
        ownView = getKey();
    }
    setView(function () {});
    map.on('moveend', function () {
        var isOwn = getKey() === ownView;
        if (!isOwn) ownView = null; // the visitor may come back to the same view
        on.move(isOwn);
    });

    var selected;
    function select(id) {
        selected = id;
        on.select(id);
    }
    function unselect() {
        select(undefined);
        route.clear();
        popup.setPosition(undefined);
    }

    // The closest view where the route and the bubble above its start are whole, under the button of the page
    function fitWithBubble(extent, start) {
        var size = map.getSize();
        var width = size[0] - 2 * MARGIN;
        var height = size[1] - MARGIN - MARGIN_TOP;
        for (var zoom = ROUTE_ZOOM; zoom >= view.getMinZoom(); zoom--) {
            view.setZoom(zoom);
            var resolution = view.getResolution();
            var half = bubble.offsetWidth / 2 * resolution;
            var left = Math.min(extent[0], start[0] - half);
            var right = Math.max(extent[2], start[0] + half);
            var top = Math.max(extent[3], start[1] + (bubble.offsetHeight + BUBBLE_GAP) * resolution);
            if ((right - left) / resolution > width || (top - extent[1]) / resolution > height) continue;
            view.setCenter([(left + right) / 2, (top + extent[1] + (MARGIN_TOP - MARGIN) * resolution) / 2]);
            return;
        }
    }

    // The bubble and the route of a walk. showRoute(extent) places the map on the route
    function open(feature, showRoute) {
        var id = feature.get('id');
        route.clear();
        select(id);
        bubble.lastChild.href = '/rando/' + id;
        bubble.lastChild.textContent = feature.get('title');
        bubble.style.display = '';
        popup.setPosition(feature.getGeometry().getCoordinates());
        fetch('/walks/' + id + '/index.json').then(function (res) { return res.json(); }).then(function (walk) {
            if (selected !== id) return; // another walk was chosen in the meantime
            var points = walk.itinerary.map(function (point) { return [point.longitude, point.latitude]; });
            var line = new ol.geom.LineString(points.concat([points[0]]));
            line.transform('EPSG:4326', 'EPSG:3857');
            route.addFeature(new ol.Feature(line));
            // Unless the visitor has already moved the map
            if (ownView) setView(function () { showRoute(route.getExtent()); });
        }).catch(function () { /* the link in the bubble works without the route */ });
    }

    map.on('click', function (event) {
        var feature = findMarker(event.pixel);
        if (!feature) {
            // The bubble stays, only the route goes away
            route.clear();
            select(undefined);
            return;
        }
        setView(function () { view.setCenter(feature.getGeometry().getCoordinates()); });
        open(feature, function (extent) { view.fit(extent, { size: map.getSize(), maxZoom: view.getZoom() }); });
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
        if (topo && view.getZoom() > MAX_ZOOM_TOPO) setView(function () { view.setZoom(MAX_ZOOM_TOPO); });
        view.setMaxZoom(topo ? MAX_ZOOM_TOPO : MAX_ZOOM);
    });

    return {
        // ids of the walks to show, or null for all of them. isFixed: the map does not move
        show: function (ids, isFixed) {
            unselect();
            var shown = ids ? ids.map(function (id) { return features.get(id); }).filter(Boolean) : Array.from(features.values());
            markers.clear(true);
            markers.addFeatures(shown);
            if (isFixed) return;
            setView(function () {
                if (ids && shown.length) {
                    view.fit(markers.getExtent(), { size: map.getSize(), padding: [60, 40, 30, 40], maxZoom: 13 });
                } else if (!ids) {
                    view.setCenter(center);
                    view.setZoom(8);
                }
            });
        },
        // Shows one of these walks, with its route
        focus: function (id) {
            var feature = features.get(id);
            if (!feature) return;
            setView(function () {
                view.setCenter(feature.getGeometry().getCoordinates());
                view.setZoom(WALK_ZOOM);
            });
            open(feature, function (extent) { fitWithBubble(extent, feature.getGeometry().getCoordinates()); });
        },
        // ids of the walks that start in the visible part of the map
        getVisible: function () {
            return new Set(markers.getFeaturesInExtent(view.calculateExtent(map.getSize())).map(function (feature) { return feature.get('id'); }));
        },
        getView: function () {
            return { center: view.getCenter(), resolution: view.getResolution() };
        },
        // Goes back to a view given by getView
        setView: function (last) {
            unselect();
            setView(function () {
                view.setCenter(last.center);
                view.setResolution(last.resolution);
            });
        }
    };
}

// target: element of the map; tileButton: button that changes the background;
// getWalks: function that returns the promise of [{ id, title, dist, latitude, longitude }]
// on.move(isOwn): the map has moved, by itself (isOwn) or by the visitor; on.select(id): a walk is shown, or none
module.exports = function (target, tileButton, getWalks, on) {
    var map;
    var isAsked = false;
    var waiting = null; // what to show when the map is loaded
    var waitingWalk = null;
    on = Object.assign({ move: function () {}, select: function () {} }, on);

    function load() {
        if (isAsked) return;
        isAsked = true;
        loadStyles();
        Promise.all([getWalks(), window.ol || loadScript('/javascripts/ol.js')]).then(function (results) {
            map = createMap(target, tileButton, results[0], on);
            if (waiting) map.show(waiting);
            if (waitingWalk) map.focus(waitingWalk);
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
        show: function (ids, isFixed) {
            waiting = ids;
            waitingWalk = null;
            if (map) map.show(ids, isFixed);
        },
        focus: function (id) {
            waitingWalk = id;
            if (map) map.focus(id);
            else load();
        },
        getVisible: function () { return map.getVisible(); },
        getView: function () { return map ? map.getView() : null; },
        setView: function (last) { map.setView(last); }
    };
};
