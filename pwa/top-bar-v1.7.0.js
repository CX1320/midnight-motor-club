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
  const restoreButton = document.getElementById('fullscreen-restore');
  if(graphicsButton && graphics && full && graphicsClose && modeStatus && graphicsError){
    const supported=!!(document.fullscreenEnabled && document.documentElement.requestFullscreen && document.exitFullscreen);
    const DISPLAY_KEY='mmc-display-mode';
    let preferred=null,pending=false;
    try{
      const saved=localStorage.getItem(DISPLAY_KEY);
      if(saved==='fullscreen'||saved==='windowed')preferred=saved;
    }catch{}
    // A saved fullscreen choice is armed once per page launch. A browser
    // cannot activate the Fullscreen API on load without a real gesture.
    let restoreArmed=preferred==='fullscreen';
    const active=()=>!!document.fullscreenElement;
    const wantsFullscreen=()=>preferred===null?active():preferred==='fullscreen';
    const sync=()=>{
      full.checked=wantsFullscreen();
      full.disabled=!supported||pending;
      modeStatus.textContent=active()?'Fullscreen mode':wantsFullscreen()?'Windowed mode · fullscreen saved':'Windowed mode';
      if(restoreButton)restoreButton.hidden=!supported||pending||!wantsFullscreen()||active();
    };
    const save=desired=>{
      preferred=desired?'fullscreen':'windowed';
      try{localStorage.setItem(DISPLAY_KEY,preferred);return true;}catch{return false;}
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
      const desired=full.checked,wasActive=active(),saved=save(desired);
      restoreArmed=desired&&!wasActive;
      const saveError=saved?'':'Display choice could not be saved on this device.';
      showError(saveError);
      if(desired===wasActive){restoreArmed=false;sync();return;}
      pending=true;sync();
      // Re-layer the Graphics dialog above the fullscreen root. Request
      // synchronously within the genuine input event before any await.
      if(graphics.open)graphics.close();
      try{
        if(desired)await document.documentElement.requestFullscreen();
        else await document.exitFullscreen();
        restoreArmed=false;
      }catch{
        showError((desired?'Fullscreen will restore after a real tap, click or key press.':'Could not leave fullscreen. Try Escape.')+(saved?'':' '+saveError));
      }finally{
        pending=false;
        showGraphics();
      }
    });
    // Fullscreen can consume transient activation. Keep Google sign-in,
    // installation, settings and modal interaction independent of restoration.
    function eligible(event){
      if(!event.isTrusted||document.hidden||(document.hasFocus&&!document.hasFocus()))return false;
      if(event.type==='keydown'&&(event.repeat||event.altKey||event.ctrlKey||event.metaKey||['Escape','Tab','Shift','Meta','Control','Alt'].includes(event.key)))return false;
      if(event.target?.closest?.('#app-bar,dialog,#google-login,#retry-activity,input,textarea,select,a[href]'))return false;
      if(document.querySelector?.('dialog[open]'))return false;
      return typeof navigator==='undefined'||!navigator.userActivation||navigator.userActivation.isActive;
    }
    async function restore(event,explicit=false){
      if(!supported||pending||!wantsFullscreen()||active()||(!restoreArmed&&!explicit)||!eligible(event))return;
      // Only one automatic attempt per launch; an unsuccessful attempt can
      // be retried with the dedicated restore button, never a request loop.
      restoreArmed=false;pending=true;sync();
      try{await document.documentElement.requestFullscreen();}
      catch{if(restoreButton)restoreButton.textContent='Tap to restore fullscreen';}
      finally{pending=false;sync();}
    }
    // Listen after target handlers, so an action that opens a modal or
    // sign-in flow keeps its own activation. Synthetic gamepad .click()
    // cannot bypass the browser's fullscreen permission requirement.
    document.addEventListener('click',event=>restore(event));
    document.addEventListener('keydown',event=>restore(event));
    restoreButton?.addEventListener('click',event=>restore(event,true));
    document.addEventListener('fullscreenchange',()=>{
      if(active())restoreArmed=false;
      sync(); // Exiting with Escape is temporary; the saved choice remains.
    });
    sync();
  }
  window.MMCMenu = {
    setScene(name) { shell.dataset.scene = name; close(); },
    isOpen() { return !panel.hidden; },
    open, close
  };
})();
