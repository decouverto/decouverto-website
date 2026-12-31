// The choices of the visitor, and what takes room on the phone
var dom = require('../dom.js');
var h = dom.h;
var icon = dom.icon;
var ask = require('../dialog.js');
var format = require('../format.js');
var store = require('../store.js');
var settings = require('../settings.js');
var downloads = require('../downloads.js');
var mapSources = require('../../shared/map-sources.js');

var element = document.getElementById('screen-settings');
var content = element.querySelector('.content');

function createChoice(name, value, label, note, sample) {
    return h('label', { class: 'choice' },
        h('input', { type: 'radio', name: name, value: value, checked: settings.get(name) === value, onchange: function () { settings.set(name, value); } }),
        h('span', null, label, note && h('small', null, note)),
        sample
    );
}

function createSwitch(name, label, note) {
    return h('label', { class: 'choice' },
        h('input', { type: 'checkbox', checked: settings.get(name), onchange: function (event) { settings.set(name, event.target.checked); } }),
        h('span', null, label, note && h('small', null, note))
    );
}

function getSize(record) {
    return ((record.current && record.current.bytes) || 0) + ((record.next && record.next.bytes) || 0);
}

async function remove(record) {
    var answer = await ask({
        title: 'Supprimer de ce téléphone ?',
        text: ['Il faudra du réseau pour télécharger à nouveau « ' + record.info.title + ' ».'],
        actions: [{ label: 'Supprimer', value: 'yes', isDanger: true }, { label: 'Garder', value: '', isMain: true }]
    });
    if (answer) await downloads.remove(record.id);
}

async function removeAll() {
    var records = store.all();
    var answer = await ask({
        title: 'Supprimer toutes les balades ?',
        text: ['Les ' + records.length + ' balades de ce téléphone seront effacées. Il faudra du réseau pour les télécharger à nouveau.'],
        actions: [{ label: 'Tout supprimer', value: 'yes', isDanger: true }, { label: 'Garder', value: '', isMain: true }]
    });
    if (!answer) return;
    for (var i = 0; i < records.length; i++) await downloads.remove(records[i].id);
}

function createStorage() {
    var records = store.all();
    if (!store.isAvailable()) return h('p', null, 'Ce navigateur ne permet pas d’enregistrer des balades, peut-être à cause d’une fenêtre privée.');
    if (!records.length) return h('p', null, 'Aucune balade sur ce téléphone.');
    var total = records.reduce(function (sum, record) { return sum + getSize(record); }, 0);
    return [
        h('p', null, format.plural(records.length, 'balade') + ', ' + format.size(total) + ' en tout.'),
        h('ul', { class: 'rows' }, records.map(function (record) {
            return h('li', { class: 'row' },
                h('span', { class: 'row__title' }, record.info.title),
                h('span', { class: 'row__facts' }, format.size(getSize(record))),
                h('button', { type: 'button', class: 'button button--danger', 'aria-label': 'Supprimer ' + record.info.title, onclick: function () { remove(record); } }, icon('trash'), 'Supprimer')
            );
        })),
        records.length > 1 && h('button', { type: 'button', class: 'button button--danger button--wide', onclick: removeAll }, icon('trash'), 'Tout supprimer')
    ];
}

var storage = h('section');

function showStorage() {
    dom.fill(storage, [h('h2', null, 'Balades sur ce téléphone'), createStorage()]);
}

function show() {
    dom.fill(content, [
        h('fieldset', null, h('legend', null, 'Apparence'),
            Object.keys(settings.THEMES).map(function (theme) {
                return createChoice('theme', theme, settings.THEMES[theme], theme === 'auto' ? 'Comme le téléphone' : null);
            })
        ),
        h('fieldset', null, h('legend', null, 'Fond de carte'),
            h('p', null, 'Pour les prochains téléchargements. Les balades déjà sur le téléphone gardent leur carte : pour la changer, ouvrez la balade.'),
            settings.BACKGROUNDS.map(function (id) {
                return createChoice('background', id, mapSources[id].name, mapSources[id].offline ? null : 'En ligne uniquement');
            })
        ),
        h('fieldset', null, h('legend', null, 'Couleur du tracé'),
            Object.keys(settings.COLOURS).map(function (colour) {
                return createChoice('colour', colour, settings.COLOURS[colour], null, h('i', { class: 'sample', style: 'background:' + colour }));
            })
        ),
        h('fieldset', null, h('legend', null, 'Pendant la balade'),
            createSwitch('hasArrow', 'Montrer le sens de départ', 'Une flèche au début du tracé'),
            createSwitch('isScreenOn', 'Garder l’écran allumé sur la carte', 'Plus pratique, mais la batterie se vide plus vite')
        ),
        storage
    ]);
    showStorage();
}

downloads.on(function (id) {
    if (element.hidden) return;
    var state = downloads.getState(id);
    if (state.name !== 'running') showStorage();
});

module.exports = { element: element, title: 'Réglages', show: show };
