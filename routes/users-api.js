var express = require('express');
var router = express.Router();
var auth = require('../policies/auth.js');
var db = require('../libs/db.js');

/* GET Users */
router.get('/', auth, function(req, res, next) {
    db.list().then(function(users) {
        res.json(users);
    }).catch(next);
});

/* POST User: create a user */
router.post('/', auth, function(req, res, next) {
    db.create(req.body).then(function() {
        res.json({ email: req.body.email });
    }).catch(next);
});

/* GET User */
router.get('/:email', auth, function(req, res, next) {
    db.findByEmail(req.params.email).then(function(user) {
        if(!user) return next();
        res.json({ email: user.email });
    }).catch(next);
});

/* DELETE User */
router.delete('/:email', auth, function(req, res, next) {
    db.remove(req.params.email).then(function() {
        res.json({ status: true });
    }).catch(next);
});

module.exports = router;
