// Draws the first page of a PDF, for the thumbnails and the covers.
// The admin only knows window.decouvertoPdf.firstPage, through its pdfFirstPage service.
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { assets, workerSrc } from '../shared/pdfjs.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

const width = 600;

function toBlob(canvas, type) {
    return new Promise(resolve => canvas.toBlob(resolve, type, 0.85));
}

// source: a File or a URL. Resolves to { blob, pages }
async function firstPage(source) {
    const file = source instanceof Blob ? { data: await source.arrayBuffer() } : { url: source };
    const task = pdfjsLib.getDocument({ ...file, ...assets, disableStream: true, disableAutoFetch: true });
    try {
        const pdf = await task.promise;
        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport }).promise;

        let blob = await toBlob(canvas, 'image/webp');
        // Safari cannot write WebP and gives a PNG instead
        if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg');
        return { blob, pages: pdf.numPages };
    } finally {
        task.destroy();
    }
}

window.decouvertoPdf = { firstPage };
