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

// The screens that change the home page have a link to its preview: what they change, and the section to show
var homePage = {
    highlights: { text: 'Les favoris sont écrits sur le paysage de la page d\'accueil.' },
    walks: { text: 'Les 6 dernières balades sont sur la page d\'accueil.', section: 'last-walks' },
    shops: { text: 'Les points de vente sont sur la page d\'accueil.', section: 'shops' },
    songs: { text: 'Les 3 dernières chansons sont sur la page d\'accueil.', section: 'songs' },
    documents: { text: 'Les 4 derniers documents sont sur la page d\'accueil.', section: 'documents' }
};

app.config(['$routeProvider', function ($routeProvider) {
    // Route configuration
    $routeProvider
        .when('/', {
            templateUrl: '/views/home.html',
            controller: 'HomeCtrl'
        })
        .when('/publish/', {
            templateUrl: '/views/publish.html',
            controller: 'PublishCtrl',
            homePage: homePage.walks
        })
        .when('/list-walks/', {
            templateUrl: '/views/list-walks.html',
            controller: 'ListWalksCtrl',
            homePage: homePage.walks
        })
        .when('/list-categories/', {
            templateUrl: '/views/list-categories.html',
            controller: 'ListCategoriesCtrl'
        })
        .when('/edit-walk/:id', {
            templateUrl: '/views/edit-walk.html',
            controller: 'EditWalkCtrl',
            homePage: homePage.walks
        })
        .when('/list-shops/', {
            templateUrl: '/views/list-shops.html',
            controller: 'ListShopsCtrl',
            homePage: homePage.shops
        })
        .when('/list-highlights/', {
            templateUrl: '/views/list-highlights.html',
            controller: 'ListHighlightsCtrl',
            homePage: homePage.highlights
        })
        .when('/edit-shop/:id', {
            templateUrl: '/views/edit-shop.html',
            controller: 'EditShopCtrl',
            homePage: homePage.shops
        })
        .when('/edit-walk/:id/zip/', {
            templateUrl: '/views/change-zip.html',
            controller: 'ChangeZipCtrl',
            homePage: homePage.walks
        })
        .when('/metas/', {
            templateUrl: '/views/metas.html',
            controller: 'MetasCtrl'
        })
        .when('/list-songs/', {
            templateUrl: '/views/list-songs.html',
            controller: 'ListSongsCtrl',
            homePage: homePage.songs
        })
        .when('/edit-song/:id', {
            templateUrl: '/views/edit-song.html',
            controller: 'EditSongCtrl',
            homePage: homePage.songs
        })
        .when('/publish-song/', {
            templateUrl: '/views/publish-song.html',
            controller: 'PublishSongCtrl',
            homePage: homePage.songs
        })
        .when('/list-documents/', {
            templateUrl: '/views/list-documents.html',
            controller: 'ListDocumentsCtrl',
            homePage: homePage.documents
        })
        .when('/publish-document/', {
            templateUrl: '/views/publish-document.html',
            controller: 'PublishDocumentCtrl',
            homePage: homePage.documents
        })
        .when('/edit-document/:id', {
            templateUrl: '/views/edit-document.html',
            controller: 'EditDocumentCtrl',
            homePage: homePage.documents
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
// An open preview of the home page updates itself when something is saved (see home-preview/index.js)
app.config(['$httpProvider', function ($httpProvider) {
    if (!window.BroadcastChannel) return;
    var channel = new BroadcastChannel('admin-saved');
    $httpProvider.interceptors.push(function () {
        return {
            response: function (response) {
                if (response.config.method !== 'GET') channel.postMessage(response.config.url);
                return response;
            }
        };
    });
}]);
app.run(['$rootScope', '$location', '$route', 'notie', function ($rootScope, $location, $route, notie) {
    $rootScope.$error = function () { // Send message error
        notie.alert(3, 'Une erreur est survenue.', 3);
    }
    $rootScope.$goTo = function (path) {
        $location.path(path);
    }
    $rootScope.$path = function () { // Current route path, to highlight the active nav link
        return $location.path();
    }
    $rootScope.$homePage = function () { // What the current screen changes on the home page
        return $route.current && $route.current.homePage;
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
app.directive('homeView', function () { // Calls the given function with the element, then what it returns when the element is removed
    return function (scope, element, attrs) {
        scope.$on('$destroy', scope.$eval(attrs.homeView)(element[0]));
    };
});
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