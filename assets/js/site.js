/* Site-wide behaviour: mobile menu, dropdowns, clocks, footer year, ATC search. */
(() => {
  'use strict';
  document.documentElement.classList.add('js');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Mobile menu
  const toggle = $('.menu-toggle'), nav = $('#site-nav');
  if (toggle && nav) {
    const setOpen = open => { nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)); };
    toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
    nav.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setOpen(false); toggle.focus(); } });
  }

  // Dropdowns: only one open at a time, close on outside click / Escape
  const groups = $$('.site-nav details');
  const closeAll = except => groups.forEach(g => { if (g !== except) g.open = false; });
  groups.forEach(g => g.addEventListener('toggle', () => { if (g.open) closeAll(g); }));
  document.addEventListener('click', e => closeAll(e.target.closest('.site-nav details')));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });

  // Clocks
  const tick = () => {
    const now = new Date();
    $$('[data-local-clock]').forEach(el => el.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    $$('[data-utc-clock]').forEach(el => el.textContent = now.toLocaleTimeString('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  };
  tick(); setInterval(tick, 1000);

  const year = $('#copyrightYear'); if (year) year.textContent = new Date().getFullYear();

  // LiveATC airport search (opens the official LiveATC page in a new tab)
  const atc = $('#atcSearch');
  if (atc) atc.addEventListener('submit', e => {
    e.preventDefault();
    const code = $('#icao').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length >= 3) window.open('https://www.liveatc.net/search/?icao=' + encodeURIComponent(code), '_blank', 'noopener');
  });

  // Offline support
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
})();
