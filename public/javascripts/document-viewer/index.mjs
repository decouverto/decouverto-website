import { assets, viewerCss, viewerImages, workerSrc } from '../shared/pdfjs.mjs';

const root = document.getElementById('document-viewer');
const container = root.querySelector('.viewer__container');
const role = name => root.querySelector(`[data-role="${name}"]`);
const button = name => root.querySelector(`[data-action="${name}"]`);

function loadCss(href) {
    return new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = resolve;
        link.onerror = () => reject(new Error('Cannot load ' + href));
        // Before the styles of the site, which adapt it
        document.head.prepend(link);
    });
}

async function open() {
    // Loaded here and not with "import ... from": an old browser that cannot read pdf.js then gets the fallback.
    // pdf_viewer.mjs needs the global object that pdf.min.mjs creates, hence the order.
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
    const components = await import('pdfjs-dist/legacy/web/pdf_viewer.mjs');
    await loadCss(viewerCss);
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

    // Only the pages that are read get downloaded
    const pdf = await pdfjsLib.getDocument({
        url: root.dataset.file,
        ...assets,
        disableStream: true,
        disableAutoFetch: true
    }).promise;

    root.hidden = false;
    const eventBus = new components.EventBus();
    const linkService = new components.PDFLinkService({ eventBus, externalLinkTarget: components.LinkTarget.BLANK });
    const findController = new components.PDFFindController({ eventBus, linkService });
    const viewer = new components.PDFViewer({
        container,
        eventBus,
        linkService,
        findController,
        imageResourcesPath: viewerImages,
        // The pages take the whole width on a phone
        removePageBorders: true,
        annotationMode: pdfjsLib.AnnotationMode.ENABLE,
        annotationEditorMode: pdfjsLib.AnnotationEditorType.DISABLE
    });
    linkService.setViewer(viewer);

    eventBus.on('pagesinit', () => { viewer.currentScaleValue = 'page-width'; });
    eventBus.on('pagerendered', () => { role('loading').hidden = true; }, { once: true });
    viewer.setDocument(pdf);
    linkService.setDocument(pdf);

    initPages(viewer, eventBus, pdf.numPages);
    initZoom(viewer);
    initFullscreen();
    initSearch(eventBus);
}

function initPages(viewer, eventBus, count) {
    const input = role('page');
    const show = page => {
        input.value = page;
        button('previous').disabled = page <= 1;
        button('next').disabled = page >= count;
    };
    input.max = count;
    role('pages').textContent = count;
    show(1);
    eventBus.on('pagechanging', ({ pageNumber }) => show(pageNumber));
    input.addEventListener('change', () => {
        const page = Math.min(Math.max(Math.round(input.valueAsNumber) || viewer.currentPageNumber, 1), count);
        viewer.currentPageNumber = page;
        show(page);
    });
    button('previous').addEventListener('click', () => viewer.previousPage());
    button('next').addEventListener('click', () => viewer.nextPage());
}

function initZoom(viewer) {
    button('zoom-in').addEventListener('click', () => viewer.increaseScale());
    button('zoom-out').addEventListener('click', () => viewer.decreaseScale());
    button('fit').addEventListener('click', () => { viewer.currentScaleValue = 'page-width'; });
    // Rotated phone, full screen... The zoom chosen by the reader is kept
    new ResizeObserver(() => {
        if (viewer.currentScaleValue === 'page-width') viewer.currentScaleValue = 'page-width';
    }).observe(container);
}

function initFullscreen() {
    // Not on iPhone
    if (!document.fullscreenEnabled) return;
    const toggle = button('fullscreen');
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else root.requestFullscreen();
    });
    document.addEventListener('fullscreenchange', () => {
        toggle.setAttribute('aria-pressed', String(document.fullscreenElement === root));
    });
}

function initSearch(eventBus) {
    const input = role('query');
    const matches = role('matches');
    let searched = '';

    function find(backwards) {
        const query = input.value.trim();
        eventBus.dispatch('find', {
            source: window,
            // Same words: go to the next result
            type: query === searched ? 'again' : '',
            query,
            caseSensitive: false,
            entireWord: false,
            highlightAll: true,
            findPrevious: backwards,
            matchDiacritics: false
        });
        searched = query;
        if (!query) matches.textContent = '';
    }

    function showCount({ matchesCount: { current, total } }) {
        if (searched) matches.textContent = total ? `${current} / ${total}` : '';
    }
    eventBus.on('updatefindmatchescount', showCount);
    eventBus.on('updatefindcontrolstate', event => {
        showCount(event);
        if (searched && event.state === 1) matches.textContent = 'Aucun résultat';
    });
    role('search').addEventListener('submit', event => {
        event.preventDefault();
        find(false);
    });
    button('previous-match').addEventListener('click', () => find(true));
    // The cross of the field empties it
    input.addEventListener('search', () => { if (!input.value) find(false); });
}

open().catch(err => {
    console.error(err);
    root.hidden = true;
    document.getElementById('document-fallback').hidden = false;
});
