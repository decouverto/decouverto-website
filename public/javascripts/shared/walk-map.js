// The map of one walk, without its background: its route and its points.
// For the page of the walk, and for the app
var createRouteStyle = require('./route-style.js');

function createLabelStyle(point) {
    var ol = window.ol;
    return new ol.style.Style({
        image: new ol.style.Icon({ anchor: [0.5, 35], anchorXUnits: 'fraction', anchorYUnits: 'pixels', opacity: 0.75, src: '/images/marker_icon.png' }),
        text: new ol.style.Text({
            offsetY: -40,
            font: '14px Calibri,sans-serif',
            fill: new ol.style.Fill({ color: '#e74c3c' }),
            stroke: new ol.style.Stroke({ color: '#fff', width: 2 }),
            text: point.title
        })
    });
}

// target: element of the map; walk: { itinerary, points }
// options.isClosed: the route goes back to its start
// options.colour: colour of the route, black by default
// options.createPointStyle(point, index), options.onPoint(index): a point is touched
// Returns { map, view, extent, line, setCursor(point), refreshPoints() }
module.exports = function (target, walk, options) {
    var ol = window.ol;
    options = Object.assign({ createPointStyle: createLabelStyle }, options);

    function project(point) { return ol.proj.fromLonLat([point.longitude, point.latitude]); }

    var coordinates = walk.itinerary.map(project);
    if (options.isClosed) coordinates.push(coordinates[0]);
    var line = new ol.geom.LineString(coordinates);
    var features = walk.points.map(function (point, i) {
        var feature = new ol.Feature({ geometry: new ol.geom.Point(project(point.coords)), index: i });
        feature.setStyle(options.createPointStyle(point, i));
        return feature;
    });
    var points = new ol.source.Vector({ features: features });
    var cursors = new ol.source.Vector();
    var view = new ol.View({ center: project(walk.points[0].coords), zoom: 14 });
    var map = new ol.Map({
        target: target,
        logo: false,
        layers: [
            new ol.layer.Vector({ source: new ol.source.Vector({ features: [new ol.Feature(line)] }), style: createRouteStyle(options.colour) }),
            new ol.layer.Vector({ source: points }),
            new ol.layer.Vector({
                source: cursors,
                style: new ol.style.Style({ image: new ol.style.Circle({ radius: 9, fill: new ol.style.Fill({ color: '#000080' }), stroke: new ol.style.Stroke({ color: '#fff', width: 3 }) }) })
            })
        ],
        view: view,
        controls: ol.control.defaults({ attribution: false }).extend([new ol.control.Attribution({ collapsible: false })])
    });

    if (options.onPoint) {
        var find = function (pixel) {
            return map.forEachFeatureAtPixel(pixel, function (feature) { return feature.get('index') !== undefined && feature; }, { hitTolerance: 8 });
        };
        map.on('click', function (event) {
            var feature = find(event.pixel);
            if (feature) options.onPoint(feature.get('index'));
        });
        map.on('pointermove', function (event) {
            if (!event.dragging) map.getTargetElement().style.cursor = find(event.pixel) ? 'pointer' : '';
        });
    }

    return {
        map: map,
        view: view,
        line: line,
        project: project,
        // A place of the route that the elevation profile shows, or null
        setCursor: function (point) {
            cursors.clear();
            if (point) cursors.addFeature(new ol.Feature(new ol.geom.Point(project(point))));
        },
        refreshPoints: function () {
            features.forEach(function (feature, i) { feature.setStyle(options.createPointStyle(walk.points[i], i)); });
        }
    };
};
