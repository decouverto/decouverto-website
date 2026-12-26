// Typography of what comes from the stores and from the editable texts

// "Trail ( 9 km ) - l'étang" -> "Trail (9 km) – l’étang"
function title(text) {
    return String(text).replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').replace(/ - /g, ' – ').replace(/'/g, '’').trim();
}

// 13349 -> "13,3 km"
function km(meters) {
    return String(+(meters / 1000).toFixed(1)).replace('.', ',') + '\u00a0km';
}

// 1482 -> "1 482"
function number(value) {
    return String(value).replace(/\B(?=(\d{3})+$)/g, '\u202f');
}

// French spaces before "!" and around quotes stay on the line of the word
function text(value) {
    return String(value).trim().replace(/ (?=[!?:;»])/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/'/g, '’');
}

module.exports = { title: title, km: km, number: number, text: text };
