// The files of a walk: its route, its elevations, its sounds and its pictures.
// For the page of the walk, and for the app that downloads them
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var folder = path.resolve(__dirname, '../walks');

// The route and the points of a walk, or null if its folder is not there. Never through require(),
// which would keep the first version in memory until the server is restarted
async function read(id) {
    try {
        return JSON.parse(await fs.promises.readFile(path.join(folder, id, 'index.json'), 'utf8'));
    } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
    }
}

function incomplete(id) {
    var err = new Error('Les fichiers de la balade ' + id + ' sont en cours de mise à jour');
    err.status = 503;
    return err;
}

// { id, version, files: [{ url, size }] }: the route first, then the elevations, the sounds and the pictures.
// While a walk is replaced from the admin, its folder is emptied then filled again: a missing file is an error 503
async function list(id) {
    var walk = await read(id);
    if (!walk) throw incomplete(id);

    var names = new Set(['index.json', 'elevation.json']);
    walk.points.forEach(function (point) {
        if (point.sound) names.add('sounds/' + path.basename(point.sound));
    });
    walk.points.forEach(function (point) {
        (point.images || []).forEach(function (image) { names.add('images/' + path.basename(image.path)); });
    });

    var version = crypto.createHash('sha1');
    var files = await Promise.all(Array.from(names).map(async function (name) {
        try {
            var stat = await fs.promises.stat(path.join(folder, id, name));
            return { name: name, size: stat.size, time: Math.round(stat.mtimeMs / 1000) };
        } catch (err) {
            if (err.code !== 'ENOENT') throw err;
            // Created when somebody asks for it: see get-elevation.js
            if (name === 'elevation.json') return null;
            throw incomplete(id);
        }
    }));
    files = files.filter(Boolean);
    files.forEach(function (file) {
        // Elevations that arrive later are not a new version of the walk
        if (file.name !== 'elevation.json') version.update([file.name, file.size, file.time].join(':') + '\n');
    });

    return {
        id: id,
        version: version.digest('hex').slice(0, 8),
        files: files.map(function (file) {
            return { url: '/walks/' + id + '/' + file.name.split('/').map(encodeURIComponent).join('/'), size: file.size };
        })
    };
}

module.exports = { read: read, list: list };
