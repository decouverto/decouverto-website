module.exports = ['$scope', '$http', '$rootScope', 'Upload', 'notie', '$routeParams', '$location', 'coverPicker', 'showUploadError', function ($scope, $http, $rootScope, Upload, notie, $routeParams, $location, coverPicker, showUploadError) {
    var url = '/api/books/' + $routeParams.id;
    $scope.documents = [];

    function getDocument() {
        return $scope.documents.filter(function (doc) {
            return $scope.book && doc.id === $scope.book.document_id;
        })[0];
    }
    coverPicker($scope, getDocument);
    $scope.cover.noneLabel = 'Ne rien changer';

    $http.get('/api/documents').success(function (data) {
        $scope.documents = data;
    }).error($rootScope.$error);

    $http.get(url).success(function (data) {
        $scope.book = data;
    }).error($rootScope.$error);

    $scope.changeDocument = function () {
        if ($scope.cover.source === 'document') $scope.cover.choose(getDocument() ? 'document' : 'none');
    };

    $scope.updateBook = function () {
        notie.confirm('Êtes-vous sûre de vouloir modifier ce livre ?', 'Oui', 'Annuler', function () {
            $http.put(url, {
                title: $scope.book.title,
                description: $scope.book.description,
                document_id: $scope.book.document_id
            }).then(function () {
                if (!$scope.cover.file) return;
                return Upload.upload({ url: url + '/cover', method: 'PUT', data: { cover: $scope.cover.file } });
            }).then(function () {
                notie.alert(1, 'Le livre a été mis à jour avec succès.', 3);
                $location.path('/list-books/');
            }, function (response) {
                showUploadError(response.status);
            });
        });
    };

    $scope.removeCover = function () {
        notie.confirm('Êtes-vous sûre de vouloir retirer la page de garde ?', 'Oui', 'Annuler', function () {
            $http.delete(url + '/cover').success(function () {
                $scope.book.cover = null;
                notie.alert(1, 'La page de garde a été retirée.', 3);
            }).error($rootScope.$error);
        });
    };
}];
