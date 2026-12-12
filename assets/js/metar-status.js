(()=>{
  const light=document.getElementById('metarBotStatus');
  if(!light)return;
  const endpoint='https://kc8gw-weather.nortonnfriends.workers.dev/metar-status';
  async function refresh(){
    try{
      const response=await fetch(endpoint,{cache:'no-store'});
      if(!response.ok)throw new Error('status unavailable');
      const data=await response.json();
      const online=data.online===true;
      light.dataset.state=online?'online':'offline';
      light.setAttribute('aria-label',online?'METAR bot online':'METAR bot offline');
    }catch{
      light.dataset.state='offline';
      light.setAttribute('aria-label','METAR bot offline');
    }
  }
  refresh();
  window.setInterval(refresh,20000);
})();
