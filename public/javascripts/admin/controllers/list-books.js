module.exports = ['$scope', '$http', '$rootScope', 'notie', function ($scope, $http, $rootScope, notie) {
    $scope.books = [];
    var documents = {};

    $http.get('/api/books').success(function (data) {
        $scope.books = data;
    }).error($rootScope.$error);
    $http.get('/api/documents').success(function (data) {
        data.forEach(function (doc) {
            documents[doc.id] = doc;
        });
    }).error($rootScope.$error);

    $scope.getDocument = function (book) {
        return documents[book.document_id];
    };

    // Same order as on the page of the books
    $scope.getCover = function (book) {
        if (book.cover) return '/fichiers/livres/' + book.cover;
        var doc = $scope.getDocument(book);
        return doc && doc.thumbnail ? '/fichiers/documents/' + doc.thumbnail : null;
    };

    $scope.removeBook = function (book) {
        notie.confirm('Êtes-vous sûre de vouloir supprimer "' + book.title + '" ?', 'Oui', 'Annuler', function () {
            $http.delete('/api/books/' + book.id).success(function () {
                notie.alert(1, 'Le livre a été supprimé avec succès.', 3);
                $scope.books = $scope.books.filter(function (el) {
                    return el.id !== book.id;
                });
            }).error($rootScope.$error);
        });
    };
}];
