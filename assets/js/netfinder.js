/* Net finder. Data: assets/data/nets.json (schema documented in README.md). */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const STATION = { lat: 41.0948, lon: -81.7254, label: 'KC8GW · Sharon Center, OH' };
  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  let nets = [], pos = null, filter = 'ALL', hfBand = 'ALL', updated = '—';

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
  const radius = () => Number($('#radius')?.value || 50);

  // Great-circle distance in miles
  function miles(lat1, lon1, lat2, lon2) {
    const R = 3958.8, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  // Current Eastern time pieces (net times are published in Eastern)
  function easternNow() {
    const o = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', day: 'numeric' })
      .formatToParts(new Date()).forEach(p => { o[p.type] = p.value; });
    return { day: DAY_INDEX[o.weekday], minutes: Number(o.hour) * 60 + Number(o.minute), date: Number(o.day) };
  }

  function schedule(net, now) {
    const [h, m] = String(net.time || '00:00').split(':').map(Number);
    const start = h * 60 + m, end = start + (net.duration || 60);
    let today = (net.days || []).includes(now.day);
    if (today && net.weeks && !net.weeks.includes(Math.ceil(now.date / 7))) today = false;
    return { today, now: today && now.minutes >= start && now.minutes < end };
  }

  const has = (net, word) => String(net.type || '').includes(word);
  function typeMatch(net, f) {
    if (f === 'RF') return net.type === 'RF';
    if (f === 'ALLSTAR') return has(net, 'ALLSTAR');
    if (f === 'ECHOLINK') return has(net, 'ECHOLINK');
    if (f === 'HF') return net.type === 'HF';
    return true;
  }

  function daysText(days = []) {
    if (days.length === 5 && days.join() === '1,2,3,4,5') return 'Mon–Fri';
    if (days.length === 7) return 'Daily';
    return days.map(d => DAY_NAMES[d] || '?').join(', ');
  }
  function clock(t) {
    let [h, m] = String(t || '0:0').split(':').map(Number);
    const ap = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ap}`;
  }

  function card(n) {
    const badges = [
      n.type === 'RF' ? '<span class="badge rf">RF</span>' : '',
      n.type === 'HF' ? `<span class="badge hf">HF ${esc(n.band || '')}</span>` : '',
      has(n, 'ALLSTAR') ? '<span class="badge as">ALLSTAR</span>' : '',
      has(n, 'ECHOLINK') ? '<span class="badge el">ECHOLINK</span>' : ''
    ].join('');
    const weeks = n.weeks ? ` · weeks ${n.weeks.join(', ')}` : '';
    const row = (k, v) => v ? `<div><span>${k}</span><b>${esc(v)}</b></div>` : '';
    const src = safeUrl(n.source);
    return `<article class="panel net-card">
      <header><div><span class="${n.s.now ? 'on-now' : 'tag'}">${n.s.now ? '● SCHEDULED NOW' : 'PUBLISHED SCHEDULE'}</span><h3>${esc(n.name)}</h3></div><div>${badges}</div></header>
      <div class="body">
        <div class="net-details">
          ${row('WHEN', `${daysText(n.days)}${weeks} · ${clock(n.time)} ET`)}
          ${row(n.type === 'HF' ? 'HF' : 'FREQ', n.frequency ? n.frequency + (n.tone ? ' · ' + n.tone : '') : '')}
          ${row('ALLSTAR', n.allstar)}${row('ECHOLINK', n.echolink)}${row('AREA', n.area)}
          ${n.dist != null ? row('DISTANCE', n.dist.toFixed(1) + ' mi') : ''}
        </div>
        ${n.notes ? `<p class="net-note">${esc(n.notes)}</p>` : ''}
        ${src ? `<a class="btn" target="_blank" rel="noopener" href="${esc(src)}">Net / source info ↗</a>` : ''}
      </div></article>`;
  }

  function render() {
    const now = easternNow();
    const rows = nets.map(n => ({
      ...n,
      dist: pos && Number.isFinite(n.lat) && Number.isFinite(n.lon) ? miles(pos.lat, pos.lon, n.lat, n.lon) : null,
      s: schedule(n, now)
    })).filter(n => {
      if (filter === 'NOW' && !n.s.now) return false;
      if (filter === 'TODAY' && !n.s.today) return false;
      if (!['NOW', 'TODAY', 'ALL'].includes(filter) && !typeMatch(n, filter)) return false;
      if (pos && n.type === 'RF' && n.dist !== null && n.dist > radius()) return false;
      if (filter === 'HF' && hfBand !== 'ALL' && n.band !== hfBand) return false;
      return true;
    }).sort((a, b) =>
      (a.s.now === b.s.now ? 0 : a.s.now ? -1 : 1) ||
      (a.dist ?? 99999) - (b.dist ?? 99999) ||
      String(a.time || '').localeCompare(String(b.time || '')));

    $('#netCount').textContent = rows.length;
    $('#dataUpdated').textContent = updated;
    $('#netList').innerHTML = rows.length ? rows.map(card).join('') :
      '<div class="panel s12"><div class="body"><h3>No matching nets</h3><p class="muted">Try TODAY or ALL NETS, widen the radius, or change your location.</p></div></div>';
  }

  function setPos(p, label) {
    pos = { lat: p.lat, lon: p.lon };
    $('#locationLabel').textContent = label;
    $('#locationStatus').textContent = `Using ${label}. Location stays in your browser and is only used to sort by distance.`;
    render();
  }

  // Filter buttons
  $$('#netTabs .chip').forEach(b => b.addEventListener('click', () => {
    $$('#netTabs .chip').forEach(x => { x.classList.remove('active'); x.setAttribute('aria-pressed', 'false'); });
    b.classList.add('active'); b.setAttribute('aria-pressed', 'true');
    filter = b.dataset.filter;
    $('#hfBandTabs').hidden = filter !== 'HF';
    render();
  }));
  $$('#hfBandTabs .chip').forEach(b => b.addEventListener('click', () => {
    $$('#hfBandTabs .chip').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); hfBand = b.dataset.band; render();
  }));
  $('#radius').addEventListener('change', render);

  $('#useStation').addEventListener('click', () => setPos(STATION, STATION.label));
  $('#useLocation').addEventListener('click', () => {
    const status = $('#locationStatus');
    if (!navigator.geolocation) { status.textContent = 'This browser does not support location.'; return; }
    status.textContent = 'Waiting for browser location permission…';
    navigator.geolocation.getCurrentPosition(
      p => setPos({ lat: p.coords.latitude, lon: p.coords.longitude }, 'My location'),
      e => { status.textContent = 'Location was not available: ' + e.message; },
      { enableHighAccuracy: false, timeout: 10000 });
  });
  async function findPlace() {
    const q = $('#placeInput').value.trim(); if (!q) return;
    const status = $('#locationStatus'); status.textContent = 'Looking up location…';
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } });
      const j = await r.json();
      if (!j.length) throw new Error('not found');
      setPos({ lat: +j[0].lat, lon: +j[0].lon }, q);
    } catch { status.textContent = 'Could not find that place. Try a city and state, or a ZIP code.'; }
  }
  $('#findPlace').addEventListener('click', findPlace);
  $('#placeInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); findPlace(); } });

  fetch('assets/data/nets.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(j => {
      if (!Array.isArray(j.nets)) throw new Error('Expected a nets array');
      nets = j.nets.filter(n => n && typeof n === 'object' && n.name);
      updated = j.updated || '—';
      render();
    })
    .catch(e => { console.error('Net finder:', e); $('#netList').textContent = 'The net directory did not load: ' + e.message; });
})();
