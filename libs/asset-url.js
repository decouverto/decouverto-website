var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var publicFolder = path.join(__dirname, '../public');
var urls = {};

// Adds ?v=<hash of the content> to the URL of a public file, so that browsers
// download it again when it changes. The hash is computed once: restart the site after a build.
// The same as lib/asset-url.js of decouverto-calendar
module.exports = function (url) {
    if (!urls[url]) {
        var content;
        try {
            content = fs.readFileSync(path.join(publicFolder, url));
        } catch (err) {
            // Not built yet: the page still has to be displayed
            return url;
        }
        urls[url] = url + '?v=' + crypto.createHash('sha256').update(content).digest('hex').slice(0, 8);
    }
    return urls[url];
};
