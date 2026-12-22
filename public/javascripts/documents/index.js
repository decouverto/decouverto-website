// Links of the former site: documents.decouverto.fr/#livre=<id> or #doc=<id>
function followFormerLink() {
    var match = /^#(?:livre|doc)=([a-z0-9-]+)$/.exec(window.location.hash);
    if (match) window.location.replace('/documents/' + match[1] + '/');
}
followFormerLink();
window.addEventListener('hashchange', followFormerLink);

// Without case nor accents
function simplify(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function initFilters() {
    var searchInput = document.getElementById('documents-search-input');
    if (!searchInput) return;
    var chips = Array.prototype.slice.call(document.querySelectorAll('.chip'));
    var noResult = document.getElementById('documents-no-result');
    var cards = Array.prototype.map.call(document.querySelectorAll('#documents-cards .media-card'), function (card) {
        var description = card.querySelector('.media-card__description');
        return {
            element: card,
            category: card.getAttribute('data-category'),
            text: simplify(card.querySelector('.media-card__title').textContent + ' ' + (description ? description.textContent : ''))
        };
    });
    var currentCategory = '';

    function applyFilters() {
        var search = simplify(searchInput.value.trim());
        var found = 0;
        cards.forEach(function (card) {
            var visible = (!currentCategory || card.category === currentCategory) && card.text.indexOf(search) !== -1;
            card.element.hidden = !visible;
            if (visible) found++;
        });
        noResult.hidden = found > 0;
    }

    searchInput.addEventListener('input', applyFilters);
    chips.forEach(function (chip) {
        chip.addEventListener('click', function () {
            currentCategory = chip.getAttribute('data-category');
            chips.forEach(function (el) {
                el.setAttribute('aria-pressed', String(el === chip));
            });
            applyFilters();
        });
    });
    // The browser can restore the search after "back"
    applyFilters();
}
initFilters();
