// Finds a walk: filters, map and list, which follow each other. The HTML is in views/includes/walks-browser.ejs.
// For the page of the walks, and for the app
var walksMap = require('./walks-map.js');
var walksData = require('./walks-data.js');
var distance = require('./distance.js');

// Cards added by each click on "Afficher plus"
var STEP = 48;
var NAMES = { theme: 'Thème', sector: 'Secteur', type: 'Type', length: 'Longueur', search: 'Recherche' };
// Names of the filters in the address of the page
var ADDRESS = { theme: 'theme', sector: 'secteur', type: 'type', length: 'longueur', search: 'recherche' };
var FILTERS = Object.keys(NAMES);
// Kilometres, from the first one to just before the second one
var LENGTHS = { 'moins-de-5': [0, 5], '5-a-10': [5, 10], '10-a-15': [10, 15], 'plus-de-15': [15, Infinity] };

// options.getAddress(id): address of the page of a walk; options.isNewTab: opens it in another tab
// options.isActive(): the screen is visible. Otherwise, the address of the page belongs to another one
// options.isKept(walk): one more filter; options.compare(a, b): one more order, before the others
// options.decorate(card, walk): completes a card
// options.isEndless: the next cards arrive while scrolling
// options.background: first background of the map, when the page has no buttons to choose it
// options.onMap(), options.onList(): the visitor is sent to the map, or back to the list
module.exports = function (options) {
    options = Object.assign({
        getAddress: function (id) { return '/rando/' + id; },
        isNewTab: true,
        isActive: function () { return true; },
        isKept: function () { return true; },
        compare: function () { return 0; },
        decorate: function () {},
        onMap: function () {},
        onList: function () {}
    }, options);

    var tiles = document.getElementById('tiles');
    var form = document.getElementById('filters');
    var selection = document.getElementById('selection');
    var count = document.getElementById('count');
    var activeFilters = document.getElementById('active-filters');
    var showAll = document.getElementById('show-all');
    var showMore = document.getElementById('show-more');
    var cards = document.getElementById('walk-cards');
    var noResult = document.getElementById('no-result');
    var template = document.getElementById('walk-card');
    var mapColumn = document.querySelector('.results__map');
    var mapBack = document.getElementById('map-back');
    var area = document.getElementById('area');
    var areaText = document.getElementById('area-text');
    var wholeMap = document.getElementById('whole-map');
    var AREA_HELP = areaText.textContent;
    var around = document.getElementById('around');
    var aroundMessage = document.getElementById('around-message');
    // The map is beside the list, or above it (see rando.css)
    var isNarrow = window.matchMedia('(max-width: 1000px)');

    var filters = { theme: '', sector: '', type: '', length: '', search: '' };
    // The walks that match the filters, then those that the list shows: all of them, or only those in the visible part of the map
    var matches = [];
    var results = [];
    // True once the visitor has moved the map: the list then follows it
    var isInArea = false;
    // Where the visitor is, once they have asked for the walks around them: the list then starts with the nearest ones
    var position = null;
    // While a walk of the list is shown on the map: what to go back to
    var before = null;
    var walkOnMap = null;
    // The page comes with the first cards of the whole list
    var shown = cards.children.length;

    function formatNumber(value) {
        return String(value).replace(/\B(?=(\d{3})+$)/g, '\u202f');
    }

    var data = loadData();

    function loadData() {
        return walksData.load().then(function (list) {
            addOptions('theme', list.themes);
            addOptions('sector', list.sectors);
            return list.walks;
        });
    }

    // The page of the walks comes with its options, the app fills them
    function addOptions(name, groups) {
        var select = form.querySelector('[data-filter=' + name + ']');
        if (select.options.length > 1) return;
        groups.forEach(function (group) { select.add(new Option(group.name + ' (' + group.count + ')', group.slug)); });
    }

    var map = walksMap(document.getElementById('map'), document.getElementById('backgrounds'), function () {
        return data.then(function (walks) {
            return walks.filter(function (walk) { return walk.latitude !== null; });
        });
    }, {
        move: function (isOwn) {
            if (isOwn) {
                // The list stays as it is around a walk that was chosen in it
                if (isInArea && !isWalkChosen()) followMap();
                return;
            }
            isInArea = true;
            if (before) before.isLeft = true;
            followMap();
        },
        select: function (id) {
            walkOnMap = id;
            markCards();
        }
    }, { getAddress: options.getAddress, isNewTab: options.isNewTab, background: options.background });

    function isWalkChosen() {
        return before && !before.isLeft;
    }

    function isFiltered() {
        return FILTERS.some(function (name) { return filters[name]; });
    }

    function createCard(walk) {
        var card = template.content.firstElementChild.cloneNode(true);
        var title = card.querySelector('.walk-card__title');
        var address = options.getAddress(walk.id);
        title.href = address;
        title.textContent = walk.title;
        card.querySelector('.walk-card__facts b').textContent = walk.dist + '\u00a0km';
        card.querySelector('.badge').hidden = walk.type !== 'commentee';
        card.querySelector('.walk-card__sector').textContent = walk.sectorName;
        card.querySelector('.walk-card__theme').textContent = walk.themeName;
        card.querySelector('.walk-card__description').textContent = walk.description;
        var open = card.querySelector('.walk-card__open');
        open.href = address;
        open.setAttribute('aria-label', open.textContent.trim() + ' : ' + walk.title);
        var show = card.querySelector('.walk-card__map');
        show.dataset.walk = walk.id;
        show.setAttribute('aria-label', 'Voir sur la carte : ' + walk.title);
        show.hidden = walk.latitude === null;
        var away = card.querySelector('.walk-card__away');
        away.hidden = walk.away === undefined;
        if (!away.hidden) away.textContent = 'Départ à ' + distance.format(walk.away) + ' de vous';
        options.decorate(card, walk);
        return card;
    }

    // The card of the walk that the map shows
    function markCards() {
        cards.querySelectorAll('.walk-card__map').forEach(function (button) {
            var isShown = button.dataset.walk === walkOnMap;
            button.setAttribute('aria-pressed', isShown);
            button.closest('.walk-card').classList.toggle('is-on-map', isShown);
        });
    }

    function addCards(number) {
        var fragment = document.createDocumentFragment();
        results.slice(shown, shown + number).forEach(function (walk) { fragment.appendChild(createCard(walk)); });
        cards.appendChild(fragment);
        shown = Math.min(results.length, shown + number);
        markCards();
        updateShowMore();
    }

    function updateShowMore() {
        var left = results.length - shown;
        showMore.hidden = left <= 0;
        showMore.textContent = left > STEP ? 'Afficher ' + STEP + ' balades de plus, sur ' + formatNumber(left) : 'Afficher les ' + left + ' dernières balades';
    }

    // The name of the selected value, as written in the page
    function getLabel(name) {
        if (name === 'search') return '« ' + filters.search + ' »';
        var select = form.querySelector('[data-filter=' + name + ']');
        return select.options[select.selectedIndex].text.replace(/ \(\d+\)$/, '');
    }

    function showSelection() {
        if (tiles) {
            var hasTile = false;
            tiles.querySelectorAll('.tile').forEach(function (tile) {
                var isSelected = tile.dataset.theme === filters.theme;
                if (isSelected) tile.setAttribute('aria-current', 'true');
                else tile.removeAttribute('aria-current');
                hasTile = hasTile || isSelected;
            });
            tiles.classList.toggle('has-selection', hasTile);
        }

        activeFilters.innerHTML = '';
        FILTERS.forEach(function (name) {
            var field = form.querySelector('[data-filter=' + name + ']');
            if (field.value.trim() !== filters[name]) field.value = filters[name];
            field.classList.toggle('is-active', !!filters[name] && name !== 'search');
            if (filters[name]) addChip(NAMES[name] + ' : ' + getLabel(name), function () { change(name, ''); });
        });
        showAll.hidden = !isFiltered();
        around.setAttribute('aria-pressed', !!position);
        if (position) addChip('Autour de moi', leavePosition);
    }

    function addChip(text, remove) {
        var item = document.createElement('li');
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.textContent = text;
        chip.title = 'Retirer ce filtre';
        chip.addEventListener('click', remove);
        item.appendChild(chip);
        activeFilters.appendChild(item);
    }

    var asked = 0;
    function update() {
        var current = ++asked;
        showSelection();
        cards.classList.add('is-loading');
        data.then(function (walks) {
            if (current !== asked) return; // the filters changed in the meantime
            var words = walksData.simplify(filters.search).split(/\s+/).filter(Boolean);
            matches = walks.filter(function (walk) {
                return (!filters.theme || walk.theme === filters.theme) &&
                    (!filters.sector || walk.sector === filters.sector) &&
                    (!filters.type || walk.type === filters.type) &&
                    (!filters.length || (walk.km >= LENGTHS[filters.length][0] && walk.km < LENGTHS[filters.length][1])) &&
                    options.isKept(walk) &&
                    words.every(function (word) { return walk.text.indexOf(word) !== -1; });
            });
            sort();
            leaveWalk();
            // The filters do not move a map that the visitor has placed
            map.show(getShownIds(walks), isInArea || !!position);
            updateList();
        }).catch(showError);
    }

    // The nearest walks first, once the visitor has given their position. The order of the list is kept otherwise
    function sort() {
        matches.forEach(function (walk) {
            if (position && walk.latitude !== null) walk.away = distance.between(position, walk);
            else delete walk.away;
        });
        matches = matches.slice().sort(function (a, b) {
            return options.compare(a, b) || (position ? (a.away === undefined ? Infinity : a.away) - (b.away === undefined ? Infinity : b.away) || 0 : 0);
        });
    }

    // For the map: null when all the walks match
    function getShownIds(walks) {
        return matches.length === walks.length ? null : matches.map(function (walk) { return walk.id; });
    }

    function getResults() {
        if (!isInArea) return matches;
        var visible = map.getVisible();
        return matches.filter(function (walk) { return visible.has(walk.id); });
    }

    // The map has moved: nothing changes in the page when the same walks are still visible
    function followMap() {
        var next = getResults();
        var isSame = next.length === results.length && next.every(function (walk, i) { return walk === results[i]; });
        if (!isSame) updateList();
    }

    function updateList() {
        results = getResults();
        var isLimited = results.length < matches.length;
        count.textContent = (results.length ? formatNumber(results.length) + (results.length > 1 ? ' balades' : ' balade') : 'Aucune balade') +
            (isLimited ? ' sur ' + formatNumber(matches.length) : '');
        showArea(isLimited);
        noResult.hidden = results.length > 0;
        noResult.textContent = matches.length ?
            'Aucune balade dans cette zone. Dézoomez ou déplacez la carte pour en trouver.' :
            'Aucune balade ne correspond. Retirez un des filtres pour en voir d’autres.';
        returnToTop();
        cards.innerHTML = '';
        cards.classList.remove('is-loading');
        shown = 0;
        addCards(options.isEndless ? STEP / 2 : STEP);
    }

    // Tells that the list is limited to the visible part of the map
    function showArea(isLimited) {
        area.classList.toggle('is-active', isLimited);
        areaText.textContent = isLimited ? 'La liste suit la carte : elle ne montre que les balades de la zone affichée.' : AREA_HELP;
        wholeMap.hidden = !isLimited;
        showSelection();
        if (isLimited) addChip('Zone de la carte', showWholeMap);
    }

    function showWholeMap() {
        isInArea = false;
        update();
        if (position) map.setVisitor(position);
    }

    /* The walks around the visitor */
    function say(message) {
        aroundMessage.hidden = !message;
        aroundMessage.textContent = message;
    }

    function askPosition() {
        if (position) return leavePosition();
        if (!navigator.geolocation) return say('Votre navigateur ne donne pas votre position. Déplacez plutôt la carte.');
        say('Recherche de votre position…');
        around.disabled = true;
        navigator.geolocation.getCurrentPosition(function (result) {
            around.disabled = false;
            say('');
            position = { latitude: result.coords.latitude, longitude: result.coords.longitude };
            isInArea = false;
            update();
            map.setVisitor(position);
        }, function (err) {
            around.disabled = false;
            say(err.code === 1 ?
                'Votre position est bloquée. Autorisez-la dans les réglages du navigateur, ou déplacez la carte.' :
                'Votre position est introuvable pour le moment. Réessayez dehors, ou déplacez la carte.');
        }, { timeout: 15000, maximumAge: 600000 });
    }

    function leavePosition() {
        position = null;
        isInArea = false;
        map.setVisitor(null);
        update();
    }
    around.addEventListener('click', askPosition);

    // Beside the map, the list is replaced: its beginning comes back in sight, and the map stays where it is
    function returnToTop() {
        if (isNarrow.matches) return;
        var hidden = parseFloat(getComputedStyle(mapColumn).top) - mapColumn.parentNode.getBoundingClientRect().top;
        if (hidden > 0) window.scrollBy(0, -hidden);
    }

    /* A walk of the list on the map */
    function showOnMap(id) {
        if (!isWalkChosen()) before = { view: map.getView(), isInArea: isInArea };
        before.id = id;
        before.shown = shown;
        mapBack.hidden = false;
        map.focus(id);
        options.onMap();
        if (!isNarrow.matches) return;
        scrollTo(mapColumn, 'start');
        mapBack.focus({ preventScroll: true });
    }

    function leaveWalk() {
        before = null;
        mapBack.hidden = true;
    }

    function goBack() {
        var last = before;
        var hasNewList = last.isLeft;
        leaveWalk();
        options.onList();
        isInArea = last.isInArea;
        if (last.view) map.setView(last.view);
        else data.then(function (walks) { map.show(getShownIds(walks)); });
        if (hasNewList) {
            updateList();
            if (last.shown > shown) addCards(last.shown - shown);
        }
        var button = cards.querySelector('[data-walk="' + last.id + '"]');
        if (!button) return;
        if (isNarrow.matches) scrollTo(button.closest('.walk-card'), 'center');
        button.focus({ preventScroll: true });
    }

    function scrollTo(element, block) {
        var isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        element.scrollIntoView({ behavior: isReduced ? 'auto' : 'smooth', block: block });
    }

    cards.addEventListener('click', function (event) {
        var button = event.target.closest('.walk-card__map');
        if (button) showOnMap(button.dataset.walk);
    });
    mapBack.addEventListener('click', goBack);
    wholeMap.addEventListener('click', showWholeMap);

    function showError(err) {
        console.error(err);
        cards.classList.remove('is-loading');
        count.textContent = 'La liste n’a pas pu être chargée. Elle le sera dès que vous aurez du réseau.';
        window.addEventListener('online', function () {
            data = loadData();
            data.then(start, showError);
        }, { once: true });
    }

    // The filters are in the address, to share them and to find them again
    function readAddress() {
        var params = new URLSearchParams(location.hash.slice(1));
        FILTERS.forEach(function (name) {
            var value = params.get(ADDRESS[name]) || '';
            var select = form.querySelector('select[data-filter=' + name + ']');
            var exists = !select || Array.prototype.some.call(select.options, function (option) { return option.value === value; });
            filters[name] = exists ? value : '';
        });
    }

    function writeAddress() {
        var params = new URLSearchParams();
        FILTERS.forEach(function (name) { if (filters[name]) params.set(ADDRESS[name], filters[name]); });
        var hash = params.toString();
        history.replaceState(history.state, '', location.pathname + location.search + (hash ? '#' + hash : ''));
    }

    function change(name, value) {
        filters[name] = value;
        writeAddress();
        update();
    }

    // After a click on a tile, at least the beginning of the results must be visible
    function showResults() {
        if (selection.getBoundingClientRect().top < window.innerHeight * 0.75) return;
        scrollTo(isNarrow.matches ? mapColumn : selection, 'start');
    }

    if (tiles) {
        tiles.addEventListener('click', function (event) {
            var tile = event.target.closest('.tile');
            // The page of the theme can still be opened in another tab
            if (!tile || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            var isSelected = tile.dataset.theme === filters.theme;
            change('theme', isSelected ? '' : tile.dataset.theme);
            if (!isSelected) showResults();
        });
    }

    form.addEventListener('submit', function (event) { event.preventDefault(); });
    form.addEventListener('change', function (event) {
        if (event.target.tagName === 'SELECT') change(event.target.dataset.filter, event.target.value);
    });
    var typing;
    document.getElementById('search').addEventListener('input', function (event) {
        clearTimeout(typing);
        typing = setTimeout(function () { change('search', event.target.value.trim()); }, 100);
    });

    showAll.addEventListener('click', function () {
        FILTERS.forEach(function (name) { filters[name] = ''; });
        isInArea = false;
        writeAddress();
        update();
    });
    showMore.addEventListener('click', function () { addCards(STEP); });
    if (options.isEndless && window.IntersectionObserver) {
        new IntersectionObserver(function (entries) {
            if (entries.some(function (entry) { return entry.isIntersecting; }) && !showMore.hidden) addCards(STEP);
        }, { rootMargin: '600px' }).observe(showMore);
    }

    window.addEventListener('hashchange', function () {
        if (!options.isActive()) return;
        var last = JSON.stringify(filters);
        readAddress();
        if (JSON.stringify(filters) !== last) update();
    });

    // The options of the app arrive with the walks: only then can the address be read
    if (form.querySelector('[data-filter=theme]').options.length > 1) start();
    else data.then(start, showError);

    function start() {
        readAddress();
        // The first cards of the page of the walks are already there
        if (isFiltered() || !cards.children.length) {
            update();
            return;
        }
        showSelection(); // browsers refill the fields when a page is reloaded
        data.then(function (walks) {
            if (asked) return;
            results = matches = walks;
            updateShowMore();
        }, showError);
    }

    return {
        // Applies again the filters, after a change of what options.isKept or options.compare read
        update: update,
        // The address of the page belongs to this screen again
        writeAddress: writeAddress,
        setBackground: map.setBackground,
        // Completes again the cards that are visible, which stay where they are
        decorateCards: function () {
            Array.from(cards.children).forEach(function (card, i) { if (results[i]) options.decorate(card, results[i]); });
        }
    };
};
