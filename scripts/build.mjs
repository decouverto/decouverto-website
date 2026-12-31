// Builds the front-end files.
//   node scripts/build.mjs                minified files, for production
//   node scripts/build.mjs --watch        readable files, rebuilt and reloaded on each change
//   node scripts/build.mjs --only=home    a single target: a bundle name, "css", "license", "pdfjs" or "sw"
//   node scripts/build.mjs --watch --sw   the same as --watch, with the service worker of the app: it then hides the
//                                         changes until its "Mettre à jour" button is used, as in production
// THUNDERFOREST_KEY, in .env: offers this map in the app
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import browserslist from 'browserslist';
import * as esbuild from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';
import { browserslistToTargets, bundle, Features } from 'lightningcss';

const require = createRequire(import.meta.url);
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
require('dotenv').config();

const watch = process.argv.includes('--watch');
const hasWorker = !watch || process.argv.includes('--sw');
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice('--only='.length);

// public/javascripts/<name>/index.js -> public/javascripts/<name>/build.js
const bundles = ['home', 'nav', 'rando', 'preview', 'gpx-download', 'chansons', 'documents', 'admin', 'home-preview', 'app'];
// public/javascripts/<name>/index.mjs -> public/javascripts/<name>/build.js
// Not build.mjs: the Caddy of the server would send it as text/plain, and browsers refuse such a module
const modules = ['document-viewer', 'pdf-cover'];
// public/stylesheets/<name>.css -> public/stylesheets/<name>.min.css
const stylesheets = ['index-styles', 'home', 'home-editor', 'rando', 'admin-styles', 'app'];
// Imported by several stylesheets, which are all built again when it changes
const sharedStylesheets = ['nav', 'backgrounds', 'profile'];

// What the app needs to open without network, as the browser asks for it. public/app/sw.js keeps all of them
const appPage = '/app/';
const appFiles = [
    '/stylesheets/app.min.css',
    '/javascripts/app/build.js',
    '/stylesheets/ol.css',
    '/javascripts/ol.js',
    '/fonts/grenze-600.woff2',
    '/fonts/grenze-gotisch.woff2',
    '/images/marker_icon.png',
    '/manifest.json',
    '/favicon.ico',
    '/icons/192.png'
];
// Bytes, compressed, for the page of the app, its styles and its script: it must stay fast to open
const appBudget = 60000;

const assetUrl = require('../libs/asset-url.js');

const cssTargets = browserslistToTargets(browserslist());

// The version is in the path, so that a browser never mixes a cached library with a newer worker
const pdfjsVersion = require('pdfjs-dist/package.json').version;
const pdfjsBase = '/vendor/pdfjs/' + pdfjsVersion;
const pdfjsFiles = [
    // The standard build needs browsers from 2026: "legacy" also runs on older ones
    'legacy/build/pdf.min.mjs',
    'legacy/build/pdf.worker.min.mjs',
    'cmaps',
    'standard_fonts',
    'wasm',
    'iccs',
    'LICENSE'
];
// The viewer page of Mozilla, which is not in the package
const pdfjsViewer = 'vendor/pdfjs-viewer';
// "pdfjs-dist/..." stays an import, of the copy made by copyPdfjs
const pdfjsVendor = {
    name: 'pdfjs-vendor',
    setup(build) {
        build.onResolve({ filter: /^pdfjs-dist\// }, ({ path }) => ({ path: path.replace('pdfjs-dist', pdfjsBase), external: true }));
    }
};

function bundleOptions(name) {
    return {
        entryPoints: [`public/javascripts/${name}/index.js`],
        outfile: `public/javascripts/${name}/build.js`,
        bundle: true,
        format: 'iife',
        target: 'es2017',
        minify: !watch,
        sourcemap: watch ? 'inline' : false,
        // Node.js globals that some dependencies read, and that browsers do not have
        define: {
            'process.env.NODE_ENV': '"production"',
            global: 'window',
            __THUNDERFOREST_KEY__: JSON.stringify(process.env.THUNDERFOREST_KEY || ''),
            __SERVICE_WORKER__: String(hasWorker),
            // These two are not built: their hash is known from the start
            __OL_SCRIPT__: JSON.stringify(assetUrl('/javascripts/ol.js')),
            __OL_STYLES__: JSON.stringify(assetUrl('/stylesheets/ol.css'))
        },
        logLevel: 'warning'
    };
}

function moduleOptions(name) {
    return {
        entryPoints: [`public/javascripts/${name}/index.mjs`],
        outfile: `public/javascripts/${name}/build.js`,
        bundle: true,
        format: 'esm',
        target: 'es2020',
        minify: !watch,
        sourcemap: watch ? 'inline' : false,
        define: { __PDFJS_BASE__: JSON.stringify(pdfjsBase) },
        plugins: [pdfjsVendor],
        logLevel: 'warning'
    };
}

function copyPdfjs() {
    fs.rmSync('public/vendor/pdfjs', { recursive: true, force: true });
    for (const file of pdfjsFiles) {
        fs.cpSync(`node_modules/pdfjs-dist/${file}`, `public${pdfjsBase}/${file}`, { recursive: true });
    }

    const viewer = `public${pdfjsBase}/viewer`;
    fs.cpSync(pdfjsViewer, viewer, { recursive: true });
    for (const file of ['build/pdf.mjs', 'web/viewer.mjs']) {
        const script = fs.readFileSync(`${pdfjsViewer}/${file}`, 'utf8');
        if (!script.includes(`"${pdfjsVersion}"`)) {
            throw new Error(`${pdfjsViewer} is not made for pdfjs-dist ${pdfjsVersion}: see its README.md`);
        }
        // The source maps are not copied
        fs.writeFileSync(`${viewer}/${file}`, script.replace(/^\/\/# sourceMappingURL=.*$/m, ''));
    }
}

function buildCss(name) {
    const file = `public/stylesheets/${name}.css`;
    const { code, warnings } = bundle({
        filename: file,
        minify: !watch,
        targets: cssTargets,
        include: Features.LightDark // light-dark() is too recent for many phones
    });
    for (const { message, loc } of warnings) console.warn(`${loc.filename}:${loc.line}: ${message}`);
    fs.writeFileSync(`public/stylesheets/${name}.min.css`, code);
}

async function buildLicense() {
    const html = fs.readFileSync('mentions-legales.html', 'utf8');
    fs.writeFileSync('public/mentions-legales.html', await minifyHtml(html, { collapseWhitespace: true, minifyCSS: true }));
}

// public/javascripts/app/sw.js -> public/app/sw.js, with the list of the files of the app and the hash of their content
async function buildWorker() {
    // Without the hashes of libs/asset-url.js: the content of these files is already in the hash below
    const page = await require('ejs').renderFile('views/app.ejs', { ...require('../libs/app-shell.js'), asset: url => url });
    const contents = [Buffer.from(page), ...appFiles.map(file => fs.readFileSync(`public${file}`))];
    const source = fs.readFileSync('public/javascripts/app/sw.js', 'utf8');
    const hash = crypto.createHash('sha1').update(source);
    contents.forEach((content, i) => hash.update(`${i}:${content.length}:`).update(content));
    const { code } = await esbuild.transform(source, {
        target: 'es2017',
        minify: !watch,
        define: { __VERSION__: JSON.stringify(hash.digest('hex').slice(0, 10)), __FILES__: JSON.stringify([appPage, ...appFiles]) }
    });
    fs.mkdirSync('public/app', { recursive: true });
    fs.writeFileSync('public/app/sw.js', code);

    if (watch) return; // readable files are heavier
    const weight = contents.slice(0, 3).reduce((sum, content) => sum + gzipSync(content).length, 0);
    console.log(`app: ${weight} bytes compressed, of ${appBudget} allowed`);
    if (weight > appBudget) throw new Error('The app is too heavy: see appBudget in scripts/build.mjs');
}

const targets = {
    css: () => stylesheets.forEach(buildCss),
    license: buildLicense,
    pdfjs: copyPdfjs
};
const scripts = {};
for (const name of bundles) scripts[name] = bundleOptions(name);
for (const name of modules) scripts[name] = moduleOptions(name);
for (const name in scripts) targets[name] = () => esbuild.build(scripts[name]);
// Reads the results of the others: always the last one
targets.sw = buildWorker;

async function run(name) {
    const start = Date.now();
    await targets[name]();
    console.log(`${name}: ${Date.now() - start} ms`);
}

async function build(names) {
    await Promise.all(names.filter(name => name !== 'sw').map(run));
    // These ones are in the app
    if (hasWorker && names.some(name => ['sw', 'app', 'css'].includes(name))) await run('sw');
}

async function serve(names) {
    const browserSync = require('browser-sync').create();
    const inDocker = require('../libs/is-docker.js')();
    // File events do not always cross a Docker mount from a Windows or macOS host
    const watchOptions = { ignoreInitial: true, usePolling: inDocker, interval: 500 };

    let rebuilding;
    const rebuildWorker = () => {
        if (!hasWorker) return;
        clearTimeout(rebuilding);
        rebuilding = setTimeout(() => buildWorker().catch(console.error), 200);
    };

    const reload = {
        name: 'reload',
        setup(build) {
            let first = true;
            build.onEnd(({ errors }) => {
                if (!first && errors.length === 0) {
                    rebuildWorker();
                    browserSync.reload();
                }
                first = false;
            });
        }
    };
    for (const name of names.filter(name => scripts[name])) {
        const context = await esbuild.context({ ...scripts[name], plugins: [...scripts[name].plugins || [], reload] });
        // The service worker needs this result
        if (name === 'app' && hasWorker) await context.rebuild();
        await context.watch();
    }
    await build(names.filter(name => !scripts[name]));

    if (names.includes('css')) {
        const watched = [...stylesheets, ...sharedStylesheets].map(name => `public/stylesheets/${name}.css`);
        browserSync.watch(watched, watchOptions).on('change', file => {
            const name = path.basename(file, '.css');
            const names = sharedStylesheets.includes(name) ? stylesheets : [name];
            try {
                names.forEach(buildCss);
                rebuildWorker();
                browserSync.reload(names.map(name => `${name}.min.css`));
            } catch (err) {
                console.error(`${file}: ${err.message}`);
            }
        });
    }
    browserSync.watch(['views/**/*.ejs', 'public/views/*.html'], watchOptions).on('change', () => {
        rebuildWorker();
        browserSync.reload();
    });
    if (names.includes('app')) {
        browserSync.watch('public/javascripts/app/sw.js', watchOptions).on('change', rebuildWorker);
    }

    browserSync.init({
        proxy: {
            target: 'http://localhost:' + require('env-port')('8000'),
            // The site lets browsers cache scripts for days: a reload would run the old ones
            proxyRes: [res => { res.headers['cache-control'] = 'no-store'; }]
        },
        open: inDocker ? false : 'local'
    });
}

if (only && !targets[only]) {
    console.error(`Unknown target "${only}". Available: ${Object.keys(targets).join(', ')}`);
    process.exit(1);
}
const names = only ? [only] : Object.keys(targets);
await (watch ? serve(names) : build(names));
