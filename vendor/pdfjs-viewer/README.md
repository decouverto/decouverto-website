# PDF viewer of Mozilla

The complete viewer of pdf.js, the one Firefox uses. The `pdfjs-dist` package does not include it.

These files come unmodified from `pdfjs-6.5.438-legacy-dist.zip`, published on <https://github.com/mozilla/pdf.js/releases> (SHA-256 `55138aa33b5f1f6f68809895338b947f395f344eb6381d424b2420d6daa6a844`). Only the needed files are kept, with the French translation and the English one, which the viewer always loads as a fallback. The settings are in `public/javascripts/document-viewer/index.mjs`.

`build/pdf.mjs` must come from there too: it shares an identifier with `web/viewer.mjs`, and the one in the package has another. The worker is the same in both.

`npm run build` copies this folder to `public/vendor/pdfjs/<version>/viewer/`, which is generated and not in git. It stops if the version is not the one of `pdfjs-dist`. To update pdf.js, change the version of `pdfjs-dist` in `package.json` and replace these files with those of the same version.
