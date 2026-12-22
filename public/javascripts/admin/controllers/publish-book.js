module.exports = ['$scope', '$http', '$rootScope', '$window', 'Upload', 'notie', '$location', 'coverPicker', 'slug', 'showUploadError', function ($scope, $http, $rootScope, $window, Upload, notie, $location, coverPicker, slug, showUploadError) {
    $scope.progress = false;
    $scope.documents = [];
    $scope.book = { document_id: null };

    function getDocument() {
        return $scope.documents.filter(function (doc) {
            return doc.id === $scope.book.document_id;
        })[0];
    }
    coverPicker($scope, getDocument);
    $scope.cover.noneLabel = 'Aucune (vignette du document lié s\'il en a une, sinon logo de livre)';

    function loadDocuments() {
        $http.get('/api/documents').success(function (data) {
            $scope.documents = data;
        }).error($rootScope.$error);
    }
    loadDocuments();

    // A document published in another tab is in the list when the user comes back
    angular.element($window).on('focus', loadDocuments);
    $scope.$on('$destroy', function () {
        angular.element($window).off('focus', loadDocuments);
    });

    // The id follows the title, until it is typed by hand
    var automaticId = '';
    $scope.updateId = function () {
        if (($scope.book.id || '') !== automaticId) return;
        $scope.book.id = automaticId = slug($scope.book.title);
    };

    $scope.changeDocument = function () {
        if ($scope.cover.source === 'document') $scope.cover.choose(getDocument() ? 'document' : 'none');
    };

    $scope.upload = function () {
        var data = {
            id: $scope.book.id,
            title: $scope.book.title,
            description: $scope.book.description || '',
            document_id: $scope.book.document_id || ''
        };
        if ($scope.cover.file) data.cover = $scope.cover.file;
        $scope.progress = 1;
        Upload.upload({ url: '/api/books/', data: data }).then(function () {
            notie.alert(1, 'Le livre a été ajouté.', 3);
            $location.path('/list-books/');
        }, function (response) {
            $scope.progress = false;
            showUploadError(response.status);
        }, function (evt) {
            $scope.progress = parseInt(100.0 * evt.loaded / evt.total) || 1;
        });
    };
}];
