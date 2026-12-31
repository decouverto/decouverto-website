// Kilometres between two points: { latitude, longitude }. Close enough for the distances of a walk
function between(a, b) {
    var rad = Math.PI / 180;
    var x = (b.longitude - a.longitude) * rad * Math.cos((a.latitude + b.latitude) / 2 * rad);
    return 6371 * Math.hypot(x, (b.latitude - a.latitude) * rad);
}

// 3.24 -> "3,2 km", 12.7 -> "13 km", 0.34 -> "340 m"
function format(km) {
    if (km < 1) return Math.round(km * 100) * 10 + '\u00a0m';
    return (km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)) + '\u00a0km';
}

module.exports = { between: between, format: format };
