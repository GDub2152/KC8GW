/* CoreScope page: switches between the two mesh scopes and shows this station's own numbers.
   embed: true shows a scope inside the page. OVMesh's server currently refuses to be shown
   inside other sites, so it opens in its own window. If its admin allows https://kc8gw.com,
   change its embed to true and nothing else.
   Dark or light inside a scope follows the visitor's device; theme=dark takes over once the
   scope servers run a CoreScope version that supports it. */
(() => {
  'use strict';
  const SCOPES = {
    neomesh: {
      name: 'NEO Mesh', site: 'https://corescope.neomesh.org/', embed: true,
      about: 'Northeast Ohio, centered on Cleveland. Data and map by NEO Mesh.'
    },
    ovmesh: {
      name: 'OVMesh', site: 'https://scope.ovmesh.com/', embed: false,
      about: 'Ohio Valley, from eastern Ohio to Wheeling and Pittsburgh. Data and map by OVMesh.'
    }
  };
  const VIEWS = { live: '#/live?theme=dark', map: '#/map?embed=1&theme=dark' };

  const $ = id => document.getElementById(id);
  const stage = $('stage');
  let scope = SCOPES[location.hash.slice(1)] ? location.hash.slice(1) : 'neomesh';
  let view = 'live', slow;

  function press(group, value) {
    for (const b of document.querySelectorAll(`[data-${group}]`)) {
      const on = b.dataset[group] === value;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  function show() {
    const s = SCOPES[scope];
    clearTimeout(slow);
    press('scope', scope); press('view', view);
    $('about').textContent = s.about;
    $('openScope').href = s.site + '#/' + view;
    $('openScope').textContent = `Open ${s.name} ↗`;
    $('fullscreen').hidden = !s.embed || !document.fullscreenEnabled;
    $('coverLink').href = s.site + '#/' + view;
    $('coverLink').textContent = `Launch ${s.name} ↗`;
    $('coverLink').hidden = s.embed;
    $('coverTitle').textContent = s.embed ? `Tuning in ${s.name}` : `${s.name} scope`;
    $('coverText').textContent = s.embed
      ? 'Loading the live scope. New packets can take a minute to start.'
      : 'This one runs in its own window. Launch it to watch packets cross the Ohio Valley in real time.';

    // A new frame each time keeps the browser's Back button working normally.
    stage.querySelector('iframe')?.remove();
    stage.classList.remove('ready');
    if (!s.embed) return;
    const frame = document.createElement('iframe');
    frame.title = `${s.name} CoreScope, ${view} view`;
    frame.allow = 'fullscreen';
    frame.addEventListener('load', () => { clearTimeout(slow); stage.classList.add('ready'); });
    frame.src = s.site + VIEWS[view];
    stage.append(frame);
    slow = setTimeout(() => {
      $('coverText').textContent = 'Still loading. The scope may be busy, or you can open it directly.';
      $('coverLink').hidden = false;
    }, 12000);
  }

  for (const b of document.querySelectorAll('[data-scope]')) b.addEventListener('click', () => {
    scope = b.dataset.scope;
    history.replaceState(null, '', '#' + scope);
    show();
  });
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => { view = b.dataset.view; show(); });
  $('fullscreen').addEventListener('click', () => { stage.requestFullscreen().catch(() => {}); });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (SCOPES[h] && h !== scope) { scope = h; show(); } });
  show();

  // This station's own receptions, from the same file the Mesh networks page uses.
  async function station() {
    let d = {};
    try {
      const r = await fetch(`assets/data/mesh-meshcore.json?t=${Date.now()}`, { cache: 'no-store' });
      if (r.ok) d = await r.json();
    } catch { /* shown as empty below */ }
    const put = (id, v, unit = '') => { $(id).textContent = v == null ? '—' : (typeof v === 'number' ? v.toLocaleString('en-US') : v) + unit; };
    put('stTotal', d.total); put('stNodes', d.node_count); put('stFar', d.farthest, ' mi'); put('stSnr', d.snr, ' dB');
    const age = (Date.now() - Date.parse(d.generated_at)) / 60000;
    $('stState').textContent = !d.generated_at ? 'No station data right now.'
      : `Station snapshot from ${new Date(d.generated_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}${age > 15 ? ' (not current)' : ''}.`;
  }
  station();
  setInterval(() => { if (!document.hidden) station(); }, 60000);
})();
