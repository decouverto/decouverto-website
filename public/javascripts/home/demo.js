// The walk as a player: the blue dot walks from one stop to the next while the commentary is read
function formatTime(seconds) {
    seconds = Math.round(seconds);
    return Math.floor(seconds / 60) + ':' + ('0' + seconds % 60).slice(-2);
}

module.exports = function (onPlay) {
    var data = JSON.parse(document.getElementById('demo-data').textContent);
    var stops = data.stops;
    var relief = data.relief;
    var playButton = document.getElementById('demo-play');
    var title = document.getElementById('demo-stop');
    var time = document.getElementById('demo-time');
    var dot = document.getElementById('demo-position');
    var walked = document.getElementById('demo-done');
    var photo = document.getElementById('demo-photo');
    var buttons = document.querySelectorAll('[data-stop]');
    var audio = null;
    var current = data.start;

    function heightAt(x) {
        var position = x / 100 * (relief.length - 1);
        var i = Math.min(relief.length - 2, Math.floor(position));
        return relief[i] + (relief[i + 1] - relief[i]) * (position - i);
    }

    // progress: from 0 at the current stop to 1 at the next one
    function moveDot(progress) {
        var from = stops[current].x;
        var to = stops[current + 1] ? stops[current + 1].x : 95;
        var x = from + (to - from) * progress;
        var step = 100 / (relief.length - 1);
        var line = 'M' + from * 10 + ' ' + heightAt(from);
        for (var i = Math.ceil(from / step); i * step < x; i++) line += 'L' + i * step * 10 + ' ' + relief[i];
        dot.style.left = x + '%';
        dot.style.top = heightAt(x) + '%';
        walked.setAttribute('d', line + 'L' + x * 10 + ' ' + heightAt(x));
    }

    function setState(isPlaying) {
        playButton.setAttribute('aria-pressed', isPlaying);
        playButton.setAttribute('aria-label', (isPlaying ? 'Mettre en pause : ' : 'Écouter : ') + stops[current].title);
    }

    function showPhoto(stop) {
        var next = new Image();
        next.onload = function () {
            if (stops[current] !== stop) return;
            var previous = photo;
            photo = next;
            photo.alt = '';
            photo.style.objectPosition = stop.framing;
            previous.parentNode.classList.toggle('is-tall', !!stop.tall);
            photo.className = 'is-entering';
            previous.after(photo);
            photo.offsetWidth; // starts the transition from the hidden state
            photo.className = '';
            setTimeout(function () { previous.remove(); }, 600);
        };
        next.src = stop.photo;
    }

    function select(i) {
        var stop = stops[i];
        if (i !== current) showPhoto(stop);
        current = i;
        title.textContent = stop.title;
        time.textContent = formatTime(stop.duration);
        buttons.forEach(function (button) {
            if (+button.dataset.stop === i) button.setAttribute('aria-current', 'true');
            else button.removeAttribute('aria-current');
        });
        moveDot(0);
        setState(false);
    }

    function createAudio() {
        audio = new Audio();
        audio.addEventListener('timeupdate', function () {
            var stop = stops[current];
            moveDot(Math.min(1, audio.currentTime / stop.duration));
            time.textContent = formatTime(audio.currentTime) + ' sur ' + formatTime(stop.duration);
        });
        audio.addEventListener('pause', function () { setState(false); });
        audio.addEventListener('playing', function () { setState(true); });
        audio.addEventListener('ended', function () { if (stops[current + 1]) play(current + 1); });
        audio.addEventListener('error', function () { time.textContent = 'Le son n’a pas pu être chargé'; });
    }

    function play(i) {
        if (!audio) createAudio();
        if (i !== current || !audio.src) {
            select(i);
            audio.src = stops[i].sound;
        }
        onPlay();
        audio.play().catch(function () { setState(false); });
    }

    playButton.addEventListener('click', function () {
        if (audio && !audio.paused) audio.pause();
        else play(current);
    });
    buttons.forEach(function (button) {
        button.addEventListener('click', function () { play(+button.dataset.stop); });
    });
    select(current);

    return { pause: function () { if (audio) audio.pause(); } };
};
