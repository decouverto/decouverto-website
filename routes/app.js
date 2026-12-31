// The app that works without network: a single page, whose screens are made in the browser.
// Its data comes from the same addresses as the site: see routes/index.js
var express = require('express');
var router = express.Router();
var path = require('path');
var helmet = require('helmet');
var shell = require('../libs/app-shell.js');

router.use(helmet());

/* GET service worker, made by scripts/build.mjs: browsers must always see its latest version */
router.get('/sw.js', function (req, res, next) {
    res.sendFile(path.resolve(__dirname, '../public/app/sw.js'), { headers: { 'Cache-Control': 'no-cache' }, cacheControl: false }, function (err) {
        if (err && !res.headersSent) next(err.status === 404 ? undefined : err);
    });
});

/* GET any screen: always the same page */
router.get(/^[^.]*$/, function (req, res) {
    // The scope of the service worker starts at /app/
    if (!req.originalUrl.startsWith('/app/')) return res.redirect(301, '/app/');
    res.setHeader('Cache-Control', 'no-cache');
    res.render('app', shell);
});

module.exports = router;
