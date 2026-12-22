var fs = require('fs');

var site = 'https://decouverto.fr/walks/';

// There are more than a thousand walks: asking for all of them at once makes
// the connections time out (Node.js >= 20 allows 250 ms for each attempt)
var parallelRequests = 20;

async function getJSON(url) {
    var res = await fetch(url);
    if (!res.ok) throw new Error(url + ' answered ' + res.status);
    return res.json();
}

async function getFirstPoints() {
    var walks = await getJSON(site + 'index.json');
    var points = new Array(walks.length);
    var next = 0;

    async function worker() {
        while (next < walks.length) {
            var i = next++;
            var w = walks[i];
            var walk = await getJSON(site + w.id + '/index.json');
            points[i] = { id: w.id, title: w.title, dist: Math.round(w.distance / 1000), coord: walk.itinerary[0] };
        }
    }

    var workers = [];
    for (var k = 0; k < parallelRequests; k++) workers.push(worker());
    await Promise.all(workers);
    return points;
}

module.exports = {
    write: function (path, cb) {
        getFirstPoints().then(function (points) {
            fs.writeFile(path, JSON.stringify(points), 'utf8', cb);
        }, cb);
    }
};
