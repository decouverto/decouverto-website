var express = require('express');
var path = require('path');
var router = express.Router();
var auth = require('../policies/auth.js');
var uploads = require('../libs/uploads.js');

var dir = path.resolve(__dirname, '../books/');

// Forms send an empty text for "no document"
function readDocumentId(req) {
    var id = req.body.document_id;
    if (id === undefined || id === null || id === '') return null;
    if (!req.app.documents.getAll().some(function (doc) { return doc.id === id; })) {
        throw uploads.badRequest('Le document lié n\'existe pas.');
    }
    return id;
}

/* GET all books */
router.get('/', function (req, res) {
    res.json(req.app.books.getAll());
});

/* GET single book */
router.get('/:id', function (req, res, next) {
    req.app.books.get('id', req.params.id, function (err, book) {
        if (err) return next(err);
        res.json(book);
    });
});

/* POST new book */
router.post('/', auth, uploads.receive(dir, { cover: 'image' }), function (req, res, next) {
    uploads.attempt(req, next, function () {
        uploads.checkNewId(req.app.books, req.body.id);
        var book = {
            id: req.body.id,
            title: uploads.requiredText(req.body.title, 'Le titre est obligatoire.'),
            description: uploads.optionalText(req.body.description),
            cover: req.uploads.cover ? req.uploads.cover.filename : null,
            document_id: readDocumentId(req)
        };
        req.app.books.post(book, function (err) {
            if (err) return next(err);
            res.json({ status: true, id: book.id });
        });
    });
});

/* PUT update book */
router.put('/:id', auth, function (req, res, next) {
    uploads.update(req.app.books, req, res, next, function (book) {
        var title = uploads.requiredText(req.body.title, 'Le titre est obligatoire.');
        book.document_id = readDocumentId(req);
        book.title = title;
        book.description = uploads.optionalText(req.body.description);
    });
});

/* PUT replace the cover */
router.put('/:id/cover', auth, uploads.receive(dir, { cover: 'image' }), function (req, res, next) {
    uploads.update(req.app.books, req, res, next, function (book) {
        if (!req.uploads.cover) throw uploads.badRequest('Il manque l\'image.');
        uploads.removeFile(dir, book.cover);
        book.cover = req.uploads.cover.filename;
    });
});

/* DELETE cover: back to the thumbnail of the document, or to the logo */
router.delete('/:id/cover', auth, function (req, res, next) {
    uploads.update(req.app.books, req, res, next, function (book) {
        uploads.removeFile(dir, book.cover);
        book.cover = null;
    });
});

/* DELETE book */
router.delete('/:id', auth, function (req, res, next) {
    req.app.books.get('id', req.params.id, function (err, book) {
        if (err) return next(err);
        req.app.books.delete('id', book.id, function (err) {
            if (err) return next(err);
            uploads.removeFile(dir, book.cover);
            res.json({ status: true });
        });
    });
});

module.exports = router;
