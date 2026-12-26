// Gathers everything that the home page shows
var landscape = require('./home-landscape.js');
var format = require('./format.js');
var newest = require('./newest.js');
var covers = require('../public/music_cover/music-cover.json');
var documentCategories = require('../public/data/document-categories.json');
var demo = require('../public/data/home-demo.json');

// The recordings and the photos of the walk to listen to are chosen once and for all:
// its relief, drawn in a box of 1000 x 100, does not change either
var demoStep = 1000 / (demo.relief.length - 1);
var demoLine = 'M0 ' + demo.relief[0] + 'l' + demo.relief.slice(1).map(function (y, i) {
    return demoStep + ' ' + +(y - demo.relief[i]).toFixed(1);
}).join(' ');

function demoHeight(x) {
    var position = x / 100 * (demo.relief.length - 1);
    var i = Math.min(demo.relief.length - 2, Math.floor(position));
    return +(demo.relief[i] + (demo.relief[i + 1] - demo.relief[i]) * (position - i)).toFixed(1);
}

function minutes(seconds) {
    return Math.floor(seconds / 60) + ':' + String(Math.round(seconds % 60)).padStart(2, '0');
}

// A tree has its foot just under the line
function placeTree(tree) {
    return { x: tree[0], y: +(demoHeight(tree[0]) + 3).toFixed(1), size: tree[1] };
}

var demoView = {
    line: demoLine,
    area: demoLine + 'V101H0z',
    first: demo.stops[demo.start],
    stops: demo.stops.map(function (stop) {
        return { title: stop.title, x: stop.x, y: demoHeight(stop.x), duration: minutes(stop.duration) };
    }),
    trees: { back: demo.trees.back.map(placeTree), front: demo.trees.front.map(placeTree) },
    json: JSON.stringify({ start: demo.start, stops: demo.stops, relief: demo.relief }).replace(/</g, '\\u003c')
};

function getCategory(doc) {
    var category = documentCategories.find(function (el) { return el.slug === doc.category; });
    return category ? category.title : '';
}

function describeWalk(walk) {
    return {
        href: '/rando/' + walk.id,
        title: format.title(walk.title),
        sector: format.title(walk.zone),
        km: format.km(walk.distance)
    };
}

module.exports = function (app) {
    var walks = app.walks.getAll();
    var songs = newest.getNewestSongs(app);
    var metas = app.metas.getAll();
    var numbers = {
        balades: format.number(walks.length),
        commentees: format.number(walks.filter(function (walk) { return walk.fromBook !== 'true'; }).length),
        chansons: format.number(songs.length)
    };
    function text(id) {
        return format.text(metas[id] || '').replace(/\{(\w+)\}/g, function (all, name) {
            return numbers.hasOwnProperty(name) ? numbers[name] : all;
        });
    }

    // The last ones that were added, when there are more of them than ridges in the landscape
    var ids = new Set(app.highlights.getAll().map(function (highlight) { return highlight.walk_id; }));
    var favourites = [];
    ids.forEach(function (id) {
        var walk = walks.find(function (el) { return el.id === id; });
        if (walk) favourites.push(walk);
    });

    var demoWalk = walks.find(function (walk) { return walk.id === String(metas.home_demo_walk).trim(); });

    return {
        text: text,
        description: metas.short_desc,
        landscape: landscape.draw(favourites.slice(-landscape.MAX_WALKS)),
        demo: demoView,
        demoWalk: demoWalk ? describeWalk(demoWalk) : null,
        lastWalks: walks.slice(-6).reverse().map(describeWalk),
        appSteps: text('home_app_steps').split('\n').filter(function (step) { return step.trim(); }),
        shops: app.shops.getAll().map(function (shop) { return format.title(shop.title); }),
        songs: songs.slice(0, 3).map(function (song) {
            var cover = covers.find(function (el) { return el.slang === song.cover; });
            return { title: format.title(song.title), category: cover ? cover.title : '', file: '/songs/' + song.audio };
        }),
        documents: newest.getNewestDocuments(app).slice(0, 4).map(function (doc) {
            return { href: '/documents/' + doc.id + '/', title: format.title(doc.title), details: [getCategory(doc), doc.pages ? doc.pages + ' pages' : ''].filter(Boolean).join(', ') };
        })
    };
};
