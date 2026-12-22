module.exports = ['$scope', '$http', '$rootScope', 'Upload', 'notie', '$location', 'pdfFirstPage', 'slug', 'showUploadError', function ($scope, $http, $rootScope, Upload, notie, $location, pdfFirstPage, slug, showUploadError) {
    $scope.progress = false;
    $scope.categories = [];
    $scope.doc = { listed: true, downloadable: true };
    $scope.thumbnail = null;

    $http.get('/data/document-categories.json').success(function (data) {
        $scope.categories = data;
    }).error($rootScope.$error);

    // The id follows the title, until it is typed by hand
    var automaticId = '';
    $scope.updateId = function () {
        if (($scope.doc.id || '') !== automaticId) return;
        $scope.doc.id = automaticId = slug($scope.doc.title);
    };

    $scope.selectFile = function (file) {
        if (!file) return;
        $scope.file = file;
        if (!$scope.doc.title) {
            $scope.doc.title = file.name.replace(/\.pdf$/i, '');
            $scope.updateId();
        }
        $scope.thumbnail = null;
        $scope.doc.pages = null;
        $scope.reading = true;
        pdfFirstPage(file).then(function (result) {
            if ($scope.file !== file) return;
            $scope.thumbnail = result.file;
            $scope.doc.pages = result.pages;
        }).finally(function () {
            if ($scope.file === file) $scope.reading = false;
        });
    };

    $scope.upload = function () {
        var data = {
            id: $scope.doc.id,
            title: $scope.doc.title,
            description: $scope.doc.description || '',
            category: $scope.doc.category,
            pages: $scope.doc.pages || '',
            listed: $scope.doc.listed,
            downloadable: $scope.doc.downloadable,
            file: $scope.file
        };
        if ($scope.thumbnail) data.thumbnail = $scope.thumbnail;
        $scope.progress = 1;
        Upload.upload({ url: '/api/documents/', data: data }).then(function () {
            notie.alert(1, 'Le document a été publié.', 3);
            $location.path('/list-documents/');
        }, function (response) {
            $scope.progress = false;
            showUploadError(response.status);
        }, function (evt) {
            $scope.progress = parseInt(100.0 * evt.loaded / evt.total) || 1;
        });
    };
}];
