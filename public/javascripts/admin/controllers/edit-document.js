module.exports = ['$scope', '$http', '$rootScope', 'Upload', 'notie', '$routeParams', '$location', 'pdfFirstPage', 'showUploadError', function ($scope, $http, $rootScope, Upload, notie, $routeParams, $location, pdfFirstPage, showUploadError) {
    var url = '/api/documents/' + $routeParams.id;
    $scope.categories = [];
    $scope.busy = false;

    $http.get('/data/document-categories.json').success(function (data) {
        $scope.categories = data;
    }).error($rootScope.$error);

    $http.get(url).success(function (data) {
        $scope.doc = data;
    }).error($rootScope.$error);

    $scope.updateDocument = function () {
        notie.confirm('Êtes-vous sûre de vouloir modifier ce document ?', 'Oui', 'Annuler', function () {
            $http.put(url, {
                title: $scope.doc.title,
                description: $scope.doc.description,
                category: $scope.doc.category,
                listed: $scope.doc.listed,
                downloadable: $scope.doc.downloadable
            }).success(function () {
                notie.alert(1, 'Le document a été mis à jour avec succès.', 3);
                $location.path('/list-documents/');
            }).error($rootScope.$error);
        });
    };

    // Keeps what is being typed in the other fields
    function send(target, data, message) {
        return Upload.upload({ url: url + target, method: 'PUT', data: data }).then(function () {
            return $http.get(url);
        }).then(function (response) {
            ['file', 'size', 'pages', 'thumbnail'].forEach(function (field) {
                $scope.doc[field] = response.data[field];
            });
            notie.alert(1, message, 3);
        }, function (response) {
            showUploadError(response.status);
        });
    }

    $scope.updateThumbnail = function () {
        $scope.busy = true;
        pdfFirstPage('/fichiers/documents/' + $scope.doc.file).then(function (result) {
            return send('/thumbnail', { pages: result.pages, thumbnail: result.file }, 'La vignette a été générée.');
        }).finally(function () {
            $scope.busy = false;
        });
    };

    $scope.replaceFile = function (file) {
        if (!file) return;
        notie.confirm('Êtes-vous sûre de vouloir remplacer le PDF par "' + file.name + '" ?', 'Oui', 'Annuler', function () {
            $scope.busy = true;
            pdfFirstPage(file, true).then(function (result) {
                return send('/file', { pages: result.pages, file: file, thumbnail: result.file }, 'Le PDF a été remplacé.');
            }, function () {
                notie.alert(3, 'Ce PDF n\'a pas pu être lu : le document n\'a pas été remplacé.', 5);
            }).finally(function () {
                $scope.busy = false;
            });
        });
    };
}];
