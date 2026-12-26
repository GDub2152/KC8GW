# KC8GW.com

Static site on GitHub Pages (`CNAME` = kc8gw.com). Plain HTML, one stylesheet, a few small scripts. No build step.

## Layout
- `*.html` pages. Header and footer are real HTML in every page (they work without JavaScript).
- `assets/css/site.css` the whole design. Colours are variables at the top.
- `assets/js/` one script per feature (`netfinder.js`, `mesh.js`, `dx.js`, `weather.js`, `solar.js`, ...). `config.js` holds the ADS-B and weather URLs.
- `assets/data/` JSON the pages read. **Keep these filenames**: the Pi publisher writes `mesh-meshcore.json`, `mesh-meshtastic.json` and `dx-spots.json`.
- `cloudflare-worker/` weather and METAR-bot status proxy. `pi/` METAR heartbeat service. Secrets (`WU_API_KEY`, `METAR_STATUS_KEY`) never go in Git.
- `repeater-road-map/`, `secretary/` stand-alone browser apps.

## CoreScope page
`corescope.html` shows the NEO Mesh scope inside the page. OVMesh blocks being shown inside other sites, so it opens in its own window. If its admin allows `https://kc8gw.com`, set `embed: true` for `ovmesh` in `assets/js/corescope.js`.

## Changing the menu or footer
Edit `MENU` / `FOOTER` in `scripts/sync-nav.py`, then run `python3 scripts/sync-nav.py`. It rewrites the header and footer in every page.

## Nets (`assets/data/nets.json`)
`{updated, disclaimer, nets:[{name, type: RF|HF|ALLSTAR_ECHOLINK, days:[0=Sun..6], weeks:[1-5] optional, time:"HH:MM" Eastern, duration, frequency, tone, band (HF), allstar, echolink, area, lat, lon, source, notes, verified}]}`
Edit by hand or with `net-manager.html` (downloads a new file; commit it). Only RF nets with `lat`/`lon` are filtered by distance.

## Notes
- `propagation.html` uses NOAA SWPC, wheretheiss.at, CelesTrak (TLE), Leaflet and satellite.js (CDN). Each panel fails on its own.
- LiveATC audio is linked, never copied or restreamed.
- ADS-B and other live numbers are never invented; empty feeds show as empty.
