// OpenLayers and its styles, only when a map is needed: they are heavy
var loadScript = require('./load-script.js');

var loading;

module.exports = function () {
    if (window.ol) return Promise.resolve();
    if (!loading) {
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = '/stylesheets/ol.css';
        // Before the styles of the page, which adjust it
        document.head.insertBefore(link, document.head.firstChild);
        loading = loadScript('/javascripts/ol.js');
        loading.catch(function () {
            loading = null;
            link.remove();
        });
    }
    return loading;
};
