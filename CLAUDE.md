# Découverto website

## Updating the site

- Link scripts and stylesheets with `asset('/javascripts/...')` in the views, or `libs/asset-url.js` elsewhere: it adds `?v=<hash of the content>`, so that browsers download a file again when it changes. Never write a version by hand (`?v=2`).
- The hashes are computed once: at each update, build first (`npm run build`), then restart the site.
- The Caddy server is restarted at each update.
