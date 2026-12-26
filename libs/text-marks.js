// In the texts screen of the admin, each text of the home page can be clicked. While the page is rendered,
// its texts are between characters that no text uses: they go through the escaping, then become elements
var START = '\uE000', MIDDLE = '\uE001', END = '\uE002';

function add(id, text) {
    return START + id + MIDDLE + text + END;
}

// <edit-text> is not a standard element, so that no style of the page applies to it
function toElements(html) {
    return html.replace(/\uE000(\w+)\uE001([^\uE002]*)\uE002/g, '<edit-text data-text="$1">$2</edit-text>');
}

module.exports = { add: add, toElements: toElements };
