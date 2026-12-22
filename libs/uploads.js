var path = require('path');
var fs = require('fs-extra');
var crypto = require('crypto');
var multer = require('multer');

// Shared by the documents and books APIs

var maxFileSize = 100 * 1024 * 1024;

// The extension comes from the type, never from the name that was sent
var imageExtensions = {
    'image/webp': '.webp',
    'image/jpeg': '.jpg',
    'image/png': '.png'
};

function badRequest(message, status) {
    var err = new Error(message);
    err.status = status || 400;
    return err;
}

function isPdf(file) {
    return file.mimetype === 'application/pdf' && path.extname(file.originalname).toLowerCase() === '.pdf';
}

function removeFile(dir, name) {
    if (name) fs.unlink(path.join(dir, path.basename(name)), function () { });
}

function removeUploaded(req) {
    Object.keys(req.uploads || {}).forEach(function (field) {
        removeFile(req.uploads[field].destination, req.uploads[field].filename);
    });
}

function startsLikePdf(file) {
    return fs.open(file.path, 'r').then(function (fd) {
        return fs.read(fd, Buffer.alloc(5), 0, 5, 0).then(function (result) {
            return result.buffer.toString('latin1') === '%PDF-';
        }).finally(function () {
            return fs.close(fd);
        });
    });
}

// Middlewares that save the files of a form in dir, under a random name.
// types: { <field>: 'pdf' or 'image' }. The files are then in req.uploads.<field>
function receive(dir, types) {
    var upload = multer({
        storage: multer.diskStorage({
            destination: dir,
            filename: function (req, file, cb) {
                cb(null, crypto.randomBytes(16).toString('hex') + (imageExtensions[file.mimetype] || '.pdf'));
            }
        }),
        limits: { fileSize: maxFileSize },
        fileFilter: function (req, file, cb) {
            if (types[file.fieldname] === 'pdf' && !isPdf(file)) return cb(badRequest('Le fichier doit être un PDF.'));
            if (types[file.fieldname] === 'image' && !imageExtensions[file.mimetype]) {
                return cb(badRequest('L\'image doit être au format WebP, JPEG ou PNG.'));
            }
            cb(null, true);
        }
    }).fields(Object.keys(types).map(function (name) {
        return { name: name, maxCount: 1 };
    }));

    return [function (req, res, next) {
        upload(req, res, function (err) {
            if (err && err.code === 'LIMIT_FILE_SIZE') return next(badRequest('Le fichier dépasse 100 Mo.', 413));
            if (err && err.name === 'MulterError') err.status = 400;
            next(err);
        });
    }, function (req, res, next) {
        req.uploads = {};
        Object.keys(req.files || {}).forEach(function (field) {
            req.uploads[field] = req.files[field][0];
        });
        var pdfs = Object.keys(req.uploads).filter(function (field) { return types[field] === 'pdf'; });
        Promise.all(pdfs.map(function (field) { return startsLikePdf(req.uploads[field]); })).then(function (results) {
            if (results.indexOf(false) !== -1) {
                removeUploaded(req);
                return next(badRequest('Le fichier n\'est pas un PDF valide.'));
            }
            next();
        }, next);
    }];
}

// Runs an action, and removes the files that were just sent if it fails
function attempt(req, next, action) {
    try {
        action();
    } catch (err) {
        removeUploaded(req);
        next(err);
    }
}

// Changes an item in place: store.put would move it to the end of the list
function update(store, req, res, next, change) {
    store.get('id', req.params.id, function (err, item) {
        attempt(req, next, function () {
            if (err) throw err;
            change(item);
            store.save(function (err) {
                if (err) return next(err);
                res.json({ status: true });
            });
        });
    });
}

// Used in URLs: only lower case letters, digits and hyphens
function checkNewId(store, id) {
    if (typeof id !== 'string' || id.length > 100 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
        throw badRequest('L\'identifiant ne peut contenir que des lettres minuscules, des chiffres et des tirets.');
    }
    if (store.getAll().some(function (el) { return el.id === id; })) {
        throw badRequest('Cet identifiant est déjà utilisé.', 409);
    }
}

function requiredText(value, message) {
    if (typeof value !== 'string' || value.trim() === '') throw badRequest(message);
    return value.trim();
}

function optionalText(value) {
    return typeof value === 'string' ? value.trim() : '';
}

module.exports = {
    badRequest: badRequest,
    receive: receive,
    removeFile: removeFile,
    attempt: attempt,
    update: update,
    checkNewId: checkNewId,
    requiredText: requiredText,
    optionalText: optionalText
};
