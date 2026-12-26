module.exports = function (src) {
    return new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = function () {
            script.remove();
            reject(new Error(src));
        };
        document.head.appendChild(script);
    });
};
