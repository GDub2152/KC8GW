/* Solar & HF page: live NOAA space weather, band estimates, charts, day/night + ISS map.
   Every panel loads on its own, so one failed feed never blanks the page.
   Data: NOAA SWPC (services.swpc.noaa.gov), wheretheiss.at, CelesTrak / TLE API (for ISS passes).
   Libraries (CDN): Leaflet (map), satellite.js (pass predictions). Both are optional: panels degrade gracefully. */
(() => {
  'use strict';
  const QTH = { lat: 41.0948, lon: -81.7254, name: 'KC8GW' };
  const NOAA = 'https://services.swpc.noaa.gov/';
  const $ = id => document.getElementById(id);
  const RAD = Math.PI / 180;
  const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function getJSON(url, ms = 12000) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Math.floor(Date.now() / 60000), { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const noaaTime = s => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(String(s)) ? s : String(s).replace(' ', 'T') + 'Z');
  const rows = (arr) => {               // NOAA "array of arrays with header" -> objects
    if (!Array.isArray(arr) || !arr.length) return [];
    if (!Array.isArray(arr[0])) return arr;
    const [h, ...r] = arr; return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]])));
  };
  const timeFmt = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dateFmt = d => d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const utcFmt = d => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}Z`;
  const eastern = d => d.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

  /* ================= Sun, moon, gray line (pure maths, no network) ================= */
  function sunPos(date) {
    const n = date.getTime() / 864e5 - 10957.5;            // days since J2000
    const L = (280.460 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * RAD;
    const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
    const eps = (23.439 - 4e-7 * n) * RAD;
    const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
    const gmst = ((18.697374558 + 24.06570982441908 * n) % 24 + 24) % 24;
    let lon = (ra / RAD - gmst * 15) % 360; if (lon > 180) lon -= 360; if (lon < -180) lon += 360;
    return { lat: dec / RAD, lon };
  }
  function sunElevation(date, lat = QTH.lat, lon = QTH.lon) {
    const s = sunPos(date), H = (lon - s.lon) * RAD, p = lat * RAD, d = s.lat * RAD;
    return Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H)) / RAD;
  }
  function sunTimes(now) {                                  // sunrise / sunset within +-24 h
    const out = { rise: null, set: null }, step = 60000, start = now.getTime() - 12 * 3600e3;
    let prev = sunElevation(new Date(start));
    for (let t = start + step; t < start + 36 * 3600e3; t += step) {
      const e = sunElevation(new Date(t));
      if (prev < -0.833 && e >= -0.833 && (!out.rise || Math.abs(t - now) < Math.abs(out.rise - now))) out.rise = new Date(t);
      if (prev >= -0.833 && e < -0.833 && (!out.set || Math.abs(t - now) < Math.abs(out.set - now))) out.set = new Date(t);
      prev = e;
    }
    return out;
  }
  function moon(date) {
    const jd = date.getTime() / 864e5 + 2440587.5, cyc = 29.530588853;
    const ph = (((jd - 2451550.1) / cyc) % 1 + 1) % 1, ill = (1 - Math.cos(2 * Math.PI * ph)) / 2;
    const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
    return { name: names[Math.round(ph * 8) % 8], illum: Math.round(ill * 100), age: ph * cyc };
  }

  /* ================= Band-condition model (an estimate, clearly labelled) ================= */
  const BANDS = [['160m', 1.85], ['80m', 3.6], ['40m', 7.1], ['30m', 10.12], ['20m', 14.2], ['17m', 18.1], ['15m', 21.2], ['12m', 24.9], ['10m', 28.5], ['6m', 50.1]];
  const LEVELS = ['poor', 'fair', 'good'];
  const down = r => LEVELS[Math.max(0, LEVELS.indexOf(r) - 1)];
  function rate(freq, period, w) {
    const sfi = w.sfi ?? 100, kp = w.kp ?? 2;
    const mufDay = 8.5 + 0.1 * sfi, mufNight = 0.55 * mufDay;
    const muf = period === 'day' ? mufDay : mufNight;
    let r;
    if (freq > 40) r = (period === 'day' && sfi >= 160) ? 'fair' : 'poor';
    else {
      const x = freq / muf;
      r = x <= 0.8 ? 'good' : x <= 1.05 ? 'fair' : 'poor';
      if (period === 'day' && freq < 8) r = freq < 4 ? 'poor' : (r === 'good' ? 'fair' : r);   // D-layer absorption
      if (period === 'night' && freq < 4 && kp >= 4) r = down(r);                              // noisy low bands
    }
    if (kp >= 7) r = 'poor'; else if (kp >= 5) r = down(r);
    if (period === 'day' && w.flare && freq <= 22) r = w.flare === 'X' ? 'poor' : down(down(r));  // sunlit-side blackout
    return r;
  }
  function currentPeriod(date) {
    const e = sunElevation(date);
    return e > 3 ? 'day' : e < -3 ? 'night' : 'gray';
  }
  function renderBandTable(w) {
    const now = new Date(), per = currentPeriod(now);
    const label = { day: 'Daytime at KC8GW', night: 'Night at KC8GW', gray: 'Gray line at KC8GW (twilight)' }[per];
    const sunEl = sunElevation(now);
    let html = `<table class="bandtable"><thead><tr><th scope="col">Band</th><th scope="col" class="${per === 'day' ? 'now' : ''}">Day</th><th scope="col" class="${per === 'night' ? 'now' : ''}">Night</th><th scope="col">Right now</th></tr></thead><tbody>`;
    const best = [];
    for (const [b, f] of BANDS) {
      const d = rate(f, 'day', w), n = rate(f, 'night', w);
      const cur = per === 'day' ? d : per === 'night' ? n : (LEVELS.indexOf(d) >= LEVELS.indexOf(n) ? d : n);
      if (cur === 'good') best.push(b);
      html += `<tr><th scope="row">${b}</th><td class="${per === 'day' ? 'now' : ''}"><span class="pill ${d}">${d}</span></td><td class="${per === 'night' ? 'now' : ''}"><span class="pill ${n}">${n}</span></td><td><span class="pill ${cur}">${cur}</span></td></tr>`;
    }
    $('bandTable').innerHTML = html + '</tbody></table>';
    set('bandPeriod', `${label} · sun ${sunEl >= 0 ? '+' : ''}${sunEl.toFixed(0)}°`);
    $('bestBands').innerHTML = best.length
      ? best.map(b => `<span class="pill good">${b}</span>`).join(' ')
      : '<span class="pill poor">No band rates good right now</span>';
    const mo = now.getUTCMonth() + 1, notes = [];
    if (mo >= 5 && mo <= 8) notes.push('<b>Sporadic-E season:</b> 6m and 2m openings (and some 10m) can pop up with no warning, regardless of the numbers above.');
    if (mo === 12 || mo === 1) notes.push('<b>Winter:</b> low bands (160–40m) stay open longer and noise is lower.');
    if (per === 'gray') notes.push('<b>Gray line:</b> long paths along the day/night line can be unusually strong, especially on 80–20m.');
    if (w.kp >= 4) notes.push(`<b>Geomagnetic activity (Kp ${w.kp.toFixed(0)}):</b> polar paths degraded${w.kp >= 7 ? '; aurora may be workable on 6m/2m to the north' : ''}.`);
    if (w.flare) notes.push(`<b>${w.flare}-class flare in progress or recent:</b> daytime HF fade-outs possible on the sunlit side of Earth.`);
    $('bandNotes').innerHTML = notes.map(n => `<li>${n}</li>`).join('') || '<li>No special conditions flagged.</li>';
  }

  /* ================= Little SVG chart helpers ================= */
  const W = 640, H = 220, M = { l: 44, r: 12, t: 14, b: 28 };
  const plotW = W - M.l - M.r, plotH = H - M.t - M.b;
  function frame(inner, label) {
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
  }
  const grid = (ticks, y, fmt) => ticks.map(v => `<line x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${M.l - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${fmt(v)}</text>`).join('');
  function timeAxis(t0, t1, x, everyH) {
    let s = '', step = everyH * 3600e3, t = Math.ceil(t0 / step) * step;
    for (; t <= t1; t += step) { const d = new Date(t); s += `<line x1="${x(t)}" x2="${x(t)}" y1="${M.t}" y2="${H - M.b}" class="gl v"/><text x="${x(t)}" y="${H - 8}" class="ax" text-anchor="middle">${everyH >= 24 ? dateFmt(d) : pad(d.getUTCHours()) + 'Z'}</text>`; }
    return s;
  }
  function kpChart(pts) {
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t + 3 * 3600e3;
    const x = t => M.l + (t - t0) / (t1 - t0) * plotW, y = v => M.t + plotH - v / 9 * plotH;
    const bw = Math.max(2, plotW / pts.length - 2);
    const bars = pts.map(p => `<rect x="${x(p.t).toFixed(1)}" y="${y(p.kp).toFixed(1)}" width="${bw.toFixed(1)}" height="${(M.t + plotH - y(p.kp)).toFixed(1)}" class="${p.kp >= 5 ? 'r' : p.kp >= 4 ? 'a' : 'g'}"><title>${dateFmt(new Date(p.t))} ${utcFmt(new Date(p.t))}: Kp ${p.kp.toFixed(1)}</title></rect>`).join('');
    return frame(grid([0, 3, 5, 7, 9], y, v => v) + timeAxis(t0, t1, x, 24) + bars + `<line x1="${M.l}" x2="${W - M.r}" y1="${y(5)}" y2="${y(5)}" class="thr"/>`, 'Planetary K index, last three days');
  }
  function xrayChart(pts) {
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t, lo = -9, hi = -3;
    const x = t => M.l + (t - t0) / (t1 - t0) * plotW, y = v => M.t + plotH - (Math.log10(Math.max(v, 1e-9)) - lo) / (hi - lo) * plotH;
    const cls = [['A', -8], ['B', -7], ['C', -6], ['M', -5], ['X', -4]];
    const g = cls.map(([c, e]) => `<line x1="${M.l}" x2="${W - M.r}" y1="${y(10 ** e)}" y2="${y(10 ** e)}" class="gl"/><text x="${W - M.r - 4}" y="${y(10 ** e) - 4}" class="ax" text-anchor="end">${c}</text>`).join('');
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    return frame(g + timeAxis(t0, t1, x, 6) + `<path d="${d}" class="ln amber"/>`, 'GOES X-ray flux, last 24 hours');
  }
  function lineChart(pts, { min, max, ticks, fmt = v => v, cls = 'cyan', zero = false, label }) {
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const x = t => M.l + (t - t0) / (t1 - t0) * plotW, y = v => M.t + plotH - (Math.min(max, Math.max(min, v)) - min) / (max - min) * plotH;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    const z = zero ? `<line x1="${M.l}" x2="${W - M.r}" y1="${y(0)}" y2="${y(0)}" class="thr"/>` : '';
    return frame(grid(ticks, y, fmt) + timeAxis(t0, t1, x, 1) + z + `<path d="${d}" class="ln ${cls}"/>`, label);
  }
  function cycleChart(pts) {
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t, max = Math.ceil(Math.max(...pts.map(p => p.v)) / 50) * 50;
    const x = t => M.l + (t - t0) / (t1 - t0) * plotW, y = v => M.t + plotH - v / max * plotH;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    let ax = '';
    for (let yr = new Date(t0).getUTCFullYear() + 1; yr <= new Date(t1).getUTCFullYear(); yr += 2) { const t = Date.UTC(yr, 0, 1); ax += `<text x="${x(t)}" y="${H - 8}" class="ax" text-anchor="middle">${yr}</text>`; }
    const ticks = [0, max / 2, max];
    return frame(grid(ticks, y, v => Math.round(v)) + ax + `<path d="${d} L${x(t1)},${y(0)} L${x(t0)},${y(0)} Z" class="area"/><path d="${d}" class="ln amber"/>`, 'Monthly sunspot number, solar cycle 25');
  }
  const showChart = (id, svg) => { $(id).innerHTML = svg; };
  const failChart = (id, why) => { $(id).innerHTML = `<p class="chart-fail">${esc(why)}</p>`; };

  /* ================= NOAA feeds ================= */
  const state = { sfi: null, kp: null, flare: null };
  const flareClass = f => f >= 1e-4 ? 'X' : f >= 1e-5 ? 'M' : f >= 1e-6 ? 'C' : f >= 1e-7 ? 'B' : 'A';
  const flareText = f => { const c = flareClass(f), exp = { A: -8, B: -7, C: -6, M: -5, X: -4 }[c]; return c + (f / 10 ** exp).toFixed(1); };

  async function loadKp() {
    try {
      const [oneMin, three] = await Promise.allSettled([getJSON(NOAA + 'json/planetary_k_index_1m.json'), getJSON(NOAA + 'products/noaa-planetary-k-index.json')]);
      if (oneMin.status === 'fulfilled' && oneMin.value.length) {
        const last = oneMin.value[oneMin.value.length - 1];
        state.kp = num(last.estimated_kp ?? last.kp_index);
      }
      if (three.status === 'fulfilled') {
        const r = rows(three.value).map(x => ({ t: noaaTime(x.time_tag || x.TimeStamp).getTime(), kp: num(x.Kp ?? x.kp ?? x.kp_index) })).filter(x => x.kp !== null && x.t);
        if (r.length) {
          const pts = r.slice(-24);
          if (state.kp === null) state.kp = pts[pts.length - 1].kp;
          showChart('kpChart', kpChart(pts));
        } else failChart('kpChart', 'Kp history not available right now.');
      } else failChart('kpChart', 'Kp history not available right now.');
    } catch (e) { failChart('kpChart', 'Kp history not available right now.'); }
    set('mKp', state.kp === null ? '—' : state.kp.toFixed(1));
    $('mKp')?.closest('.readout')?.setAttribute('data-level', state.kp >= 5 ? 'bad' : state.kp >= 4 ? 'warn' : 'ok');
  }
  async function loadFlux() {
    try {
      const f = await getJSON(NOAA + 'json/f107_cm_flux.json');
      const last = f.reduce((a, b) => (noaaTime(b.time_tag) > noaaTime(a.time_tag) ? b : a));
      state.sfi = num(last.flux ?? last.observed_flux ?? last.adjusted_flux);
    } catch (e) { /* leave null */ }
    set('mSfi', state.sfi === null ? '—' : Math.round(state.sfi));
  }
  async function loadScales() {
    try {
      const s = await getJSON(NOAA + 'products/noaa-scales.json'), c = s['0'] || s[0] || {};
      const v = k => { const x = c?.[k]?.Scale ?? c?.[k]; return x === undefined || x === null || x === '' ? '—' : (String(x).startsWith(k) ? x : k + x); };
      set('mR', v('R')); set('mS', v('S')); set('mG', v('G'));
      for (const k of ['R', 'S', 'G']) { const n = Number(String(v(k)).slice(1)); $('m' + k)?.closest('.readout')?.setAttribute('data-level', n >= 3 ? 'bad' : n >= 1 ? 'warn' : 'ok'); }
    } catch (e) { for (const k of ['mR', 'mS', 'mG']) set(k, '—'); }
  }
  async function loadXray() {
    try {
      const raw = await getJSON(NOAA + 'json/goes/primary/xrays-1-day.json');
      let pts = raw.filter(x => !x.energy || String(x.energy).startsWith('0.1')).map(x => ({ t: noaaTime(x.time_tag).getTime(), v: num(x.flux ?? x.observed_flux) })).filter(x => x.v && x.v > 0);
      if (!pts.length) throw new Error('empty');
      const peak = Math.max(...pts.slice(-180).map(p => p.v));              // last 3 hours
      state.flare = ['M', 'X'].includes(flareClass(peak)) ? flareClass(peak) : null;
      const cur = pts[pts.length - 1].v;
      set('mXray', flareText(cur));
      $('mXray')?.closest('.readout')?.setAttribute('data-level', flareClass(cur) === 'X' ? 'bad' : flareClass(cur) === 'M' ? 'warn' : 'ok');
      const step = Math.max(1, Math.floor(pts.length / 300));
      showChart('xrayChart', xrayChart(pts.filter((_, i) => i % step === 0 || i === pts.length - 1)));
    } catch (e) { set('mXray', '—'); failChart('xrayChart', 'GOES X-ray data not available right now.'); }
  }
  async function loadWind() {
    try {
      const [pl, mg] = await Promise.allSettled([getJSON(NOAA + 'products/solar-wind/plasma-6-hour.json'), getJSON(NOAA + 'products/solar-wind/mag-6-hour.json')]);
      if (pl.status === 'fulfilled') {
        const r = rows(pl.value).map(x => ({ t: noaaTime(x.time_tag).getTime(), v: num(x.speed), n: num(x.density) })).filter(x => x.v);
        if (!r.length) throw new Error('empty');
        const last = r[r.length - 1]; set('mWind', Math.round(last.v) + ' km/s');
        $('mWind')?.closest('.readout')?.setAttribute('data-level', last.v >= 700 ? 'bad' : last.v >= 500 ? 'warn' : 'ok');
        const s = Math.max(1, Math.floor(r.length / 240));
        showChart('windChart', lineChart(r.filter((_, i) => i % s === 0), { min: 250, max: Math.max(800, Math.ceil(Math.max(...r.map(p => p.v)) / 100) * 100), ticks: [300, 400, 500, 600, 700, 800], cls: 'cyan', label: 'Solar wind speed, last 6 hours' }));
      } else throw new Error('plasma');
    } catch (e) { set('mWind', '—'); failChart('windChart', 'Solar-wind data not available right now.'); }
    try {
      const m = await getJSON(NOAA + 'products/solar-wind/mag-6-hour.json');
      const r = rows(m).map(x => ({ t: noaaTime(x.time_tag).getTime(), v: num(x.bz_gsm) })).filter(x => x.v !== null);
      if (!r.length) throw new Error('empty');
      const last = r[r.length - 1]; set('mBz', last.v.toFixed(1) + ' nT');
      $('mBz')?.closest('.readout')?.setAttribute('data-level', last.v <= -10 ? 'bad' : last.v <= -5 ? 'warn' : 'ok');
      const s = Math.max(1, Math.floor(r.length / 240));
      showChart('bzChart', lineChart(r.filter((_, i) => i % s === 0), { min: -20, max: 20, ticks: [-20, -10, 0, 10, 20], zero: true, cls: 'red', label: 'Interplanetary magnetic field Bz, last 6 hours' }));
    } catch (e) { set('mBz', '—'); failChart('bzChart', 'Magnetic-field data not available right now.'); }
  }
  async function loadCycle() {
    try {
      const raw = await getJSON(NOAA + 'json/solar-cycle/observed-solar-cycle-indices.json', 20000);
      const r = raw.map(x => { const tt = x['time-tag'] || x.time_tag; const p = String(tt).split('-'); return { t: Date.UTC(+p[0], (+p[1] || 1) - 1, 1), v: num(x.ssn ?? x.observed_swpc_ssn), sm: num(x.smoothed_ssn) }; }).filter(x => x.v !== null && x.t > Date.UTC(2008, 0, 1));
      if (!r.length) throw new Error('empty');
      const last = r[r.length - 1]; set('mSsn', Math.round(last.v));
      $('mSsn')?.closest('.readout')?.querySelector('small')?.replaceChildren(document.createTextNode('monthly mean, ' + new Date(last.t).toLocaleDateString([], { month: 'short', year: 'numeric', timeZone: 'UTC' })));
      showChart('cycleChart', cycleChart(r.map(p => ({ t: p.t, v: p.v }))));
    } catch (e) { set('mSsn', '—'); failChart('cycleChart', 'Sunspot history not available right now.'); }
  }

  /* ================= Sun / moon panel ================= */
  function renderSun() {
    const now = new Date(), st = sunTimes(now), el = sunElevation(now), mn = moon(now);
    const f = d => d ? `${eastern(d)} ET · ${utcFmt(d)}` : '—';
    set('sunRise', f(st.rise)); set('sunSet', f(st.set));
    set('sunEl', `${el >= 0 ? '+' : ''}${el.toFixed(1)}°`);
    set('grayRise', st.rise ? `${eastern(new Date(st.rise - 36e5))} – ${eastern(new Date(+st.rise + 36e5))} ET` : '—');
    set('graySet', st.set ? `${eastern(new Date(st.set - 36e5))} – ${eastern(new Date(+st.set + 36e5))} ET` : '—');
    set('moonPhase', `${mn.name} · ${mn.illum}% lit`);
    const shower = nextShowers(now);
    $('showers').innerHTML = shower.map(s => `<div><span>${esc(s.name)}</span><b>${s.date} <small>(${s.days === 0 ? 'today' : 'in ' + s.days + ' d'})</small></b></div>`).join('');
  }
  function nextShowers(now) {
    const list = [['Quadrantids', 1, 3], ['Lyrids', 4, 22], ['Eta Aquariids', 5, 6], ['Delta Aquariids', 7, 30], ['Perseids', 8, 12], ['Draconids', 10, 8], ['Orionids', 10, 21], ['Leonids', 11, 17], ['Geminids', 12, 14], ['Ursids', 12, 22]];
    const y = now.getUTCFullYear(), today = Date.UTC(y, now.getUTCMonth(), now.getUTCDate());
    return list.map(([name, m, d]) => { let t = Date.UTC(y, m - 1, d); if (t < today) t = Date.UTC(y + 1, m - 1, d); return { name, t, days: Math.round((t - today) / 864e5), date: new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' }) }; })
      .sort((a, b) => a.t - b.t).slice(0, 4);
  }

  /* ================= Geometry: look angles for ISS ================= */
  const A = 6378.137, F = 1 / 298.257223563, E2 = F * (2 - F);
  function geoToEcef(latDeg, lonDeg, altKm) {
    const la = latDeg * RAD, lo = lonDeg * RAD, N = A / Math.sqrt(1 - E2 * Math.sin(la) ** 2);
    return [(N + altKm) * Math.cos(la) * Math.cos(lo), (N + altKm) * Math.cos(la) * Math.sin(lo), (N * (1 - E2) + altKm) * Math.sin(la)];
  }
  function lookAngles(obsLat, obsLon, ecf) {            // ecf in km
    const o = geoToEcef(obsLat, obsLon, 0.25), d = [ecf[0] - o[0], ecf[1] - o[1], ecf[2] - o[2]];
    const la = obsLat * RAD, lo = obsLon * RAD;
    const e = -Math.sin(lo) * d[0] + Math.cos(lo) * d[1];
    const n = -Math.sin(la) * Math.cos(lo) * d[0] - Math.sin(la) * Math.sin(lo) * d[1] + Math.cos(la) * d[2];
    const u = Math.cos(la) * Math.cos(lo) * d[0] + Math.cos(la) * Math.sin(lo) * d[1] + Math.sin(la) * d[2];
    const range = Math.hypot(e, n, u);
    return { az: (Math.atan2(e, n) / RAD + 360) % 360, el: Math.asin(u / range) / RAD, range };
  }
  const compass = az => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(az / 22.5) % 16];

  /* ================= Map: day/night + ISS ================= */
  let map = null, nightLayer = null, issMarker = null, issCircle = null, issTrack = [], hasLeaflet = typeof L !== 'undefined';
  function nightPolygon(date) {
    const s = sunPos(date), pts = [], dec = s.lat * RAD;
    for (let lon = -180; lon <= 180; lon += 3) {
      const H = (lon - s.lon) * RAD;
      pts.push([Math.atan(-Math.cos(H) / Math.tan(dec || 1e-6)) / RAD, lon]);
    }
    const pole = s.lat >= 0 ? -90 : 90;
    return [[pole, -180], ...pts, [pole, 180]];
  }
  function initMap() {
    if (typeof L === 'undefined') { $('worldMap').innerHTML = '<p class="chart-fail">The map library could not be loaded. Check your connection and refresh.</p>'; return; }
    map = L.map('worldMap', { worldCopyJump: true, minZoom: 1, maxZoom: 6, zoomControl: true, attributionControl: true }).setView([25, QTH.lon], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_5r5r_1_008f2550caa981315fce7065', { attribution: '© OpenStreetMap contributors © CARTO', subdomains: 'abcd', maxZoom: 6 }).addTo(map);
    nightLayer = L.polygon(nightPolygon(new Date()), { color: '#000', weight: 0, fillColor: '#000a1f', fillOpacity: 0.5, interactive: false }).addTo(map);
    L.circleMarker([QTH.lat, QTH.lon], { radius: 6, color: '#ffb326', weight: 2, fillColor: '#ffb326', fillOpacity: 0.9 }).addTo(map).bindTooltip('KC8GW · EN91dc');
    setInterval(() => nightLayer.setLatLngs(nightPolygon(new Date())), 60000);
  }
  function splitAtDateline(points) {                        // [[lat,lon],...] -> segments that don't cross +-180
    const segs = []; let cur = [];
    for (let i = 0; i < points.length; i++) {
      if (i && Math.abs(points[i][1] - points[i - 1][1]) > 180) { segs.push(cur); cur = []; }
      cur.push(points[i]);
    }
    if (cur.length) segs.push(cur); return segs;
  }

  /* ================= ISS ================= */
  let iss = null;
  async function loadIss() {
    try {
      const d = await getJSON('https://api.wheretheiss.at/v1/satellites/25544', 8000);
      iss = d;
      const ecf = geoToEcef(d.latitude, d.longitude, d.altitude), look = lookAngles(QTH.lat, QTH.lon, ecf);
      set('issLat', d.latitude.toFixed(2) + '°'); set('issLon', d.longitude.toFixed(2) + '°');
      set('issAlt', Math.round(d.altitude) + ' km'); set('issVel', Math.round(d.velocity * 0.621371).toLocaleString() + ' mph');
      set('issAz', look.az.toFixed(0) + '° ' + compass(look.az)); set('issEl', look.el.toFixed(1) + '°');
      set('issRange', Math.round(look.range * 0.621371).toLocaleString() + ' mi');
      set('issVis', ({ daylight: 'In sunlight', eclipsed: 'In Earth’s shadow', visible: 'Sunlit, sky dark: visible!' })[d.visibility] || d.visibility);
      const up = look.el > 0;
      const flag = $('issOver'); flag.textContent = up ? `ABOVE YOUR HORIZON · ${look.el.toFixed(0)}° elevation: try 145.990 up / 437.800 down` : 'Below the horizon';
      flag.className = 'status-flag ' + (up ? 'on' : '');
      if (map) {
        const ll = [d.latitude, d.longitude];
        if (!issMarker) {
          issMarker = L.marker(ll, { icon: L.divIcon({ className: 'iss-icon', html: '<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true"><rect x="17" y="8" width="6" height="8" fill="#e9f2f9"/><rect x="2" y="3" width="12" height="7" fill="#3cd3ff"/><rect x="2" y="14" width="12" height="7" fill="#3cd3ff"/><rect x="26" y="3" width="12" height="7" fill="#3cd3ff"/><rect x="26" y="14" width="12" height="7" fill="#3cd3ff"/><line x1="14" y1="12" x2="26" y2="12" stroke="#e9f2f9" stroke-width="2"/></svg>', iconSize: [40, 24], iconAnchor: [20, 12] }), keyboard: false }).addTo(map).bindTooltip('ISS');
          issCircle = L.circle(ll, { radius: d.footprint * 500, color: '#3cd3ff', weight: 1, fillColor: '#3cd3ff', fillOpacity: 0.08, interactive: false }).addTo(map);
        } else { issMarker.setLatLng(ll); issCircle.setLatLng(ll); issCircle.setRadius(d.footprint * 500); }
      }
      set('issStatus', 'Live · updated ' + timeFmt(new Date()));
    } catch (e) { set('issStatus', 'ISS position feed unavailable right now; retrying…'); }
  }
  async function loadTrack() {
    if (!map) return;
    try {
      const now = Math.floor(Date.now() / 1000), out = [];
      const batches = [];
      for (let b = 0; b < 4; b++) { const ts = []; for (let i = 0; i < 10; i++) ts.push(now + (b * 10 + i) * 180); batches.push(getJSON('https://api.wheretheiss.at/v1/satellites/25544/positions?units=kilometers&timestamps=' + ts.join(','), 10000)); }
      for (const r of await Promise.all(batches)) for (const p of r) out.push([p.latitude, p.longitude]);
      issTrack.forEach(l => map.removeLayer(l)); issTrack = [];
      for (const seg of splitAtDateline(out)) if (seg.length > 1) issTrack.push(L.polyline(seg, { color: '#ffb326', weight: 2, dashArray: '4 6', opacity: 0.9, interactive: false }).addTo(map));
    } catch (e) { /* the live marker still works */ }
  }

  /* ISS passes (needs satellite.js and a TLE) */
  async function loadPasses() {
    const box = $('issPasses');
    try {
      if (typeof satellite === 'undefined') throw new Error('satellite.js not loaded');
      let l1, l2;
      try {
        const t = await (await fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE', { cache: 'no-store' })).text();
        const L3 = t.trim().split(/\r?\n/); l1 = L3[1]; l2 = L3[2];
        if (!l1 || !l1.startsWith('1 ')) throw new Error('bad tle');
      } catch (e) {
        const j = await getJSON('https://tle.ivanstanojevic.me/api/tle/25544'); l1 = j.line1; l2 = j.line2;
      }
      const rec = satellite.twoline2satrec(l1.trim(), l2.trim());
      const start = Date.now(), step = 20000, end = start + 3 * 864e5, passes = []; let cur = null;
      for (let t = start; t <= end; t += step) {
        const d = new Date(t), pv = satellite.propagate(rec, d);
        if (!pv.position) continue;
        const ecf = satellite.eciToEcf(pv.position, satellite.gstime(d)), la = lookAngles(QTH.lat, QTH.lon, [ecf.x, ecf.y, ecf.z]);
        if (la.el > 0) {
          if (!cur) cur = { start: t, az0: la.az, max: la.el, tmax: t };
          if (la.el > cur.max) { cur.max = la.el; cur.tmax = t; }
          cur.end = t; cur.az1 = la.az;
        } else if (cur) { passes.push(cur); cur = null; }
      }
      const good = passes.filter(p => p.max >= 10).slice(0, 6);
      if (!good.length) { box.innerHTML = '<p class="muted">No passes above 10° in the next three days.</p>'; return; }
      box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Rise (your time)</th><th>Max el.</th><th>Length</th><th>From → to</th></tr></thead><tbody>' +
        good.map(p => `<tr><td>${dateFmt(new Date(p.start))} ${timeFmt(new Date(p.start))}</td><td>${p.max.toFixed(0)}°</td><td>${Math.round((p.end - p.start) / 60000)} min</td><td>${compass(p.az0)} → ${compass(p.az1)}</td></tr>`).join('') + '</tbody></table></div>' +
        '<p class="note" style="margin:8px 0 0">Computed in your browser from the latest public orbital elements for KC8GW’s location. Rise times use your device’s clock zone.</p>';
    } catch (e) {
      box.innerHTML = '<p class="muted">Pass predictions are unavailable right now. Try <a href="https://www.n2yo.com/passes/?s=25544&amp;a=1" target="_blank" rel="noopener">N2YO</a> or <a href="https://www.heavens-above.com/" target="_blank" rel="noopener">Heavens-Above</a>.</p>';
    }
  }

  /* ================= Boot ================= */
  function renderAll() {
    const w = { sfi: state.sfi, kp: state.kp, flare: state.flare };
    renderBandTable(w);
    const ok = state.sfi !== null || state.kp !== null;
    set('bandSource', ok ? `Based on SFI ${state.sfi ?? '—'} and Kp ${state.kp === null ? '—' : state.kp.toFixed(1)}` : 'Live data unavailable. Showing a typical mid-cycle estimate.');
  }
  async function refresh() {
    await Promise.allSettled([loadKp(), loadFlux(), loadScales(), loadXray(), loadWind(), loadCycle()]);
    renderAll();
    set('updated', 'Updated ' + timeFmt(new Date()) + ' · NOAA SWPC');
  }
  initMap();
  renderSun(); renderAll();
  refresh(); loadIss(); loadTrack(); loadPasses();
  $('refreshSolar')?.addEventListener('click', refresh);
  setInterval(refresh, 5 * 60000);
  setInterval(loadIss, 8000);
  setInterval(loadTrack, 10 * 60000);
  setInterval(() => { renderSun(); renderAll(); }, 60000);
})();
