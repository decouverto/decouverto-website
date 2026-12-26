// One player for all the songs of the page
module.exports = function (onPlay) {
    var audio;
    var current;

    function setState(button, isPlaying) {
        button.setAttribute('aria-pressed', isPlaying);
        button.setAttribute('aria-label', (isPlaying ? 'Mettre en pause : ' : 'Écouter : ') + button.dataset.title);
    }

    function pause() {
        if (audio) audio.pause();
    }

    document.querySelectorAll('button[data-song]').forEach(function (button) {
        setState(button, false);
        button.addEventListener('click', function () {
            if (!audio) {
                audio = new Audio();
                ['pause', 'ended'].forEach(function (name) {
                    audio.addEventListener(name, function () { if (current) setState(current, false); });
                });
            }
            if (current === button && !audio.paused) return pause();
            if (current !== button) {
                if (current) setState(current, false);
                current = button;
                audio.src = button.dataset.song;
            }
            onPlay();
            audio.play().then(function () { setState(button, true); }, function () { setState(button, false); });
        });
    });

    return { pause: pause };
};
