// Original MMC low-profile development HUD. Does not drive the vehicle,
// change race state, or create a new approved full-screen artwork style.
function node(tag,cls,text){
 const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;
}
export function mountStagingPopup(parent){
 const panel=node('aside','mmc-staging-popup'),title=node('div','mmc-staging-title','STAGING');
 panel.setAttribute('aria-label','Front wheel staging position');
 const canvas=node('canvas','mmc-staging-canvas');canvas.width=320;canvas.height=120;canvas.setAttribute('aria-hidden','true');
 const indicators=node('div','mmc-staging-indicators'),pre=node('span','mmc-stage-lamp','PRE-STAGE'),stage=node('span','mmc-stage-lamp','STAGE');
 const clock=node('div','mmc-staging-clock'),status=node('div','mmc-staging-status');
 status.setAttribute('aria-live','polite');indicators.append(pre,stage);panel.append(title,canvas,indicators,clock,status);parent.append(panel);
 const ctx=canvas.getContext('2d');
 const update=(view)=>{
  panel.hidden=!view?.stagingPopup;if(panel.hidden)return;
  const tree=view.tree,geometry=view.geometry;
  pre.classList.toggle('on',tree.preStage);stage.classList.toggle('on',tree.stage);
  clock.hidden=tree.stagingSeconds===null;
  if(!clock.hidden)clock.textContent='STAGE IN '+Math.max(0,tree.stagingSeconds).toFixed(1)+'s';
  const message=tree.deepStage?'DEEP STAGED':tree.stage?'STAGED':tree.preStage?'PRE-STAGED':'APPROACH';
  if(status.textContent!==message)status.textContent=message;
  if(!ctx||!geometry)return;
  const w=canvas.width,h=canvas.height,ground=99;
  const g=geometry.frontLeft,other=geometry.frontRight;
  const low=Math.min(view.preStageM-.5,g.centerM-g.radiusM-.06,other.centerM-other.radiusM-.06);
  const high=Math.max(view.stageM+.38,g.centerM+g.radiusM+.06,other.centerM+other.radiusM+.06);
  const scale=Math.min((w-26)/(high-low),(ground-15)/Math.max(g.hubHeightM+g.radiusM,other.hubHeightM+other.radiusM,.1));
  const x=m=>13+(m-low)*scale,y=m=>ground-m*scale;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#141b24';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#b3b8bd';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(8,ground);ctx.lineTo(w-8,ground);ctx.stroke();
  // Both front wheels share the same side projection. If yaw offsets
  // their centers, show the far wheel outline separately.
  function wheel(d,far){
   ctx.beginPath();ctx.arc(x(d.centerM),y(d.hubHeightM),Math.max(1,d.radiusM*scale),0,Math.PI*2);
   ctx.fillStyle=far?'#292e34':'#101216';ctx.fill();ctx.strokeStyle=far?'#8293a6':'#d6d9df';ctx.lineWidth=far?1:2;ctx.stroke();
   ctx.beginPath();ctx.arc(x(d.centerM),y(d.hubHeightM),Math.max(1,d.radiusM*scale*.58),0,Math.PI*2);ctx.fillStyle=far?'#526071':'#85919d';ctx.fill();ctx.strokeStyle='#27333d';ctx.stroke();
  }
  wheel(other,true);wheel(g,false);
  // Draw actual sensor positions and their beam height. The vertical
  // guides visually indicate downtrack positions; the dots indicate the
  // horizontal beam's elevation in the side-on projection.
  for(const [distance,active,label] of [[view.preStageM,tree.preStage,'PRE'],[view.stageM,tree.stage,'STG']]){
   const xx=x(distance),yy=y(view.beamHeightM);ctx.strokeStyle=active?'#ffce56':'#627c98';ctx.lineWidth=2;ctx.setLineDash([4,4]);
   ctx.beginPath();ctx.moveTo(xx,17);ctx.lineTo(xx,ground);ctx.stroke();ctx.setLineDash([]);
   ctx.fillStyle=active?'#ffce56':'#9eafc0';ctx.beginPath();ctx.arc(xx,yy,3,0,Math.PI*2);ctx.fill();
   ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(label,xx,12);
  }
 };
 panel.hidden=true;return {update,destroy(){panel.remove();}};
}
export function mountRaceLobby(parent,{onJoin,onLeave,onLaneChoice,raceCallAudio,mountSpectator}){
 const root=node('section','mmc-race-lobby'),header=node('h2','mmc-lobby-title','Race Lobby'),active=node('p','mmc-lobby-active'),list=node('ol','mmc-queue-list');
 const spectator=node('div','mmc-spectator-view');spectator.hidden=true;const spectatorRenderer=mountSpectator?.(spectator);
 const position=node('p','mmc-lobby-position'),actions=node('div','mmc-lobby-actions'),join=node('button','mmc-lobby-button','Join queue'),leave=node('button','mmc-lobby-button','Leave queue');
 join.type=leave.type='button';join.onclick=()=>{raceCallAudio?.unlock();onJoin();};leave.onclick=()=>onLeave();actions.append(join,leave);
 const choice=node('div','mmc-lane-choice'),choiceTitle=node('h3','','Choose lane');choice.append(choiceTitle);
 let currentMatch=null,choicePending=false;
 for(const [key,title] of [['left','Left'],['right','Right'],['coin','Flip Coin']]){
  const button=node('button','mmc-lobby-button',title);button.type='button';
  button.onclick=()=>{if(currentMatch&&choicePending){choicePending=false;for(const b of choice.querySelectorAll('button'))b.disabled=true;onLaneChoice({matchId:currentMatch,choice:key});}};
  choice.append(button);
 }
 root.append(header,active,spectator,list,position,actions,choice);root.addEventListener('pointerdown',()=>raceCallAudio?.unlock());root.addEventListener('keydown',()=>raceCallAudio?.unlock());parent.append(root);
 function update(view,frame=null){
  raceCallAudio?.observe(view);
  // The called driver leaves spectator mode before lane-choice appears.
  const watch=!!view.spectatingMatchId&&!view.matchId;
  spectator.hidden=!watch||!spectatorRenderer;
  spectatorRenderer?.update(watch&&frame?.matchId===view.spectatingMatchId?frame:null);
  list.replaceChildren(...view.waiting.map(e=>node('li','',e.driverName)));
  active.textContent=view.activeDrivers.length?view.activeDrivers.join(' vs ')+' — '+(view.activeStatus==='racing'?'On track':view.activeStatus==='spawning'?'Called to stage':'Choosing lanes'):'Track available';
  position.textContent=view.chooseLane?'Your race is called':view.waitingForOpponentChoice?'Waiting for opponent’s lane choice':view.assignedLane?'Assigned lane: '+view.assignedLane:view.position!==null?'Queue position: '+view.position:'Not in queue';
  join.hidden=view.position!==null||!!view.matchId;leave.hidden=view.position===null&&!view.chooseLane&&!view.waitingForOpponentChoice;
  choice.hidden=!view.chooseLane;currentMatch=view.matchId;choicePending=view.chooseLane;
  for(const b of choice.querySelectorAll('button'))b.disabled=!choicePending;
 }
 return {update,destroy(){spectatorRenderer?.destroy?.();root.remove();}};
}
