// The walks as the page of the walks needs them: sorted, with their sector, their theme and their starting point
var fs = require('fs');
var path = require('path');
var cleanString = require('get-clean-string')('-', { '\'': '-' });
var format = require('./format.js');

var folder = path.resolve(__dirname, '../walks');
var collator = new Intl.Collator('fr', { numeric: true, ignorePunctuation: true });

async function readJSON(file) {
    try {
        return JSON.parse(await fs.promises.readFile(path.resolve(folder, file), 'utf8'));
    } catch (err) {
        if (err.code !== 'ENOENT') console.error(file + ': ' + err.message);
        return null;
    }
}

// first-points.json is only updated from time to time: the latest walks are read one by one
async function readStarts(walks) {
    var starts = new Map();
    (await readJSON('first-points.json') || []).forEach(function (point) { starts.set(point.id, point.coord); });
    var missing = walks.filter(function (walk) { return !starts.has(walk.id); }).slice(-100);
    await Promise.all(missing.map(async function (walk) {
        var data = await readJSON(walk.id + '/index.json');
        if (data && data.itinerary && data.itinerary[0]) starts.set(walk.id, data.itinerary[0]);
    }));
    return starts;
}

// Groups the walks by theme or by sector, as the pages /theme/ and /secteur/ do:
// "Beaux Rochers" and "Beaux rochers" are one theme, with the most frequent spelling as its name
function group(walks, property) {
    var groups = new Map();
    walks.forEach(function (walk) {
        var name = String(walk[property]).trim();
        var slug = cleanString(name);
        if (!groups.has(slug)) groups.set(slug, { slug: slug, count: 0, names: new Map() });
        var found = groups.get(slug);
        found.count++;
        found.names.set(name, (found.names.get(name) || 0) + 1);
    });
    return Array.from(groups.values()).map(function (found) {
        var names = Array.from(found.names).sort(function (a, b) { return b[1] - a[1]; });
        return { slug: found.slug, name: format.title(names[0][0]), count: found.count };
    }).sort(function (a, b) { return collator.compare(a.name, b.name); });
}

module.exports = async function (allWalks) {
    var starts = await readStarts(allWalks);
    var sectors = group(allWalks, 'zone');
    var themes = group(allWalks, 'theme');
    var sectorIndex = new Map(sectors.map(function (sector, i) { return [sector.slug, i]; }));
    var themeIndex = new Map(themes.map(function (theme, i) { return [theme.slug, i]; }));

    var walks = allWalks.map(function (walk) {
        var start = starts.get(walk.id);
        return {
            id: walk.id,
            title: format.title(walk.title),
            km: +(walk.distance / 1000).toFixed(1),
            sector: sectorIndex.get(cleanString(String(walk.zone).trim())),
            theme: themeIndex.get(cleanString(String(walk.theme).trim())),
            isCommented: walk.fromBook !== 'true',
            latitude: start ? +(+start.latitude).toFixed(5) : null,
            longitude: start ? +(+start.longitude).toFixed(5) : null,
            description: String(walk.description || '').trim()
        };
    }).sort(function (a, b) { return collator.compare(a.title, b.title); });

    return { sectors: sectors, themes: themes, walks: walks };
};
