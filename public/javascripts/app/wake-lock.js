// Keeps the screen on, as long as somebody needs it: hold('map'), then release('map')
var reasons = new Set();
var lock = null;

async function update() {
    if (!navigator.wakeLock) return;
    if (reasons.size && !lock && document.visibilityState === 'visible') {
        try {
            lock = await navigator.wakeLock.request('screen');
            // The browser takes it back when the app is hidden
            lock.addEventListener('release', function () { lock = null; });
            if (!reasons.size) update();
        } catch (err) {
            lock = null; // battery saver: the screen turns off as usual
        }
    } else if (!reasons.size && lock) {
        var last = lock;
        lock = null;
        last.release();
    }
}

document.addEventListener('visibilitychange', update);

module.exports = {
    hold: function (reason) {
        reasons.add(reason);
        update();
    },
    release: function (reason) {
        reasons.delete(reason);
        update();
    }
};
