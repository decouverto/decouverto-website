# Android app of the site (TWA)

A Trusted Web Activity: an Android app that opens `https://decouverto.fr/app/` in full screen, with the browser of the phone (Chrome in most cases). The app holds no page: an update of the site is an update of the app. Walks downloaded in Chrome and in this app are the same ones, in the same place.

| File | Role |
|---|---|
| `twa-manifest.json` | Name, colours, icons, version of the app |
| `assetlinks.json` | Keys that may sign the app. The site serves it at `/.well-known/assetlinks.json` (see `app.js`) |
| `docker-compose.yml`, `run.mjs` | Make the key and the app, without installing Java or Android Studio |

Run the commands from the root of the repository. The first one downloads an image of about 3 GB.

## 1. Make the signing key, once

```
docker compose -f twa/docker-compose.yml run --rm twa key
```

It asks for a password, then puts `android.keystore` in the `.decouverto-twa` folder of your home folder. It stays out of the repository, so that it is never committed nor copied to the server. **Keep a copy of this folder and of the password**: phones refuse an update signed with another key.

## 2. Make the app

```
docker compose -f twa/docker-compose.yml run --rm twa build
```

The first time, it shows the licence of the Android SDK: answer `y` to accept it, or the build stops there. Bubblewrap asks for two passwords: type the one of step 1 twice. The icons come from the site that is online. The command makes, out of git:
- `twa/decouverto.apk`, to try on a phone;
- `twa/decouverto.aab`, for the Play Store.

It also adds the key to `assetlinks.json`, the first time.

## 3. Put `assetlinks.json` online

Copy `app.js` and `twa/assetlinks.json` to the server, then restart the site. Check that the address answers with the key, and without redirect: https://decouverto.fr/.well-known/assetlinks.json

Then send the `.apk` to the phone and open it to install it. **If an address bar shows at the top, Android did not find the key**: check the address above, uninstall the app and install it again.

To try, with this app:
- position on the map: Chrome asks for it, as on the site;
- a walk downloaded, then opened in airplane mode;
- sound with the screen locked;
- the "back" button of Android.

## 4. Publish

Create an app in the Play Console and send `decouverto.aab`. **Google then signs the app again with its own key.** The Play Console shows the SHA-256 fingerprint of this key, on the page about app signing: add it to the `sha256_cert_fingerprints` list of `assetlinks.json`, next to the first one, and put the file online again. Otherwise the address bar shows for everyone who installs the app from the Play Store.

`packageId` cannot change once the app is published. It is not the one of the native app (`com.lesbaladesdedecouverto`): both can be on the same phone.

## New version of the app

Only for a change of `twa-manifest.json` (name, icon, colours), or when the Play Store asks for a more recent Android version: then use a more recent image in `docker-compose.yml`. Add 1 to `appVersionCode`, change `appVersion`, and do step 2 again.

## Settings that are not obvious

- `fullScopeUrl`: only the links to `/app/` open in the app. Without it, every link to `decouverto.fr` would.
- `locationDelegation`: **leave it off**, although Bubblewrap advises it. Chrome then gives the position itself, as on the site. When it is on:
  - Chrome looks for the app with the address `https://decouverto.fr/`, which `fullScopeUrl` leaves out, and never gives the position;
  - from Android 14, the window that asks for the permission is blocked ([android-browser-helper#499](https://github.com/GoogleChrome/android-browser-helper/issues/499));
  - the position stops for good the first time the phone loses it, under trees for example.
- `backgroundColor`: the red of the icon, so that its edges do not show when the app starts.
