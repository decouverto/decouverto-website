// The landscape of the home page. Its ridges are always the same: they were drawn once
// from the elevation profiles of the favourite walks. Only the names on them change.
var format = require('./format.js');
var scene = require('../public/data/home-ridges.json');

var WIDTH = 1440;
var LETTER_WIDTH = 10.2;
var LETTER_HEIGHT = 18;
var TREE_HEIGHT = 41;
var TREE_WIDTH = 32;
// Below this room, a ridge in front hides the feet of the letters
var MIN_ROOM = -3;
// The names on the last ridges are black
var LIGHT_RIDGES = 2;

function toPoints(heights) {
    return heights.map(function (y, i) {
        return [Math.round(-20 + (WIDTH + 40) * i / (heights.length - 1)), y];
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
    var d = 'M' + kept[0].map(round).join(' ');
    for (var i = 1; i < kept.length - 1; i++) {
        d += 'Q' + kept[i].map(round).join(' ') + ' ' +
            [(kept[i][0] + kept[i + 1][0]) / 2, (kept[i][1] + kept[i + 1][1]) / 2].map(round).join(' ');
    }
    return d;
}

// nameFrom: the names start after this x, to stay clear of the title and the button of the page. nameAt: the x that they prefer
var ridges = scene.ridges.map(function (ridge) {
    var points = toPoints(ridge.heights);
    var baseline = toPoints(ridge.nameHeights);
    return {
        walk: ridge.walk,
        color: ridge.color,
        nameFrom: ridge.nameFrom,
        nameAt: ridge.nameAt,
        points: points,
        baseline: baseline,
        line: linePath(points),
        labelPath: curvePath(baseline),
        trees: ridge.trees.map(function (tree) { return { x: tree[0], y: tree[1], scale: tree[2] }; })
    };
});

// Along each ridge, the room around a name before the ridge itself, a ridge in front or the mascot
ridges.forEach(function (ridge, i) {
    var mascot = scene.mascot;
    ridge.rooms = ridge.baseline.map(function (point, k) {
        var x = point[0];
        var y = point[1];
        if (x > mascot.x - 14 && x < mascot.x + mascot.width + 14 && y > mascot.y && y - LETTER_HEIGHT < mascot.y + mascot.height) return -99;
        return ridges.slice(i + 1).reduce(function (room, other) {
            return Math.min(room, other.points[k][1] - y - 6);
        }, Math.min(10, y - LETTER_HEIGHT - ridge.points[k][1]));
    });
});

function widthOf(name) {
    return name.length * LETTER_WIDTH;
}

// Where the name has the most room, close to the place that it prefers
function findPlace(ridge, name) {
    var width = widthOf(name);
    var best = { score: -Infinity, room: -Infinity, x: ridge.nameFrom };
    for (var x = ridge.nameFrom; x + width < WIDTH - 20; x += 10) {
        var room = Infinity;
        ridge.baseline.forEach(function (point, k) {
            if (point[0] >= x - 12 && point[0] <= x + width + 12) room = Math.min(room, ridge.rooms[k]);
        });
        var score = (room < 0 ? room - 20 : room) - Math.abs(x - ridge.nameAt) / 150;
        if (score > best.score) best = { score: score, room: room, x: x };
    }
    return best;
}

function fullName(walk) {
    var title = format.title(walk.title);
    // Some titles already give the distance
    return /\d\s*km\b/i.test(title) ? title : title + ', ' + format.km(walk.distance);
}

// The ridges do not make room for a long name: it loses its distance, then its last words
function writeName(ridge, walk) {
    var name = fullName(walk);
    var words = format.title(walk.title).split(' ');
    var shorter = words.join(' ');
    var place = findPlace(ridge, name);
    while (place.room < MIN_ROOM && words.length) {
        name = shorter;
        place = findPlace(ridge, name);
        words.pop();
        shorter = words.join(' ').replace(/[\s,;:(–-]+$/, '') + '…';
    }
    return { text: name, x: place.x, width: widthOf(name) };
}

// The trees of the ridges in front that would hide the name are cut down
function hides(tree, ridge, name) {
    var half = TREE_WIDTH / 2 * tree.scale;
    if (tree.x + half < name.x - 6 || tree.x - half > name.x + name.width + 6) return false;
    var top = tree.y - TREE_HEIGHT * tree.scale;
    return ridge.baseline.some(function (point) {
        return Math.abs(point[0] - tree.x) <= half + 12 && top <= point[1] + 8;
    });
}

// Where the name starts, along its line
function startOf(ridge, name) {
    var length = 0;
    var start = 0;
    for (var k = 1; k < ridge.baseline.length; k++) {
        var point = ridge.baseline[k];
        var previous = ridge.baseline[k - 1];
        length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
        if (point[0] <= name.x) start = length;
    }
    return (start / length * 100).toFixed(1) + '%';
}

// A walk keeps the ridge that was drawn from it. The others take the free ridges, the longest at the back
function shareRidges(walks) {
    var own = ridges.map(function (ridge) {
        return walks.find(function (walk) { return walk.id === ridge.walk; });
    });
    var others = walks.filter(function (walk) { return !own.includes(walk); })
        .sort(function (a, b) { return b.distance - a.distance; });
    return own.map(function (walk) { return walk || others.shift(); });
}

// A ridge without a walk stays in the landscape, without a name
function draw(walks) {
    var onRidge = shareRidges(walks);
    var names = ridges.map(function (ridge, i) { return onRidge[i] ? writeName(ridge, onRidge[i]) : null; });
    var last = ridges.length - 1;

    return {
        mascot: scene.mascot,
        ridges: ridges.map(function (ridge, i) {
            var name = names[i];
            return {
                href: name ? '/rando/' + onRidge[i].id : null,
                label: name ? name.text : '',
                fullLabel: name ? fullName(onRidge[i]) : '',
                labelStart: name ? startOf(ridge, name) : null,
                labelPath: ridge.labelPath,
                line: ridge.line,
                trees: ridge.trees.filter(function (tree) {
                    return !names.some(function (other, k) { return other && k < i && hides(tree, ridges[k], other); });
                }),
                color: ridge.color,
                isLight: i > last - LIGHT_RIDGES,
                isFront: i === last
            };
        })
    };
}

module.exports = { draw: draw, MAX_WALKS: ridges.length };
