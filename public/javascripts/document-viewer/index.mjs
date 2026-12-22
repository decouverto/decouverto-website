// Opens a document in the viewer of Mozilla (vendor/pdfjs-viewer), inside an iframe
import { assets, viewerUrl, workerSrc } from '../shared/pdfjs.mjs';

const frame = document.getElementById('document-viewer');
const downloadable = frame.dataset.downloadable === 'true';
let started = false;

function showFallback() {
    frame.hidden = true;
    document.getElementById('document-fallback').hidden = false;
}

// The viewer sends this event to the page that contains it, just before it starts
document.addEventListener('webviewerloaded', ({ detail: { source } }) => {
    started = true;
    const app = source.PDFViewerApplication;
    source.PDFViewerApplicationOptions.setAll({
        ...assets,
        workerSrc,
        // Opened below, with a readable name
        defaultUrl: '',
        // Otherwise the settings saved in the browser would replace these ones
        disablePreferences: true,
        // Only the pages that are read get downloaded
        disableStream: true,
        disableAutoFetch: true,
        // The scripts that a PDF can contain
        enableScripting: false,
        // In a new tab
        externalLinkTarget: 2,
        localeProperties: { lang: 'fr' },
        supportsDownloading: downloadable,
        supportsPrinting: downloadable
    });

    // Firefox does not have "Open" either: the page shows a single document
    source.document.getElementById('secondaryOpenFile').hidden = true;

    app.initializedPromise.then(() => app.open({ url: frame.dataset.file, originalUrl: frame.dataset.name })).then(() => {
        // The arrows and the space bar scroll the document without having to click on it first
        if (document.activeElement === document.body) source.focus();
    }).catch(err => {
        console.error(err);
        showFallback();
    });
});

// An old browser loads the page of the viewer, but cannot run it
frame.addEventListener('load', () => {
    if (!started) showFallback();
});
frame.hidden = false;
frame.src = viewerUrl;
