// Original MMC top-of-race-screen control. It latches once, as a real
// release handle does, and reflects authoritative automatic deployment.
// Host race adapter calls consumeDeploy() on the fixed simulation tick.
// No controller key is chosen until the owner maps this separate action.
export function chuteLeverView({active,system,state,queued=false}){
 const fitted=(system?.chutes.length??0)>0;
 const pulled=Boolean(state?.leverPulled)||queued===true;
 return {visible:active===true&&fitted,pulled,enabled:active===true&&fitted&&!pulled,automatic:state?.releaseSource==='automatic'};
}
export function createChuteLever(host,initial={}){
 const doc=host.ownerDocument;
 const root=doc.createElement('section');root.className='mmc-chute-control';
 const button=doc.createElement('button');button.type='button';button.className='mmc-chute-lever';button.setAttribute('aria-label','Release parachute');
 const handle=doc.createElement('span');handle.className='mmc-chute-handle';handle.setAttribute('aria-hidden','true');
 const label=doc.createElement('span');label.className='mmc-chute-label';label.textContent='CHUTE';
 button.append(handle);root.append(button,label);host.append(root);
 let context={...initial},queued=false,pending=false;
 function refresh(){
  const v=chuteLeverView({...context,queued:queued||pending});
  root.hidden=!v.visible;button.disabled=!v.enabled;button.setAttribute('aria-pressed',String(v.pulled));
  button.dataset.pulled=String(v.pulled);label.textContent=v.automatic?'CHUTE • AUTO':'CHUTE';
 }
 function release(){if(chuteLeverView({...context,queued:queued||pending}).enabled){queued=true;refresh();}}
 button.addEventListener('click',release);
 refresh();
 return {update(next){
  const old=context;context={...context,...next};
  if(!context.active||old.runId!==context.runId||old.system!==context.system){queued=false;pending=false;}
  if(context.state?.leverPulled){queued=false;pending=false;}
  refresh();
 },requestDeploy:release,consumeDeploy(){const command=queued;queued=false;pending=command||pending;refresh();return command;},
 destroy(){queued=false;pending=false;button.removeEventListener('click',release);root.remove();}};
}
