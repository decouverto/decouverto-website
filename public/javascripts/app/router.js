// Shows the screen of the address, and keeps the place in each page of the history
var ROUTES = [
    ['home', /^\/app\/?$/],
    ['walks', /^\/app\/balades\/?$/],
    ['walk', /^\/app\/rando\/(\w+)\/?$/],
    ['map', /^\/app\/rando\/(\w+)\/carte\/?$/],
    ['point', /^\/app\/rando\/(\w+)\/point\/(\d+)\/?$/],
    ['settings', /^\/app\/reglages\/?$/],
    ['informations', /^\/app\/informations\/?$/]
];

var screens;
var listener;
var current = null;
// How far each page of the history was scrolled
var places = new Map();
var isLeaving = false;

function find(path) {
    for (var i = 0; i < ROUTES.length; i++) {
        var match = path.match(ROUTES[i][1]);
        if (match) return { name: ROUTES[i][0], params: match.slice(1) };
    }
    return null;
}

function createKey() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

async function render(isBack) {
    var route = find(location.pathname);
    if (!route) {
        history.replaceState({ key: createKey() }, '', '/app/');
        route = { name: 'home', params: [] };
    }
    if (!history.state || !history.state.key) history.replaceState({ key: createKey() }, '');
    var key = history.state.key;
    var screen = screens[route.name];

    isLeaving = true;
    if (current && current.hide) current.hide();
    Object.keys(screens).forEach(function (name) { screens[name].element.hidden = name !== route.name; });
    current = screen;
    document.documentElement.dataset.screen = route.name;
    listener(route.name);

    var showing = screen.show.apply(null, route.params);
    var top = isBack ? places.get(key) || 0 : 0;
    window.scrollTo(0, top);
    isLeaving = false;
    if (!isBack) focusTitle(screen.element);
    await showing;
    // The content that arrived in the meantime can make the page higher
    if (top && history.state.key === key && window.scrollY < top) window.scrollTo(0, top);
}

// For keyboards and screen readers: a new screen starts at its title
function focusTitle(element) {
    var title = element.querySelector('h1');
    if (!title) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
}

function go(path, options) {
    var isReplaced = options && options.isReplaced;
    if (location.pathname + location.hash === path) return window.scrollTo({ top: 0, behavior: 'smooth' });
    // from: whether the app can go back to its own previous page
    var state = { key: createKey(), from: isReplaced ? history.state && history.state.from : location.pathname };
    history[isReplaced ? 'replaceState' : 'pushState'](state, '', path);
    render(false);
}

module.exports = {
    // on(name): a screen is shown
    start: function (all, on) {
        screens = all;
        listener = on;
        history.scrollRestoration = 'manual';
        window.addEventListener('popstate', function () { render(true); });
        window.addEventListener('scroll', function () {
            if (!isLeaving && history.state) places.set(history.state.key, window.scrollY);
        }, { passive: true });
        document.addEventListener('click', function (event) {
            var link = event.target.closest('a[href^="/app/"]');
            if (!link || link.target || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
            event.preventDefault();
            go(link.getAttribute('href'));
        });
        return render(false);
    },
    go: go,
    // To the page before, or to this one if the app was opened here
    back: function (path) {
        if (history.state && history.state.from) history.back();
        else go(path, { isReplaced: true });
    },
    // Whether this screen is still the one of the address: what arrives late must not be shown elsewhere
    isAt: function (path) { return location.pathname.replace(/\/$/, '') === path.replace(/\/$/, ''); }
};
