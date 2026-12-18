(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const shell=$('mmc-shell'), cursor=$('mmc-virtual-pointer'), controls=$('controls-dialog');
  const keys=new Set();
  const DEADZONE=.18, DISCOVER_MS=500;
  let x=innerWidth/2,y=innerHeight/2,hover=null,raf=0,activeIndex=null,buttons=[],axes=[],lastFrame=0,mouseMode=false;
  const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
  function stick(ax=0,ay=0){
    const m=Math.hypot(ax,ay);
    if(!Number.isFinite(m)||m<=DEADZONE)return [0,0];
    const strength=clamp((m-DEADZONE)/(1-DEADZONE),0,1);
    return [ax/m*strength,ay/m*strength];
  }
  const racing=()=>['race','racing'].includes(shell.dataset.scene);
  const modal=()=>document.querySelector('dialog[open]');
  function clearHover(){if(hover)hover.classList.remove('mmc-controller-hover');hover=null;}
  function hidePointer(){mouseMode=false;cursor.hidden=true;clearHover();}
  function usable(el){return !!el&&!el.disabled&&el.getAttribute('aria-disabled')!=='true'&&!el.closest('[hidden]')&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';}
  function targetAtPoint(){
    const candidate=document.elementFromPoint(x,y)?.closest('button,summary,a[href],[role="button"],input[type="range"],input[type="checkbox"],label[for="fullscreen-toggle"]');
    const target=candidate?.control||candidate;
    const dialog=modal();
    return usable(target)&&(!dialog||dialog.contains(target))?target:null;
  }
  function redraw(){
    x=clamp(x,0,Math.max(0,innerWidth-1));y=clamp(y,0,Math.max(0,innerHeight-1));
    // Native dialogs live in the top layer; move the pointer into the active dialog.
    const host=modal()||document.body;
    if(cursor.parentElement!==host)host.append(cursor);
    cursor.style.transform='translate('+x+'px,'+y+'px)';
    cursor.hidden=false;
    const next=targetAtPoint();
    if(next!==hover){clearHover();hover=next;hover?.classList.add('mmc-controller-hover');}
  }
  function pointerRangeValue(target,position){
    const bounds=target.getBoundingClientRect(),min=Number(target.min||0),max=Number(target.max||100);
    const step=Number(target.step)||1;
    if(!bounds.width||max<=min)return min;
    return clamp(min+Math.round((max-min)*clamp((position-bounds.left)/bounds.width,0,1)/step)*step,min,max);
  }
  function activate(target){
    if(!usable(target))return false;target.focus({preventScroll:true});
    if(target.type==='range'){
      const next=String(pointerRangeValue(target,x));
      if(target.value!==next){target.value=next;target.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('change',{bubbles:true}));}
      return true;
    }
    target.click();return true;
  }
  function back(){
    const dialog=modal();
    if(dialog===controls){controls.close();return true;}
    if(dialog?.id==='major-update-dialog')return activate($('major-update-later'));
    if(dialog?.id==='oil-choice-dialog')return activate($('oil-choice-close'));
    if(dialog?.id==='plug-service-dialog')return activate($('plug-service-close'));
    if(dialog?.id==='timing-dialog')return activate($('timing-close'));
    if(dialog?.id==='racetrack-dialog')return activate($('racetrack-close'));
    if(dialog?.id==='install-dialog')return activate($('install-close'));
    if(dialog?.id==='graphics-dialog')return activate($('graphics-close'));
    if(window.MMCMenu?.isOpen()){window.MMCMenu.close();$('options-toggle').focus();return true;}
    if(racing())return false;
    if(shell.dataset.scene==='map')return activate($('home'));
    if(shell.dataset.scene==='track-map')return activate($('track-exit'));
    if(shell.dataset.scene==='garage')return activate($('sky-exit'));
    if(shell.dataset.scene==='collection')return activate($('collection-back'));
    if(shell.dataset.scene==='parts')return activate($('parts-back'));
    if(shell.dataset.scene==='service')return activate($('service-back'));
    if(shell.dataset.scene==='shop')return activate($('shop-back'));
    if(shell.dataset.scene==='transmission')return activate($('transmission-back'));
    return false;
  }
  function options(){if(modal()||racing()||['collection','parts','service','shop'].includes(shell.dataset.scene))return;if(window.MMCMenu?.isOpen())window.MMCMenu.close();else window.MMCMenu?.open();}
  $('controls-toggle').addEventListener('click',()=>{window.MMCMenu?.close();controls.showModal();});
  $('controls-close').addEventListener('click',()=>controls.close());
  controls.addEventListener('close',()=>{if(mouseMode)redraw();else $('options-toggle').focus({preventScroll:true});});
  function keyboardTargets(){
    const root=modal()||(['collection','parts','service','shop'].includes(shell.dataset.scene)?$(shell.dataset.scene):window.MMCMenu?.isOpen()?$('options-panel'):shell);
    return [...root.querySelectorAll('button,summary,a[href],[role="button"],input[type="range"],input[type="checkbox"]')].filter(usable);
  }
  function primaryTarget(targets){
    const id={login:'google-login',garage:'keys',map:'home','track-map':'track-staging',collection:'collection-select',parts:'parts-back',service:'service-back',shop:'shop-back'}[shell.dataset.scene];
    return targets.find(el=>el.id===id)||targets.find(el=>el.classList.contains('choice'))||targets[0];
  }
  function navigate(direction){
    const choices=keyboardTargets();if(!choices.length)return false;
    const current=document.activeElement;
    if(!choices.includes(current)){primaryTarget(choices)?.focus({preventScroll:true});return true;}
    const a=current.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
    let nearest=null,best=Infinity;
    for(const el of choices){if(el===current)continue;const b=el.getBoundingClientRect(),dx=b.left+b.width/2-ax,dy=b.top+b.height/2-ay;
      const forward=direction==='ArrowLeft'?-dx:direction==='ArrowRight'?dx:direction==='ArrowUp'?-dy:dy;
      const across=direction==='ArrowLeft'||direction==='ArrowRight'?Math.abs(dy):Math.abs(dx);
      if(forward<=2)continue;const score=forward+across*3;if(score<best){best=score;nearest=el;}
    }
    if(nearest){nearest.focus({preventScroll:true});if(['parts','shop'].includes(shell.dataset.scene))nearest.scrollIntoView?.({block:'nearest',inline:'nearest'});}return true;
  }
  function editable(el){return !!el?.closest('input:not([type="checkbox"]),textarea,select,[contenteditable="true"]');}
  document.addEventListener('keydown',event=>{
    keys.add(event.code||event.key);if(event.isTrusted)hidePointer();
    if(racing()||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='Escape'&&!event.repeat&&back()){event.preventDefault();event.stopImmediatePropagation();return;}
    if(editable(event.target))return;
    if(event.key==='Tab'&&['collection','parts','service','shop'].includes(shell.dataset.scene)&&!modal()){
      const targets=keyboardTargets();if(targets.length){const i=targets.indexOf(document.activeElement),next=i<0?(event.shiftKey?targets.length-1:0):(i+(event.shiftKey?-1:1)+targets.length)%targets.length;targets[next].focus({preventScroll:true});if(['parts','shop'].includes(shell.dataset.scene))targets[next].scrollIntoView?.({block:'nearest',inline:'nearest'});event.preventDefault();return;}
    }
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&navigate(event.key)){event.preventDefault();return;}
    if(event.key==='Enter'&&!event.repeat&&document.activeElement?.type==='checkbox'&&usable(document.activeElement)){
      document.activeElement.click();event.preventDefault();return;
    }
    // Native keyboard activation remains intact for focused controls, including Google's popup.
    if((event.key==='Enter'||event.key===' ')&&!event.repeat&&(!document.activeElement?.matches('button,summary,a[href],[role="button"],input[type="range"],input[type="checkbox"]')||!usable(document.activeElement))){
      const target=primaryTarget(keyboardTargets());if(target){target.focus({preventScroll:true});target.click();event.preventDefault();}
    }
  },true);
  document.addEventListener('keyup',event=>keys.delete(event.code||event.key),true);
  document.addEventListener('pointermove',event=>{if(event.isTrusted){x=event.clientX;y=event.clientY;hidePointer();}}, {passive:true});
  document.addEventListener('pointerdown',event=>{if(event.isTrusted){x=event.clientX;y=event.clientY;hidePointer();}}, {passive:true});
  function pads(){try{return Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected&&p.mapping==='standard');}catch{return [];}}
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;activeIndex=null;buttons=[];axes=[];hidePointer();}
  function discover(){
    if(document.hidden||raf)return;const pad=pads()[0];if(!pad)return;
    activeIndex=pad.index;axes=Array.from(pad.axes||[]);buttons=Array.from(pad.buttons||[],b=>b.value||0);lastFrame=performance.now();raf=requestAnimationFrame(frame);
  }
  function frame(now){
    raf=0;if(document.hidden){stop();return;}
    const pad=pads().find(p=>p.index===activeIndex);
    if(!pad){stop();discover();return;}
    const previous=buttons;axes=Array.from(pad.axes||[]);buttons=Array.from(pad.buttons||[],b=>b.value||0);
    const rising=n=>(buttons[n]||0)>.5&&(previous[n]||0)<=.5;
    const dt=clamp((now-lastFrame)/1000,0,.05);lastFrame=now;
    if(!document.hasFocus()||racing()){hidePointer();raf=requestAnimationFrame(frame);return;}
    const left=stick(axes[0],axes[1]),right=stick(axes[2],axes[3]);
    const dx=(left[0]*650+right[0]*300)+((buttons[15]>.5)-(buttons[14]>.5))*270;
    const dy=(left[1]*650+right[1]*300)+((buttons[13]>.5)-(buttons[12]>.5))*270;
    if(dx||dy){mouseMode=true;x+=dx*dt;y+=dy*dt;}
    if(['parts','service','shop'].includes(shell.dataset.scene)&&(rising(4)||rising(5))){const panel=document.elementFromPoint(x,y)?.closest('[data-parts-scroll], [data-service-scroll]');if(panel)panel.scrollBy({top:(rising(5)?1:-1)*Math.max(24,panel.clientHeight*.8),behavior:'auto'});mouseMode=true;}
    if(rising(9)){options();mouseMode=true;}
    if(rising(1)){back();mouseMode=true;}
    if(rising(0)){mouseMode=true;redraw();activate(targetAtPoint());}
    if(mouseMode)redraw();
    raf=requestAnimationFrame(frame);
  }
  window.addEventListener('blur',()=>{keys.clear();hidePointer();});
  document.addEventListener('visibilitychange',()=>{keys.clear();if(document.hidden)stop();else discover();});
  window.addEventListener('gamepadconnected',discover);window.addEventListener('gamepaddisconnected',()=>{stop();discover();});
  window.addEventListener('resize',()=>{if(mouseMode&&!racing())redraw();});
  // Shared normalized snapshot for future racing controls; no driving bindings forced yet.
  window.MMCInput={getState:()=>({keys:[...keys],controller:{index:activeIndex,axes:[...axes],buttons:[...buttons]},pointer:{x,y,visible:mouseMode}}),isBusy:()=>!racing()&&(buttons[0]||0)>.5};
  setInterval(discover,DISCOVER_MS);discover();
})();
