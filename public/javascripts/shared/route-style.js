// The route of a walk on a map: black, with a white edge that keeps it visible on the aerial photos
module.exports = function () {
    var ol = window.ol;
    return [['#fff', 8], ['#000', 5]].map(function (stroke) {
        return new ol.style.Style({ stroke: new ol.style.Stroke({ color: stroke[0], width: stroke[1] }) });
    });
};
