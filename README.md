# decouverto-website

The main website of Découverto organization with the walks and the presentation of books...

You have to install **Node.js 26** (see `.nvmrc`) and **MongoDB 4.4** to run this server.

## Configuration

You will have to create a `.env` file to configurate the mail service:
```dosini
MAIL_SERVICE=gmail
MAIL_AUTH_USER=example@gmail.com
MAIL_AUTH_PASS=password
```
or
```dosini
MAIL_SERVICE=ovh
MAIL_AUTH_USER=example@decouverto.fr
MAIL_AUTH_PASS=password
```

You can use a lot of service as described [there](http://nodemailer.com/smtp/well-known/).
I use another GMail account to send me the data each week.

### Config for replica server

Just add this line
```dosini
IS_REPLICA=true
```


### Map of the web app

The app offers the Thunderforest map, online only, when it has a key. Without this line it does not show it:
```dosini
THUNDERFOREST_KEY=your_key
```
The key is written in the script of the app when it is built, so visitors can read it: use another key than the native app.

### MacOS 

In order to start mongodb just use:
```
brew services start mongodb-community
```

## [Docker](https://nodejs.org/en/docs/guides/nodejs-docker-webapp/)

Build image:
```
docker build . -t cedced19/decouverto-website
```

Run image:
```
docker run -p 49160:8080 -d cedced19/decouverto-website
```

Get container ID and logs:
```
docker ps
docker logs <container id>
```

Run docker container
```
sudo docker compose -f docker-compose-dev.yml up
```

Build the scripts and stylesheets (generated files, not in git: the site has no style without them):
```
sudo docker exec -it decouverto-website-website-1 sh -c "npm run build"
```
Without Docker: `npm install`, then `npm run build`. Add `-- --only=<name>` to build a single target (`home`, `rando`, `admin`, `css`...).

**At each update, build first, then restart the site.** Pages link their scripts and stylesheets with a hash of their content (`?v=...`, see `libs/asset-url.js`), so that browsers download those that have changed. The site computes these hashes once, after it starts.

While editing, `npm run code` restarts the server, rebuilds and reloads the browser on each change, on port 3000.

## Web app

`/app/` is the site as an app: it downloads walks and works without network (see `PLAN-PWA.md`). `npm run build` also makes its service worker, `public/app/sw.js`, which holds a hash of the files of the app: **build again after any change**, or phones keep the old version. The build fails if the app is heavier than 60 KB compressed.

`npm run code` leaves the service worker out, because it would hide your changes. To try it while editing: `npm run serve -- --sw`. Position and service worker need HTTPS, except on `localhost`.

## Android app

`twa/` makes an Android app that opens `/app/` in full screen, for the Play Store: see `twa/README.md`.

## Texts and files

The texts of the home page are in `metas.json` (`home_...`): change them in the admin, or in the file before starting the server. `libs/metas-defaults.js` gives the first value of each text, and the server adds the missing ones to the file when it starts. To add a text, also write it in the page with `text('home_...')`, and in the list of the admin: `public/javascripts/admin/site-texts.js`. The home page and the list of walks are generated again every 30 minutes: `/admin/preview/` shows the home page as it will be, without waiting.

The `documents/` and `books/` folders hold what is sent from the admin (PDF files, thumbnails, covers and their `index.json`). They are not in git: back them up and keep them between deployments, like `walks/` and `songs/`.

Run command in container:
```
sudo docker exec -it decouverto-website-website-1 sh -c "[your command]"
```

# Kill already open port
sudo lsof -ti:8000 | xargs sudo kill