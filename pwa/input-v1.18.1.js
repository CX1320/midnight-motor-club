(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const shell=$('mmc-shell'), cursor=$('mmc-virtual-pointer'), controls=$('controls-dialog');
  const keys=new Set();
  const BUTTON_NAMES=['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','D-pad Up','D-pad Down','D-pad Left','D-pad Right'];
  const MAX_BUTTONS=32;
  let activeMapping=null;
  const STICK_NAMES=['Left stick','Right stick'];
  const DEFAULT_BINDINGS={
    sticks:{navigate:0,cursor:1},
    menu:{accept:0,back:1,cursorClick:11,options:9},
    race:{throttle:7,clutch:4,nitrous:5,handbrake:0,upshift:1,downshift:2,bump:8,pause:9,launch:3,manualBrake:6}
  };
  const BINDINGS_KEY='mmc-controller-bindings-v2';
  const LEGACY_RACE={throttle:7,clutch:6,nitrous:5,handbrake:4,upshift:1,downshift:2,bump:3,pause:9,launch:0,manualBrake:10};
  const copyBindings=value=>JSON.parse(JSON.stringify(value));
  function normalizeBindings(value){
    const result=copyBindings(DEFAULT_BINDINGS);
    for(const group of Object.keys(result)){
      const data=value?.[group],actions=Object.keys(result[group]),limit=group==='sticks'?2:MAX_BUTTONS;
      const assigned=actions.map(action=>data?.[action]);
      // Preserve saved race layouts from before launch and manual brake were separate.
      if(group==='race'&&data&&data.launch==null&&data.manualBrake==null){
        const old=assigned.slice(0,-2);
        const free=[0,10,8,4,5,6,7,1,2,9,11,12,13,14,15].filter(i=>!old.includes(i));
        assigned.splice(-2,2,...free.slice(0,2));
      }
      if(assigned.every(n=>Number.isInteger(n)&&n>=0&&n<limit)&&new Set(assigned).size===assigned.length)
        actions.forEach((action,i)=>{result[group][action]=assigned[i]});
    }
    return result;
  }
  let bindings=copyBindings(DEFAULT_BINDINGS);
  try{
    const saved=localStorage.getItem(BINDINGS_KEY);
    const source=JSON.parse(saved??localStorage.getItem('mmc-controller-bindings-v1'));
    // Upgrade untouched defaults while retaining deliberate per-device remaps.
    if(!saved&&source?.race){
      const group=['clutch','manualBrake','handbrake','launch','bump'];
      const unchanged=group.every(k=>source.race[k]==null||source.race[k]===LEGACY_RACE[k]);
      const upgraded={...source.race};
      for(const k of group)upgraded[k]=DEFAULT_BINDINGS.race[k];
      if(unchanged&&new Set(Object.values(upgraded)).size===Object.keys(upgraded).length)
        source.race=upgraded;
    }
    bindings=normalizeBindings(source);
  }catch{}
  const keybindDialog=$('keybind-dialog'),bindStatus=$('keybind-status'),bindCancel=$('keybind-cancel');
  let capture=null,focusMark=null,navDirection='',navAt=0;
  const bindName=(group,n)=>group==='sticks'?STICK_NAMES[n]:(activeMapping==='raw'?'Button '+n:BUTTON_NAMES[n]||'Button '+n);
  function renderBindings(){
    const summary=$('controller-controls-summary');
    if(summary)summary.textContent=[bindName('sticks',bindings.sticks.navigate)+' — menu navigation',bindName('sticks',bindings.sticks.cursor)+' — cursor',bindName('menu',bindings.menu.accept)+' — accept',bindName('menu',bindings.menu.back)+' — back',bindName('menu',bindings.menu.cursorClick)+' — click cursor',bindName('menu',bindings.menu.options)+' — options'].join('\n');
    const driving=$('driving-controls-summary');
    if(driving){
      const pad=k=>bindName('race',bindings.race[k]);
      driving.textContent=[
        'W / '+pad('throttle')+' accelerate · S / '+pad('manualBrake')+' brake',
        'A and D / left stick steer · arrows / D-pad correct slides',
        'Space / '+pad('handbrake')+' handbrake · Shift / '+pad('clutch')+' clutch',
        'E / '+pad('upshift')+' upshift · Q / '+pad('downshift')+' downshift',
        'T / '+pad('launch')+' launch control · Z / '+pad('nitrous')+' nitrous or scramble',
        'R, N, F select reverse, neutral, forward · '+pad('bump')+' toggles direction before staging',
        'M / L3 manual auto · P / R3 parachute · Esc / '+pad('pause')+' pause'
      ].join('\n');
    }
    for(const button of keybindDialog?.querySelectorAll('[data-bind-group]')||[]){
      const {bindGroup:group,bindAction:action}=button.dataset;
      const name=bindName(group,bindings[group][action]);
      button.textContent=name;
      const actionLabel=button.dataset.bindLabel||button.getAttribute('aria-label')||action;
      button.dataset.bindLabel=actionLabel;
      button.setAttribute('aria-label',actionLabel+': '+name);
    }
  }
  function bindingMessage(text){
    if(bindStatus){bindStatus.textContent=text;bindStatus.hidden=!text;}
    if(bindCancel)bindCancel.hidden=!capture;
  }
  function storeBindings(){
    try{localStorage.setItem(BINDINGS_KEY,JSON.stringify(bindings));return true;}catch{return false;}
  }
  function assignBinding(group,action,index){
    const old=bindings[group][action];
    const other=Object.keys(bindings[group]).find(key=>key!==action&&bindings[group][key]===index);
    if(other)bindings[group][other]=old; // Swap only within the same context.
    bindings[group][action]=index;renderBindings();
    return (other?'Bindings swapped. ':'Binding changed. ')+(storeBindings()?'Saved on this device.':'Saved for this session only.');
  }
  function cancelBinding(){capture=null;bindingMessage('');}
  function closeKeybinds(){
    cancelBinding();
    if(keybindDialog?.open)keybindDialog.close();
    if(!controls.open)controls.showModal();
    $('controller-keybinds-toggle')?.focus({preventScroll:true});
  }
  if(keybindDialog){
    $('controller-keybinds-toggle').addEventListener('click',()=>{
      controls.close();cancelBinding();renderBindings();keybindDialog.showModal();
    });
    $('keybind-close').addEventListener('click',closeKeybinds);
    bindCancel.addEventListener('click',cancelBinding);
    $('keybind-reset').addEventListener('click',()=>{
      capture=null;bindings=copyBindings(DEFAULT_BINDINGS);renderBindings();
      bindingMessage(storeBindings()?'Default bindings restored.':'Defaults restored for this session only.');
    });
    for(const button of keybindDialog.querySelectorAll('[data-bind-group]'))button.addEventListener('click',()=>{
      const {bindGroup:group,bindAction:action}=button.dataset;
      capture=null;
      if(group==='sticks'){bindingMessage(assignBinding(group,action,1-bindings[group][action]));return;}
      capture={group,action};bindingMessage('Press the controller button you want to assign. Existing bindings in this section will swap.');
    });
    keybindDialog.addEventListener('cancel',event=>{event.preventDefault();if(capture)cancelBinding();else closeKeybinds();});
  }
  renderBindings();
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
  const modal=()=>document.activeElement?.closest?.('dialog[open]')||
    ($('find-dialog')?.open?$('find-dialog'):document.querySelector('dialog[open]'));
  const offlineModal=()=>shell.dataset.scene==='offline-lobby'?shell.querySelector('.offline-overlay:not([hidden]) .offline-dialog'):null;
  // Keep one hint on the current menu target, even inside a native dialog.
  // It sits outside the button so artwork and accessible names stay intact.
  const hint=document.createElement('span');
  hint.id='mmc-menu-pad';hint.setAttribute('aria-hidden','true');
  hint.style.cssText='position:fixed;inset:0 auto auto 0;margin:0;pointer-events:none;z-index:2147483646;border:1px solid #e1e8ee;border-radius:5px;color:#fff;background:#17202a;box-shadow:0 1px 3px #0009;font:800 12px/16px system-ui;padding:0 4px;white-space:nowrap';
  function menuHint(){
    const target=mouseMode?hover:focusMark;
    if(!target||!target.isConnected||(!mouseMode&&target!==document.activeElement)||!usable(target)||(!mouseMode&&target.type==='range')){
      hint.remove();return;
    }
    const box=target.getBoundingClientRect();
    if(box.bottom<0||box.right<0||box.top>=innerHeight||box.left>=innerWidth){hint.remove();return;}
    const host=target.closest('dialog[open]')||document.body;
    if(hint.parentNode!==host)host.append(hint);
    const key=bindings.menu[mouseMode?'cursorClick':'accept'];
    const label=activeMapping==='raw'?'#'+key:BUTTON_NAMES[key]||'#'+key;
    if(hint.textContent!==label)hint.textContent=label;
    const left=clamp(box.right-hint.offsetWidth/2,2,innerWidth-hint.offsetWidth-2);
    const top=clamp(box.top-12,2,innerHeight-20);
    hint.style.transform='translate('+Math.round(left)+'px,'+Math.round(top)+'px)';
  }
  function clearHover(){if(hover)hover.classList.remove('mmc-controller-hover');hover=null;}
  function hidePointer(){mouseMode=false;cursor.hidden=true;clearHover();}
  function clearMenuFocus(){hint.remove();focusMark?.classList.remove('mmc-controller-focus');focusMark=null;}
  function focusTarget(el,controller=false){
    if(!el)return;
    clearMenuFocus();el.focus({preventScroll:true});
    if(controller){focusMark=el;el.classList.add('mmc-controller-focus');}
    if(modal()||window.MMCMenu?.isOpen()||['collection','parts','service','shop','scrutineering','mechanic'].includes(shell.dataset.scene))el.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  function usable(el){return !!el&&!el.disabled&&el.getAttribute('aria-disabled')!=='true'&&!el.closest('[hidden], [inert]')&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';}
  function targetAtPoint(){
    const candidate=document.elementFromPoint(x,y)?.closest('button,summary,select,a[href],[role="button"],input[type="range"],input[type="checkbox"],input[type="number"],input[type="text"],label[for]');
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
  function activate(target,viaPointer=true){
    if(!usable(target))return false;target.focus({preventScroll:true});
    if(target.id==='factory-finish'){target.selectedIndex=(target.selectedIndex+1)%target.options.length;target.dispatchEvent(new Event('change',{bubbles:true}));return true;}
    if(target.type==='range'){
      if(!viaPointer)return true;
      const next=String(pointerRangeValue(target,x));
      if(target.value!==next){target.value=next;target.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('change',{bubbles:true}));}
      return true;
    }
    target.click();return true;
  }
  function back(dialog=modal()){
    // A pending exchange disables Close. Still consume Back so the scene
    // behind it can't change while the transaction is being committed.
    if(dialog?.id==='exchange'){activate($('exchange-close'));return true;}
    if(dialog?.id==='mum-phone')return activate($('phone-close'));
    if(dialog?.id==='find-dialog')return activate($('find-ok'));
    if(dialog?.id==='engine-dialog')return activate($('eng-close'));
    if(dialog===controls){controls.close();return true;}
    if(dialog&&dialog===keybindDialog){if(capture)cancelBinding();else closeKeybinds();return true;}
    if(dialog?.id==='oil-choice-dialog')return activate($('oil-choice-close'));
    if(dialog?.id==='works-ratios'){dialog.close();return true;}
    if(dialog?.id==='fitted-parts-dialog')return activate($('fitted-parts-close'));
    if(dialog?.id==='plug-service-dialog')return activate($('plug-service-close'));
    if(dialog?.id==='timing-dialog')return activate($('timing-close'));
    if(dialog?.id==='track-rules-dialog')return activate($('track-rules-close'));
    if(dialog?.id==='licence-reminder')return true;
    if(dialog?.id==='licence-dialog')return activate($('licence-close'));
    if(dialog?.id==='track-guide-dialog')return activate($('track-guide-close'));
    if(dialog?.id==='racetrack-dialog')return activate($('racetrack-close'));
    if(dialog?.id==='install-dialog')return activate($('install-close'));
    if(dialog?.id==='graphics-dialog')return activate($('graphics-close'));
    // New dialogs should also own Back, even before they have a custom handler.
    if(dialog){
      if(typeof dialog.requestClose==='function')dialog.requestClose();
      else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
      return true;
    }
    if(window.MMCMenu?.isOpen()){window.MMCMenu.close();$('options-toggle').focus();return true;}
    if(racing())return false;
    if(shell.dataset.scene==='offline-lobby'){window.MMCOfflineTrack?.back();return true;}
    if(shell.dataset.scene==='map')return activate($('home'));
    if(shell.dataset.scene==='track-map')return activate($('track-exit'));
    if(shell.dataset.scene==='scrutineering')return activate($('scrutineering-back'));
    if(shell.dataset.scene==='garage')return activate($('sky-exit'));
    if(shell.dataset.scene==='collection')return activate($('collection-back'));
    if(shell.dataset.scene==='parts')return activate($('parts-back'));
    if(shell.dataset.scene==='service')return activate($('service-back'));
    if(shell.dataset.scene==='shop')return activate($('shop-back'));
    if(shell.dataset.scene==='mechanic')return activate($('mechanic-back'));
    if(shell.dataset.scene==='transmission')return activate($('transmission-back'));
    return false;
  }
  // The three original red bars dispatch the exact same contextual Back
  // action as keyboard Escape/controller B; never use browser history.
  // One outside tap belongs to the topmost menu. A native ::backdrop
  // targets the dialog itself, including when focus has left its contents.
  function outsideMenu(target,px,py){
    const dialog=target?.closest?.('dialog[open]')||modal();
    if(dialog){
      const r=dialog.getBoundingClientRect();
      return px<r.left||px>=r.right||py<r.top||py>=r.bottom?dialog:null;
    }
    if(racing())return null;
    if(window.MMCMenu?.isOpen()){
      const options=$('options-panel');
      return options.contains(target)||$('options-toggle').contains(target)?null:options;
    }
    const popup=offlineModal();
    if(popup)return popup.contains(target)?null:popup;
    const scene=shell.dataset.scene,screen=$(scene);
    // Full-page menus have exposed gutters. Lists, controls, artwork inside
    // the panel and the status bar retain their usual input behaviour.
    if(!screen||screen.hidden)return null;
    if(scene==='collection'||scene==='transmission'){
      const card=screen.querySelector('.'+scene+'-window');
      if(card&&!card.contains(target)&&!target.closest('#app-bar'))return screen;
    }
    if(['shop','parts','service','mechanic','scrutineering'].includes(scene)&&
       (target===screen||!screen.contains(target)&&!target.closest('#app-bar, #mmc-walkthrough')))return screen;
    return null;
  }
  function dismissOutside(menu){
    clearMenuFocus();
    if(menu.classList.contains('offline-dialog'))window.MMCOfflineTrack?.outside();
    else back(menu.matches('dialog')?menu:null);
  }
  // Closing on click (after release) keeps the pointer from hitting the
  // next layer. A slider drag or scroll starting inside must never dismiss.
  let press;
  window.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    press={id:e.pointerId,menu:outsideMenu(e.target,e.clientX,e.clientY)};
    if(press.menu){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  window.addEventListener('pointercancel',()=>{press=null},true);
  window.addEventListener('click',e=>{
    if(!e.detail||e.button!==0)return;
    const start=press;press=null;
    const menu=outsideMenu(e.target,e.clientX,e.clientY);
    if(!menu&&!start?.menu)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(menu&&(!start||start.menu===menu))dismissOutside(menu);
  },true);
  $('universal-back')?.addEventListener('click',()=>{hidePointer();clearMenuFocus();back();});
  function options(){
    if(modal()||offlineModal()||racing())return;
    if(window.MMCMenu?.isOpen()){window.MMCMenu.close();focusTarget($('options-toggle'),true);}
    else{window.MMCMenu?.open();focusTarget(primaryTarget(keyboardTargets()),true);}
  }
  $('controls-toggle').addEventListener('click',()=>{window.MMCMenu?.close();controls.showModal();});
  $('controls-close').addEventListener('click',()=>controls.close());
  controls.addEventListener('close',()=>{if(keybindDialog?.open)return;if(mouseMode)redraw();else $('options-toggle').focus({preventScroll:true});});
  function keyboardTargets(){
    const root=modal()||offlineModal()||(window.MMCMenu?.isOpen()?$('options-panel'):shell.dataset.scene==='offline-lobby'?shell.querySelector('.mmc-offline-track')??shell:['collection','parts','service','shop','scrutineering','mechanic'].includes(shell.dataset.scene)?$(shell.dataset.scene):shell);
    const targets=[...root.querySelectorAll('button,summary,select,a[href],[role="button"],input[type="range"],input[type="checkbox"],input[type="number"],input[type="text"]')].filter(usable);
    const headerBack=$('universal-back');
    if(root!==shell&&!modal()&&!offlineModal()&&!racing()&&!targets.includes(headerBack)&&usable(headerBack))targets.push(headerBack);
    return targets;
  }
  function primaryTarget(targets){
    const id={login:$('device-play')&&!$('device-play').hidden?'device-play':'google-login',garage:'keys',map:'home','track-map':'track-next-action',scrutineering:'scrutineering-back',collection:'collection-select',parts:'parts-back',service:'service-back',shop:'shop-back'}[shell.dataset.scene];
    return targets.find(el=>el.id===id)||targets.find(el=>el.classList.contains('choice'))||targets[0];
  }
  function navigate(direction,controller=false){
    const choices=keyboardTargets();if(!choices.length)return false;
    const current=document.activeElement;
    if(!choices.includes(current)){focusTarget(primaryTarget(choices),controller);return true;}
    if(controller&&current.closest('#dyno-sliders nav')&&current.id.startsWith('dyno-')&&['ArrowLeft','ArrowRight'].includes(direction)){
      const adjust=current.parentElement.children[direction==='ArrowLeft'?1:2];
      if(adjust&&!adjust.disabled)adjust.click();
      return true;
    }
    if(controller&&current.type==='range'&&(direction==='ArrowLeft'||direction==='ArrowRight')){
      const step=Number(current.step)||1,min=Number(current.min||0),max=Number(current.max||100);
      const next=String(Number(clamp(Number(current.value)+(direction==='ArrowRight'?step:-step),min,max).toFixed(6)));
      if(current.value!==next){current.value=next;current.dispatchEvent(new Event('input',{bubbles:true}));current.dispatchEvent(new Event('change',{bubbles:true}));}
      return true;
    }
    const a=current.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
    let nearest=null,best=Infinity;
    for(const el of choices){if(el===current)continue;const b=el.getBoundingClientRect(),dx=b.left+b.width/2-ax,dy=b.top+b.height/2-ay;
      const forward=direction==='ArrowLeft'?-dx:direction==='ArrowRight'?dx:direction==='ArrowUp'?-dy:dy;
      const across=direction==='ArrowLeft'||direction==='ArrowRight'?Math.abs(dy):Math.abs(dx);
      if(forward<=2)continue;const score=forward+across*3;if(score<best){best=score;nearest=el;}
    }
    if(nearest)focusTarget(nearest,controller);
    else if(controller&&(direction==='ArrowUp'||direction==='ArrowDown')){
      // Continue scrolling the focused (or cursor-pointed) scroll panel at
      // the end of its options. Bumpers stay reserved for racing.
      const selector='[data-parts-scroll], [data-service-scroll], [data-shop-scroll]';
      const scroll=current.closest(selector)||document.elementFromPoint(x,y)?.closest(selector);
      scroll?.scrollBy?.({top:(direction==='ArrowDown'?1:-1)*Math.max(24,(scroll.clientHeight||100)*.25),behavior:'auto'});
    }
    return true;
  }
  // Block the browser selection gesture without cancelling scroll or input.
  for(const name of ['selectstart','contextmenu','dragstart']){
    document.addEventListener(name,e=>e.preventDefault(),true);
  }
  function editable(el){return !!el?.closest('input:not([type="checkbox"]),textarea,select,[contenteditable="true"]');}
  document.addEventListener('keydown',event=>{
    keys.add(event.code||event.key);if(event.isTrusted){hidePointer();clearMenuFocus();}
    if(racing()||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='Escape'&&!event.repeat&&back()){event.preventDefault();event.stopImmediatePropagation();return;}
    if(editable(event.target))return;
    if(event.key==='Tab'&&['collection','parts','service','shop','scrutineering','mechanic'].includes(shell.dataset.scene)&&!modal()){
      const targets=keyboardTargets();if(targets.length){const i=targets.indexOf(document.activeElement),next=i<0?(event.shiftKey?targets.length-1:0):(i+(event.shiftKey?-1:1)+targets.length)%targets.length;targets[next].focus({preventScroll:true});if(['parts','shop','scrutineering'].includes(shell.dataset.scene))targets[next].scrollIntoView?.({block:'nearest',inline:'nearest'});event.preventDefault();return;}
    }
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&navigate(event.key)){event.preventDefault();return;}
    if(event.key==='Enter'&&!event.repeat&&document.activeElement?.type==='checkbox'&&usable(document.activeElement)){
      document.activeElement.click();event.preventDefault();return;
    }
    // Native keyboard activation remains intact for focused controls, including Google's popup.
    if((event.key==='Enter'||event.key===' ')&&!event.repeat&&(!document.activeElement?.matches('button,summary,select,a[href],[role="button"],input[type="range"],input[type="checkbox"]')||!usable(document.activeElement))){
      const target=primaryTarget(keyboardTargets());if(target){target.focus({preventScroll:true});target.click();event.preventDefault();}
    }
  },true);
  document.addEventListener('keyup',event=>keys.delete(event.code||event.key),true);
  document.addEventListener('pointermove',event=>{if(event.isTrusted){x=event.clientX;y=event.clientY;hidePointer();clearMenuFocus();}}, {passive:true});
  document.addEventListener('pointerdown',event=>{if(event.isTrusted){x=event.clientX;y=event.clientY;hidePointer();clearMenuFocus();}}, {passive:true});
  // Do not drop a controller just because the browser has no standard mapping.
  // A compatible raw pad may use different numbered inputs: the monitor and
  // binding capture make that visible rather than silently ignoring it.
  const padHistory=new Map();
  let padError='',lastMonitor=-Infinity;
  function pads(){
    if(typeof navigator.getGamepads!=='function'){padError='Gamepad API unavailable in this browser.';return [];}
    try{padError='';return Array.from(navigator.getGamepads()||[]).filter(p=>p?.connected);}
    catch{padError='The browser did not provide controller access.';return [];}
  }
  const compatible=pad=>pad.mapping==='standard'||(pad.axes?.length>=4&&pad.buttons?.length>=8);
  const snapshot=pad=>({axes:Array.from(pad.axes||[],v=>Number.isFinite(v)?v:0),buttons:Array.from(pad.buttons||[],b=>Number.isFinite(b.value)?b.value:(b.pressed?1:0))});
  const deliberate=(current,prior)=>!!prior&&(current.buttons.some((v,i)=>v>.5&&(prior.buttons[i]||0)<=.5)||current.axes.some((v,i)=>Math.abs(v)>.4&&Math.abs(v-(prior.axes[i]||0))>.32));
  function choosePad(list){
    const options=list.filter(compatible).map(pad=>{
      const current=snapshot(pad),prior=padHistory.get(pad.index);
      return {pad,current,prior,active:deliberate(current,prior)};
    });
    const previous=options.find(entry=>entry.pad.index===activeIndex);
    // A phantom/unused first device must not monopolise MMC. Switch only
    // when another device shows deliberate new button or stick activity.
    const used=options.filter(entry=>entry.active);
    let selected=previous;
    if(!previous?.active&&used.length)selected=used.find(entry=>entry.pad.mapping==='standard')||used[0];
    if(!selected)selected=options.find(entry=>entry.pad.mapping==='standard')||options[0];
    padHistory.clear();
    for(const entry of options)padHistory.set(entry.pad.index,entry.current);
    return selected;
  }
  function monitor(list,entry,now=performance.now(),force=false){
    if(!force&&now-lastMonitor<100)return;
    lastMonitor=now;
    const pad=entry?.pad;
    const name=pad?.id||'Controller '+(pad?.index??0);
    let status,live;
    if(pad){
      status='Connected: '+name+' · '+(pad.mapping==='standard'?'Standard layout':'Raw layout — rebind if buttons differ')+(document.hasFocus()?'':' · Window not focused');
      const input=entry.current;
      const held=input.buttons.map((v,i)=>v>.05?'B'+i+' '+v.toFixed(2):null).filter(Boolean);
      live=(held.length?held.join(' · '):'No buttons held')+' | Axes: '+input.axes.map((v,i)=>i+': '+v.toFixed(2)).join('  ');
    }else if(list.length){
      status='Detected: '+(list[0].id||'Controller')+' · Unsupported input layout';
      live=list[0].buttons.length+' buttons, '+list[0].axes.length+' axes. A two-stick controller layout is required.';
    }else{
      status=padError||'No controller detected';
      live='Tap inside MMC, then press A. If still undetected, use a Gamepad layout for this Steam shortcut.';
    }
    for(const id of ['controller-detection','keybind-controller-detection']){
      const el=$(id);if(el&&el.textContent!==status)el.textContent=status;
    }
    for(const id of ['controller-input-monitor','keybind-input-monitor']){
      const el=$(id);if(el&&el.textContent!==live)el.textContent=live;
    }
  }
  function setActive(entry){
    const mapping=entry.pad.mapping==='standard'?'standard':'raw';
    if(activeMapping!==mapping){activeMapping=mapping;renderBindings();}
    if(activeIndex!==entry.pad.index){navDirection='';navAt=0;clearMenuFocus();}
    activeIndex=entry.pad.index;axes=entry.current.axes;buttons=entry.current.buttons;
  }
  function stop(){
    if(raf)cancelAnimationFrame(raf);raf=0;activeIndex=null;buttons=[];axes=[];navDirection='';navAt=0;padHistory.clear();
    if(activeMapping!==null){activeMapping=null;renderBindings();}
    hidePointer();clearMenuFocus();
  }
  function discover(){
    if(document.hidden||raf)return;
    const list=pads(),entry=choosePad(list);monitor(list,entry,performance.now(),true);
    if(!entry)return;
    setActive(entry);lastFrame=performance.now();raf=requestAnimationFrame(frame);
  }
  // The rollers run inside a shop dialog. Never turn the whole shop into
  // a race scene, or race buttons can leak into menu actions and updates.
  const onRollers=()=>{const d=$('field-task');return d?.open&&d.dataset.job==='dyno'};
  function dynoThrottle(){
    if(!onRollers()||activeIndex===null||document.hidden||!document.hasFocus())return 0;
    return clamp(Number(buttons[bindings.race.throttle])||0,0,1);
  }
  function frame(now){
    raf=0;if(document.hidden){stop();return;}
    const list=pads(),entry=choosePad(list);monitor(list,entry,now);
    if(!entry){stop();monitor(list,null,now,true);return;}
    const previous=entry.prior?.buttons||entry.current.buttons;
    setActive(entry);
    const rising=n=>!(onRollers()&&n===bindings.race.throttle)&&(buttons[n]||0)>.5&&(previous[n]||0)<=.5;
    const dt=clamp((now-lastFrame)/1000,0,.05);lastFrame=now;
    if(!document.hasFocus()||racing()){navDirection='';hidePointer();clearMenuFocus();raf=requestAnimationFrame(frame);return;}
    if(capture){
      hint.remove();
      const index=buttons.slice(0,MAX_BUTTONS).findIndex((_,i)=>rising(i));
      if(index>=0){const {group,action}=capture;capture=null;bindingMessage(assignBinding(group,action,index));}
      raf=requestAnimationFrame(frame);return;
    }
    const nav=stick(axes[bindings.sticks.navigate*2],axes[bindings.sticks.navigate*2+1]);
    const right=stick(axes[bindings.sticks.cursor*2],axes[bindings.sticks.cursor*2+1]);
    let direction='';
    if(Math.max(Math.abs(nav[0]),Math.abs(nav[1]))>.34)
      direction=Math.abs(nav[0])>Math.abs(nav[1])?(nav[0]>0?'ArrowRight':'ArrowLeft'):(nav[1]>0?'ArrowDown':'ArrowUp');
    const tuning=$('dyno-controls')?.open;
    if(tuning||$('dyno')?.open){
      const arrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
      const index=arrows.findIndex((_,i)=>buttons[12+i]>.5&&!(onRollers()&&bindings.race.throttle===12+i));
      if(index>=0)direction=arrows[index];
    }
    if(direction){
      if(direction!==navDirection||now>=navAt){hidePointer();navigate(direction,true);navAt=now+(direction!==navDirection?320:130);}
    }else navAt=0;
    navDirection=direction;
    const dx=right[0]*650,dy=right[1]*650;
    if(dx||dy){clearMenuFocus();mouseMode=true;x+=dx*dt;y+=dy*dt;}
    if(rising(bindings.menu.options)){hidePointer();options();}
    if(rising(bindings.menu.back)){hidePointer();clearMenuFocus();back();}
    if(rising(bindings.menu.accept)){
      hidePointer();
      const choices=keyboardTargets(),target=choices.includes(document.activeElement)?document.activeElement:primaryTarget(choices);
      if(target){focusTarget(target,true);activate(target,false);}
    }
    if(rising(bindings.menu.cursorClick)){
      clearMenuFocus();mouseMode=true;redraw();
      const target=document.elementFromPoint(x,y),outside=target&&outsideMenu(target,x,y);
      if(outside)dismissOutside(outside);else activate(targetAtPoint(),true);
    }
    if(mouseMode)redraw();
    menuHint();
    raf=requestAnimationFrame(frame);
  }
  window.addEventListener('blur',()=>{keys.clear();navDirection='';hidePointer();clearMenuFocus();});
  document.addEventListener('visibilitychange',()=>{keys.clear();if(document.hidden)stop();else discover();});
  window.addEventListener('gamepadconnected',discover);window.addEventListener('gamepaddisconnected',()=>{if(!pads().some(compatible)){stop();discover();}else discover();});
  window.addEventListener('resize',()=>{if(mouseMode&&!racing())redraw();});
  // Future racing systems read named actions, not hardware indices. Triggers
  // keep their analog 0–1 values; all other racing actions are held booleans.
  function raceInputs(){
    const live=racing()&&activeIndex!==null&&document.hasFocus()&&!document.hidden;
    const value=action=>live?clamp(Number(buttons[bindings.race[action]])||0,0,1):0;
    return {steer:live?stick(axes[0],axes[1])[0]:0,throttle:value('throttle'),clutch:value('clutch'),nitrous:value('nitrous')>.5,handbrake:value('handbrake')>.5,upshift:value('upshift')>.5,downshift:value('downshift')>.5,launch:value('launch')>.5,manualBrake:value('manualBrake'),bump:value('bump')>.5,pause:value('pause')>.5};
  }
  window.MMCInput={getState:()=>({keys:[...keys],controller:{index:activeIndex,mapping:activeMapping,axes:[...axes],buttons:[...buttons]},pointer:{x,y,visible:mouseMode},bindings:copyBindings(bindings),dynoThrottle:dynoThrottle(),race:raceInputs()}),isBusy:()=>!racing()&&(!!capture||(buttons[bindings.menu.accept]||0)>.5||(buttons[bindings.menu.cursorClick]||0)>.5||!!navDirection)};
  setInterval(discover,DISCOVER_MS);discover();
})();
