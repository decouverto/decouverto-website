// The position of the phone, only while a screen needs it
// The state given to the listener: { coords } or { problem: 'blocked' | 'unavailable' | 'unsupported' }
var OPTIONS = { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 };

var listener = null;
var watch = null;
var last = null;

function onPosition(position) {
    last = { coords: position.coords, time: position.timestamp };
    if (listener) listener(last);
}

function onError(err) {
    if (err.code === 1) stopWatch();
    // The GPS can take a while: what is known stays on the map
    if (listener) listener({ problem: err.code === 1 ? 'blocked' : 'unavailable' });
}

function startWatch() {
    if (watch === null && listener && document.visibilityState === 'visible') {
        watch = navigator.geolocation.watchPosition(onPosition, onError, OPTIONS);
    }
}

function stopWatch() {
    if (watch !== null) navigator.geolocation.clearWatch(watch);
    watch = null;
}

document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') startWatch();
    else stopWatch();
});

module.exports = {
    // 'granted', 'denied' or 'prompt'
    getPermission: async function () {
        try {
            return (await navigator.permissions.query({ name: 'geolocation' })).state;
        } catch (err) {
            return 'prompt';
        }
    },
    follow: function (on) {
        listener = on;
        if (!navigator.geolocation) return on({ problem: 'unsupported' });
        startWatch();
    },
    leave: function () {
        listener = null;
        stopWatch();
    },
    // Once: the promise of { coords, time }
    get: function (options) {
        return new Promise(function (resolve, reject) {
            if (!navigator.geolocation) return reject(new Error('unsupported'));
            navigator.geolocation.getCurrentPosition(function (position) {
                last = { coords: position.coords, time: position.timestamp };
                resolve(last);
            }, reject, Object.assign({}, OPTIONS, options));
        });
    }
};
