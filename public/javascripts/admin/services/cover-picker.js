// The choice of a book cover, shared by the "publish" and "edit" screens (views/cover-picker.html).
// $scope.cover.file is the chosen image, or null
module.exports = ['pdfFirstPage', function (pdfFirstPage) {
    return function ($scope, getDocument) {
        var request = 0;

        function setFile(file) {
            $scope.cover.file = file;
        }

        // An answer that arrives after another choice is ignored
        function draw(source) {
            var current = ++request;
            setFile(null);
            $scope.cover.loading = true;
            pdfFirstPage(source).then(function (result) {
                if (current === request) setFile(result.file);
            }).finally(function () {
                if (current === request) $scope.cover.loading = false;
            });
        }

        $scope.cover = {
            source: 'none',
            file: null,
            loading: false,
            choose: function (source) {
                request++;
                $scope.cover.source = source;
                $scope.cover.loading = false;
                setFile(null);
                if (source === 'document' && getDocument()) draw('/fichiers/documents/' + getDocument().file);
            },
            // The PDF stays in the browser: only the image of its first page is sent
            usePdf: function (file) {
                if (file) draw(file);
            },
            useImage: function (file) {
                if (file) setFile(file);
            },
            canUseDocument: function () {
                return !!getDocument();
            }
        };
    };
}];
