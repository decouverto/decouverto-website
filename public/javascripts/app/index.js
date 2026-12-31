// The app of Découverto that works without network: see PLAN-PWA.md
var store = require('./store.js');
var router = require('./router.js');
var walkData = require('./walk-data.js');
var dock = require('./dock.js');

var screens = {
    home: require('./screens/home.js'),
    walks: require('./screens/walks.js'),
    walk: require('./screens/walk.js'),
    map: require('./screens/map.js'),
    point: require('./screens/point.js'),
    settings: require('./screens/settings.js'),
    informations: require('./screens/informations.js')
};
var TABS = { home: 'home', walks: 'walks', walk: 'walks', settings: 'settings', informations: 'informations' };

function onScreen(name) {
    document.title = screens[name].title + ' | Découverto';
    document.querySelectorAll('#tabs a').forEach(function (tab) {
        if (tab.dataset.tab === TABS[name]) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
    });
    dock.setScreen(name);
}

// The route is asked for as soon as the finger touches the walk, before the end of the touch
document.addEventListener('pointerdown', function (event) {
    var link = event.target.closest('a[href^="/app/rando/"]');
    if (link) walkData.load(link.pathname.split('/')[3]).catch(function () {});
}, { passive: true });

async function startWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!__SERVICE_WORKER__) {
        // While the site is being changed, it would hide the changes
        (await navigator.serviceWorker.getRegistrations()).forEach(function (registration) {
            if (new URL(registration.scope).pathname === '/app/') registration.unregister();
        });
        return;
    }
    var registration = await navigator.serviceWorker.register('/app/sw.js', { scope: '/app/', updateViaCache: 'none' });
    function watch(worker) {
        if (!worker) return;
        worker.addEventListener('statechange', function () {
            // Without controller, it is the first version: there is nothing to replace
            if (worker.state === 'installed' && navigator.serviceWorker.controller) dock.offerUpdate(worker);
        });
    }
    if (registration.waiting && navigator.serviceWorker.controller) dock.offerUpdate(registration.waiting);
    watch(registration.installing);
    registration.addEventListener('updatefound', function () { watch(registration.installing); });
    // An installed app can stay open for days
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && navigator.onLine) registration.update().catch(console.error);
    });
}

store.open().then(function () {
    return router.start(screens, onScreen);
}).catch(console.error);

// After the first screen: it has priority on the network
if (document.readyState === 'complete') startWorker().catch(console.error);
else window.addEventListener('load', function () { startWorker().catch(console.error); });
