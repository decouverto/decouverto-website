// The nearest walks. The position stays in the browser.
var distance = require('../shared/distance.js');

var COUNT = 5;

function describe(walk, away) {
    var item = document.createElement('li');
    var link = document.createElement('a');
    var title = document.createElement('b');
    var details = document.createElement('span');
    var length = document.createElement('span');
    link.href = '/rando/' + walk.id;
    title.textContent = walk.title;
    details.textContent = 'Départ à ' + distance.format(away) + ' de vous';
    length.className = 'km';
    length.textContent = walk.dist + ' km';
    link.append(title, details, length);
    item.appendChild(link);
    return item;
}

module.exports = function (getWalks) {
    var target = document.getElementById('nearby');

    function say(message) {
        target.hidden = false;
        target.innerHTML = '<p role="status"></p>';
        target.firstChild.textContent = message;
    }

    document.getElementById('nearby-button').addEventListener('click', function () {
        if (!navigator.geolocation) return say('Votre navigateur ne donne pas votre position. Utilisez plutôt la carte des balades.');
        say('Recherche de votre position…');
        navigator.geolocation.getCurrentPosition(function (position) {
            getWalks().then(function (walks) {
                var list = document.createElement('ol');
                list.className = 'list';
                walks.map(function (walk) {
                    return { walk: walk, away: distance.between(position.coords, walk) };
                }).sort(function (a, b) {
                    return a.away - b.away;
                }).slice(0, COUNT).forEach(function (el) {
                    list.appendChild(describe(el.walk, el.away));
                });
                say('Les cinq départs les plus proches :');
                target.appendChild(list);
            }, function () {
                say('La liste des départs n’a pas pu être chargée. Vérifiez votre connexion et réessayez.');
            });
        }, function () {
            say('Votre position n’est pas disponible. Autorisez-la dans le navigateur, ou utilisez la carte des balades.');
        }, { timeout: 10000, maximumAge: 600000 });
    });
};
