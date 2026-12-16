/* DX tracker. Reads assets/data/dx-spots.json written by the Pi collector. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let data = { spots: [], counts: {}, feeds: {} };


  function drawPersonal() {
    const now = Date.now() / 1000;
    // Legacy snapshots are already scoped to KC8GW by the station collector.
    // If a target callsign is supplied, require an exact match.
    const unique = new Map();
    for (const s of data.spots) {
      const target = s.dx ?? s.dx_call ?? s.senderCallsign ?? s.callsign;
      if (target != null && String(target).trim().toUpperCase() !== 'KC8GW') continue;
      if (!Number.isFinite(s.ts) || !Number.isFinite(s.hz)) continue;
      const key = JSON.stringify([s.ts,s.hz,s.spotter,s.mode,s.source]);
      unique.set(key,s);
    }
    const all = [...unique.values()].sort((a,b)=>b.ts-a.ts);
    const recent = all.filter(s=>s.ts >= now-86400 && s.ts <= now+60);
    const latest = all[0];
    const utc = s => new Date(s.ts*1000).toISOString().replace('T',' ').slice(0,19)+'Z';
    $('personal-state').textContent = !data.generated_at ? 'Waiting for collector'
      : now-data.generated_at>900 ? 'Collector snapshot is stale — showing stored reports'
      : recent.length ? 'KC8GW reports found · updated '+utc({ts:data.generated_at})
      : 'No KC8GW reports in the last 24 hours';
    const metrics = $('personal-metrics'); metrics.replaceChildren();
    for (const [label,value] of [
      ['Stored spots · 24h',recent.length],
      ['Last heard (UTC)',latest?utc(latest):'—'],
      ['Latest frequency',latest?(latest.hz/1e6).toFixed(6)+' MHz':'—'],
      ['Latest mode',latest?.mode ?? '—']]) {
      const tile=document.createElement('div'); tile.className='readout';
      const a=document.createElement('span'); a.textContent=label;
      const b=document.createElement('b'); b.textContent=value;
      tile.append(a,b); metrics.append(tile);
    }
    const body=$('personal-rows'); body.replaceChildren();
    for (const s of recent.slice(0,20)) {
      const tr=body.insertRow();
      for (const v of [utc(s),(s.hz/1e6).toFixed(6),s.band,s.mode,s.spotter,s.snr==null?'—':s.snr+' dB',s.source])
        tr.insertCell().textContent=v??'—';
    }
    if (!recent.length) {
      const cell=body.insertRow().insertCell(); cell.colSpan=7;
      cell.textContent='No matching stored reports in the last 24 hours.';
    }
  }

  function draw() {
    const now = Date.now() / 1000;
    const hours = Number($('dx-range').value);
    const q = $('dx-search').value.toLowerCase();
    const rows = data.spots.filter(s => s.ts >= now - hours * 3600 && Object.values(s).join(' ').toLowerCase().includes(q));
    const latest = data.spots[0];

    $('dx-state').textContent = !data.generated_at ? 'Waiting for collector'
      : now - data.generated_at > 900 ? 'Snapshot is stale'
      : latest && now - latest.ts < 900 ? 'Recently spotted — not live TX status'
      : 'No spot in the last 15 minutes';

    const metrics = $('dx-metrics'); metrics.replaceChildren();
    for (const [label, value] of [
      ['Spots last 24h', data.counts['24'] ?? '—'], ['Spots last 7 days', data.counts['168'] ?? '—'],
      ['Latest frequency', latest ? (latest.hz / 1e6).toFixed(6) + ' MHz' : '—'],
      ['Latest report', latest ? new Date(latest.ts * 1000).toISOString().replace('T', ' ').slice(0, 19) + 'Z' : '—']]) {
      const tile = document.createElement('div'); tile.className = 'readout';
      const s = document.createElement('span'); s.textContent = label;
      const b = document.createElement('b'); b.textContent = value;
      tile.append(s, b); metrics.append(tile);
    }

    $('dx-feeds').textContent = Object.entries(data.feeds || {}).map(([k, v]) => `${k}: ${v}`).join(' · ');

    const body = $('dx-rows'); body.replaceChildren();
    for (const s of rows.slice(0, 500)) {
      const tr = body.insertRow();
      for (const v of [new Date(s.ts * 1000).toISOString().replace('T', ' ').slice(0, 19), (s.hz / 1e6).toFixed(6), s.band, s.mode, s.spotter, s.snr == null ? '—' : s.snr + ' dB', s.source])
        tr.insertCell().textContent = v ?? '—';
    }
    $('dx-count').textContent = `${rows.length} matching stored reports (latest 500 shown; the snapshot holds the latest 3,000)`;
  }

  async function refresh() {
    try {
      const r = await fetch('assets/data/dx-spots.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error();
      data = await r.json();
      draw();
      drawPersonal();
    } catch { $('dx-state').textContent = 'Snapshot unavailable; retrying'; $('personal-state').textContent = 'Snapshot unavailable; retrying (previous reports may be stale)'; }
  }
  $('dx-range').addEventListener('change', draw);
  $('dx-search').addEventListener('input', draw);
  $('personal-refresh').addEventListener('click', refresh);
  refresh();
  setInterval(refresh, 60000);
})();
