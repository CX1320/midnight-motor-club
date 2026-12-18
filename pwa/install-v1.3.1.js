(() => {
  const button = document.getElementById('install-app');
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone()) button.hidden = true;
  let offer = null;
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();offer=event;if(!standalone())button.hidden=false;});
  window.addEventListener('appinstalled',()=>{offer=null;button.hidden=true;});
  button.addEventListener('click',async()=>{
    if(offer){const prompt=offer;offer=null;try{await prompt.prompt();await prompt.userChoice;}catch{}return;}
    if(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))
      alert('In Safari, tap Share, then Add to Home Screen.');
    else alert('Open the browser menu and select Install app or Add to Home screen. If unavailable, open MMC in Chrome or Edge.');
  });
  if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(error=>console.warn('MMC installation unavailable:',error));
})();
