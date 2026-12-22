var express = require('express');
var passport = require('passport');
var router = express.Router();
var auth = require('../policies/auth.js');
var db = require('../libs/db.js');

/* GET admin page */
router.get('/', function (req, res, next) {
    if (req.app.get('configurated')) {
        if (!req.isAuthenticated()) {
            res.redirect('/admin/login');
        } else {
            res.render('admin');
        }
    } else {
        db.count().then(function (count) {
            if (count === 0) {
                res.redirect('/admin/users/new');
            } else if (!req.isAuthenticated()) {
                res.redirect('/admin/login');
            } else {
                res.render('admin');
            }
        }).catch(next);
    }
});

/* GET login page */
router.get('/login', function (req, res) {
    res.locals.message = req.flash('error');
    res.render('login');
});

/* POST login */
router.post('/login', passport.authenticate('local', {
    failureRedirect: '/admin/login',
    failureFlash: true
}), function (req, res) {
    res.redirect('/admin');
});

/* GET logout */
router.get('/logout', function (req, res) {
    req.logout();
    res.redirect('/admin');
});

/* GET users: get all users */
router.get('/users', auth, function (req, res, next) {
    db.list().then(function (users) {
        res.locals.users = users;
        res.render('users-list');
    }).catch(next);
});

/* GET new user: create new account */
router.get('/users/new', auth, function (req, res, next) {
    db.count().then(function (count) {
        res.locals.connected = (count === 0);
        res.render('new-account');
    }).catch(next);
});

/* GET delete user: delete an user */
router.get('/users/delete/:email', auth, function (req, res, next) {
    if (req.user && req.user.email.toLowerCase() == req.params.email.toLowerCase()) {
        res.locals.success = 'user-not-deleted';
        res.render('success-page');
    } else {
        db.remove(req.params.email).then(function () {
            res.locals.success = 'user-deleted';
            res.render('success-page');
        }).catch(next);
    }
});

/* POST new user: save new user */
router.post('/users/new/', auth, function (req, res, next) {
    db.create(req.body).then(function () {
        res.locals.success = 'user-saved';
        res.render('success-page');
    }).catch(next);
});

/* GET update user: show page to update an user */
router.get('/users/update/:email', auth, function (req, res, next) {
    db.findByEmail(req.params.email).then(function (user) {
        if (!user) return next();
        res.locals.email = user.email;
        res.locals.error = false;
        res.render('update-user');
    }).catch(next);
});

/* POST update user: update an user in database */
router.post('/users/update/:email', auth, function (req, res, next) {
    if (req.body.confirm == req.body.password) {
        db.update(req.params.email, {
            email: req.body.email,
            password: req.body.password
        }).then(function () {
            res.locals.success = 'user-updated';
            res.render('success-page');
        }).catch(next);
    } else {
        res.locals.email = req.params.email;
        res.locals.error = true;
        res.render('update-user');
    }
    
});

module.exports = router;
