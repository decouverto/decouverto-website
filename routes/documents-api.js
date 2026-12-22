var express = require('express');
var path = require('path');
var router = express.Router();
var auth = require('../policies/auth.js');
var uploads = require('../libs/uploads.js');
var categories = require('../public/data/document-categories.json');

var dir = path.resolve(__dirname, '../documents/');

function readCategory(value) {
    if (!categories.some(function (category) { return category.slug === value; })) {
        throw uploads.badRequest('Cette catégorie n\'existe pas.');
    }
    return value;
}

// Forms send text, JSON sends booleans. Without a value, both options are on
function readFlag(value) {
    return value === undefined || value === true || value === 'true';
}

function readPages(value) {
    var pages = parseInt(value, 10);
    return pages > 0 ? pages : null;
}

function setThumbnail(doc, req) {
    if (req.uploads.thumbnail) {
        uploads.removeFile(dir, doc.thumbnail);
        doc.thumbnail = req.uploads.thumbnail.filename;
    }
    if (req.body.pages) doc.pages = readPages(req.body.pages);
}

/* GET all documents: only administrators see those that are not listed */
router.get('/', function (req, res) {
    var all = req.isAuthenticated();
    res.json(req.app.documents.getAll().filter(function (doc) { return all || doc.listed; }));
});

/* GET single document */
router.get('/:id', function (req, res, next) {
    req.app.documents.get('id', req.params.id, function (err, doc) {
        if (err) return next(err);
        res.json(doc);
    });
});

/* POST new document */
router.post('/', auth, uploads.receive(dir, { file: 'pdf', thumbnail: 'image' }), function (req, res, next) {
    uploads.attempt(req, next, function () {
        if (!req.uploads.file) throw uploads.badRequest('Il manque le fichier PDF.');
        uploads.checkNewId(req.app.documents, req.body.id);
        var doc = {
            id: req.body.id,
            title: uploads.requiredText(req.body.title, 'Le titre est obligatoire.'),
            description: uploads.optionalText(req.body.description),
            category: readCategory(req.body.category),
            file: req.uploads.file.filename,
            size: req.uploads.file.size,
            pages: readPages(req.body.pages),
            thumbnail: req.uploads.thumbnail ? req.uploads.thumbnail.filename : null,
            listed: readFlag(req.body.listed),
            downloadable: readFlag(req.body.downloadable),
            created_at: new Date().toISOString().slice(0, 10)
        };
        req.app.documents.post(doc, function (err) {
            if (err) return next(err);
            res.json({ status: true, id: doc.id });
        });
    });
});

/* PUT update document */
router.put('/:id', auth, function (req, res, next) {
    uploads.update(req.app.documents, req, res, next, function (doc) {
        var title = uploads.requiredText(req.body.title, 'Le titre est obligatoire.');
        doc.category = readCategory(req.body.category);
        doc.title = title;
        doc.description = uploads.optionalText(req.body.description);
        doc.listed = readFlag(req.body.listed);
        doc.downloadable = readFlag(req.body.downloadable);
    });
});

/* PUT replace the thumbnail, and set the number of pages */
router.put('/:id/thumbnail', auth, uploads.receive(dir, { thumbnail: 'image' }), function (req, res, next) {
    uploads.update(req.app.documents, req, res, next, function (doc) {
        if (!req.uploads.thumbnail) throw uploads.badRequest('Il manque l\'image.');
        setThumbnail(doc, req);
    });
});

/* PUT replace the PDF, with its thumbnail and number of pages */
router.put('/:id/file', auth, uploads.receive(dir, { file: 'pdf', thumbnail: 'image' }), function (req, res, next) {
    uploads.update(req.app.documents, req, res, next, function (doc) {
        if (!req.uploads.file) throw uploads.badRequest('Il manque le fichier PDF.');
        uploads.removeFile(dir, doc.file);
        doc.file = req.uploads.file.filename;
        doc.size = req.uploads.file.size;
        setThumbnail(doc, req);
    });
});

/* DELETE document, and the links from the books */
router.delete('/:id', auth, function (req, res, next) {
    req.app.documents.get('id', req.params.id, function (err, doc) {
        if (err) return next(err);
        req.app.documents.delete('id', doc.id, function (err) {
            if (err) return next(err);
            uploads.removeFile(dir, doc.file);
            uploads.removeFile(dir, doc.thumbnail);

            var linked = req.app.books.getAll().filter(function (book) { return book.document_id === doc.id; });
            if (linked.length === 0) return res.json({ status: true });
            linked.forEach(function (book) { book.document_id = null; });
            req.app.books.save(function (err) {
                if (err) return next(err);
                res.json({ status: true });
            });
        });
    });
});

module.exports = router;
