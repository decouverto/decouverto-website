// Menu of the small screens
module.exports = function () {
    var button = document.querySelector('.menu-toggle');
    var menu = document.getElementById('menu');

    function open(isOpen) {
        button.setAttribute('aria-expanded', isOpen);
        menu.classList.toggle('is-open', isOpen);
    }

    button.addEventListener('click', function () { open(button.getAttribute('aria-expanded') !== 'true'); });
    menu.addEventListener('click', function (event) { if (event.target.closest('a')) open(false); });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && menu.classList.contains('is-open')) {
            open(false);
            button.focus();
        }
    });
};
