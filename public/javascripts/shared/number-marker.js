// A circle with a number, for a map. Drawn here, because this version of OpenLayers sometimes draws broken texts
var SHARPNESS = 3;

var images = {};

// marker: { text, radius, fill, colour, edge, size }: colours of the inside, of the text and of the edge, size of the text
module.exports = function (marker) {
    var key = JSON.stringify(marker);
    if (!images[key]) {
        var side = 2 * marker.radius + 4;
        var canvas = document.createElement('canvas');
        canvas.width = canvas.height = side * SHARPNESS;
        var context = canvas.getContext('2d');
        context.scale(SHARPNESS, SHARPNESS);
        context.beginPath();
        context.arc(side / 2, side / 2, marker.radius, 0, 2 * Math.PI);
        context.fillStyle = marker.fill;
        context.fill();
        context.lineWidth = 2.5;
        context.strokeStyle = marker.edge;
        context.stroke();
        context.fillStyle = marker.colour;
        context.font = '700 ' + marker.size + 'px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(marker.text, side / 2, side / 2 + 1);
        images[key] = new window.ol.style.Icon({ img: canvas, imgSize: [canvas.width, canvas.height], scale: 1 / SHARPNESS });
    }
    return images[key];
};
