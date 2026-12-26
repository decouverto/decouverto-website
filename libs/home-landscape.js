// Draws the favourite walks as the landscape of the home page:
// each ridge is the elevation profile of a walk, the hilliest at the back.
var fs = require('fs');
var path = require('path');
var elevation = require('./get-elevation.js');
var format = require('./format.js');

var WIDTH = 1440;
var SAMPLES = 120;
var MAX_RIDGES = 8;
// With fewer favourites, plain hills complete the landscape
var MIN_RIDGES = 4;

// From the back to the front: height of the foot of the ridge, and of the ridge itself
var FEET = [528, 608, 682, 744, 806, 864];
var HEIGHTS = [175, 110, 106, 63, 54, 26];
var MAX_SCALE = 1.1;
// The last one has the colour of the section that follows
var COLORS = {
    4: ['#8a2230', '#1d5230', '#5fb653', '#b8e994'],
    5: ['#8a2230', '#1d5230', '#2a7a3d', '#5fb653', '#b8e994'],
    6: ['#b5272b', '#8a2230', '#1d5230', '#2a7a3d', '#5fb653', '#b8e994'],
    7: ['#b5272b', '#8a2230', '#1d5230', '#24683a', '#388f43', '#5fb653', '#b8e994'],
    8: ['#b5272b', '#9c242d', '#8a2230', '#1d5230', '#24683a', '#388f43', '#5fb653', '#b8e994']
};
var LIGHT_RIDGES = 2;

var MASCOT = { x: 1012, width: 196, height: 192.5 };
var LABEL_DROP = 27;
var LABEL_CHARACTER = 10.2;
var TREE_HEIGHT = 41;
var TREE_WIDTH = 32;

function distance(a, b) {
    var rad = Math.PI / 180;
    var x = (b.longitude - a.longitude) * rad * Math.cos((a.latitude + b.latitude) / 2 * rad);
    return 6371000 * Math.hypot(x, (b.latitude - a.latitude) * rad);
}

// The value between the items of a list, t going from 0 to 1
function at(list, t) {
    var position = t * (list.length - 1);
    var i = Math.min(list.length - 2, Math.floor(position));
    return list[i] + (list[i + 1] - list[i]) * (position - i);
}

// Altitudes at regular distances along the walk
function sample(points) {
    points = points.filter(function (p) { return typeof p.elevation === 'number'; });
    if (points.length < 2) return null;
    var walked = [0];
    for (var i = 1; i < points.length; i++) walked.push(walked[i - 1] + distance(points[i - 1], points[i]));
    var total = walked[walked.length - 1];
    if (!total) return null;

    var next = 1;
    var altitudes = Array.from({ length: SAMPLES }, function (_, i) {
        var target = total * i / (SAMPLES - 1);
        while (next < points.length - 1 && walked[next] < target) next++;
        var step = walked[next] - walked[next - 1] || 1;
        var ratio = Math.min(1, (target - walked[next - 1]) / step);
        return points[next - 1].elevation + (points[next].elevation - points[next - 1].elevation) * ratio;
    });
    return altitudes.map(function (value, i) {
        var before = i ? altitudes[i - 1] : value;
        var after = i < SAMPLES - 1 ? altitudes[i + 1] : value;
        return (before + 2 * value + after) / 4;
    });
}

// Always the same numbers for the same text
function randomFrom(text) {
    var seed = 7;
    for (var i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) % 2147483646 + 1;
    return function () {
        seed = seed * 16807 % 2147483647;
        return seed / 2147483647;
    };
}

// Hills for a walk whose elevations are not known yet, and to complete the landscape
function drawHills(name, range) {
    var random = randomFrom(name);
    var waves = [2, 3, 5, 9, 17, 31].map(function (frequency) {
        return { frequency: frequency * (0.8 + random() * 0.4), phase: random() * 7, height: 1 / Math.pow(frequency, 0.85) };
    });
    var values = Array.from({ length: SAMPLES }, function (_, i) {
        return waves.reduce(function (sum, wave) {
            return sum + wave.height * Math.sin(wave.frequency * Math.PI * i / (SAMPLES - 1) + wave.phase);
        }, 0);
    });
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    return values.map(function (value) { return (value - min) / (max - min) * range; });
}

var requested = new Set();

// As on the page of the walk, unknown elevations are asked for, but the page does not wait for them:
// they are there the next time that it is generated
function requestElevation(id) {
    if (requested.has(id)) return;
    requested.add(id);
    elevation.addElevation(id, function (err) {
        requested.delete(id);
        if (err) console.error('Elevation of ' + id + ': ' + err.message);
    });
}

async function readProfile(walk) {
    var file = path.resolve(__dirname, '../walks', walk.id, 'elevation.json');
    try {
        var altitudes = sample(JSON.parse(await fs.promises.readFile(file, 'utf8')));
        if (altitudes) return altitudes;
    } catch (err) {
        if (err.code === 'ENOENT') requestElevation(walk.id);
        else console.error(file + ': ' + err.message);
    }
    return drawHills(walk.id, Math.max(25, walk.distance / 1000 * 18));
}

function rangeOf(altitudes) {
    return Math.max.apply(null, altitudes) - Math.min.apply(null, altitudes);
}

function smooth(points, radius) {
    return points.map(function (point, i) {
        var sum = 0;
        var weights = 0;
        for (var j = Math.max(0, i - radius); j <= Math.min(points.length - 1, i + radius); j++) {
            var weight = radius + 1 - Math.abs(i - j);
            sum += points[j][1] * weight;
            weights += weight;
        }
        return [point[0], sum / weights];
    });
}

function linePath(points) {
    return 'M' + points[0].join(' ') + 'l' + points.slice(1).map(function (point, i) {
        return (point[0] - points[i][0]) + ' ' + (point[1] - points[i][1]);
    }).join(' ');
}

// Curves through the middles: letters set on straight segments bunch up at each corner
function curvePath(points) {
    var kept = points.filter(function (_, i) { return i % 6 === 0 || i === points.length - 1; });
    var round = function (value) { return +value.toFixed(1); };
    var d = 'M' + round(kept[0][0]) + ' ' + round(kept[0][1]);
    for (var i = 1; i < kept.length - 1; i++) {
        d += 'Q' + [kept[i][0], kept[i][1]].map(round).join(' ') + ' ' +
            [(kept[i][0] + kept[i + 1][0]) / 2, (kept[i][1] + kept[i + 1][1]) / 2].map(round).join(' ');
    }
    return d;
}

function drawTrees(ridge, t, random) {
    if (t < 0.3 || t > 0.9) return [];
    var trees = [];
    for (var n = Math.round(72 - 65 * t); n > 0; n--) {
        var point = ridge.points[Math.floor(random() * (ridge.points.length - 2)) + 1];
        trees.push({ x: point[0], y: point[1] + 3, scale: +(1.7 * t - 0.34 + random() * 0.25).toFixed(2) });
    }
    return trees;
}

function labelWidth(ridge) {
    return Math.min(1300, ridge.label.length * LABEL_CHARACTER);
}

// The place on its ridge where the name is hidden the least by the ridges in front and by the mascot.
// A negative room means that a part of it is hidden, by the ridge "cause"
function findPlace(ridges, i, mascot) {
    var ridge = ridges[i];
    var width = labelWidth(ridge);
    // Names start in turn on the left and further on, so that they do not form a column
    var wanted = (ridges.length - 1 - i) % 2 ? 540 : 60;

    var rooms = ridge.curve.map(function (point, k) {
        var baseline = point[1] + LABEL_DROP;
        if (point[0] > mascot.x - 14 && point[0] < mascot.x + mascot.width + 14 && baseline > mascot.y && baseline - 18 < mascot.y + mascot.height) {
            return { room: -99, cause: ridge };
        }
        // On a steep ridge, the name can go over the ridge itself
        var room = { room: Math.min(10, baseline - 18 - ridge.points[k][1]), cause: ridge };
        ridges.slice(i + 1).forEach(function (other) {
            var below = other.points[k][1] - baseline - 6;
            if (below < room.room) room = { room: below, cause: other };
        });
        return room;
    });

    var best = { score: -Infinity };
    for (var x = 30; x + width < WIDTH - 20; x += 10) {
        var worst = { room: Infinity };
        ridge.curve.forEach(function (point, k) {
            if (point[0] >= x - 12 && point[0] <= x + width + 12 && rooms[k].room < worst.room) worst = rooms[k];
        });
        // A place where the whole name shows, the nearest to the wanted one
        var score = (worst.room < 0 ? worst.room - 20 : worst.room) - Math.abs(x - wanted) / 150;
        if (score > best.score) best = { score: score, room: worst.room, cause: worst.cause, x: x };
    }
    return best;
}

function writeLabel(ridges, i, x) {
    var ridge = ridges[i];
    var width = labelWidth(ridge);

    // The trees that would hide it are cut down
    ridges.slice(i + 1).forEach(function (other) {
        other.trees = other.trees.filter(function (tree) {
            var half = TREE_WIDTH / 2 * tree.scale;
            if (tree.x + half < x - 6 || tree.x - half > x + width + 6) return true;
            var top = tree.y - TREE_HEIGHT * tree.scale;
            return ridge.curve.every(function (point) {
                return Math.abs(point[0] - tree.x) > half + 12 || top > point[1] + LABEL_DROP + 8;
            });
        });
    });

    var length = 0;
    var start = 0;
    for (var k = 1; k < ridge.curve.length; k++) {
        length += Math.hypot(ridge.curve[k][0] - ridge.curve[k - 1][0], ridge.curve[k][1] - ridge.curve[k - 1][1]);
        if (ridge.curve[k][0] <= x) start = length;
    }
    ridge.labelStart = (start / length * 100).toFixed(1) + '%';
}

function describe(walk) {
    var title = format.title(walk.title);
    if (title.length > 75) title = title.slice(0, 74).trim() + '…';
    // Some titles already give the distance
    return /\d\s*km\b/i.test(title) ? title : title + ', ' + format.km(walk.distance);
}

function shape(ridge) {
    var min = Math.min.apply(null, ridge.altitudes);
    ridge.points = ridge.altitudes.map(function (altitude, k) {
        return [Math.round(-20 + (WIDTH + 40) * k / (SAMPLES - 1)), Math.round(ridge.foot - (altitude - min) * ridge.scale)];
    });
    ridge.curve = smooth(smooth(ridge.points, 14), 10);
}

// The mascot has both feet on the ground of a ridge in the middle
function placeMascot(ridges) {
    var ground = 0;
    ridges[Math.round(0.6 * (ridges.length - 1))].points.forEach(function (point) {
        if (point[0] >= MASCOT.x + 24 && point[0] <= MASCOT.x + 164) ground = Math.max(ground, point[1]);
    });
    return { x: MASCOT.x, y: +(ground + 3 - MASCOT.height).toFixed(1), width: MASCOT.width, height: MASCOT.height };
}

async function draw(walks) {
    walks = walks.slice(0, MAX_RIDGES);
    var profiles = await Promise.all(walks.map(readProfile));
    var ridges = walks.map(function (walk, i) {
        return { walk: walk, altitudes: profiles[i], range: rangeOf(profiles[i]) };
    }).sort(function (a, b) { return b.range - a.range; });
    while (ridges.length < MIN_RIDGES) {
        ridges.unshift({ altitudes: drawHills('hills ' + ridges.length, 300), range: 300 });
    }

    var last = ridges.length - 1;
    ridges.forEach(function (ridge, i) {
        var t = i / last;
        ridge.foot = at(FEET, t);
        ridge.scale = Math.min(MAX_SCALE, at(HEIGHTS, t) / (ridge.range || 1));
        ridge.label = ridge.walk ? describe(ridge.walk) : '';
        shape(ridge);
    });

    var mascot;
    var places;
    for (var attempts = 0; attempts < 60; attempts++) {
        mascot = placeMascot(ridges);
        places = ridges.map(function (ridge, i) { return ridge.walk ? findPlace(ridges, i, mascot) : null; });
        var hidden = places.find(function (place) { return place && place.room < 0; });
        if (!hidden) break;
        // The ridge that hides the name is flattened a little
        hidden.cause.scale *= 0.8;
        shape(hidden.cause);
    }

    ridges.forEach(function (ridge, i) { ridge.trees = drawTrees(ridge, i / last, randomFrom('trees ' + i)); });
    places.forEach(function (place, i) { if (place) writeLabel(ridges, i, place.x); });

    return {
        mascot: mascot,
        ridges: ridges.map(function (ridge, i) {
            return {
                href: ridge.walk ? '/rando/' + ridge.walk.id : null,
                label: ridge.label,
                labelStart: ridge.labelStart,
                labelPath: ridge.walk ? curvePath(ridge.curve) : null,
                line: linePath(ridge.points),
                trees: ridge.trees,
                color: COLORS[ridges.length][i],
                isLight: i > last - LIGHT_RIDGES,
                isFront: i === last
            };
        })
    };
}

module.exports = { draw: draw, MAX_RIDGES: MAX_RIDGES };
