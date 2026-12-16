/* Photo gallery with full-screen viewer. Photo list: assets/data/gallery.json */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const grid = $('gallery'), box = $('lightbox'), img = $('viewerImage');
  let photos = [], current = 0;
  const pretty = n => n.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');

  function show() {
    const p = photos[current];
    img.src = p.download_url; img.alt = pretty(p.name);
    $('counter').textContent = `${current + 1} / ${photos.length}`;
  }
  const open = i => { current = i; show(); box.classList.add('open'); document.body.style.overflow = 'hidden'; $('close').focus(); };
  const close = () => { box.classList.remove('open'); document.body.style.overflow = ''; };
  const move = s => { current = (current + s + photos.length) % photos.length; show(); };

  $('close').addEventListener('click', close);
  $('prev').addEventListener('click', () => move(-1));
  $('next').addEventListener('click', () => move(1));
  box.addEventListener('click', e => { if (e.target === box) close(); });
  document.addEventListener('keydown', e => {
    if (!box.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });

  fetch('assets/data/gallery.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error(); return r.json(); })
    .then(list => {
      photos = list.filter(x => x.type === 'file' && /\.(jpe?g|png|gif|webp|avif)$/i.test(x.name));
      grid.replaceChildren();
      if (!photos.length) { grid.textContent = 'No photos yet.'; $('status').textContent = 'No photos found.'; return; }
      photos.forEach((p, i) => {
        const b = document.createElement('button');
        b.className = 'tile'; b.type = 'button'; b.setAttribute('aria-label', 'Open photo ' + (i + 1));
        const t = document.createElement('img');
        t.src = p.download_url; t.alt = pretty(p.name); t.loading = 'lazy'; t.decoding = 'async';
        b.append(t); b.addEventListener('click', () => open(i)); grid.append(b);
      });
      $('status').textContent = `${photos.length} photos · select one to open the viewer`;
    })
    .catch(() => { $('status').textContent = 'The photo list did not load.'; });
})();
