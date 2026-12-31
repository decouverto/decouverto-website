// How the app works, and where its content comes from. The texts are in views/app.ejs
var dom = require('../dom.js');
var install = require('../install.js');

var element = document.getElementById('screen-informations');
var target = document.getElementById('install-help');

function render() {
    var h = dom.h;
    dom.fill(target, install.isInstalled() ?
        h('p', null, 'L’application est déjà installée sur cet appareil.') :
        [
            install.getWay() === 'button' && h('button', { type: 'button', class: 'btn', onclick: install.install }, 'Installer l’application'),
            h('h3', null, 'Sur Android, avec Chrome'),
            h('p', null, 'Ouvrez le menu du navigateur (trois points), puis choisissez « Ajouter à l’écran d’accueil » ou « Installer l’application ».'),
            h('h3', null, 'Sur iPhone et iPad'),
            install.createSteps(),
            h('p', null, 'Installez l’application avant de télécharger vos balades : celles de Safari n’y apparaissent pas.')
        ]);
}

install.on(function () { if (!element.hidden) render(); });

module.exports = { element: element, title: 'Informations', show: render };
