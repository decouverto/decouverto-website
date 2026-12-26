var walksMap = require('../shared/walks-map.js');

// Cards added by each click on "Afficher plus"
var STEP = 48;
var TYPES = { commentee: 'Balade commentée', trace: 'Tracé uniquement' };
var NAMES = { theme: 'Thème', sector: 'Secteur', type: 'Type', search: 'Recherche' };
// Names of the filters in the address of the page
var ADDRESS = { theme: 'theme', sector: 'secteur', type: 'type', search: 'recherche' };
var FILTERS = Object.keys(NAMES);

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
// The map is beside the list, or above it (see rando.css)
var isNarrow = window.matchMedia('(max-width: 1000px)');

var filters = { theme: '', sector: '', type: '', search: '' };
// The walks that match the filters, then those that the list shows: all of them, or only those in the visible part of the map
var matches = [];
var results = [];
// True once the visitor has moved the map: the list then follows it
var isInArea = false;
// While a walk of the list is shown on the map: what to go back to
var before = null;
var walkOnMap = null;
// The page comes with the first cards of the whole list
var shown = cards.children.length;

// "Élévation l’eau" -> "elevation l'eau"
function simplify(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, '\'').toLowerCase();
}

function formatNumber(value) {
    return String(value).replace(/\B(?=(\d{3})+$)/g, '\u202f');
}

var data = fetch('/rando/liste.json').then(function (res) {
    if (!res.ok) throw new Error('liste.json: ' + res.status);
    return res.json();
}).then(function (list) {
    return list.walks.map(function (row) {
        var sector = list.sectors[row[3]];
        var theme = list.themes[row[4]];
        return {
            id: row[0],
            title: row[1],
            dist: String(row[2]).replace('.', ','),
            sector: sector[0],
            sectorName: sector[1],
            theme: theme[0],
            themeName: theme[1],
            type: row[5] ? 'commentee' : 'trace',
            latitude: row[6],
            longitude: row[7],
            description: row[8],
            text: simplify([row[1], sector[1], theme[1], row[8]].join('\n'))
        };
    });
});

var map = walksMap(document.getElementById('map'), document.getElementById('tile-source-map'), function () {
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
});

function isWalkChosen() {
    return before && !before.isLeft;
}

function isFiltered() {
    return FILTERS.some(function (name) { return filters[name]; });
}

function createCard(walk) {
    var card = template.content.firstElementChild.cloneNode(true);
    var title = card.querySelector('.walk-card__title');
    var address = '/rando/' + walk.id;
    title.href = address;
    title.textContent = walk.title;
    card.querySelector('.walk-card__facts b').textContent = walk.dist + '\u00a0km';
    card.querySelector('.badge').hidden = walk.type !== 'commentee';
    card.querySelector('.walk-card__sector').textContent = walk.sectorName;
    card.querySelector('.walk-card__theme').textContent = walk.themeName;
    card.querySelector('.walk-card__description').textContent = walk.description;
    var open = card.querySelector('.walk-card__open');
    open.href = address;
    open.setAttribute('aria-label', 'Ouvrir le détail : ' + walk.title);
    var show = card.querySelector('.walk-card__map');
    show.dataset.walk = walk.id;
    show.setAttribute('aria-label', 'Voir sur la carte : ' + walk.title);
    show.hidden = walk.latitude === null;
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
        var words = simplify(filters.search).split(/\s+/).filter(Boolean);
        matches = walks.filter(function (walk) {
            return (!filters.theme || walk.theme === filters.theme) &&
                (!filters.sector || walk.sector === filters.sector) &&
                (!filters.type || walk.type === filters.type) &&
                words.every(function (word) { return walk.text.indexOf(word) !== -1; });
        });
        leaveWalk();
        // The filters do not move a map that the visitor has placed
        map.show(isFiltered() ? matches.map(function (walk) { return walk.id; }) : null, isInArea);
        updateList();
    }).catch(showError);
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
    addCards(STEP);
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
}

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
    isInArea = last.isInArea;
    if (last.view) map.setView(last.view);
    else map.show(isFiltered() ? matches.map(function (walk) { return walk.id; }) : null);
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
    count.textContent = 'La liste n’a pas pu être chargée. Vérifiez votre connexion et rechargez la page.';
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
    typing = setTimeout(function () { change('search', event.target.value.trim()); }, 200);
});

showAll.addEventListener('click', function () {
    FILTERS.forEach(function (name) { filters[name] = ''; });
    isInArea = false;
    writeAddress();
    update();
});
showMore.addEventListener('click', function () { addCards(STEP); });

window.addEventListener('hashchange', function () {
    readAddress();
    update();
});

readAddress();
if (isFiltered()) {
    update();
} else {
    showSelection(); // browsers refill the fields when a page is reloaded
    data.then(function (walks) {
        if (asked) return;
        results = matches = walks;
        updateShowMore();
    }, showError);
}
