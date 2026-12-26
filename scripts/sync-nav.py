#!/usr/bin/env python3
"""Rewrite the shared header and footer in every page of the site.

Edit MENU or the footer below, then run from the repo root:

    python3 scripts/sync-nav.py

Each page keeps its own content; only the blocks between
<!-- HEADER:START --> ... <!-- HEADER:END --> and
<!-- FOOTER:START --> ... <!-- FOOTER:END --> are replaced.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

MENU = [
    ("index.html", "Home"),
    ("Radio", [
        ("netfinder.html", "Net finder"),
        ("dx.html", "DX tracker"),
        ("roadmap.html", "Repeater road map"),
        ("mesh.html", "Mesh networks"),
        ("corescope.html", "CoreScope live"),
        ("qrz.html", "QRZ profile"),
        ("shack.html", "The shack"),
    ]),
    ("Aviation", [
        ("liveatc.html", "Live ATC"),
        ("adsb.html", "ADS-B"),
    ]),
    ("Conditions", [
        ("weather.html", "Weather"),
        ("propagation.html", "Solar &amp; HF"),
    ]),
    ("More", [
        ("projects.html", "Projects"),
        ("media.html", "Photos &amp; video"),
    ]),
    ("contact.html", "Contact"),
]


def header(page):
    def link(href, label):
        cur = ' aria-current="page"' if href == page else ""
        return f'<a href="{href}"{cur}>{label}</a>'

    parts = []
    for a, b in MENU:
        if isinstance(b, str):
            parts.append(link(a, b))
        else:
            cur = " current" if any(h == page for h, _ in b) else ""
            inner = "".join(link(h, l) for h, l in b)
            parts.append(f'<details class="nav-group{cur}"><summary>{a}</summary><div>{inner}</div></details>')
    nav = "\n      ".join(parts)
    return f"""<!-- HEADER:START -->
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="index.html" aria-label="KC8GW home">
      <img src="assets/images/kc8gw-patch.png" alt="" width="46" height="46">
      <span><b>KC8GW</b><small>EN91dc · SHARON CENTER, OH</small></span>
    </a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
    <nav class="site-nav" id="site-nav" aria-label="Main">
      {nav}
    </nav>
  </div>
</header>
<!-- HEADER:END -->"""


FOOTER = """<!-- FOOTER:START -->
<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-brand">
        <img src="assets/images/kc8gw-patch.png" alt="KC8GW station patch" width="72" height="72" loading="lazy">
        <div>
          <strong>KC8GW</strong>
          <p>Greg · Amateur Extra<br>Sharon Center, Ohio · EN91dc<br>GMRS WSGZ373</p>
        </div>
      </div>
      <div>
        <h4>Radio</h4>
        <a href="netfinder.html">Net finder</a>
        <a href="dx.html">DX tracker</a>
        <a href="roadmap.html">Repeater road map</a>
        <a href="mesh.html">Mesh networks</a>
        <a href="corescope.html">CoreScope live</a>
      </div>
      <div>
        <h4>Sky &amp; weather</h4>
        <a href="liveatc.html">Live ATC</a>
        <a href="adsb.html">ADS-B</a>
        <a href="weather.html">Weather</a>
        <a href="propagation.html">Solar &amp; HF</a>
      </div>
      <div>
        <h4>Elsewhere</h4>
        <a href="https://www.qrz.com/db/KC8GW" target="_blank" rel="noopener">QRZ.com</a>
        <a href="https://www.parma575.com/" target="_blank" rel="noopener">Parma 575</a>
        <a href="https://www.theblowtorchofparma.com/" target="_blank" rel="noopener">The Blowtorch of Parma</a>
        <a href="contact.html">Contact</a>
      </div>
    </div>
    <div class="footer-bar">
      <span>© <span id="copyrightYear">2026</span> KC8GW · 73 and good DX</span>
      <span><i class="led" id="metarBotStatus" data-state="unknown" role="img" aria-label="METAR bot status unknown"></i>METAR bot</span>
    </div>
  </div>
</footer>
<script src="assets/js/metar-status.js" defer></script>
<script src="assets/js/site.js" defer></script>
<!-- FOOTER:END -->"""


def sync(path):
    text = path.read_text(encoding="utf-8")
    new = re.sub(r"<!-- HEADER:START -->.*?<!-- HEADER:END -->", lambda m: header(path.name), text, flags=re.S)
    new = re.sub(r"<!-- FOOTER:START -->.*?<!-- FOOTER:END -->", lambda m: FOOTER, new, flags=re.S)
    if new != text:
        path.write_text(new, encoding="utf-8")
        return True
    return False


if __name__ == "__main__":
    changed = 0
    for page in sorted(ROOT.glob("*.html")):
        if "<!-- HEADER:START -->" in page.read_text(encoding="utf-8"):
            changed += sync(page)
    print(f"Updated {changed} page(s).")
    sys.exit(0)
