var db = require('../libs/db.js');

// test if user is authenticated
module.exports = function (req, res, next) {
    if (req.app.get('configurated')) {
        if (!req.isAuthenticated()) {
            res.redirect('/admin/login');
        } else {
            next();
        }
    } else {
        db.count().then(function (count) {
            if (count === 0) {
                next();
            } else {
                req.app.set('configurated', true); 
                if (!req.isAuthenticated()) {
                    res.redirect('/admin/login');
                } else {
                    next();
                }
            }
        }).catch(next);
    }
};