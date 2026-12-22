// "Balades dans l'histoire de Dabo" -> "balades-dans-l-histoire-de-dabo"
module.exports = function () {
    return function (text) {
        return (text || '').toLowerCase()
            .replace(/œ/g, 'oe')
            .replace(/æ/g, 'ae')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 100)
            .replace(/^-|-$/g, '');
    };
};
