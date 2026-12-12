# KC8GW METAR-BOT status light

This patch adds an unlabeled red/green dot beside the Mesh page heading. Green means the Pi has reported a heartbeat in the last two minutes; red means the heartbeat is stale or unavailable. Only the boolean online/offline state is public. The Pi sends heartbeats only while `kc8gw-metar.service` is active.

## 1. Update the GitHub Pages source

Copy the included repository-relative files into the existing website repository, preserving paths, then commit/push them:

- `mesh.html`
- `assets/css/mesh.css`
- `assets/js/metar-status.js`
- `cloudflare-worker/worker.js`

The status dot appears in the heading without visible text. Its accessible name updates for screen readers.

## 2. Configure the existing `kc8gw-weather` Cloudflare Worker

The Worker now needs a KV namespace and a secret in addition to the existing `WU_API_KEY`.

1. In Cloudflare, create a Workers KV namespace named `METAR_STATUS`.
2. Open the `kc8gw-weather` Worker settings and bind that KV namespace using the variable name `METAR_STATUS`.
3. Add a Worker secret named `METAR_STATUS_KEY`. Generate a strong value on the Pi with `openssl rand -hex 32`; use the same value in the Pi env file below. Never commit it to Git.
4. Replace the Worker source with `cloudflare-worker/worker.js` and deploy it. Keep the existing `WU_API_KEY` secret configured.
5. The public read endpoint is `https://kc8gw-weather.nortonnfriends.workers.dev/metar-status`. It returns only `{ "online": true|false }`.

The Pi heartbeat endpoint requires HTTPS and the bearer secret. Unauthenticated requests cannot set status.

## 3. Install the Pi heartbeat timer

Copy `pi/metar_heartbeat.py` to `/home/greg/kc8gw-metar/metar_heartbeat.py`. Create `/etc/kc8gw-metar-status.env` using the example, replacing the key with the same random value configured in Cloudflare. Protect it:

```sh
sudo chown root:root /etc/kc8gw-metar-status.env
sudo chmod 600 /etc/kc8gw-metar-status.env
sudo install -m 644 pi/kc8gw-metar-status.service /etc/systemd/system/kc8gw-metar-status.service
sudo install -m 644 pi/kc8gw-metar-status.timer /etc/systemd/system/kc8gw-metar-status.timer
sudo systemctl daemon-reload
sudo systemctl enable --now kc8gw-metar-status.timer
```

The timer skips heartbeat sends whenever `kc8gw-metar.service` is not active. After about two minutes without a heartbeat the public light turns red. The existing kill switch remains `sudo systemctl stop kc8gw-metar.service`.
