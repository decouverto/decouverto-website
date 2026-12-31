// First screen: go on with a walk, open a downloaded one, or find another one
var dom = require('../dom.js');
var h = dom.h;
var icon = dom.icon;
var format = require('../format.js');
var router = require('../router.js');
var store = require('../store.js');
var settings = require('../settings.js');
var downloads = require('../downloads.js');
var install = require('../install.js');
var sharePosition = require('../share-position.js');

var element = document.getElementById('screen-home');
var content = element.querySelector('.content');

function createResume(progress) {
    return h('section', { class: 'resume' },
        h('h2', null, progress.title),
        h('a', { class: 'btn', href: '/app/rando/' + progress.id + '/carte' }, 'Reprendre la balade'),
        h('button', {
            type: 'button',
            class: 'link',
            onclick: function () {
                settings.leaveWalk();
                render();
            }
        }, 'Terminer cette balade')
    );
}

function describe(record) {
    var state = downloads.getState(record.id);
    if (state.name === 'running') return 'Téléchargement : ' + Math.round(state.progress * 100) + '\u00a0%';
    if (state.name === 'waiting') return 'Téléchargement en attente';
    if (state.name === 'interrupted' || state.name === 'incomplete') {
        return state.isReady ? 'Mise à jour à terminer' : 'Téléchargement à terminer (' + Math.round(state.progress * 100) + '\u00a0%)';
    }
    var facts = record.info.dist + '\u00a0km';
    return facts + (record.current.sounds ? ', ' + format.plural(record.current.sounds, 'son') : '');
}

function createRow(record) {
    return h('li', { 'data-walk': record.id },
        h('a', { class: 'row', href: '/app/rando/' + record.id + '/' },
            h('span', { class: 'row__title' }, record.info.title),
            h('span', { class: 'row__facts' }, describe(record)),
            icon('next')
        )
    );
}

function createFirstSteps() {
    return h('ol', { class: 'signs' },
        h('li', null, h('b', null, 'Choisissez'), ' une balade près de chez vous.'),
        h('li', null, h('b', null, 'Téléchargez'), '-la avec du réseau : carte, sons et images.'),
        h('li', null, h('b', null, 'Partez'), '. Sur place, tout fonctionne sans réseau.')
    );
}

function createInstall() {
    var way = install.getWay();
    if (!way) return null;
    return h('section', { class: 'note' },
        h('p', null, way === 'button' ?
            'Ajoutez Découverto à votre écran d’accueil pour l’ouvrir comme une application.' :
            'Sur iPhone, installez l’application avant de télécharger : Safari peut effacer vos balades.'),
        h('button', { type: 'button', class: 'button', onclick: install.install }, icon('install'), way === 'button' ? 'Installer l’application' : 'Voir comment installer')
    );
}

function render() {
    var records = store.all();
    var progress = settings.getProgress();
    dom.fill(content, [
        progress && createResume(progress),
        records.length ? h('section', null, h('h2', null, 'Sur votre téléphone'), h('ul', { class: 'rows' }, records.map(createRow))) : createFirstSteps(),
        h('a', { class: progress ? 'button button--wide' : 'btn', href: '/app/balades/' }, progress && icon('search'), 'Trouver une balade'),
        h('button', { type: 'button', class: 'button button--wide', onclick: sharePosition }, icon('pin'), 'Partager ma position'),
        createInstall()
    ]);
}

downloads.on(function (id) {
    if (element.hidden) return;
    var record = store.get(id);
    var row = content.querySelector('[data-walk="' + id + '"]');
    // While it moves, only the text of the row changes
    if (record && row) row.querySelector('.row__facts').textContent = describe(record);
    else render();
});
install.on(function () { if (!element.hidden) render(); });

module.exports = { element: element, title: 'Accueil', show: render };
