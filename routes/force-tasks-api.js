var express = require('express');
var path = require('path');
var router = express.Router();
var auth = require('../policies/auth.js');
var db = require('../libs/db.js');
var getFirstPoints = require('../libs/get-all-first-points');


/* GET stats */
router.get('/stats-mail', auth, function (req, res, next) {
  db.list().then(function (users) {
    require('../tasks/send-stats')(req.app.generateStats(), users, function (err) {
      if (!err) {
        req.app.stats.purge(function (err) {
          res.json({ status: true });
        });
      } else {
        console.error(err);
        next(err);
      }
    });
  }).catch(next);
});


/* GET update map */
router.get('/update-map', auth, function (req, res, next) {
  getFirstPoints.write(path.resolve(__dirname, '../walks/first-points.json'), function (err) {
    if (!err) {
      res.json({ status: true });
    } else {
      console.error(err);
      next(err);
    }
  })
});

module.exports = router;