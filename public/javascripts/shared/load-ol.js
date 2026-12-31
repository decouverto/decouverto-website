// OpenLayers and its styles, only when a map is needed: they are heavy.
// scripts/build.mjs gives their addresses, the same as those of the pages (libs/asset-url.js)
var loadScript = require('./load-script.js');

var loading;

module.exports = function () {
    if (window.ol) return Promise.resolve();
    if (!loading) {
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = __OL_STYLES__;
        // Before the styles of the page, which adjust it
        document.head.insertBefore(link, document.head.firstChild);
        loading = loadScript(__OL_SCRIPT__);
        loading.catch(function () {
            loading = null;
            link.remove();
        });
    }
    return loading;
};
