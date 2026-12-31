// All the walks, from the list that the server keeps for half an hour
var data;

// "Élévation l’eau" -> "elevation l'eau"
function simplify(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, '\'').toLowerCase();
}

// Adds to each group how many walks it has
function count(groups, walks, index) {
    var counts = groups.map(function () { return 0; });
    walks.forEach(function (row) { counts[row[index]]++; });
    return groups.map(function (group, i) { return { slug: group[0], name: group[1], count: counts[i] }; });
}

// The promise of { walks, sectors, themes }: asked for once, then again only after an error
function load() {
    if (!data) {
        data = fetch('/rando/liste.json').then(function (res) {
            if (!res.ok) throw new Error('liste.json: ' + res.status);
            return res.json();
        }).then(function (list) {
            return {
                sectors: count(list.sectors, list.walks, 3),
                themes: count(list.themes, list.walks, 4),
                walks: list.walks.map(function (row) {
                    var sector = list.sectors[row[3]];
                    var theme = list.themes[row[4]];
                    return {
                        id: row[0],
                        title: row[1],
                        km: row[2],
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
                })
            };
        });
        data.catch(function () { data = null; });
    }
    return data;
}

module.exports = { load: load, simplify: simplify, forget: function () { data = null; } };
