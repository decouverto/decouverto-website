var siteTexts = require('../site-texts.js');
var createHomeView = require('../services/home-view.js');
var format = require('../../../../libs/format.js');

var MAX_RESULTS = 8;

// "Rocher de Dabo" and "rocher de dabo" are the same
function normalize(text) {
    return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

module.exports = ['$scope', '$http', '$timeout', '$window', '$rootScope', 'notie', function ($scope, $http, $timeout, $window, $rootScope, notie) {
    var texts = angular.copy(siteTexts);
    var fields = texts.pages.concat(texts.google);
    texts.home.forEach(function (section) { fields = fields.concat(section.texts); });

    $scope.texts = texts;
    $scope.tab = 'home';
    $scope.opened = texts.home[0];
    $scope.walk = { isOpen: false, search: '', results: [] };
    $scope.tinymceOptions = {
        inline: false,
        menubar: false,
        skin: 'lightgray',
        theme: 'modern'
    };

    $http.get('/api/metas').success(function (data) {
        fields.forEach(function (field) {
            field.value = field.saved = data.hasOwnProperty(field.id) ? data[field.id] : '';
        });
        $scope.isReady = true;
    }).error($rootScope.$error);

    /* Changes */
    $scope.isChanged = function (field) {
        return field.value !== field.saved;
    };
    $scope.countChanges = function (list) {
        return (list || fields).filter($scope.isChanged).length;
    };
    $scope.undo = function (field) {
        field.value = field.saved;
    };
    $scope.undoAll = function () {
        notie.confirm('Revenir aux textes enregistrés ? Vos changements seront perdus.', 'Oui', 'Annuler', function () {
            $scope.$evalAsync(function () { fields.forEach($scope.undo); });
        });
    };
    function getChanges() {
        var values = {};
        fields.filter($scope.isChanged).forEach(function (field) { values[field.id] = field.value; });
        return values;
    }

    $scope.save = function () {
        var values = getChanges();
        var count = Object.keys(values).length;
        if (!count || $scope.isSaving) return;
        $scope.isSaving = true;
        $http.put('/api/metas', values).success(function () {
            fields.forEach(function (field) {
                if (values.hasOwnProperty(field.id)) field.saved = values[field.id];
            });
            notie.alert(1, count > 1 ? count + ' textes enregistrés.' : 'Texte enregistré.', 3);
        }).error(function () {
            notie.alert(3, 'Rien n\'a été enregistré. Vos textes restent à l\'écran : vérifiez que vous êtes toujours connecté, puis réessayez.', 8);
        }).finally(function () {
            $scope.isSaving = false;
        });
    };

    /* Sections of the home page */
    function focus(field) {
        $timeout(function () {
            var input = document.getElementById('text-' + field.id);
            if (!input) return;
            input.focus();
            input.scrollIntoView({ block: 'nearest' });
        });
    }
    $scope.toggle = function (section, event) {
        $scope.opened = $scope.opened === section ? null : section;
        $scope.walk.isOpen = false;
        if (view) view.select($scope.opened ? section.texts[0].id : null);
        // The section that was open above has closed: this one has moved
        var title = event.currentTarget;
        $timeout(function () { title.scrollIntoView({ block: 'nearest' }); });
    };
    $scope.show = function (field) {
        if (view) view.select(field.id);
    };
    $scope.countRows = function (field) {
        return String(field.value || '').split('\n').reduce(function (rows, line) {
            return rows + Math.max(1, Math.ceil(line.length / 46));
        }, 0);
    };
    $scope.hasNumbers = function (field) {
        return field.numbers || String(field.value).indexOf('{') !== -1;
    };
    $scope.addNumber = function (field, number) {
        var input = document.getElementById('text-' + field.id);
        var start = input.selectionStart;
        field.value = input.value.slice(0, start) + number.code + input.value.slice(input.selectionEnd);
        $timeout(function () {
            input.focus();
            input.setSelectionRange(start + number.code.length, start + number.code.length);
        });
    };

    /* Choice of a walk */
    $scope.$watch('opened', function (section) {
        var needsWalks = section && section.texts.some(function (field) { return field.type === 'walk'; });
        if (!needsWalks || $scope.walks) return;
        $http.get('/api/walks').success(function (walks) {
            $scope.walks = walks.map(function (walk) {
                return {
                    id: walk.id,
                    title: format.title(walk.title),
                    details: [format.title(walk.zone), format.km(walk.distance)].filter(Boolean).join(', '),
                    words: normalize([walk.title, walk.zone, walk.id].join(' '))
                };
            });
        }).error($rootScope.$error);
    });
    $scope.getWalk = function (id) {
        return ($scope.walks || []).find(function (walk) { return walk.id === String(id).trim(); });
    };
    $scope.openWalks = function () {
        $scope.walk = { isOpen: true, search: '', results: [] };
        $timeout(function () {
            var input = document.getElementById('walk-search');
            input.focus();
            input.parentNode.scrollIntoView(); // The results come below
        });
    };
    $scope.findWalks = function () {
        // The address of a walk can be pasted too
        var words = normalize($scope.walk.search).replace(/^.*\/rando\/([\w-]+).*$/, '$1').split(/\s+/).filter(Boolean);
        var results = words.length ? $scope.walks.filter(function (walk) {
            return words.every(function (word) { return walk.words.indexOf(word) !== -1; });
        }) : [];
        $scope.walk.results = results.slice(0, MAX_RESULTS);
        $scope.walk.more = results.length - $scope.walk.results.length;
    };
    $scope.chooseWalk = function (field, walk) {
        field.value = walk.id;
        $scope.walk.isOpen = false;
        focus(field);
    };

    /* The home page beside the texts, when the window is wide enough */
    var view = null;
    var wide = $window.matchMedia('(min-width: 1100px)');
    function checkWidth() {
        $scope.$evalAsync(function () { $scope.isWide = wide.matches; });
    }
    $scope.isWide = wide.matches;
    wide.addListener(checkWidth);

    $scope.startView = function (box) {
        view = createHomeView(box, {
            select: function (id) {
                $scope.$apply(function () {
                    var section = texts.home.find(function (el) {
                        return el.texts.some(function (field) { return field.id === id; });
                    });
                    $scope.opened = section;
                    view.select(id);
                    focus(section.texts.find(function (field) { return field.id === id; }));
                });
            },
            state: function (isUpToDate) {
                $scope.$evalAsync(function () { $scope.isViewLate = !isUpToDate; });
            }
        });
        if ($scope.opened) view.select($scope.opened.texts[0].id);
        updateView();
        return function () {
            view.stop();
            view = null;
        };
    };
    function updateView() {
        if (view) view.update(getChanges());
    }
    var timer = null;
    $scope.$watch(function () { return JSON.stringify(getChanges()); }, function (after, before) {
        if (after === before) return;
        $timeout.cancel(timer);
        timer = $timeout(updateView, 150);
    });

    /* Nothing is lost without a warning */
    function warn(event) {
        if ($scope.countChanges()) event.preventDefault();
    }
    function onKey(event) {
        if ((event.ctrlKey || event.metaKey) && event.key === 's') {
            event.preventDefault();
            $scope.$apply($scope.save);
        }
    }
    $window.addEventListener('beforeunload', warn);
    $window.addEventListener('keydown', onKey);
    $scope.$on('$locationChangeStart', function (event) {
        var count = $scope.countChanges();
        if (count && !$window.confirm('Vos changements ne sont pas enregistrés. Quitter cette page et les perdre ?')) event.preventDefault();
    });
    $scope.$on('$destroy', function () {
        $window.removeEventListener('beforeunload', warn);
        $window.removeEventListener('keydown', onKey);
        wide.removeListener(checkWidth);
    });
}];
