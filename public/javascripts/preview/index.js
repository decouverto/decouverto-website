var addBackgrounds = require('../shared/backgrounds.js');
var createWalkMap = require('../shared/walk-map.js');
var elevation = require('../shared/elevation.js');

var id = window.location.pathname.split('/').filter(Boolean).pop();

function getJSON(url) {
    return fetch(url).then(function (res) {
        if (!res.ok) throw new Error(url + ': ' + res.status);
        return res.json();
    });
}

var walkMap;

function resizeImage(el) {
    var containerWidth = el.parentNode.parentElement.clientWidth - 24;
    if (containerWidth > 800) {
        containerWidth = 800;
    }
    if (containerWidth > el.naturalWidth) {
        el.style.width = el.naturalWidth + 'px';
        el.style.height = el.naturalHeight + 'px';
    } else {
        el.style.width = containerWidth + 'px';
        el.style.height = containerWidth * el.naturalHeight / el.naturalWidth + 'px';
    }
    requestAnimationFrame(function () {
        if (walkMap) walkMap.map.updateSize();
    });
}

window.showImage = function (id) {
    var element = document.getElementById(id + '-images');
    var arr = [].slice.call(element.children);
    arr.forEach(function (el) {
        el.classList.add('loader');
        var downloadingImage = new Image();
        downloadingImage.onload = function () {
            el.src = this.src;
            el.classList.remove('loader');
        };
        downloadingImage.src = el.getAttribute('data-src');
        el.onload = function () {
            resizeImage(el);
        };
    });
    document.getElementById(id + '-images-btn').style.display = 'none';
};

function showElevation(data) {
    var profile = elevation.compute(data);
    if (!profile) throw new Error('No elevation');
    document.getElementById('elevation').style.display = 'block';
    document.getElementById('total-distance').textContent = profile.total.toFixed(2);
    document.getElementById('min-elevation').textContent = profile.min.toFixed(0);
    document.getElementById('max-elevation').textContent = profile.max.toFixed(0);
    document.getElementById('elevation-gain').textContent = (profile.max - profile.min).toFixed(0);
    elevation.draw(document.getElementById('elevation-chart'), profile, function (point) {
        if (walkMap) walkMap.setCursor(point);
    });
}

getJSON('/walks/' + id + '/index.json').then(function (walk) {
    walkMap = createWalkMap('map', walk, { isClosed: true });
    addBackgrounds(walkMap.map, document.getElementById('backgrounds'), { route: walkMap.line.getExtent() });
}).catch(function (err) { console.error(err); });

// This address also creates the elevations of the walks that do not have them yet
getJSON('/api/walks/' + id + '/elevation').then(showElevation).catch(function (err) {
    console.error(err);
    document.getElementById('elevation').style.display = 'none';
});
