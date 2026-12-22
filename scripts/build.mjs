// Builds the front-end files.
//   node scripts/build.mjs                minified files, for production
//   node scripts/build.mjs --watch        readable files, rebuilt and reloaded on each change
//   node scripts/build.mjs --only=index   a single target: a bundle name, "css" or "license"
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import browserslist from 'browserslist';
import * as esbuild from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';
import { browserslistToTargets, transform } from 'lightningcss';

const require = createRequire(import.meta.url);
process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const watch = process.argv.includes('--watch');
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice('--only='.length);

// public/javascripts/<name>/index.js -> public/javascripts/<name>/build.js
const bundles = ['index', 'nav', 'walks', 'preview', 'gpx-download', 'chansons', 'admin'];
// public/stylesheets/<name>.css -> public/stylesheets/<name>.min.css
const stylesheets = ['index-styles', 'admin-styles'];

const cssTargets = browserslistToTargets(browserslist());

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

function buildCss(name) {
    const file = `public/stylesheets/${name}.css`;
    const { code, warnings } = transform({
        filename: file,
        code: fs.readFileSync(file),
        minify: !watch,
        targets: cssTargets
    });
    for (const { message, loc } of warnings) console.warn(`${file}:${loc.line}: ${message}`);
    fs.writeFileSync(`public/stylesheets/${name}.min.css`, code);
}

async function buildLicense() {
    const html = fs.readFileSync('mentions-legales.html', 'utf8');
    fs.writeFileSync('public/mentions-legales.html', await minifyHtml(html, { collapseWhitespace: true, minifyCSS: true }));
}

const targets = {
    css: () => stylesheets.forEach(buildCss),
    license: buildLicense
};
for (const name of bundles) targets[name] = () => esbuild.build(bundleOptions(name));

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
    for (const name of names.filter(name => bundles.includes(name))) {
        const context = await esbuild.context({ ...bundleOptions(name), plugins: [reload] });
        await context.watch();
    }
    await build(names.filter(name => !bundles.includes(name)));

    if (names.includes('css')) {
        browserSync.watch(stylesheets.map(name => `public/stylesheets/${name}.css`), watchOptions).on('change', file => {
            const name = path.basename(file, '.css');
            try {
                buildCss(name);
                browserSync.reload(`${name}.min.css`);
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
