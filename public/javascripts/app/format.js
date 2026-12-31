// 3407872 -> "3,3 Mo"
function size(bytes) {
    var mo = bytes / 1048576;
    if (mo < 0.1) return 'moins de 0,1\u00a0Mo';
    return (mo < 10 ? mo.toFixed(1).replace('.', ',').replace(',0', '') : Math.round(mo)) + '\u00a0Mo';
}

// 83 -> "1:23"
function time(seconds) {
    var whole = Math.max(0, Math.round(seconds || 0));
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

// (3, 'son') -> "3 sons"; (1, 'son') -> "1 son"
function plural(count, name) {
    return count + '\u00a0' + name + (count > 1 ? 's' : '');
}

module.exports = { size: size, time: time, plural: plural };
