// Builds the front-end files.
//   node scripts/build.mjs                minified files, for production
//   node scripts/build.mjs --watch        readable files, rebuilt and reloaded on each change
//   node scripts/build.mjs --only=home    a single target: a bundle name, "css", "license" or "pdfjs"
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import browserslist from 'browserslist';
import * as esbuild from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';
import { browserslistToTargets, bundle } from 'lightningcss';

const require = createRequire(import.meta.url);
process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const watch = process.argv.includes('--watch');
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice('--only='.length);

// public/javascripts/<name>/index.js -> public/javascripts/<name>/build.js
const bundles = ['home', 'nav', 'rando', 'preview', 'gpx-download', 'chansons', 'documents', 'admin', 'home-preview'];
// public/javascripts/<name>/index.mjs -> public/javascripts/<name>/build.js
// Not build.mjs: the Caddy of the server would send it as text/plain, and browsers refuse such a module
const modules = ['document-viewer', 'pdf-cover'];
// public/stylesheets/<name>.css -> public/stylesheets/<name>.min.css
const stylesheets = ['index-styles', 'home', 'home-editor', 'rando', 'admin-styles'];
// Imported by several stylesheets, which are all built again when it changes
const sharedStylesheets = ['nav', 'backgrounds'];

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
        define: { 'process.env.NODE_ENV': '"production"', global: 'window' },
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
        targets: cssTargets
    });
    for (const { message, loc } of warnings) console.warn(`${loc.filename}:${loc.line}: ${message}`);
    fs.writeFileSync(`public/stylesheets/${name}.min.css`, code);
}

async function buildLicense() {
    const html = fs.readFileSync('mentions-legales.html', 'utf8');
    fs.writeFileSync('public/mentions-legales.html', await minifyHtml(html, { collapseWhitespace: true, minifyCSS: true }));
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

async function build(names) {
    await Promise.all(names.map(async name => {
        const start = Date.now();
        await targets[name]();
        console.log(`${name}: ${Date.now() - start} ms`);
    }));
}

async function serve(names) {
    const browserSync = require('browser-sync').create();
    const inDocker = require('../libs/is-docker.js')();
    // File events do not always cross a Docker mount from a Windows or macOS host
    const watchOptions = { ignoreInitial: true, usePolling: inDocker, interval: 500 };

    const reload = {
        name: 'reload',
        setup(build) {
            let first = true;
            build.onEnd(({ errors }) => {
                if (!first && errors.length === 0) browserSync.reload();
                first = false;
            });
        }
    };
    for (const name of names.filter(name => scripts[name])) {
        const context = await esbuild.context({ ...scripts[name], plugins: [...scripts[name].plugins || [], reload] });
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
                browserSync.reload(names.map(name => `${name}.min.css`));
            } catch (err) {
                console.error(`${file}: ${err.message}`);
            }
        });
    }
    browserSync.watch(['views/**/*.ejs', 'public/views/*.html'], watchOptions).on('change', () => browserSync.reload());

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
