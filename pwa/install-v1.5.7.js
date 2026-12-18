(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const button=$('install-app'),dialog=$('install-dialog'),normal=$('install-normal'),linux=$('install-linux');
  const message=$('install-message'),linuxHelp=$('install-linux-help'),copy=$('install-copy'),controllerCopy=$('install-controller-copy');
  const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  if(standalone())button.hidden=true;
  let offer=null;
  const say=text=>{message.textContent=text;message.hidden=!text;};
  const reset=()=>{say('');linuxHelp.hidden=true;copy.textContent='Copy command';controllerCopy.textContent='Copy controller command';};
  function showInstructions(){
    if(!dialog.open)dialog.showModal();
    linuxHelp.hidden=true;
    if(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))
      say('In Safari, tap Share, then Add to Home Screen.');
    else say('Open the browser menu and select Install app or Add to Home screen. For Linux or Steam Deck, use the Linux option instead.');
  }
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();offer=event;if(!standalone())button.hidden=false;});
  window.addEventListener('appinstalled',()=>{offer=null;button.hidden=true;if(dialog.open)dialog.close();});
  button.addEventListener('click',()=>{
    if(dialog.open)return;
    reset();window.MMCMenu?.close();dialog.showModal();normal.focus({preventScroll:true});
  });
  $('install-close').addEventListener('click',()=>{if(dialog.open)dialog.close();});
  dialog.addEventListener('close',()=>{$('options-toggle').focus({preventScroll:true});});
  normal.addEventListener('click',async()=>{
    reset();
    if(!offer){showInstructions();return;}
    const prompt=offer;offer=null;
    // Call prompt from the direct Normal click, before awaiting anything.
    try{const result=prompt.prompt();dialog.close();await result;await prompt.userChoice;}
    catch{showInstructions();}
  });
  // The Linux option is a real downloadable link. The browser does not
  // install a PWA or require extra Flatpak permissions.
  linux.addEventListener('click',()=>{say('');linuxHelp.hidden=false;copy.textContent='Copy command';});
  copy.addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText($('install-linux-command').textContent);copy.textContent='Copied';}
    catch{copy.textContent='Select and copy command manually';}
  });
  controllerCopy.addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText($('install-controller-command').textContent);controllerCopy.textContent='Copied';}
    catch{controllerCopy.textContent='Select and copy command manually';}
  });
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(error=>console.warn('MMC installation unavailable:',error));
})();
