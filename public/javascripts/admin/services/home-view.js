// The home page beside its texts: shows the changes before they are saved, and tells which text is clicked
var PAGE_WIDTH = 1280; // The page is reduced to show its layout for computers

// box contains the frame. on.select(id): a text is clicked. on.state(isUpToDate): after each update
module.exports = function (box, on) {
    var frame = box.querySelector('iframe');
    var page = null; // Document of the frame, once it is loaded
    var highlight = null;
    var selected = null;
    var draft = null;
    var request = null;

    function find(id, doc) {
        return (doc || page).querySelector('[data-text="' + id + '"]');
    }

    // What is replaced when a text changes: its paragraph or its title, or the whole list of steps
    function container(text) {
        return text.closest('ol') || text.parentNode;
    }

    function clicked(event) {
        var target = event.target;
        if (target.closest('a')) event.preventDefault(); // The links do not leave the page
        var zone = target.closest('[data-text]') || target.closest('a, p, h2, h3, li');
        if (!zone) return;
        var text = zone.matches('[data-text]') ? zone : zone.querySelector('[data-text]');
        if (text) on.select(text.dataset.text);
    }

    function outline() {
        if (!page) return;
        var parent = ':has(> [data-text="' + selected + '"])';
        // Inside the button, whose shape hides what is around it
        highlight.textContent = selected ? ':not(a)' + parent + ' { outline: 3px solid currentColor !important; outline-offset: 6px; }' +
            'a' + parent + ' { box-shadow: inset 0 0 0 4px currentColor; }' : '';
    }

    function reveal() {
        var text = page && selected && find(selected);
        if (!text || !text.offsetParent) return; // An empty text is not displayed
        var view = frame.contentWindow;
        var box = container(text).getBoundingClientRect();
        if (box.top > 60 && box.bottom < view.innerHeight - 20) return; // 60: the navigation bar
        view.scrollTo(0, view.scrollY + box.top - view.innerHeight * 0.3);
    }

    function select(id) {
        selected = id;
        outline();
        reveal();
    }

    function update(texts) {
        draft = texts;
        if (!page) return; // Done when it is loaded
        if (request) request.abort();
        var current = request = new AbortController();
        fetch('/admin/preview/draft', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(texts),
            signal: current.signal
        }).then(function (res) {
            if (!res.ok || res.redirected) throw new Error('draft: ' + res.status);
            return res.text();
        }).then(function (html) {
            var next = new DOMParser().parseFromString(html, 'text/html');
            next.querySelectorAll('[data-text]').forEach(function (text) {
                var before = find(text.dataset.text);
                if (!before) return;
                before = container(before);
                var after = container(text);
                if (before.outerHTML !== after.outerHTML) before.replaceWith(page.importNode(after, true));
            });
            reveal();
            on.state(true);
        }).catch(function () {
            if (!current.signal.aborted) on.state(false);
        });
    }

    function loaded() {
        page = frame.contentDocument;
        if (!find('home_intro')) { // The login form, or an error
            page = null;
            return on.state(false);
        }
        highlight = page.head.appendChild(page.createElement('style'));
        page.addEventListener('click', clicked, true);
        select(selected);
        if (draft) update(draft);
    }

    function fit() {
        if (!box.clientWidth) return; // Hidden by the other tab
        var scale = Math.min(1, box.clientWidth / PAGE_WIDTH);
        frame.style.width = box.clientWidth / scale + 'px';
        frame.style.height = box.clientHeight / scale + 'px';
        frame.style.transform = 'scale(' + scale + ')';
    }

    var observer = new ResizeObserver(fit);
    observer.observe(box);
    fit();
    frame.addEventListener('load', loaded);
    frame.src = '/admin/preview/draft';

    return {
        select: select,
        update: update,
        stop: function () {
            observer.disconnect();
            if (request) request.abort();
        }
    };
};
