// The map of the walks: one marker per walk, or one for a group of near walks when the map shows a large area,
// bubble and route on click, bubble hidden while dragging, choice of the background. It loads by itself when the visitor gets near it: OpenLayers is heavy.
// Bundled in the script of each page that shows it.
var addBackgrounds = require('./backgrounds.js');
var createRouteStyle = require('./route-style.js');
var loadOpenLayers = require('./load-ol.js');
var createNumberMarker = require('./number-marker.js');

// A walk shown from the list: first its surroundings, then its route
var WALK_ZOOM = 13;
var ROUTE_ZOOM = 15;
// Around them, in pixels. BUBBLE_GAP: from the start of the walk to the bottom of its bubble
var MARGIN = 20;
var MARGIN_TOP = 65;
var BUBBLE_GAP = 46;
// Below this zoom, the markers closer than GROUP_SIZE pixels are grouped
var GROUP_ZOOM = 12;
var GROUP_SIZE = 38;
// Around the visitor
var AROUND_ZOOM = 11;

function createMap(target, backgroundButtons, walks, on, links) {
    var ol = window.ol;
    var markerStyle = new ol.style.Style({
        image: new ol.style.Icon({ anchor: [0.5, 35], anchorXUnits: 'fraction', anchorYUnits: 'pixels', opacity: 0.75, src: '/images/marker_icon.png' })
    });
    var groupStyles = {};
    function createGroupStyle(count) {
        if (!groupStyles[count]) {
            groupStyles[count] = new ol.style.Style({
                image: createNumberMarker({ text: String(count), radius: count < 10 ? 13 : count < 100 ? 16 : 20, fill: '#dc3133', colour: '#fff', edge: '#fff', size: 14 })
            });
        }
        return groupStyles[count];
    }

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
        features.set(walk.id, feature);
    });
    var markers = new ol.source.Vector({ features: Array.from(features.values()) });
    var route = new ol.source.Vector();
    // The walk that is shown stays out of the groups
    var shown = new ol.source.Vector();
    var shownWalk = null;
    var groups = new ol.source.Cluster({
        distance: GROUP_SIZE,
        source: markers,
        geometryFunction: function (feature) { return feature === shownWalk ? null : feature.getGeometry(); }
    });
    var visitor = new ol.source.Vector();

    var center = ol.proj.fromLonLat(barycentre);
    var view = new ol.View({ center: center, zoom: 8 });

    target.innerHTML = '';
    var map = new ol.Map({
        target: target,
        logo: false,
        layers: [
            new ol.layer.Vector({ source: route, style: createRouteStyle() }),
            new ol.layer.Vector({
                source: groups,
                style: function (group) {
                    var count = group.get('features').length;
                    // From close, several walks can still have the same start: one marker, and a walk at each click
                    return count > 1 && groups.getDistance() ? createGroupStyle(count) : markerStyle;
                }
            }),
            new ol.layer.Vector({ source: shown, style: markerStyle }),
            new ol.layer.Vector({
                source: visitor,
                style: new ol.style.Style({
                    image: new ol.style.Circle({ radius: 8, fill: new ol.style.Fill({ color: '#168ff9' }), stroke: new ol.style.Stroke({ color: '#fff', width: 3 }) })
                })
            })
        ],
        view: view,
        controls: ol.control.defaults({ attribution: false }).extend([new ol.control.Attribution({ collapsible: false })])
    });

    var bubble = document.createElement('div');
    bubble.className = 'popover';
    bubble.innerHTML = '<h3>Balade</h3><a></a>';
    if (links.isNewTab) {
        bubble.lastChild.target = '_blank';
        bubble.lastChild.rel = 'noopener';
    }
    var popup = new ol.Overlay({ element: bubble, positioning: 'bottom-center', offset: [0, -46] });
    map.addOverlay(popup);
    // The wheel zooms over the bubble too: OpenLayers keeps its events away from the map
    bubble.addEventListener('wheel', function (event) {
        event.preventDefault();
        map.getViewport().dispatchEvent(new WheelEvent('wheel', event));
    });

    // The walks of the marker at this place. The centre of the marker is a hole in its image: a click there counts too
    function findWalks(pixel) {
        function getWalks(feature) { return feature.get('features') || (feature.get('title') && [feature]); }
        return map.forEachFeatureAtPixel(pixel, getWalks) || map.forEachFeatureAtPixel(pixel, getWalks, { hitTolerance: 6 });
    }

    function setShownWalk(feature) {
        if (feature === shownWalk) return;
        shownWalk = feature;
        shown.clear();
        if (feature) shown.addFeature(feature);
        groups.refresh();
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
        var distance = view.getZoom() < GROUP_ZOOM ? GROUP_SIZE : 0;
        if (groups.getDistance() !== distance) groups.setDistance(distance);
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
        setShownWalk(null);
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
        setShownWalk(feature);
        bubble.lastChild.href = links.getAddress(id);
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
        var found = findWalks(event.pixel);
        if (!found) {
            // The bubble stays, only the route goes away
            route.clear();
            select(undefined);
            return;
        }
        if (found.length > 1 && groups.getDistance()) {
            // A group opens: like a zoom of the visitor, which the list follows
            var extent = ol.extent.createEmpty();
            found.forEach(function (feature) { ol.extent.extend(extent, feature.getGeometry().getExtent()); });
            view.fit(extent, { size: map.getSize(), padding: [60, 40, 40, 40], maxZoom: GROUP_ZOOM + 1, duration: 250 });
            return;
        }
        var feature = found[(found.indexOf(features.get(selected)) + 1) % found.length];
        setView(function () { view.setCenter(feature.getGeometry().getCoordinates()); });
        open(feature, function (extent) { view.fit(extent, { size: map.getSize(), maxZoom: view.getZoom() }); });
    });
    map.on('pointermove', function (event) {
        if (event.dragging) {
            bubble.style.display = 'none';
            return;
        }
        map.getTargetElement().style.cursor = findWalks(event.pixel) ? 'pointer' : '';
    });

    var backgrounds = addBackgrounds(map, backgroundButtons, { setView: setView, selected: links.background });

    // The element can change its size, or be hidden for a while: the map then keeps the last size that it had
    if (window.ResizeObserver) {
        new ResizeObserver(function () { if (target.clientWidth && target.clientHeight) map.updateSize(); }).observe(target);
    }

    return {
        // ids of the walks to show, or null for all of them. isFixed: the map does not move
        show: function (ids, isFixed) {
            unselect();
            var wanted = ids ? ids.map(function (id) { return features.get(id); }).filter(Boolean) : Array.from(features.values());
            markers.clear(true);
            markers.addFeatures(wanted);
            if (isFixed) return;
            setView(function () {
                if (ids && wanted.length) {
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
        // Shows where the visitor is, with what is around. Without position: forgets it
        setVisitor: function (position) {
            visitor.clear();
            if (!position) return;
            var place = ol.proj.fromLonLat([position.longitude, position.latitude]);
            visitor.addFeature(new ol.Feature(new ol.geom.Point(place)));
            setView(function () {
                view.setCenter(place);
                view.setZoom(AROUND_ZOOM);
            });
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
        },
        setBackground: backgrounds.select
    };
}

// target: element of the map; backgroundButtons: element with the buttons that change the background, or null;
// getWalks: function that returns the promise of [{ id, title, dist, latitude, longitude }]
// on.move(isOwn): the map has moved, by itself (isOwn) or by the visitor; on.select(id): a walk is shown, or none
// links.getAddress(id): address of a walk; links.isNewTab: opens it in another tab; links.background: first background
module.exports = function (target, backgroundButtons, getWalks, on, links) {
    var map;
    var isAsked = false;
    var waiting = null; // what to show when the map is loaded
    var waitingWalk = null;
    var waitingVisitor = null;
    links = Object.assign({ getAddress: function (id) { return '/rando/' + id; }, isNewTab: true }, links);
    on = Object.assign({ move: function () {}, select: function () {} }, on);

    function load() {
        if (isAsked) return;
        isAsked = true;
        Promise.all([getWalks(), loadOpenLayers()]).then(function (results) {
            map = createMap(target, backgroundButtons, results[0], on, links);
            if (waiting) map.show(waiting);
            if (waitingVisitor) map.setVisitor(waitingVisitor);
            if (waitingWalk) map.focus(waitingWalk);
        }).catch(function (err) {
            console.error(err);
            isAsked = false; // to try again when the map is asked for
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
        setVisitor: function (position) {
            waitingVisitor = position;
            if (map) map.setVisitor(position);
        },
        getVisible: function () { return map.getVisible(); },
        getView: function () { return map ? map.getView() : null; },
        setView: function (last) { map.setView(last); },
        setBackground: function (id) {
            links.background = id;
            if (map) map.setBackground(id);
        }
    };
};
