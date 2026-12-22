var covers = require('../public/music_cover/music-cover.json').map(function (cover) { return cover.slang; });

// The name of an existing cover, or null. Forms used to send the text "null" for a song without a cover
module.exports = function (value) {
    return covers.indexOf(value) === -1 ? null : value;
};
