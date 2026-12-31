// Adds the app to the home screen of the phone
var ask = require('./dialog.js');
var dom = require('./dom.js');
var h = dom.h;

var WARNED = 'app-avertissement-iphone';
var listeners = [];
var prompt = null;

window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    prompt = event;
    listeners.forEach(function (listener) { listener(); });
});
window.addEventListener('appinstalled', function () {
    prompt = null;
    listeners.forEach(function (listener) { listener(); });
});

function isInstalled() {
    return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

// An iPad says that it is a Mac, but a Mac has no touch screen
function isApple() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function createSteps() {
    return h('ol', { class: 'steps' },
        h('li', null, 'Ouvrez cette page dans Safari.'),
        h('li', null, 'Touchez le bouton Partager : un carré avec une flèche vers le haut.'),
        h('li', null, 'Choisissez « Sur l’écran d’accueil », puis « Ajouter ».'),
        h('li', null, 'Ouvrez Découverto depuis l’écran d’accueil, et téléchargez vos balades.')
    );
}

function showSteps() {
    return ask({
        title: 'Installer sur iPhone et iPad',
        text: [createSteps()],
        actions: [{ label: 'Compris', value: 'ok', isMain: true }]
    });
}

module.exports = {
    on: function (listener) { listeners.push(listener); },
    isInstalled: isInstalled,
    isApple: isApple,
    createSteps: createSteps,
    // 'button': the browser installs the app; 'steps': the visitor does it, on Apple devices; null: nothing to offer
    getWay: function () {
        if (isInstalled()) return null;
        return prompt ? 'button' : isApple() ? 'steps' : null;
    },
    install: async function () {
        if (!prompt) return showSteps();
        var last = prompt;
        prompt = null; // it can only be used once
        last.prompt();
        await last.userChoice;
        listeners.forEach(function (listener) { listener(); });
    },
    // On an iPhone, the walks downloaded in Safari can be erased, and the installed app does not see them.
    // Returns the promise of whether to go on with the download
    warn: async function () {
        if (!isApple() || isInstalled() || localStorage.getItem(WARNED)) return true;
        var answer = await ask({
            title: 'Installez d’abord l’application',
            text: [
                'Dans Safari, cette balade pourra être effacée si vous n’ouvrez pas le site pendant plusieurs jours.',
                'Elle ne sera pas visible non plus dans l’application, si vous l’installez ensuite.'
            ],
            actions: [
                { label: 'Voir comment installer', value: 'install', isMain: true },
                { label: 'Télécharger quand même', value: 'download' }
            ]
        });
        if (answer === 'install') await showSteps();
        if (answer !== 'download') return false;
        localStorage.setItem(WARNED, '1');
        return true;
    }
};
