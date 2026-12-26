var fs = require('fs');

function MetasStore(init, path) {
  this.path = path;
  if (!fs.existsSync(path)) fs.writeFileSync(path, '{}');
  this.MetasStore = require(path);
  // Texts added by an update of the site: the file is completed, so that they can be edited in it too
  var missing = Object.keys(init).filter((id) => !this.MetasStore.hasOwnProperty(id));
  if (missing.length) {
    missing.forEach((id) => { this.MetasStore[id] = init[id]; });
    fs.writeFileSync(path, this.serialize());
  }
}

MetasStore.prototype.getAll = function () {
    return this.MetasStore;
}

MetasStore.prototype.get = function (id) {
    if (this.MetasStore.hasOwnProperty(id)) {
        return this.MetasStore[id];
    } else {
        return '';
    }
}

MetasStore.prototype.put = function (id, val, cb) {
    this.MetasStore[id] = val;
    this.save(cb);
}

// Several texts at once: { id: text }
MetasStore.prototype.putAll = function (values, cb) {
    Object.assign(this.MetasStore, values);
    this.save(cb);
}

// One text per line: the file can also be edited by hand
MetasStore.prototype.serialize = function () {
    return JSON.stringify(this.MetasStore, null, 4) + '\n';
}

MetasStore.prototype.save = function (cb) {
    fs.writeFile(this.path, this.serialize(), cb);
}

module.exports = function(init, path) {
  return new MetasStore(init, path);
}
