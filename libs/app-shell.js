// What the page of the app needs: also read by scripts/build.mjs, to know when the page has changed
var scene = require('../public/data/home-ridges.json');

var WIDTH = 1440;
// The ridges of the home page that make the header of the app, from the back to the front, and how far each one is
// moved up: the header is much lower than the landscape of the home page
var RIDGES = [{ index: 0, up: 0 }, { index: 1, up: 70 }, { index: 2, up: 130 }];
// One point out of three is enough at the size of a phone
var STEP = 3;

function drawRidge(choice) {
    var ridge = scene.ridges[choice.index];
    var last = ridge.heights.length - 1;
    var points = ridge.heights.map(function (y, i) {
        return [Math.round(-20 + (WIDTH + 40) * i / last), Math.round(y - choice.up)];
    }).filter(function (point, i) { return i % STEP === 0 || i === last; });
    return {
        color: ridge.color,
        line: 'M' + points.map(function (point) { return point.join(' '); }).join('L'),
        trees: ridge.trees.filter(function (tree, i) { return i % 2 === 0; }).map(function (tree) {
            return { x: Math.round(tree[0]), y: Math.round(tree[1] - choice.up), scale: +tree[2].toFixed(2) };
        })
    };
}

module.exports = { ridges: RIDGES.map(drawRidge) };
