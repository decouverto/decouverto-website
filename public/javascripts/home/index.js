var walksMap = require('../shared/walks-map.js');
var startMenu = require('./menu.js');
var startSongs = require('./songs.js');
var startDemo = require('./demo.js');
var startNearby = require('./nearby.js');

// The starting points are asked for once, by the map or by the search of the nearest walks
var walks;
function getWalks() {
    if (!walks) {
        walks = fetch('/walks/first-points.json').then(function (res) {
            if (!res.ok) throw new Error('first-points.json: ' + res.status);
            return res.json();
        }).then(function (points) {
            return points.map(function (point) {
                return { id: point.id, title: point.title, dist: point.dist, latitude: +point.coord.latitude, longitude: +point.coord.longitude };
            });
        });
        walks.catch(function () { walks = null; }); // to try again at the next click
    }
    return walks;
}

startMenu();
// Only one sound at a time
var songs = startSongs(function () { demo.pause(); });
var demo = startDemo(function () { songs.pause(); });
startNearby(getWalks);
walksMap(document.getElementById('map'), document.getElementById('tile-source-map'), getWalks);
