var MongoClient = require('mongodb').MongoClient;
var hash = require('password-hash-and-salt');
var isDocker = require('./is-docker.js');

var client = new MongoClient('mongodb://' + (isDocker() ? 'mongo' : 'localhost') + ':27017/decouverto');
var users = client.db().collection('users');

// E-mails are compared without case, as waterline did. On a database created
// by waterline there is no index at all, so uniqueness is also checked in the code.
var ignoreCase = { locale: 'en', strength: 2 };

var connection;

// Connects once: every caller gets the same promise, which resolves to the client
function connect() {
    if (!connection) connection = open();
    return connection;
}

async function open() {
    await client.connect();
    // First start only: an existing collection is used as it is
    var existing = await client.db().listCollections({ name: 'users' }).toArray();
    if (existing.length === 0) {
        await users.createIndex({ email: 1 }, { unique: true, collation: ignoreCase });
    }
    return client;
}

function badRequest(message, status) {
    var err = new Error(message);
    err.status = status || 400;
    return err;
}

// Request bodies can hold objects: only strings may reach a query or the hash function
function checkText(value, message) {
    if (typeof value !== 'string' || value === '') throw badRequest(message);
}

function hashPassword(password) {
    return new Promise(function (resolve, reject) {
        hash(password).hash(function (err, crypted) {
            if (err) return reject(err);
            resolve(crypted);
        });
    });
}

async function checkEmailIsFree(email, currentId) {
    var user = await findByEmail(email);
    if (user && !(currentId && user._id.equals(currentId))) {
        throw emailTaken();
    }
}

function emailTaken() {
    return badRequest('Ce courriel est déjà utilisé par un autre compte.', 409);
}

// The unique index, when there is one, catches two simultaneous requests
function rethrow(err) {
    throw err.code === 11000 ? emailTaken() : err;
}

// Passwords are left out: only findByEmail gives the hash, for the login
function list() {
    return users.find({}, { projection: { _id: 0, password: 0 } }).toArray();
}

function count() {
    return users.countDocuments();
}

async function findByEmail(email) {
    if (typeof email !== 'string') return null;
    return users.findOne({ email: email }, { collation: ignoreCase });
}

async function create(user) {
    checkText(user.email, 'Le courriel est obligatoire.');
    checkText(user.password, 'Le mot de passe est obligatoire.');
    await checkEmailIsFree(user.email);
    await users.insertOne({
        email: user.email,
        password: await hashPassword(user.password)
    }).catch(rethrow);
}

// An empty password keeps the current one
async function update(email, changes) {
    checkText(changes.email, 'Le courriel est obligatoire.');
    var user = await findByEmail(email);
    if (!user) throw badRequest('Ce compte n\'existe pas.', 404);
    await checkEmailIsFree(changes.email, user._id);

    var values = { email: changes.email };
    if (changes.password) {
        checkText(changes.password, 'Le mot de passe est invalide.');
        values.password = await hashPassword(changes.password);
    }
    await users.updateOne({ _id: user._id }, { $set: values }).catch(rethrow);
}

async function remove(email) {
    if (typeof email !== 'string') return;
    await users.deleteOne({ email: email }, { collation: ignoreCase });
}

module.exports = {
    connect: connect,
    list: list,
    count: count,
    findByEmail: findByEmail,
    create: create,
    update: update,
    remove: remove
};
