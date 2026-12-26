var mcache = require('memory-cache');
var PREFIX = '__express__';

// duration: time, in seconds, during which the same copy of the page is sent.
// sameInBrowser: browsers ask for the page again as soon as this copy expires, instead of keeping it for one hour
module.exports = (duration, sameInBrowser) => {
    return (req, res, next) => {
        // Without the query, which no cached page reads: links shared on social networks each have their own
        let key = PREFIX + req.baseUrl + req.path;
        let cached = mcache.get(key);
        let expires = cached ? cached.expires : Date.now() + duration * 1000;
        let maxAge = sameInBrowser ? Math.max(0, Math.round((expires - Date.now()) / 1000)) : 3600;

        res.setHeader('Access-Control-Allow-Headers', 'cache-control,expires');
        res.setHeader("Cache-Control", "public, max-age=" + maxAge);
        res.setHeader("Expires", new Date(Date.now() + maxAge * 1000).toUTCString());
        if (cached) {
            res.setHeader('Content-Type', cached.type);
            res.send(cached.body);
            return
        } else {
            res.sendResponse = res.send;
            res.send = (body) => {
                // An error must not stay for the whole duration
                if (res.statusCode === 200) {
                    mcache.put(key, { body: body, type: res.get('Content-Type') || 'text/html; charset=utf-8', expires: expires }, duration * 1000);
                } else {
                    res.setHeader('Cache-Control', 'no-cache');
                    res.removeHeader('Expires');
                }
                res.sendResponse(body);
            }
            next()
        }
    }
}

// The copy that visitors get now: { body, expires }, or null
module.exports.getCopy = path => mcache.get(PREFIX + path);
