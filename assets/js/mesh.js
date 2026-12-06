(()=>{let network='meshcore',seq=0;const $=id=>document.getElementById(id);const cell=(r,v)=>{let c=r.insertCell();c.textContent=v??'—'};async function refresh(){const n=++seq;let d;try{const r=await fetch('assets/data/mesh-'+network+'.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error();d=await r.json()}catch{d={}}if(n!==seq)return;const age=(Date.now()-Date.parse(d.generated_at))/1000; $('state').textContent=!d.generated_at?'No data source connected.':age>900?'Snapshot stale · '+d.generated_at:'Snapshot updated '+d.generated_at+' · '+(d.last_packet?'Last reception '+d.last_packet:'No receptions yet');$('metrics').replaceChildren();for(const [label,value] of [['Packets today (UTC)',d.today],['Receptions last 24h',d.total],['Identified nodes',d.node_count],['Last RSSI',d.rssi==null?null:d.rssi+' dBm'],['Last SNR',d.snr==null?null:d.snr+' dB'],['Farthest direct repeater',d.farthest==null?null:d.farthest+' mi']]){const a=document.createElement('article');a.className='instrument';const h=document.createElement('header');const t=document.createElement('h3');t.textContent=label;h.append(t);const b=document.createElement('div');b.className='body mesh-value';b.textContent=value??'—';a.append(h,b);$('metrics').append(a)}$('activity').replaceChildren();const max=Math.max(1,...(d.hours||[]).map(x=>x.count));for(const x of d.hours||[]){const b=document.createElement('span');b.style.height=(100*x.count/max)+'%';b.title=x.hour+' UTC: '+x.count;$('activity').append(b)}for(const [id,rows,fields] of [['recent',d.recent,['time','type','rssi','snr']],['nodes',d.nodes,['name','node_type','rssi','snr','direct','relay','distance','time']]]){const el=$(id);el.replaceChildren();for(const x of rows||[]){const r=el.insertRow();fields.forEach(k=>{
      let v=x[k];
      if(v!=null){
        if(k==='rssi')v+=' dBm';
        if(k==='snr')v+=' dB';
        if(k==='distance')v+=' mi';
      }
      cell(r,v);
    })}if(!el.rows.length){const c=el.insertRow().insertCell();c.colSpan=fields.length;c.textContent='No records yet'}}filterNodes()}for(const [id,net] of [['core','meshcore'],['tastic','meshtastic']])$(id).onclick=()=>{network=net;$('core').classList.toggle('blue',net==='meshcore');$('tastic').classList.toggle('blue',net==='meshtastic');refresh()};function filterNodes(){
 const q=$('nodeSearch').value.toLowerCase();
 for(const r of $('nodes').rows){
   r.hidden=!r.textContent.toLowerCase().includes(q);
 }
}
$('nodeSearch').addEventListener('input',filterNodes);
refresh();
setInterval(refresh,60000)})();