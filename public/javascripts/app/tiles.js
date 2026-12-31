// The parts of the map to download for a walk: its route, all that it surrounds, and one tile around.
// The shape is the convex hull of the route: a rubber band stretched around it
var MARGIN = 1;
var MIN_ZOOM = 12;

// Position in the world map: x and y from 0 to 1
function project(point) {
    var sin = Math.sin(point.latitude * Math.PI / 180);
    return [point.longitude / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)];
}

function cross(o, a, b) {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

// Andrew's algorithm: the corners of the hull, in order
function getHull(points) {
    var sorted = points.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function getChain(list) {
        var chain = [];
        list.forEach(function (point) {
            while (chain.length > 1 && cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) chain.pop();
            chain.push(point);
        });
        chain.pop();
        return chain;
    }
    var hull = getChain(sorted).concat(getChain(sorted.slice().reverse()));
    return hull.length ? hull : [sorted[0]];
}

// The columns that the hull touches in each row of tiles: a single interval, since it is convex.
// Returns a map: row -> [first column, last column]
function getRows(hull, size) {
    var rows = new Map();
    function add(row, x) {
        var column = Math.floor(x);
        var interval = rows.get(row);
        if (!interval) rows.set(row, [column, column]);
        else rows.set(row, [Math.min(interval[0], column), Math.max(interval[1], column)]);
    }
    hull.forEach(function (corner, i) {
        var next = hull[(i + 1) % hull.length];
        var from = corner[1] <= next[1] ? corner : next;
        var to = from === corner ? next : corner;
        var x1 = from[0] * size, y1 = from[1] * size, x2 = to[0] * size, y2 = to[1] * size;
        for (var row = Math.floor(y1); row <= Math.floor(y2); row++) {
            // The part of this side that is in the row
            var top = Math.max(y1, row), bottom = Math.min(y2, row + 1);
            var slope = y2 > y1 ? (x2 - x1) / (y2 - y1) : 0;
            add(row, y2 > y1 ? x1 + (top - y1) * slope : x1);
            add(row, y2 > y1 ? x1 + (bottom - y1) * slope : x2);
        }
    });
    return rows;
}

function addMargin(rows) {
    var wide = new Map();
    rows.forEach(function (interval, row) {
        for (var near = row - MARGIN; near <= row + MARGIN; near++) {
            var last = wide.get(near);
            var first = interval[0] - MARGIN;
            var end = interval[1] + MARGIN;
            wide.set(near, last ? [Math.min(last[0], first), Math.max(last[1], end)] : [first, end]);
        }
    });
    return wide;
}

// Short walks have one more zoom
function getMaxZoom(km) {
    return km < 5 ? 17 : 16;
}

// All the tiles as [z, x, y], the least detailed first: the map is useful before the end of the download
function getTiles(itinerary, km) {
    var hull = getHull(itinerary.map(project));
    var tiles = [];
    for (var z = MIN_ZOOM; z <= getMaxZoom(km); z++) {
        addMargin(getRows(hull, Math.pow(2, z))).forEach(function (interval, y) {
            for (var x = interval[0]; x <= interval[1]; x++) tiles.push([z, x, y]);
        });
    }
    return tiles;
}

// The tile that holds a point
function getTile(point, z) {
    return [z].concat(project(point).map(function (value) { return Math.floor(value * Math.pow(2, z)); }));
}

module.exports = { getTiles: getTiles, getTile: getTile, getMaxZoom: getMaxZoom, MIN_ZOOM: MIN_ZOOM };
