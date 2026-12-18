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
  const graphicsButton = document.getElementById('graphics-toggle');
  const graphics = document.getElementById('graphics-dialog');
  const graphicsClose = document.getElementById('graphics-close');
  const modeStatus = document.getElementById('graphics-mode-status');
  const graphicsError = document.getElementById('graphics-error');
  if(graphicsButton && graphics && full && graphicsClose && modeStatus && graphicsError){
    const supported=!!(document.fullscreenEnabled && document.documentElement.requestFullscreen && document.exitFullscreen);
    let pending=false;
    const sync=()=>{
      full.checked=!!document.fullscreenElement;
      full.disabled=!supported||pending;
      modeStatus.textContent=full.checked?'Fullscreen mode':'Windowed mode';
    };
    const showError=text=>{graphicsError.textContent=text;graphicsError.hidden=!text;};
    const showGraphics=()=>{
      sync();
      if(!graphics.open)graphics.showModal();
      (full.disabled?graphicsClose:full).focus({preventScroll:true});
    };
    graphicsButton.addEventListener('click',()=>{
      close();showError(supported?'':'Fullscreen is unavailable in this browser.');showGraphics();
    });
    graphicsClose.addEventListener('click',()=>graphics.close());
    graphics.addEventListener('close',()=>{
      if(!pending&&!graphics.open)toggle.focus({preventScroll:true});
    });
    full.addEventListener('change',async()=>{
      if(!supported||pending){sync();return;}
      const desired=full.checked,active=!!document.fullscreenElement;
      if(desired===active){sync();return;}
      pending=true;showError('');sync();
      // Re-layer dialog after switching fullscreen so it remains visible above
      // the fullscreen root. Request synchronously within the real input event.
      if(graphics.open)graphics.close();
      try{
        if(desired)await document.documentElement.requestFullscreen();
        else await document.exitFullscreen();
      }catch{
        showError('Could not switch display mode. Try a mouse click, tap or keyboard press.');
      }finally{
        pending=false;
        showGraphics();
      }
    });
    document.addEventListener('fullscreenchange',sync);
    sync();
  }
  window.MMCMenu = {
    setScene(name) { shell.dataset.scene = name; close(); },
    isOpen() { return !panel.hidden; },
    open, close
  };
})();
