require('angular'); /*global angular*/
require('angular-route');
require('ng-notie');
require('ng-file-upload');
require('./tinymce/tinymce.min.js');
require('./tinymce/ui-tinymce.js');

var qrcode = require('qrcode-generator');
window.qrcode = qrcode;
require('../../../node_modules/qrcode-generator/qrcode_UTF8.js');
require('angular-qrcode');


var app = angular.module('Decouverto', ['ngNotie', 'ngRoute', 'ngFileUpload', 'monospaced.qrcode', 'ui.tinymce']);
app.config(['$routeProvider', function ($routeProvider) {
    // Route configuration
    // Browsers keep the views for 3 days: add or change the number (?v=) of a view after changing it
    $routeProvider
        .when('/', {
            templateUrl: '/views/home.html?v=2',
            controller: 'HomeCtrl'
        })
        .when('/publish/', {
            templateUrl: '/views/publish.html',
            controller: 'PublishCtrl'
        })
        .when('/list-walks/', {
            templateUrl: '/views/list-walks.html',
            controller: 'ListWalksCtrl'
        })
        .when('/list-categories/', {
            templateUrl: '/views/list-categories.html',
            controller: 'ListCategoriesCtrl'
        })
        .when('/edit-walk/:id', {
            templateUrl: '/views/edit-walk.html',
            controller: 'EditWalkCtrl'
        })
        .when('/list-shops/', {
            templateUrl: '/views/list-shops.html',
            controller: 'ListShopsCtrl'
        })
        .when('/list-highlights/', {
            templateUrl: '/views/list-highlights.html',
            controller: 'ListHighlightsCtrl'
        })
        .when('/edit-shop/:id', {
            templateUrl: '/views/edit-shop.html',
            controller: 'EditShopCtrl'
        })
        .when('/edit-walk/:id/zip/', {
            templateUrl: '/views/change-zip.html',
            controller: 'ChangeZipCtrl'
        })
        .when('/metas/', {
            templateUrl: '/views/metas.html',
            controller: 'MetasCtrl'
        })
        .when('/list-songs/', {
            templateUrl: '/views/list-songs.html',
            controller: 'ListSongsCtrl'
        })
        .when('/edit-song/:id', {
            templateUrl: '/views/edit-song.html',
            controller: 'EditSongCtrl'
        })
        .when('/publish-song/', {
            templateUrl: '/views/publish-song.html',
            controller: 'PublishSongCtrl'
        })
        .when('/list-documents/', {
            templateUrl: '/views/list-documents.html',
            controller: 'ListDocumentsCtrl'
        })
        .when('/publish-document/', {
            templateUrl: '/views/publish-document.html',
            controller: 'PublishDocumentCtrl'
        })
        .when('/edit-document/:id', {
            templateUrl: '/views/edit-document.html',
            controller: 'EditDocumentCtrl'
        })
        .when('/list-books/', {
            templateUrl: '/views/list-books.html',
            controller: 'ListBooksCtrl'
        })
        .when('/publish-book/', {
            templateUrl: '/views/publish-book.html',
            controller: 'PublishBookCtrl'
        })
        .when('/edit-book/:id', {
            templateUrl: '/views/edit-book.html',
            controller: 'EditBookCtrl'
        })
        .otherwise({
            redirectTo: '/'
        });
}]);
app.run(['$rootScope', '$location', 'notie', function ($rootScope, $location, notie) {
    $rootScope.$error = function () { // Send message error
        notie.alert(3, 'Une erreur est survenue.', 3);
    }
    $rootScope.$goTo = function (path) {
        $location.path(path);
    }
    $rootScope.$path = function () { // Current route path, to highlight the active nav link
        return $location.path();
    }
}]);
app.factory('pdfFirstPage', require('./services/pdf-first-page.js'));
app.factory('coverPicker', require('./services/cover-picker.js'));
app.factory('slug', require('./services/slug.js'));
app.factory('showUploadError', require('./services/show-upload-error.js'));
app.controller('HomeCtrl', require('./controllers/home.js'));
app.controller('PublishCtrl', require('./controllers/publish.js'));
app.controller('ListWalksCtrl', require('./controllers/list-walks.js'));
app.controller('ListCategoriesCtrl', require('./controllers/list-categories.js'));
app.controller('EditWalkCtrl', require('./controllers/edit-walk.js'));
app.controller('ListShopsCtrl', require('./controllers/list-shops.js'));
app.controller('ListHighlightsCtrl', require('./controllers/list-highlights.js'));
app.controller('EditShopCtrl', require('./controllers/edit-shop.js'));
app.controller('MetasCtrl', require('./controllers/metas.js'));
app.controller('ChangeZipCtrl', require('./controllers/change-zip.js'));
app.controller('ListSongsCtrl', require('./controllers/list-songs.js'));
app.controller('EditSongCtrl', require('./controllers/edit-song.js'));
app.controller('PublishSongCtrl', require('./controllers/publish-song.js'));
app.controller('ListDocumentsCtrl', require('./controllers/list-documents.js'));
app.controller('PublishDocumentCtrl', require('./controllers/publish-document.js'));
app.controller('EditDocumentCtrl', require('./controllers/edit-document.js'));
app.controller('ListBooksCtrl', require('./controllers/list-books.js'));
app.controller('PublishBookCtrl', require('./controllers/publish-book.js'));
app.controller('EditBookCtrl', require('./controllers/edit-book.js'));