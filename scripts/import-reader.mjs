// Imports the documents of the former site (documents.decouverto.fr) into documents/.
// Stop the server first: it keeps the list in memory and would overwrite the new entries.
//
//   git clone --depth 1 https://github.com/decouverto/decouverto-reader.git tmp/decouverto-reader
//   node scripts/import-reader.mjs --dry-run     shows what would be done
//   node scripts/import-reader.mjs               documents that are already there are skipped
//
// Then, in the admin, "Générer les vignettes manquantes" adds the thumbnails and the numbers of pages.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const dryRun = process.argv.includes('--dry-run');
const source = 'tmp/decouverto-reader';
const index = 'documents/index.json';
const categories = { Livre: 'livre-archive', Conférence: 'presentation' };

if (!fs.existsSync(`${source}/documents.json`)) {
    console.error(`${source} is missing: clone it first (see the top of this script).`);
    process.exit(1);
}

function startsLikePdf(file) {
    const fd = fs.openSync(file, 'r');
    const start = Buffer.alloc(5);
    fs.readSync(fd, start, 0, 5, 0);
    fs.closeSync(fd);
    return start.toString('latin1') === '%PDF-';
}

const documents = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index, 'utf8')) : [];
const former = JSON.parse(fs.readFileSync(`${source}/documents.json`, 'utf8'));
let added = 0;
let failed = 0;

for (const [id, { name, url, public: listed }] of Object.entries(former)) {
    if (documents.some(doc => doc.id === id)) {
        console.log(`= ${id}: already there`);
        continue;
    }
    const [, type, title] = /^([^:]+):\s*(.+)$/.exec(name) || [];
    const pdf = path.join(source, 'documents', path.basename(url));
    const problem = !categories[type] ? `unknown type in "${name}"`
        : !fs.existsSync(pdf) ? `${pdf} is missing`
        : !startsLikePdf(pdf) ? `${pdf} is not a PDF`
        : null;
    if (problem) {
        console.error(`! ${id}: ${problem}`);
        failed++;
        continue;
    }

    const doc = {
        id,
        title,
        description: '',
        category: categories[type],
        file: crypto.randomBytes(16).toString('hex') + '.pdf',
        size: fs.statSync(pdf).size,
        pages: null,
        thumbnail: null,
        listed,
        downloadable: true,
        created_at: new Date().toISOString().slice(0, 10)
    };
    console.log(`+ ${id}: "${title}" (${doc.category}, ${(doc.size / 1000000).toFixed(1)} MB)`);
    added++;
    if (dryRun) continue;
    fs.mkdirSync('documents', { recursive: true });
    fs.copyFileSync(pdf, path.join('documents', doc.file));
    documents.push(doc);
    // After each document, so that an interrupted import can be resumed
    fs.writeFileSync(index, JSON.stringify(documents));
}

console.log(`${dryRun ? 'Would import' : 'Imported'} ${added} document(s), ${failed} problem(s).`);
process.exitCode = failed ? 1 : 0;
