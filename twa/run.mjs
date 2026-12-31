// Makes the signing key and the Android app, in the container of docker-compose.yml: see README.md
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const MANIFEST = '/twa/twa-manifest.json';
const LINKS = '/twa/assetlinks.json';
const PROJECT = '/project';
const { packageId, signingKey } = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

function run(command, ...args) {
    execFileSync(command, args, { cwd: PROJECT, stdio: 'inherit' });
}

function makeKey() {
    if (fs.existsSync(signingKey.path)) throw new Error('There is already a key: phones refuse an update signed with another one.');
    const password = process.env.BUBBLEWRAP_KEYSTORE_PASSWORD ? ['-storepass:env', 'BUBBLEWRAP_KEYSTORE_PASSWORD'] : [];
    run('keytool', '-genkeypair', '-keystore', signingKey.path, '-alias', signingKey.alias, '-storetype', 'PKCS12',
        '-keyalg', 'RSA', '-keysize', '4096', '-validity', '18250', '-dname', 'CN=Decouverto, C=FR', ...password);
    console.log('\nThe key is made. Keep a copy of the folder .decouverto-twa and of the password in a safe place.');
}

// Android hides the address bar only when the site names the key that signed the app
function addFingerprint(bundle) {
    const [, fingerprint] = execFileSync('keytool', ['-printcert', '-jarfile', bundle], { encoding: 'utf8' }).match(/SHA256: ([0-9A-F:]{95})/);
    const links = JSON.parse(fs.readFileSync(LINKS, 'utf8'));
    let link = links.find(({ target }) => target.package_name === packageId);
    if (!link) {
        link = {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: { namespace: 'android_app', package_name: packageId, sha256_cert_fingerprints: [] }
        };
        links.push(link);
    }
    const fingerprints = link.target.sha256_cert_fingerprints;
    if (fingerprints.includes(fingerprint)) return;
    fingerprints.push(fingerprint);
    fs.writeFileSync(LINKS, JSON.stringify(links, null, 4) + '\n');
    console.log('\nThe key was added to twa/assetlinks.json: put this file online, then restart the site.');
}

function build() {
    if (!fs.existsSync(signingKey.path)) throw new Error('There is no key in the folder .decouverto-twa: see twa/README.md.');
    run('bubblewrap', 'update', '--skipVersionUpgrade', `--manifest=${MANIFEST}`);
    run('bubblewrap', 'build', `--manifest=${MANIFEST}`);
    fs.copyFileSync(`${PROJECT}/app-release-signed.apk`, '/twa/decouverto.apk');
    fs.copyFileSync(`${PROJECT}/app-release-bundle.aab`, '/twa/decouverto.aab');
    addFingerprint('/twa/decouverto.aab');
    console.log('\nDone: twa/decouverto.apk for a phone, twa/decouverto.aab for the Play Store.');
}

const command = { key: makeKey, build }[process.argv[2]];
fs.mkdirSync(PROJECT, { recursive: true });
try {
    if (!command) throw new Error('Say what to make: "key" (once) or "build".');
    command();
} catch (err) {
    // The commands have already shown their own errors
    console.error('\n' + err.message);
    process.exitCode = 1;
}
