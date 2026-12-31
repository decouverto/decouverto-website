// h('button', { class: 'btn', onclick: start }, icon('play'), 'Démarrer'): an element with its attributes and its content.
// Attributes that are null, undefined or false are left out, and so are such children and empty texts
function h(tag, attributes) {
    var element = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (name) {
        var value = attributes[name];
        if (value === null || value === undefined || value === false) return;
        if (name.slice(0, 2) === 'on') element.addEventListener(name.slice(2), value);
        else element.setAttribute(name, value === true ? '' : value);
    });
    fill(element, Array.prototype.slice.call(arguments, 2));
    return element;
}

function add(element, children) {
    children.forEach(function (child) {
        if (Array.isArray(child)) add(element, child);
        else if (child || child === 0) element.append(child);
    });
}

// Replaces the content of an element
function fill(element, children) {
    element.textContent = '';
    add(element, [children]);
}

// One of the pictures of views/app.ejs
function icon(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    var use = document.createElementNS(ns, 'use');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
}

module.exports = { h: h, fill: fill, icon: icon };
