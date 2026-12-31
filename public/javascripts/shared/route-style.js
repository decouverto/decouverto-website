// The route of a walk on a map: black, unless the visitor of the app chose another colour,
// with a white edge that keeps it visible on the aerial photos
module.exports = function (colour) {
    var ol = window.ol;
    return [['#fff', 8], [colour || '#000', 5]].map(function (stroke) {
        return new ol.style.Style({ stroke: new ol.style.Stroke({ color: stroke[0], width: stroke[1] }) });
    });
};
