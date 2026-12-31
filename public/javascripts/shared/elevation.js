// The elevation profile of a walk: its figures, and its drawing in SVG
var distanceBetweenPoints = require('distance-between-points');

// From the flattest parts of the walk to its steepest ones: the share of the walk where each colour ends
var COLOURS = [[0.4, '#2e9e4b'], [0.5, '#9dbb1e'], [0.7, '#f2b705'], [0.9, '#f07d12'], [1, '#dc3133']];
var HEIGHT = 200;
var MARGIN = { top: 20, right: 14, bottom: 30, left: 46 };
var SVG = 'http://www.w3.org/2000/svg';

function movingAverage(values, size) {
    return values.map(function (_, i) {
        var part = values.slice(Math.max(0, i - Math.floor(size / 2)), Math.min(values.length, i + Math.ceil(size / 2)));
        return part.reduce(function (sum, value) { return sum + value; }, 0) / part.length;
    });
}

// Some points have no elevation: they take the one of the point before, or of the first one that has it
function fillGaps(points) {
    var first = points.find(function (point) { return point.elevation !== null && point.elevation !== undefined; });
    if (!first) return null;
    var last = first.elevation;
    return points.map(function (point) {
        if (point.elevation !== null && point.elevation !== undefined) last = point.elevation;
        return last;
    });
}

// The colour of each part of the route, after its rank among all the slopes of the walk
function colourSlopes(distances, elevations) {
    var slopes = [];
    for (var i = 1; i < elevations.length; i++) {
        var length = distances[i] - distances[i - 1];
        slopes.push(length > 0 ? Math.abs((elevations[i] - elevations[i - 1]) / length) : 0);
    }
    var limits = slopes.slice().sort(function (a, b) { return a - b; });
    limits = COLOURS.map(function (colour) { return limits[Math.min(limits.length - 1, Math.floor(colour[0] * limits.length))]; });
    return slopes.map(function (slope) {
        var rank = limits.findIndex(function (limit) { return slope <= limit; });
        return COLOURS[rank === -1 ? COLOURS.length - 1 : rank][1];
    });
}

// data: the points with their elevation, as an array (the file of the walk) or as { itinerary } (the API of the site).
// Returns null when no elevation is known. Distances are in kilometres, elevations in metres
function compute(data) {
    var points = Array.isArray(data) ? data : data && data.itinerary;
    if (!points || points.length < 2) return null;
    var elevations = fillGaps(points);
    if (!elevations) return null;

    var total = 0;
    var distances = points.map(function (point, i) {
        if (i) total += distanceBetweenPoints(points[i - 1], point) / 1000;
        return total;
    });
    elevations = movingAverage(elevations, elevations.length < 30 ? 5 : 30);
    return {
        points: points,
        distances: distances,
        elevations: elevations,
        colours: colourSlopes(distances, elevations),
        total: total,
        min: Math.min.apply(null, elevations),
        max: Math.max.apply(null, elevations)
    };
}

// The point of the profile that is the closest to a distance
function findIndex(profile, distance) {
    var low = 0;
    var high = profile.distances.length - 1;
    while (high - low > 1) {
        var middle = (low + high) >> 1;
        if (profile.distances[middle] < distance) low = middle;
        else high = middle;
    }
    return distance - profile.distances[low] < profile.distances[high] - distance ? low : high;
}

// No more than one point for each pixel: a route can have thousands of them
function thin(profile, width) {
    var kept = [];
    var last = -1;
    profile.distances.forEach(function (distance, i) {
        var pixel = Math.round(distance / (profile.total || 1) * width);
        if (pixel === last && i !== profile.distances.length - 1) return;
        last = pixel;
        kept.push(i);
    });
    return kept;
}

// 1, 2 or 5 times a power of ten: about `count` steps in the range
function getStep(range, count) {
    var power = Math.pow(10, Math.floor(Math.log10(range / count)));
    return [1, 2, 5, 10].map(function (n) { return n * power; }).find(function (step) { return range / step <= count; });
}

function create(name, attributes, text) {
    var element = document.createElementNS(SVG, name);
    Object.keys(attributes).forEach(function (key) { element.setAttribute(key, attributes[key]); });
    if (text !== undefined) element.textContent = text;
    return element;
}

function describe(profile, i) {
    return Math.round(profile.elevations[i]) + '\u00a0m d’altitude, à ' + profile.distances[i].toFixed(1).replace('.', ',') + '\u00a0km du départ';
}

// Draws the profile in an element, again each time its width changes.
// onSelect(point): the visitor points at this place of the route, or at none (null)
// Returns { setWalker(index) }: where the walker is on the profile, or null
function draw(target, profile, onSelect) {
    var walker = null;
    var selected = null;
    var svg, cursor, walkerDot, label, toX, toY, width;

    function render() {
        width = target.clientWidth;
        if (!width) return;
        var plotWidth = width - MARGIN.left - MARGIN.right;
        var plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
        // A flat walk is a line in the middle
        var range = Math.max(profile.max - profile.min, 10);
        var low = (profile.max + profile.min - range) / 2;
        toX = function (i) { return +(MARGIN.left + profile.distances[i] / (profile.total || 1) * plotWidth).toFixed(1); };
        toY = function (elevation) { return +(MARGIN.top + (1 - (elevation - low) / range) * plotHeight).toFixed(1); };

        svg = create('svg', { width: width, height: HEIGHT, viewBox: '0 0 ' + width + ' ' + HEIGHT, 'class': 'profile', tabindex: 0, role: 'slider', 'aria-label': 'Profil d’altitude', 'aria-valuemin': 0, 'aria-valuemax': +profile.total.toFixed(1), 'aria-valuenow': 0, 'aria-valuetext': 'De ' + Math.round(profile.min) + ' à ' + Math.round(profile.max) + ' mètres' });
        var bottom = HEIGHT - MARGIN.bottom;
        var stepY = getStep(range, 4);
        for (var y = Math.ceil(low / stepY) * stepY; y <= low + range; y += stepY) {
            svg.appendChild(create('path', { d: 'M' + MARGIN.left + ' ' + toY(y) + 'H' + (width - MARGIN.right), 'class': 'profile__grid' }));
            svg.appendChild(create('text', { x: MARGIN.left - 6, y: toY(y) + 4, 'text-anchor': 'end' }, Math.round(y) + ' m'));
        }
        var stepX = getStep(profile.total || 1, Math.max(2, Math.floor(plotWidth / 70)));
        for (var x = 0; x <= profile.total + stepX / 100; x += stepX) {
            var left = +(MARGIN.left + x / (profile.total || 1) * plotWidth).toFixed(1);
            svg.appendChild(create('path', { d: 'M' + left + ' ' + MARGIN.top + 'V' + bottom, 'class': 'profile__grid' }));
            svg.appendChild(create('text', { x: left, y: HEIGHT - 9, 'text-anchor': 'middle' }, String(+x.toFixed(1)).replace('.', ',') + (x ? '' : ' km')));
        }

        // The parts that follow each other with the same colour are a single line
        var kept = thin(profile, plotWidth);
        var path = null;
        kept.forEach(function (i, k) {
            if (!k) return;
            var colour = profile.colours[kept[k - 1]];
            if (!path || path.colour !== colour) {
                path = { colour: colour, d: 'M' + toX(kept[k - 1]) + ' ' + toY(profile.elevations[kept[k - 1]]), element: create('path', { stroke: colour, 'class': 'profile__line' }) };
                svg.appendChild(path.element);
            }
            path.d += 'L' + toX(i) + ' ' + toY(profile.elevations[i]);
            path.element.setAttribute('d', path.d);
        });

        cursor = create('path', { 'class': 'profile__cursor' });
        walkerDot = create('circle', { r: 7, 'class': 'profile__walker' });
        label = create('text', { y: 12, 'text-anchor': 'middle', 'class': 'profile__label' });
        svg.append(cursor, walkerDot, label);
        listen(svg);
        target.textContent = '';
        target.appendChild(svg);
        showWalker();
        showSelected();
    }

    function showWalker() {
        walkerDot.setAttribute('visibility', walker === null ? 'hidden' : 'visible');
        if (walker === null) return;
        walkerDot.setAttribute('cx', toX(walker));
        walkerDot.setAttribute('cy', toY(profile.elevations[walker]));
    }

    function showSelected() {
        cursor.setAttribute('visibility', selected === null ? 'hidden' : 'visible');
        label.textContent = selected === null ? '' : describe(profile, selected);
        if (selected === null) return;
        var x = toX(selected);
        cursor.setAttribute('d', 'M' + x + ' ' + MARGIN.top + 'V' + (HEIGHT - MARGIN.bottom));
        // Around the cursor, but never out of the drawing
        var half = label.getComputedTextLength() / 2;
        label.setAttribute('x', Math.max(half, Math.min(width - half, x)));
        svg.setAttribute('aria-valuenow', profile.distances[selected].toFixed(1));
        svg.setAttribute('aria-valuetext', describe(profile, selected));
    }

    function select(i) {
        if (i === selected) return;
        selected = i;
        showSelected();
        if (onSelect) onSelect(i === null ? null : profile.points[i]);
    }

    function listen(element) {
        function point(event) {
            var x = event.clientX - element.getBoundingClientRect().left;
            var share = (x - MARGIN.left) / (width - MARGIN.left - MARGIN.right);
            select(findIndex(profile, Math.max(0, Math.min(1, share)) * profile.total));
        }
        element.addEventListener('pointerdown', point);
        element.addEventListener('pointermove', point);
        // With a finger, the place stays after the touch: it is read on the map
        element.addEventListener('pointerleave', function (event) { if (event.pointerType === 'mouse') select(null); });
        element.addEventListener('keydown', function (event) {
            var move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
            if (event.key === 'Escape') return select(null);
            if (!move) return;
            event.preventDefault();
            var from = selected === null ? 0 : profile.distances[selected];
            select(findIndex(profile, Math.max(0, Math.min(profile.total, from + move * profile.total / 50))));
        });
    }

    render();
    if (window.ResizeObserver) new ResizeObserver(function () { if (target.clientWidth !== width) render(); }).observe(target);

    return {
        setWalker: function (index) {
            walker = index;
            if (svg) showWalker();
        },
        clear: function () { if (svg) select(null); }
    };
}

// The profile alone, as a line of points [x, y] in a box: y goes down, like in SVG
function getOutline(profile, width, height, count) {
    var range = profile.max - profile.min || 1;
    var points = [];
    for (var k = 0; k <= count; k++) {
        var i = findIndex(profile, k / count * profile.total);
        points.push([+(k / count * width).toFixed(1), +((1 - (profile.elevations[i] - profile.min) / range) * height).toFixed(1)]);
    }
    return points;
}

module.exports = { compute: compute, draw: draw, getOutline: getOutline };
