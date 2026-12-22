module.exports = ['$scope', '$http', '$rootScope', 'Upload', 'notie', '$location', function ($scope, $http, $rootScope, Upload, notie, $location) {
    $scope.progress = false;
    $scope.covers = [];

    // Load available music covers
    $http.get('/music_cover/music-cover.json').success(function (data) {
        $scope.covers = data;
    }).error(function () {
        $scope.covers = [];
    });

    // Get cover image URL for preview
    $scope.getCoverImageUrl = function () {
        if (!$scope.cover) return null;
        return '/music_cover/' + $scope.cover + '.png';
    };

    // Watch for audio file selection and auto-fill title if empty
    $scope.$watch('audio', function (newAudio) {
        if (newAudio && !$scope.title) {
            // Extract filename without extension
            var filename = newAudio.name;
            var lastDotIndex = filename.lastIndexOf('.');
            if (lastDotIndex > 0) {
                filename = filename.substring(0, lastDotIndex);
            }
            $scope.title = filename;
        }
    });

    $scope.upload = function () {
        if (!$scope.title || !$scope.audio) {
            notie.alert(3, 'Veuillez remplir le titre et sélectionner un fichier audio.', 3);
            return;
        }

        // Generate ID from title
        var id = $scope.title.toLowerCase()
            .replace(/[àáâãäå]/g, 'a')
            .replace(/[èéêë]/g, 'e')
            .replace(/[ìíîï]/g, 'i')
            .replace(/[òóôõö]/g, 'o')
            .replace(/[ùúûü]/g, 'u')
            .replace(/[ç]/g, 'c')
            .replace(/[^a-z0-9]/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '');

        Upload.upload({
            url: '/api/songs/',
            data: {
                id: id,
                title: $scope.title,
                description: $scope.description,
                audio: $scope.audio,
                // A form sends null as the text "null"
                cover: $scope.cover || ''
            }
        }).then(function () {
            notie.alert(1, 'La chanson a été sauvegardée.', 3);
            $location.path('/list-songs/');
        }, function () {
            $scope.progress = false;
            notie.alert(3, 'Une erreur a eu lieu lors de l\'envoie du fichier.', 3);
        }, function (evt) {
            $scope.progress = parseInt(100.0 * evt.loaded / evt.total);
        });
    };
}];
