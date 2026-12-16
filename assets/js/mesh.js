/* Mesh page. Reads assets/data/mesh-<network>.json written by the Pi publisher. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let network = 'meshcore', seq = 0;

  const addCell = (row, value) => { row.insertCell().textContent = value ?? '—'; };
  const units = { rssi: ' dBm', snr: ' dB', distance: ' mi' };

  function fillTable(el, rows, fields) {
    el.replaceChildren();
    for (const item of rows || []) {
      const tr = el.insertRow();
      for (const k of fields) {
        let v = item[k];
        if (v != null && units[k]) v += units[k];
        addCell(tr, v);
      }
    }
    if (!el.rows.length) { const c = el.insertRow().insertCell(); c.colSpan = fields.length; c.textContent = 'No records yet'; }
  }

  function filterNodes() {
    const q = $('nodeSearch').value.toLowerCase();
    for (const r of $('nodes').rows) r.hidden = !r.textContent.toLowerCase().includes(q);
  }

  async function refresh() {
    const mine = ++seq;
    let d;
    try {
      const r = await fetch(`assets/data/mesh-${network}.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      d = await r.json();
    } catch { d = {}; }
    if (mine !== seq) return;

    const age = (Date.now() - Date.parse(d.generated_at)) / 1000;
    $('state').textContent = !d.generated_at ? 'No data source connected.'
      : age > 900 ? `Snapshot is stale · ${d.generated_at}`
      : `Snapshot updated ${d.generated_at} · ${d.last_packet ? 'Last reception ' + d.last_packet : 'No receptions yet'}`;

    const metrics = $('metrics'); metrics.replaceChildren();
    for (const [label, value] of [
      ['Packets today (UTC)', d.today], ['Receptions last 24h', d.total], ['Identified nodes', d.node_count],
      ['Last RSSI', d.rssi == null ? null : d.rssi + ' dBm'], ['Last SNR', d.snr == null ? null : d.snr + ' dB'],
      ['Farthest direct repeater', d.farthest == null ? null : d.farthest + ' mi']]) {
      const tile = document.createElement('div'); tile.className = 'readout';
      const s = document.createElement('span'); s.textContent = label;
      const b = document.createElement('b'); b.textContent = value ?? '—';
      tile.append(s, b); metrics.append(tile);
    }

    const bars = $('activity'); bars.replaceChildren();
    const max = Math.max(1, ...(d.hours || []).map(x => x.count));
    for (const x of d.hours || []) {
      const s = document.createElement('span');
      s.style.height = (100 * x.count / max) + '%';
      s.title = `${x.hour} UTC: ${x.count}`;
      bars.append(s);
    }

    fillTable($('recent'), d.recent, ['time', 'type', 'rssi', 'snr']);
    fillTable($('nodes'), d.nodes, ['name', 'node_type', 'rssi', 'snr', 'direct', 'relay', 'distance', 'time']);
    filterNodes();
  }

  for (const [id, net] of [['core', 'meshcore'], ['tastic', 'meshtastic']]) {
    $(id).addEventListener('click', () => {
      network = net;
      $('core').classList.toggle('active', net === 'meshcore');
      $('tastic').classList.toggle('active', net === 'meshtastic');
      refresh();
    });
  }
  $('nodeSearch').addEventListener('input', filterNodes);
  refresh();
  setInterval(refresh, 60000);
})();
