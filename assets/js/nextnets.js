/* Shows the next scheduled nets as flight strips, from assets/data/nets.json. */
(() => {
  const box = document.getElementById('nextNets'); if (!box) return;
  const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  // Eastern wall-clock time, held in a UTC date so daylight saving cannot shift it.
  function eastern() {
    const p = {};
    new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
      .formatToParts(new Date()).forEach(x => p[x.type] = x.value);
    return new Date(Date.UTC(p.year, p.month-1, p.day, p.hour, p.minute));
  }
  function next(n, now) {
    const [h,m] = String(n.time).split(':').map(Number);
    for (let i = -1; i < 36; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()+i, h, m));
      if (!n.days?.includes(d.getUTCDay())) continue;
      if (n.weeks && !n.weeks.includes(Math.ceil(d.getUTCDate()/7))) continue;
      if (d.getTime() + (n.duration || 60)*60000 > now) return d;
    }
    return null;
  }
  let nets = [];
  function draw() {
    const now = eastern(), today = Math.floor(now/864e5);
    const list = nets.map(n => ({n, at: next(n, now)})).filter(x => x.at).sort((a,b) => a.at - b.at).slice(0,4);
    box.innerHTML = list.map(({n,at}) => {
      const gap = Math.floor(at/864e5) - today;
      const day = at <= now ? 'On now' : gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : at.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'});
      const time = at.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'});
      return `<li class="strip${at<=now?' live':''}"><div class="s-time"><b>${time}</b><span>${day}</span></div>
        <div class="s-name"><b>${esc(n.name)}</b><span>${esc(n.area)}</span></div>
        <div class="s-freq"><b>${esc(n.frequency)}</b><span>${esc(n.tone || n.type)}</span></div></li>`;
    }).join('') || '<li class="strip empty">No nets listed right now. Open the net finder to search.</li>';
  }
  fetch('assets/data/nets.json',{cache:'no-store'}).then(r => { if (!r.ok) throw Error(); return r.json(); })
    .then(d => { nets = d.nets || []; draw(); setInterval(draw, 60000); })
    .catch(() => { box.innerHTML = '<li class="strip empty">The net schedule did not load. Open the net finder instead.</li>'; });
})();
