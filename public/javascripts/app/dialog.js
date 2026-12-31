// Asks a question. Returns the promise of the value of the chosen button, or of null
var dom = require('./dom.js');
var h = dom.h;

// question: { title, text: [paragraphs], actions: [{ label, value, isMain, isDanger, class }], onAction(value) }
module.exports = function (question) {
    return new Promise(function (resolve) {
        var dialog = h('dialog', { class: 'dialog', 'aria-labelledby': 'dialog-title' },
            // First focus on the question: Enter must not answer it by mistake
            h('h2', { id: 'dialog-title', tabindex: -1, autofocus: true }, question.title),
            question.text.map(function (text) { return typeof text === 'string' ? h('p', null, text) : text; }),
            h('div', { class: 'dialog__actions' }, question.actions.map(function (action) {
                return h('button', {
                    type: 'button',
                    class: (action.isMain ? 'btn' : 'button') + (action.isDanger ? ' button--danger' : '') + (action.class ? ' ' + action.class : ''),
                    onclick: function () {
                        // Before the end of the touch: some features of the browser need it
                        if (question.onAction) question.onAction(action.value);
                        dialog.close(action.value);
                    }
                }, action.label);
            }))
        );
        dialog.addEventListener('close', function () {
            dialog.remove();
            resolve(dialog.returnValue || null);
        });
        dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); });
        document.body.appendChild(dialog);
        dialog.showModal();
    });
};
