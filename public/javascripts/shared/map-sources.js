// The map backgrounds of the site and of the app, in one place.
//   name      what visitors read
//   online    address of the map on screen
//   offline   address of the map that the app downloads, without which it is only shown online.
//             Some servers do not allow it: read their rules before adding one (see PLAN-PWA.md, 3.4)
//   maxZoom   last zoom that the server draws; viewZoom: last zoom of the screen, which enlarges the image
//   weights   average weight of a downloaded image, in kilobytes, from zoom 12 to zoom 17: to tell the size of a walk
//             before its download
//   fallback  the background that replaces it when its server refuses to answer
//   credit    must stay visible on the map
var CREDIT_OSM = '© <a href="https://www.openstreetmap.org/copyright">Contributeurs d’OpenStreetMap</a>';
var CREDIT_IGN = '© <a href="https://www.ign.fr/">IGN</a> – <a href="https://cartes.gouv.fr/">cartes.gouv.fr</a>';

// The "PM" grid of the IGN is the usual one of web maps: {z}/{x}/{y} is enough
function ign(layer, format) {
    return 'https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=' + layer
        + '&STYLE=normal&FORMAT=image/' + format + '&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
}

var sources = {
    // After 17, OpenTopoMap only sends an image that says so
    topo: {
        name: 'OpenTopoMap',
        online: 'https://{a-c}.tile.opentopomap.org/{z}/{x}/{y}.png',
        offline: 'https://{a-c}.tile.opentopomap.org/{z}/{x}/{y}.png',
        maxZoom: 17,
        viewZoom: 17,
        weights: [43, 42, 35, 26, 19, 15],
        credit: CREDIT_OSM + ', <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'
    },
    // openstreetmap.org forbids downloads: they come from another server of OpenStreetMap
    osm: {
        name: 'OpenStreetMap',
        online: 'https://{a-c}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        offline: 'https://{a-c}.tile.openstreetmap.de/{z}/{x}/{y}.png',
        maxZoom: 19,
        viewZoom: 20,
        weights: [25, 22, 14, 13, 11, 8],
        credit: CREDIT_OSM
    },
    cyclosm: {
        name: 'CyclOSM',
        online: 'https://{a-c}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
        offline: 'https://{a-c}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
        maxZoom: 19,
        viewZoom: 20,
        weights: [50, 50, 39, 30, 24, 16],
        credit: CREDIT_OSM + ', <a href="https://www.cyclosm.org">CyclOSM</a>, <a href="https://openstreetmap.fr">OSM France</a>'
    },
    photos: {
        name: 'Photos aériennes',
        online: ign('ORTHOIMAGERY.ORTHOPHOTOS', 'jpeg'),
        maxZoom: 19,
        viewZoom: 20,
        isIgn: true,
        credit: CREDIT_IGN
    },
    plan: {
        name: 'Plan IGN',
        online: ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'png'),
        maxZoom: 19,
        viewZoom: 20,
        isIgn: true,
        credit: CREDIT_IGN
    }
};

// Only online: the free offer does not allow downloads. The key comes from the .env file, when the site is built
if (typeof __THUNDERFOREST_KEY__ !== 'undefined' && __THUNDERFOREST_KEY__) {
    sources.thunderforest = {
        name: 'Thunderforest',
        online: 'https://tile.thunderforest.com/landscape/{z}/{x}/{y}.png?apikey=' + __THUNDERFOREST_KEY__,
        maxZoom: 19,
        viewZoom: 20,
        fallback: 'topo',
        credit: '© <a href="https://www.thunderforest.com">Thunderforest</a>, ' + CREDIT_OSM
    };
}

module.exports = sources;
