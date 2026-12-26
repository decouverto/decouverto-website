module.exports = ['$scope', '$http', '$rootScope', 'notie', '$location', function ($scope, $http, $rootScope, notie, $location) {
    var metas = [
        {
            id: 'short_desc',
            name: 'Description courte',
            note: 'Description affiché sur Google et en partagant le site',
            type: 'text',
            value: ''
        },
        {
            id: 'app_doc',
            name: 'Documentation application',
            note: 'Paragraphe affiché sur la page d\'installation pour expliquer le fonctionnement de l\'application',
            type: 'html',
            value: ''
        },
        {
            id: 'books',
            name: 'Livres',
            note: 'Introduction de la page des livres',
            type: 'html',
            value: ''
        },
        {
            id: 'documents',
            name: 'Documents',
            note: 'Introduction de la page des documents',
            type: 'html',
            value: ''
        }
    ];
 
    // Texts of the home page, in the order of the page
    var home = function (id, name, type, note) {
        return { id: 'home_' + id, name: name, type: type || 'text', note: note, value: '' };
    };
    $scope.groups = [
        { name: 'Page d\'accueil', note: 'Un texte vide n\'est pas affiché. {balades}, {commentees} et {chansons} sont remplacés par les nombres actuels.', metas: [
            home('intro', 'Introduction', 'lines', 'Sous le nom du site'),
            home('demo_title', 'Titre de la balade à écouter'),
            home('demo_text', 'Texte de la balade à écouter', 'lines'),
            home('demo_walk', 'Balade ouverte par le bouton', 'text', 'Identifiant du parcours, par exemple G12LcJ8. Son kilométrage est écrit sur le bouton.'),
            home('sign_walks', 'Panneau : Randonnées'),
            home('sign_app', 'Panneau : Application'),
            home('sign_books', 'Panneau : Livres'),
            home('sign_songs', 'Panneau : Chansons'),
            home('sign_documents', 'Panneau : Documents'),
            home('sign_podcasts', 'Panneau : Podcasts'),
            home('sign_calendar', 'Panneau : Calendrier'),
            home('map_title', 'Titre de la carte'),
            home('map_text', 'Texte de la carte', 'lines'),
            home('last_title', 'Titre des dernières balades'),
            home('app_title', 'Titre de l\'application'),
            home('app_text', 'Texte de l\'application', 'lines'),
            home('app_steps', 'Étapes pour utiliser l\'application', 'lines', 'Une étape par ligne'),
            home('app_note', 'Avertissement de l\'application', 'lines'),
            home('books_title', 'Titre des livres'),
            home('books_text', 'Texte des livres', 'lines'),
            home('shops_title', 'Titre des points de vente'),
            home('songs_title', 'Titre des chansons'),
            home('songs_text', 'Texte des chansons', 'lines'),
            home('documents_title', 'Titre des documents'),
            home('documents_text', 'Texte des documents', 'lines')
        ] },
        { name: 'Autres pages', metas: metas }
    ];

    $scope.tinymceOptions = {
        inline: false,
        skin: 'lightgray',
        theme: 'modern'
    };

    $http.get('/api/metas').success(function (data) {
        $scope.groups.forEach(function (group) {
            group.metas.forEach(function (el) {
                if (data.hasOwnProperty(el.id)) {
                    el.value = data[el.id];
                }
            });
        });
    }).error($rootScope.$error);

    $scope.updateMeta = function (meta) {
        notie.confirm('Êtes-vous sûre de vouloir modifier "' + meta.name.toLowerCase() + '" ?', 'Oui', 'Annuler', function () {
            $http.put('/api/metas/' + meta.id, {
                value: meta.value
            }).success(function () {
                notie.alert(1, '"' + meta.name.toLowerCase() + '" a été modifié.', 3);
            }).error($rootScope.$error);
        });
    };
}];