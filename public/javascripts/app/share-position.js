// Sends the coordinates of the phone to somebody. They only leave the phone if the visitor sends them
var ask = require('./dialog.js');
var position = require('./position.js');
var share = require('./share.js');

module.exports = async function () {
    var button = document.activeElement;
    if (button && button.tagName === 'BUTTON') button.setAttribute('aria-busy', 'true');
    var result;
    try {
        result = await position.get({ maximumAge: 0 });
    } catch (err) {
        await ask({
            title: 'Position introuvable',
            text: [err.code === 1 ?
                'La position est bloquée pour ce site. Autorisez-la dans les réglages du navigateur, puis recommencez.' :
                'Le téléphone n’a pas trouvé sa position. Recommencez dehors, loin des murs et des grands arbres.'],
            actions: [{ label: 'Compris', value: 'ok', isMain: true }]
        });
        return;
    } finally {
        if (button) button.removeAttribute('aria-busy');
    }

    var latitude = result.coords.latitude.toFixed(6);
    var longitude = result.coords.longitude.toFixed(6);
    var time = new Date(result.time).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' });
    var message = 'Je suis actuellement aux coordonnées GPS suivantes: ' + latitude + ', ' + longitude
        + ' https://www.google.fr/maps/place/' + latitude + '+' + longitude + ' (position mesurée à ' + time + ')';
    // The browser only shares right after a touch, and the position can take a while: hence this second button
    var answer = await ask({
        title: 'Votre position',
        text: [latitude + ', ' + longitude, 'Mesurée à ' + time + ', à ' + Math.round(result.coords.accuracy) + '\u00a0m près.'],
        actions: [{ label: 'Envoyer à quelqu’un', value: 'send', isMain: true }, { label: 'Fermer', value: '' }],
        onAction: function (value) { if (value === 'send') share({ title: 'Ma position', text: message }); }
    });
    return answer;
};
