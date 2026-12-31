// The home page with everything that is saved, for the admin: visitors get it when their copy of 30 minutes expires
var express = require('express');
var crypto = require('crypto');
var router = express.Router();
var auth = require('../policies/auth.js');
var cache = require('../libs/template-cache.js');
var getHomePage = require('../libs/home-page.js');
var marks = require('../libs/text-marks.js');
var assetUrl = require('../libs/asset-url.js');

router.use(auth);
router.use(function (req, res, next) {
    res.setHeader('Cache-Control', 'no-store');
    next();
});

// The same rendering as for the visitors, but never a copy
function renderHome(req, res, next, callback, draft) {
    Object.assign(res.locals, getHomePage(req.app, draft));
    res.render('index', {}, function (err, html) {
        if (err) return next(err);
        callback(html);
    });
}

/* GET preview: the home page in a frame, below a bar that tells whether it is online */
router.get('/', function (req, res) {
    res.locals.section = String(req.query.section || '');
    res.render('home-preview');
});

/* GET the page in the frame: its links open in another tab, so that the preview stays there */
router.get('/page', function (req, res, next) {
    renderHome(req, res, next, function (html) {
        res.send(html.replace(/<head>/, '<head><base target="_blank">'));
    });
});

/* The page of the texts screen of the admin: GET with the saved texts, POST with those being edited, which are not saved */
function sendDraft(req, res, next) {
    renderHome(req, res, next, function (html) {
        res.send(marks.toElements(html).replace('</head>', '<link rel="stylesheet" href="' + assetUrl('/stylesheets/home-editor.min.css') + '"></head>'));
    }, req.body || {});
}
router.get('/draft', sendDraft);
router.post('/draft', sendDraft);

/* GET what the bar needs: the version of the page, and the seconds before visitors get it */
router.get('/state', function (req, res, next) {
    renderHome(req, res, next, function (html) {
        var copy = cache.getCopy('/');
        var isOnline = !copy || copy.body === html;
        res.json({
            version: crypto.createHash('sha1').update(html).digest('hex'),
            wait: isOnline ? 0 : Math.max(1, Math.ceil((copy.expires - Date.now()) / 1000))
        });
    });
});

module.exports = router;
