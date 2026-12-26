module.exports = ['$scope', '$http', '$rootScope', 'notie', 'Upload', 'pdfFirstPage', function ($scope, $http, $rootScope, notie, Upload, pdfFirstPage) {
    $scope.documents = [];
    $scope.loading = true;
    $scope.progress = false;
    var books = [];
    var categories = {};
    // The list is complete when all three requests are done
    var pending = 3;
    function loaded() {
        if (--pending === 0) $scope.loading = false;
    }

    $http.get('/api/documents').success(function (data) {
        $scope.documents = data;
    }).error($rootScope.$error).finally(loaded);
    $http.get('/api/books').success(function (data) {
        books = data;
    }).error($rootScope.$error).finally(loaded);
    $http.get('/data/document-categories.json').success(function (data) {
        data.forEach(function (category) {
            categories[category.slug] = category.title;
        });
    }).error($rootScope.$error).finally(loaded);

    $scope.getCategory = function (doc) {
        return categories[doc.category];
    };

    $scope.getBooks = function (doc) {
        return books.filter(function (book) {
            return book.document_id === doc.id;
        });
    };

    $scope.getWithoutThumbnail = function () {
        return $scope.documents.filter(function (doc) {
            return !doc.thumbnail;
        });
    };

    $scope.removeDocument = function (doc) {
        var linked = $scope.getBooks(doc).length;
        var warning = linked ? ' Ce document est lié à ' + linked + ' livre(s).' : '';
        notie.confirm('Êtes-vous sûre de vouloir supprimer "' + doc.title + '" ?' + warning, 'Oui', 'Annuler', function () {
            $http.delete('/api/documents/' + doc.id).success(function () {
                notie.alert(1, 'Le document a été supprimé avec succès.', 3);
                $scope.documents = $scope.documents.filter(function (el) {
                    return el.id !== doc.id;
                });
            }).error($rootScope.$error);
        });
    };

    // One at a time: some of the PDFs are heavy
    $scope.generateThumbnails = function () {
        var todo = $scope.getWithoutThumbnail();
        var failed = 0;
        $scope.progress = { done: 0, total: todo.length };

        function next() {
            var doc = todo.shift();
            if (!doc) {
                $scope.progress = false;
                if (failed) return notie.alert(3, failed + ' vignette(s) n\'ont pas pu être générées.', 5);
                return notie.alert(1, 'Les vignettes ont été générées.', 3);
            }
            pdfFirstPage('/fichiers/documents/' + doc.file, true).then(function (result) {
                return Upload.upload({
                    url: '/api/documents/' + doc.id + '/thumbnail',
                    method: 'PUT',
                    data: { pages: result.pages, thumbnail: result.file }
                }).then(function () {
                    doc.pages = result.pages;
                    doc.thumbnail = true;
                });
            }).catch(function () {
                failed++;
            }).then(function () {
                $scope.progress.done++;
                next();
            });
        }
        next();
    };
}];
