// Follows the walker on the route: how far they are from the start, and what comes next
var METRES = 111195; // for one degree of latitude
// How much further than the nearest part of the route another one can be, and still be the right one: the route
// can go twice through the same place. In metres
var TOLERANCE = 25;
// A walker can go back a little
var BACK = 60;
// Further than that, the walker is not on the route
var AWAY = 300;
// The next point is not the one where the walker already is
var REACHED = 20;

// walk: { itinerary, points }
module.exports = function (walk) {
    var origin = walk.itinerary[0];
    var scale = Math.cos(origin.latitude * Math.PI / 180);

    function project(place) {
        return [(place.longitude - origin.longitude) * METRES * scale, (place.latitude - origin.latitude) * METRES];
    }

    var route = walk.itinerary.map(project);
    var lengths = [0];
    for (var i = 1; i < route.length; i++) lengths.push(lengths[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));

    function getPlace(along) {
        var i = 1;
        while (i < lengths.length - 1 && lengths[i] < along) i++;
        var a = walk.itinerary[i - 1], b = walk.itinerary[i];
        var share = lengths[i] > lengths[i - 1] ? Math.min(1, (along - lengths[i - 1]) / (lengths[i] - lengths[i - 1])) : 0;
        return { latitude: a.latitude + share * (b.latitude - a.latitude), longitude: a.longitude + share * (b.longitude - a.longitude) };
    }

    // The part of the route where a place is. from: how far the walker was, in metres
    function find(place, from) {
        var p = project(place);
        var parts = [];
        var nearest = Infinity;
        for (var i = 1; i < route.length; i++) {
            var a = route[i - 1], b = route[i];
            var dx = b[0] - a[0], dy = b[1] - a[1];
            var square = dx * dx + dy * dy;
            var t = square ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / square)) : 0;
            var away = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
            if (away > nearest + TOLERANCE) continue;
            nearest = Math.min(nearest, away);
            parts.push({ away: away, along: lengths[i - 1] + t * (lengths[i] - lengths[i - 1]), index: t > 0.5 ? i : i - 1 });
        }
        parts = parts.filter(function (part) { return part.away <= nearest + TOLERANCE; });
        // The first part that is not behind the walker, or the nearest one
        var ahead = parts.filter(function (part) { return part.along >= from - BACK; });
        var first = ahead.reduce(function (best, part) { return !best || part.along < best.along - 2 * TOLERANCE || (part.along < best.along + 2 * TOLERANCE && part.away < best.away) ? part : best; }, null);
        return first || parts.reduce(function (best, part) { return part.away < best.away ? part : best; });
    }

    // How far each point is from the start, and the points in the order of the route: many walks have them in another one
    var stops = walk.points.map(function (point, i) { return i ? find(point.coords, 0).along : 0; });
    var order = walk.points.map(function (point, i) { return i; }).sort(function (a, b) { return stops[a] - stops[b] || a - b; });

    return {
        length: lengths[lengths.length - 1],
        order: order,
        // What the visitor reads: 0 for the start, then 1 for the first point that they meet
        getNumber: function (index) { return order.indexOf(index); },
        // { along, index, away }: metres from the start, point of the route, metres from the route
        find: find,
        isOnRoute: function (part) { return part.away <= AWAY; },
        // { index, away }: the next point, and how many metres of route there are before it. Null after the last one.
        // way: 1 in the direction of the route, -1 for those who walk it the other way round
        getNext: function (along, way) {
            var next = (way < 0 ? order.slice().reverse() : order).find(function (index) { return (stops[index] - along) * way > REACHED; });
            return next === undefined ? null : { index: next, away: Math.abs(stops[next] - along) };
        },
        // Metres in a straight line
        getDistance: function (a, b) {
            var p = project(a), q = project(b);
            return Math.hypot(p[0] - q[0], p[1] - q[1]);
        },
        // A place on the route, and the direction of the next metres (span) from there, in radians from the north
        getDirection: function (along, span) {
            var from = getPlace(along), to = getPlace(along + span);
            var a = project(from), b = project(to);
            return { latitude: from.latitude, longitude: from.longitude, angle: Math.atan2(b[0] - a[0], b[1] - a[1]) };
        }
    };
};
