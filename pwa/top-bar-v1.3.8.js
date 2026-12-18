(() => {
  'use strict';
  const shell = document.getElementById('mmc-shell');
  const toggle = document.getElementById('options-toggle');
  const panel = document.getElementById('options-panel');
  const full = document.getElementById('fullscreen-toggle');
  const close = () => { panel.hidden = true; toggle.setAttribute('aria-expanded','false'); };
  const open = () => { panel.hidden = false; toggle.setAttribute('aria-expanded','true'); };
  toggle.addEventListener('click', () => panel.hidden ? open() : close());
  document.addEventListener('click', event => {
    if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { close(); toggle.focus(); }
  });
  // A real click is required by the browser to change the OS fullscreen state.
  if(full && document.fullscreenEnabled && document.documentElement.requestFullscreen){
    full.hidden=false;
    const sync=()=>{full.textContent=document.fullscreenElement?'Windowed mode':'Fullscreen';full.setAttribute('aria-pressed',String(!!document.fullscreenElement));};
    sync();
    full.addEventListener('click',async()=>{
      try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();sync();close();}
      catch{full.textContent='Fullscreen unavailable — retry';}
    });
    document.addEventListener('fullscreenchange',sync);
  }
  window.MMCMenu = {
    setScene(name) { shell.dataset.scene = name; close(); },
    isOpen() { return !panel.hidden; },
    open, close
  };
})();
