var express = require('express');
var path = require('path');
var favicon = require('serve-favicon');
var logger = require('morgan');
var cookieParser = require('cookie-parser');
var serveIndex = require('serve-index');
var compress = require('compression');
var minifyTemplate = require('express-beautify').minify;
var db = require('./libs/db.js');
var assetUrl = require('./libs/asset-url.js');

var passport = require('passport');
var hash = require('password-hash-and-salt');
var flash = require('connect-flash');
var helmet = require('helmet');
var session = require('express-session');

var MongoStore = require('connect-mongo').MongoStore;
var LocalStrategy = require('passport-local').Strategy;

var app = express();

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');
app.locals.asset = assetUrl;

app.use(favicon(path.join(__dirname, 'public', 'favicon.ico')));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

app.use(compress());

if (app.get('env') === 'development') {
    app.use(logger('dev'));
} else {
    app.use(compress());
    // minifyTemplate sends an error as if it were the page, with status 200, and browsers keep it:
    // errors go to the error handler instead, before minifyTemplate sees them
    app.use(function (req, res, next) {
        var render = res.render;
        res.render = function (view, locals, callback) {
            render.call(this, view, locals, function (err, html) {
                if (err) return req.next(err);
                callback(null, html);
            });
        };
        next();
    });
    app.use(minifyTemplate());
}

// Before the static files, which browsers keep for days: the page of the app and its service worker must stay up to date
app.use('/app', require('./routes/app'));

// Tells Android that the app made in twa/ belongs to this site: without it, the app shows an address bar
app.get('/.well-known/assetlinks.json', function (req, res) {
    res.sendFile(path.join(__dirname, 'twa', 'assetlinks.json'));
});

// Unknown to this version of Express
express.static.mime.define({ 'image/avif': ['avif'] });
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 259200000, immutable: false }));

app.use('/save', express.static(path.join(__dirname, 'walks'), { maxAge: 3600000, immutable: false }));
app.use('/save/metas.json', express.static(path.join(__dirname, 'metas.json'), { maxAge: 3600000, immutable: false }));
app.use('/save/shops.json', express.static(path.join(__dirname, 'shops.json'), { maxAge: 3600000, immutable: false }));
app.use('/songs', express.static(path.join(__dirname, 'songs'), { maxAge: 3600000, immutable: false }));

// /documents/ and /livres/ are pages: their files have their own prefix.
// Only the files sent from the admin are served: index.json also names the documents that are not listed
function serveUploads(dir) {
    var serve = express.static(path.join(__dirname, dir), { maxAge: 3600000 });
    return function (req, res, next) {
        if (!/^\/[0-9a-f]{32}\.(pdf|webp|jpg|png)$/.test(req.path)) return next();
        serve(req, res, next);
    };
}
app.use('/fichiers/documents', serveUploads('documents'));
app.use('/fichiers/livres', serveUploads('books'));

app.use('/walks', function (req, res, next) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type');
    res.setHeader('Access-Control-Allow-Credentials', true);
    next();
    if (/zip/gi.test(req.url)) {
        app.stats.add(req.url.replace('/', '').replace('.zip', ''), function () { });
    }
});

app.use('/walks/first-points.json', function (req, res, next) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type');
    res.setHeader('Access-Control-Allow-Credentials', true);
    next()
});

app.use('/walks', express.static(path.join(__dirname, 'walks'), { maxAge: 3600000, immutable: false }));
app.use('/walks', serveIndex(path.join(__dirname, 'walks')));

app.use(helmet());

app.use('/', require('./routes/index'));

app.use(flash());


app.use(session({
    secret: 'website of the Découverto organization',
    name: 'decouverto-session',
    proxy: false,
    resave: true,
    saveUninitialized: true,
    // stringify: false keeps the format of the sessions already in the database
    store: MongoStore.create({
        clientPromise: db.connect(),
        collectionName: 'sessions',
        stringify: false
    })
}));

app.use(passport.initialize());
app.use(passport.session());

app.use('/admin/preview', require('./routes/home-preview'));
app.use('/admin', require('./routes/admin'));
app.use('/api/users', require('./routes/users-api'));
app.use('/api/metas', require('./routes/metas-api'));
app.use('/api/walks', require('./routes/walks-api'));
app.use('/api/stats', require('./routes/stats-api'));
app.use('/api/shops', require('./routes/shops-api'));
app.use('/api/highlights', require('./routes/highlights-api'));
app.use('/api/songs', require('./routes/songs-api'));
app.use('/api/documents', require('./routes/documents-api'));
app.use('/api/books', require('./routes/books-api'));
app.use('/api/force-tasks', require('./routes/force-tasks-api'));

// authentication
passport.serializeUser(function (model, done) {
    done(null, model.email);
});

passport.deserializeUser(function (email, done) {
    db.findByEmail(email).then(function (model) {
        done(null, model ? { email: model.email } : false);
    }, done);
});

// define local strategy
passport.use('local', new LocalStrategy({
    usernameField: 'email',
    passwordField: 'password'
}, function (email, password, done) {
    // search in database
    db.findByEmail(email).then(function (model) {
        if (!model) {
            return done(null, false, { message: 'invalid-email' });
        }
        // a JSON body can hold something else than text, which the hash function rejects
        if (typeof password !== 'string') {
            return done(null, false, { message: 'invalid-password' });
        }
        // test password
        hash(password).verifyAgainst(model.password, function (err, verified) {
            if (err || !verified) {
                return done(null, false, {
                    message: 'invalid-password'
                });
            } else {
                var returnmodel = {
                    email: model.email
                };
                return done(null, returnmodel, {
                    message: 'Connexion réussi.'
                });
            }
        });
    }, done);
}));

// catch 404 and forward to error handler
app.use(function (req, res, next) {
    var err = new Error('Élément introuvable');
    res.status(404);
    res.render('404');
});

// error handlers

// development error handler
// will print stacktrace
if (app.get('env') === 'development') {
    app.use(function (err, req, res, next) {
        res.status(err.status || 500);
        res.render('error', {
            message: err.message,
            status: err.status || 500,
            error: err
        });
    });
}

// production error handler
// no stacktraces leaked to user
app.use(function (err, req, res, next) {
    if (!err.status) console.error(err);
    res.status(err.status || 500);
    res.render('error', {
        // The message of an unexpected error can hold lines of the code
        message: err.status ? err.message : 'Une erreur est survenue. Réessayez dans quelques minutes.',
        status: err.status || 500,
        error: {}
    });
});

module.exports = app;
