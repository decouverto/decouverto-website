// The files that pdf.js loads by itself, from the copy made by scripts/build.mjs
export const workerSrc = __PDFJS_BASE__ + '/legacy/build/pdf.worker.min.mjs';
export const viewerCss = __PDFJS_BASE__ + '/legacy/web/pdf_viewer.css';
export const viewerImages = __PDFJS_BASE__ + '/legacy/web/images/';

// Options for getDocument
export const assets = {
    cMapUrl: __PDFJS_BASE__ + '/cmaps/',
    standardFontDataUrl: __PDFJS_BASE__ + '/standard_fonts/',
    wasmUrl: __PDFJS_BASE__ + '/wasm/',
    iccUrl: __PDFJS_BASE__ + '/iccs/'
};
