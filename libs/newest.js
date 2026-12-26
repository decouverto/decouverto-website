// Songs and documents, the newest first
function getListedDocuments(app) {
    return app.documents.getAll().filter(function (doc) { return doc.listed; });
}

function getNewestDocuments(app) {
    return getListedDocuments(app).sort(function (a, b) {
        return b.created_at.localeCompare(a.created_at);
    });
}

function getNewestSongs(app) {
    // Editing one of two songs with the same id stored both as a list, inside the list of songs:
    // without concat, these songs disappear and the buttons of the next ones play another song
    // Newest songs first: the store appends new songs at the end of the list.
    // concat returns a new array, so reverse() does not mutate the store.
    return [].concat.apply([], app.songs.getAll()).reverse();
}

module.exports = { getListedDocuments: getListedDocuments, getNewestDocuments: getNewestDocuments, getNewestSongs: getNewestSongs };
