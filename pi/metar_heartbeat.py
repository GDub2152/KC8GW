#!/usr/bin/python3
import os
import sys
from urllib.request import Request, urlopen

url = os.environ.get("METAR_STATUS_URL", "https://kc8gw-weather.nortonnfriends.workers.dev/metar-status/heartbeat")
token = os.environ.get("METAR_STATUS_KEY")
if not token:
    print("METAR_STATUS_KEY is not configured", file=sys.stderr)
    raise SystemExit(2)

request = Request(
    url,
    data=b"{}",
    method="POST",
    headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "User-Agent": "KC8GW-METAR-status/1.0",
    },
)
try:
    with urlopen(request, timeout=10) as response:
        if response.status != 200:
            raise RuntimeError(f"heartbeat endpoint returned HTTP {response.status}")
except Exception as exc:
    print(f"METAR status heartbeat failed: {exc}", file=sys.stderr)
    raise SystemExit(1)
