// The choices of the visitor, and the walk that they have started. In localStorage, which can be read at once:
// the first screen does not wait
var mapSources = require('../shared/map-sources.js');

var COLOURS = { '#341f97': 'Violet', '#EA2027': 'Rouge', '#FC427B': 'Rose', '#25CCF7': 'Cyan' };
var THEMES = { auto: 'Automatique', light: 'Clair', dark: 'Sombre' };
// In the order of the settings
var BACKGROUNDS = ['topo', 'osm', 'cyclosm', 'thunderforest'].filter(function (id) { return mapSources[id]; });
// Used for the download when the chosen background cannot be downloaded
var DOWNLOAD_BACKGROUND = 'topo';
var DEFAULTS = { background: 'topo', colour: '#341f97', hasArrow: true, isScreenOn: true, theme: 'auto' };
// "app-": the site shares the same storage
var SETTINGS = 'app-reglages';
var PROGRESS = 'app-balade-en-cours';

function read(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch (err) {
        return null;
    }
}

function write(key, value) {
    try {
        if (value) localStorage.setItem(key, JSON.stringify(value));
        else localStorage.removeItem(key);
    } catch (err) {
        console.error(err); // storage blocked: the choice only lasts until the app is closed
    }
}

var settings = Object.assign({}, DEFAULTS, read(SETTINGS));
if (BACKGROUNDS.indexOf(settings.background) === -1) settings.background = DEFAULTS.background;
if (!COLOURS[settings.colour]) settings.colour = DEFAULTS.colour;
if (!THEMES[settings.theme]) settings.theme = DEFAULTS.theme;

// views/app.ejs does the same when the app opens, before this script is there
function showTheme() {
    if (settings.theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = settings.theme;
}

// { id, title, along, heard: [indexes of points], sound: { point, time } }
var progress = read(PROGRESS);

module.exports = {
    COLOURS: COLOURS,
    THEMES: THEMES,
    BACKGROUNDS: BACKGROUNDS,
    get: function (name) { return settings[name]; },
    set: function (name, value) {
        settings[name] = value;
        write(SETTINGS, settings);
        if (name === 'theme') showTheme();
    },
    getDownloadBackground: function () {
        return mapSources[settings.background].offline ? settings.background : DOWNLOAD_BACKGROUND;
    },
    // The walk that the visitor has started, or null
    getProgress: function (id) { return progress && (!id || progress.id === id) ? progress : null; },
    // Starts this walk, or goes on with it
    startWalk: function (id, title) {
        if (progress && progress.id === id) return;
        progress = { id: id, title: title, along: 0, heard: [] };
        write(PROGRESS, progress);
    },
    updateProgress: function (id, values) {
        if (!progress || progress.id !== id) return;
        Object.assign(progress, values);
        write(PROGRESS, progress);
    },
    leaveWalk: function () {
        progress = null;
        write(PROGRESS, null);
    }
};
