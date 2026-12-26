var express = require('express');
var router = express.Router();
var cache = require('../libs/template-cache.js');
var existsFile = require('exists-file');
var path = require('path');
var cleanString = require('get-clean-string')('-', { '\'': '-' });
var readMusicCover = require('../libs/read-music-cover.js');
var documentCategories = require('../public/data/document-categories.json');
var themeTiles = require('../public/data/theme-tiles.json');
var getHomePage = require('../libs/home-page.js');
var getWalksList = require('../libs/walks-list.js');
var format = require('../libs/format.js');

function getListedDocuments(app) {
    return app.documents.getAll().filter(function (doc) { return doc.listed; });
}

function getNewestDocuments(app) {
    return getListedDocuments(app).sort(function (a, b) {
        return b.created_at.localeCompare(a.created_at);
    });
}

function getNewestSongs(app) {
    // Editing one of two songs with the same id stored both as a list, inside the list of songs:
    // without concat, these songs disappear and the buttons of the next ones play another song
    // Newest songs first: the store appends new songs at the end of the list.
    // concat returns a new array, so reverse() does not mutate the store.
    return [].concat.apply([], app.songs.getAll()).reverse();
}

function findDocument(app, id) {
    return app.documents.getAll().find(function (doc) { return doc.id === id; }) || null;
}

// "PDF · 148 pages · 12,3 Mo"
function describeFile(doc) {
    var details = ['PDF'];
    if (doc.pages) details.push(doc.pages + (doc.pages > 1 ? ' pages' : ' page'));
    details.push((doc.size / 1000000).toFixed(1).replace('.', ',') + ' Mo');
    return details.join(' · ');
}

function getCategoryTitle(doc) {
    var category = documentCategories.find(function (el) { return el.slug === doc.category; });
    return category ? category.title : '';
}

// The same copy of these pages for 30 minutes, in the browsers too: then everything is read again
var HALF_HOUR = 1800;

/* GET home page */
router.get('/', cache(HALF_HOUR, true), function (req, res, next) {
    getHomePage({
        walks: req.app.walks.getAll(),
        highlights: req.app.highlights.getAll(),
        songs: getNewestSongs(req.app),
        documents: getNewestDocuments(req.app),
        shops: req.app.shops.getAll(),
        metas: req.app.metas.getAll()
    }).then(function (home) {
        Object.assign(res.locals, home);
        res.render('index');
        req.app.stats.add('home', function () { });
    }).catch(next);
});

/* GET walks page */
router.get('/rando/', cache(HALF_HOUR, true), function (req, res, next) {
    getWalksList(req.app.walks.getAll()).then(function (list) {
        Object.assign(res.locals, list);
        // A tile disappears with its theme
        res.locals.tiles = [];
        themeTiles.forEach(function (tile) {
            var theme = list.themes.find(function (el) { return el.slug === tile.slug; });
            if (theme) res.locals.tiles.push(Object.assign({ count: theme.count }, tile));
        });
        res.locals.metas = req.app.metas.getAll();
        res.locals.format = format;
        res.render('walks');
        req.app.stats.add('home', function () { });
    }).catch(next);
});

/* GET all the walks, for the filters and the map of the walks page: rows instead of objects, to be lighter */
router.get('/rando/liste.json', cache(HALF_HOUR, true), function (req, res, next) {
    getWalksList(req.app.walks.getAll()).then(function (list) {
        var toRow = function (group) { return [group.slug, group.name]; };
        res.json({
            sectors: list.sectors.map(toRow),
            themes: list.themes.map(toRow),
            walks: list.walks.map(function (walk) {
                return [walk.id, walk.title, walk.km, walk.sector, walk.theme, walk.isCommented ? 1 : 0, walk.latitude, walk.longitude, walk.description];
            })
        });
    }).catch(next);
});

/* GET sector page */
router.get('/secteur/:sector', cache(120), function (req, res, next) {
    var tmp = req.app.walks.getAll();
    var walks = [];
    var title = '';
    tmp.forEach(function (el) {
        if (req.params.sector == cleanString(el.zone)) {
            walks.push(el);
            title = el.zone;
        }
    });
    if (walks.length == 0) {
        title = 'Catégorie introuvable'
        res.status(404);
    }
    res.locals.walks = walks;
    res.locals.categoryType = 'secteur';
    res.locals.item = req.params.sector;
    res.locals.title = title;
    res.locals.meta = req.app.metas.get('short_desc');
    res.render('categories');
    req.app.stats.add('categories', function () { });
});

/* GET sector page */
router.get('/theme/:theme', cache(120), function (req, res, next) {
    var tmp = req.app.walks.getAll();
    var walks = [];
    var title = '';
    tmp.forEach(function (el) {
        if (req.params.theme == cleanString(el.theme)) {
            walks.push(el);
            title = el.theme;
        }
    });
    if (walks.length == 0) {
        title = 'Catégorie introuvable'
        res.status(404);
    }
    res.locals.walks = walks;
    res.locals.categoryType = 'theme';
    res.locals.item = req.params.theme;
    res.locals.title = title;
    res.locals.meta = req.app.metas.get('short_desc');
    res.render('categories');
    req.app.stats.add('categories', function () { });
});

/* GET sitemap.xml */
router.get('/sitemap.xml', function (req, res, next) {
    var text = `<?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <url>
            <loc>https://decouverto.fr/</loc>
            <changefreq>weekly</changefreq>
            <priority>1</priority>
        </url>
        <url>
            <loc>https://decouverto.fr/livres/</loc>
            <changefreq>monthly</changefreq>
            <priority>0.8</priority>
        </url>
        <url>
            <loc>https://decouverto.fr/rando/</loc>
            <changefreq>monthly</changefreq>
            <priority>0.5</priority>
        </url>
        <url>
            <loc>https://decouverto.fr/documentation-installation/</loc>
            <changefreq>monthly</changefreq>
            <priority>0.2</priority>
        </url>
        <url>
            <loc>https://decouverto.fr/chansons/</loc>
            <changefreq>monthly</changefreq>
            <priority>0.5</priority>
        </url>
        <url>
            <loc>https://decouverto.fr/documents/</loc>
            <changefreq>monthly</changefreq>
            <priority>0.5</priority>
        </url>`
    getListedDocuments(req.app).forEach(function (doc) {
        text += `<url>
            <loc>https://decouverto.fr/documents/${doc.id}/</loc>
            <changefreq>monthly</changefreq>
        </url>`;
    });
    req.app.walks.getAll().forEach(function (el) {
        text += `<url>
            <loc>https://decouverto.fr/rando/${el.id}/</loc>
            <changefreq>monthly</changefreq>
        </url>`;
    });
    text += '</urlset>';
    res.contentType('application/xml');
    res.send(text);
});

/* GET installation doc page */
router.get('/documentation-installation/', function (req, res) {
    res.locals.metas = req.app.metas.getAll();
    res.render('install-doc');
    req.app.stats.add('install-doc', function () { });
});

/* GET books page */
router.get('/livres/', function (req, res, next) {
    res.locals.metas = req.app.metas.getAll();
    res.locals.shops = req.app.shops.getAll();
    res.locals.books = req.app.books.getAll().map(function (book) {
        var doc = findDocument(req.app, book.document_id);
        var cover = null;
        if (book.cover) {
            cover = '/fichiers/livres/' + book.cover;
        } else if (doc && doc.thumbnail) {
            cover = '/fichiers/documents/' + doc.thumbnail;
        }
        return { id: book.id, title: book.title, description: book.description, cover: cover, document: doc };
    });
    res.render('books');
    req.app.stats.add('books', function () { });
});

/* GET documents page */
router.get('/documents/', function (req, res, next) {
    res.locals.metas = req.app.metas.getAll();
    res.locals.categories = documentCategories;
    res.locals.describeFile = describeFile;
    res.locals.getCategoryTitle = getCategoryTitle;
    res.locals.documents = getNewestDocuments(req.app);
    res.render('documents');
    req.app.stats.add('documents', function () { });
});

/* GET document page: a document that is not listed can still be read with its link */
router.get('/documents/:id/', function (req, res, next) {
    var doc = findDocument(req.app, req.params.id);
    if (!doc) return next();
    res.locals.document = doc;
    res.locals.details = describeFile(doc);
    res.locals.categoryTitle = getCategoryTitle(doc);
    res.locals.book = req.app.books.getAll().find(function (book) { return book.document_id === doc.id; });
    res.render('document');
    req.app.stats.add(doc.id + '-doc', function () { });
});

/* GET document file, with a readable name */
router.get('/documents/:id/telecharger', function (req, res, next) {
    var doc = findDocument(req.app, req.params.id);
    if (!doc || !doc.downloadable) return next();
    res.download(path.resolve(__dirname, '../documents/', path.basename(doc.file)), doc.id + '.pdf', function (err) {
        if (err && !res.headersSent) return next(err);
        if (!err) req.app.stats.add(doc.id + '-dl', function () { });
    });
});

/* GET chansons page */
router.get('/chansons/', function (req, res, next) {
    res.locals.metas = req.app.metas.getAll();
    res.locals.songs = getNewestSongs(req.app).map(function (song) {
        return Object.assign({}, song, { cover: readMusicCover(song.cover) });
    });
    res.render('chansons');
    req.app.stats.add('chansons', function () { });
});

/* GET walk preview page */
router.get('/rando/:id', function (req, res, next) {
    req.app.walks.get('id', req.params.id, function (err, data) {
        if (err) {
            var err = new Error('Élément introuvable');
            err.status = 404;
            return next(err);
        };
        res.locals.walk = data;
        res.locals.sectorLink = cleanString(res.locals.walk.zone);
        res.locals.themeLink = cleanString(res.locals.walk.theme);
        var p = path.resolve(__dirname, '../walks/', req.params.id + '/index.json');
        existsFile(p, function (err, exists) {
            if (!err && exists) {
                res.locals.decompressedFile = require(p);
            } else {
                res.locals.decompressedFile = false;
            }
            res.render('preview');
            req.app.stats.add(req.params.id + '-prev', function () { });
        });
    });
});

router.get('/rando/:id/gpx-download', function (req, res, next) {
    req.app.walks.get('id', req.params.id, function (err, data) {
        if (err) {
            var err = new Error('Élément introuvable');
            err.status = 404;
            return next(err);
        };
        res.locals.walk = data;
        res.locals.sectorLink = cleanString(res.locals.walk.zone);
        res.locals.themeLink = cleanString(res.locals.walk.theme);
        var p = path.resolve(__dirname, '../walks/', req.params.id + '/index.json');
        existsFile(p, function (err, exists) {
            if (!err && exists) {
                res.locals.decompressedFile = require(p);
            } else {
                res.locals.decompressedFile = false;
            }
            res.render('gpx-download');
        });
    });
});


module.exports = router;