// Finds a walk: the screen of the page of the walks, with what is on the phone
var store = require('../store.js');
var settings = require('../settings.js');
var downloads = require('../downloads.js');
var dom = require('../dom.js');
var walksBrowser = require('../../shared/walks-browser.js');

var element = document.getElementById('screen-walks');
var walks = element.querySelector('.walks');
var onlyDownloaded = document.getElementById('only-downloaded');
var moreFilters = document.getElementById('more-filters');
var filters = document.getElementById('filters');
var views = element.querySelectorAll('[data-view-button]');

var browser = null;
var isOnlyDownloaded = false;
// Whether the list was made without network: the walks of the phone are then the first ones
var isOfflineFirst = !navigator.onLine;
var hasChanged = false;

function isOnPhone(walk) {
    var record = store.get(walk.id);
    return !!(record && record.current);
}

function decorate(card, walk) {
    var badge = card.querySelector('.badge--phone');
    if (!isOnPhone(walk)) {
        if (badge) badge.remove();
    } else if (!badge) {
        card.querySelector('.walk-card__facts').appendChild(dom.h('span', { class: 'badge badge--phone' }, 'Téléchargée'));
    }
}

// On a phone, the list and the map take turns
function setView(name) {
    walks.dataset.view = name;
    views.forEach(function (button) { button.setAttribute('aria-pressed', button.dataset.viewButton === name); });
}

views.forEach(function (button) {
    button.addEventListener('click', function () {
        setView(button.dataset.viewButton);
        window.scrollTo(0, 0);
    });
});

moreFilters.addEventListener('click', function () {
    var isOpen = filters.classList.toggle('is-open');
    moreFilters.setAttribute('aria-expanded', isOpen);
    moreFilters.textContent = isOpen ? 'Moins de filtres' : 'Plus de filtres';
});

onlyDownloaded.addEventListener('click', function () {
    isOnlyDownloaded = !isOnlyDownloaded;
    onlyDownloaded.setAttribute('aria-pressed', isOnlyDownloaded);
    browser.update();
});

downloads.on(function () {
    if (!browser) return;
    if (element.hidden) hasChanged = true;
    else browser.decorateCards();
});

function updateNetwork() {
    if (!browser || isOfflineFirst === !navigator.onLine) return;
    isOfflineFirst = !navigator.onLine;
    browser.update();
}
window.addEventListener('online', updateNetwork);
window.addEventListener('offline', updateNetwork);

function start() {
    setView('list');
    browser = walksBrowser({
        getAddress: function (id) { return '/app/rando/' + id + '/'; },
        isNewTab: false,
        isEndless: true,
        background: settings.get('background'),
        isActive: function () { return !element.hidden; },
        isKept: function (walk) { return !isOnlyDownloaded || isOnPhone(walk); },
        compare: function (a, b) { return isOfflineFirst ? isOnPhone(b) - isOnPhone(a) : 0; },
        decorate: decorate,
        onMap: function () { setView('map'); },
        onList: function () { setView('list'); }
    });
}

module.exports = {
    element: element,
    title: 'Balades',
    show: function () {
        if (!browser) return start();
        // The list is still there, with its filters
        browser.writeAddress();
        browser.setBackground(settings.get('background'));
        if (hasChanged) {
            hasChanged = false;
            if (isOnlyDownloaded) browser.update();
            else browser.decorateCards();
        }
    }
};
