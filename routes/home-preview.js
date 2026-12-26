// The home page with everything that is saved, for the admin: visitors get it when their copy of 30 minutes expires
var express = require('express');
var crypto = require('crypto');
var router = express.Router();
var auth = require('../policies/auth.js');
var cache = require('../libs/template-cache.js');
var getHomePage = require('../libs/home-page.js');

router.use(auth);
router.use(function (req, res, next) {
    res.setHeader('Cache-Control', 'no-store');
    next();
});

// The same rendering as for the visitors, but never a copy
function renderHome(req, res, next, callback) {
    Object.assign(res.locals, getHomePage(req.app));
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
