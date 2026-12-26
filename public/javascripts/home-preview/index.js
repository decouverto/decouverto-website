// The bar above the preview of the home page
var page = document.getElementById('page');
var state = document.getElementById('state');
var sizes = document.querySelectorAll('[data-size]');
var version = null;
var timer = null;

function say(status, title, text) {
    var strong = document.createElement('strong');
    strong.textContent = title;
    state.dataset.status = status;
    state.replaceChildren(strong, ' ' + text);
}

function show(data) {
    if (version && version !== data.version) page.contentWindow.location.reload();
    version = data.version;
    clearTimeout(timer);
    if (!data.wait) return say('online', 'En ligne.', 'Les visiteurs voient déjà cette version.');

    // Rounded up to the next minute
    var time = new Date(Math.ceil((Date.now() + data.wait * 1000) / 60000) * 60000);
    say('waiting', 'Pas encore en ligne.', 'Les visiteurs verront cette version à partir de ' +
        time.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '.');
    timer = setTimeout(check, data.wait * 1000 + 1000);
}

function check() {
    fetch('/admin/preview/state').then(function (res) {
        // Signed out in the meantime: the whole page goes to the login form
        if (res.redirected) return location.reload();
        if (!res.ok) throw new Error(res.status);
        return res.json().then(show);
    }).catch(function () {
        say('error', 'L\'aperçu n\'a pas pu être actualisé.', 'Rechargez la page pour réessayer.');
    });
}

sizes.forEach(function (button) {
    button.addEventListener('click', function () {
        document.body.classList.toggle('is-phone', button.dataset.size === 'phone');
        sizes.forEach(function (el) { el.setAttribute('aria-pressed', el === button); });
    });
});

// Opened from the admin, in another tab: closing this one goes back to it, as it was left
document.getElementById('close').addEventListener('click', function (event) {
    if (!window.opener || window.opener.closed) return;
    window.close();
    if (window.closed) event.preventDefault();
});

// The admin tells when it has saved something (see admin/index.js). Changes made elsewhere are found on coming back to the tab
if (window.BroadcastChannel) new BroadcastChannel('admin-saved').onmessage = check;
document.addEventListener('visibilitychange', function () {
    if (!document.hidden) check();
});
check();
