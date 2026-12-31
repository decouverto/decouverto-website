// Shares a text with another app of the phone, or copies it
var ask = require('./dialog.js');

module.exports = async function (content) {
    if (navigator.share) {
        try {
            await navigator.share(content);
            return;
        } catch (err) {
            if (err.name === 'AbortError') return; // closed by the visitor
        }
    }
    var text = [content.text, content.url].filter(Boolean).join(' ');
    var isCopied = true;
    try {
        await navigator.clipboard.writeText(text);
    } catch (err) {
        isCopied = false;
    }
    await ask({
        title: isCopied ? 'Texte copié' : 'Texte à envoyer',
        text: [isCopied ? 'Collez-le dans un message :' : 'Copiez ce texte dans un message :', text],
        actions: [{ label: 'Fermer', value: 'ok', isMain: true }]
    });
};
