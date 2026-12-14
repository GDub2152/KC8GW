/* One header, menu and footer for every page. Edit the menu here. */
(() => {
  const MENU = [
    ['index.html', 'Home'],
    ['Radio', [['qrz.html','QRZ'],['netfinder.html','Nets'],['dx.html','DX tracker'],['roadmap.html','Road map'],['mesh.html','Mesh']]],
    ['Aviation', [['liveatc.html','Live ATC'],['adsb.html','ADS-B']]],
    ['Conditions', [['weather.html','Weather'],['propagation.html','Solar']]],
    ['More', [['sports.html','Sports'],['media.html','Media']]],
    ['contact.html', 'Contact']
  ];
  const here = location.pathname.split('/').pop() || 'index.html';
  const link = ([h,t]) => `<a href="${h}"${h===here?' aria-current="page"':''}>${t}</a>`;
  const item = ([a,b]) => typeof b === 'string' ? link([a,b]) :
    `<details class="nav-group${b.some(x=>x[0]===here)?' current':''}" name="site-menu"><summary>${a}</summary><div>${b.map(link).join('')}</div></details>`;
  const head = document.getElementById('site-header');
  if (head) head.innerHTML = `<a class="home-link" href="index.html"><img src="assets/images/kc8gw-patch.png" alt="" width="44" height="44">KC8GW</a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
    <nav id="site-nav" aria-label="Main">${MENU.map(item).join('')}</nav>`;
  const foot = document.getElementById('site-footer');
  if (foot) foot.innerHTML = `<p>KC8GW, Amateur Extra. GMRS WSGZ373. 73 and good DX.</p>
    <p>© ${new Date().getFullYear()} KC8GW</p>
    <img src="https://api.visitorbadge.io/api/visitors?path=kc8gw.com&amp;label=VISITORS&amp;labelColor=%23030a10&amp;countColor=%2300c853" alt="Visitor count" loading="lazy">`;
})();
