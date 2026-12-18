import {LOBBY_CHAT_MAX_LENGTH} from './race-lobby-room.mjs';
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
// Multiplayer only. Use MMC's shared non-racing header in the caller.
// Independent panels let the race remain visible while reading or chatting.
export function mountRaceLobby(parent,{onJoin,onLeave,onLaneChoice,onSendChat,raceCallAudio,mountSpectator}){
 const root=node('section','mmc-race-lobby');
 const main=node('div','mmc-lobby-main'),sidebar=node('aside','mmc-lobby-sidebar');
 const watchPanel=node('section','mmc-lobby-panel mmc-lobby-watch'),watchTitle=node('h2','mmc-lobby-title','Live race'),active=node('p','mmc-lobby-active');
 const spectator=node('div','mmc-spectator-view'),empty=node('p','mmc-watch-empty','Waiting for the next race');
 const spectatorRenderer=mountSpectator?.(spectator);
 watchPanel.append(watchTitle,active,spectator,empty);
 const queuePanel=node('section','mmc-lobby-panel mmc-lobby-queue'),queueTitle=node('h2','mmc-lobby-title','Race queue'),list=node('ol','mmc-queue-list');
 const queueEmpty=node('p','mmc-lobby-empty','Queue is empty');
 const position=node('p','mmc-lobby-position'),actions=node('div','mmc-lobby-actions'),join=node('button','mmc-lobby-button','Join queue'),leave=node('button','mmc-lobby-button','Leave queue');
 position.setAttribute('aria-live','polite');
 join.type=leave.type='button';join.onclick=()=>{raceCallAudio?.unlock();onJoin();};leave.onclick=()=>onLeave();actions.append(join,leave);
 const choice=node('div','mmc-lane-choice'),choiceTitle=node('h3','','Your race is called — choose lane');choice.append(choiceTitle);
 let currentMatch=null,choicePending=false,pendingChoiceMatch=null,priorQueueKey=null,priorRosterKey=null;
 for(const [key,title] of [['left','Left'],['right','Right'],['coin','Flip Coin']]){
  const button=node('button','mmc-lobby-button',title);button.type='button';
  button.onclick=async ()=>{
   if(!currentMatch||!choicePending)return;
   const matchId=currentMatch;pendingChoiceMatch=matchId;choicePending=false;
   for(const b of choice.querySelectorAll('button'))b.disabled=true;
   try{await onLaneChoice({matchId,choice:key});}
   catch{if(currentMatch===matchId&&pendingChoiceMatch===matchId){pendingChoiceMatch=null;choicePending=true;for(const b of choice.querySelectorAll('button'))b.disabled=false;}}
  };
  choice.append(button);
 }
 queuePanel.append(queueTitle,position,list,queueEmpty,actions,choice);
 const rosterPanel=node('section','mmc-lobby-panel mmc-lobby-roster'),rosterTitle=node('h2','mmc-lobby-title','Drivers'),roster=node('ul','mmc-driver-list');
 rosterPanel.append(rosterTitle,roster);
 const chatPanel=node('section','mmc-lobby-panel mmc-lobby-chat'),chatTitle=node('h2','mmc-lobby-title','Lobby chat'),chat=node('div','mmc-chat-log');
 chat.setAttribute('role','log');chat.setAttribute('aria-live','polite');chat.setAttribute('aria-label','Lobby messages');chat.tabIndex=0;
 const chatEmpty=node('p','mmc-lobby-empty','No messages yet');
 const form=node('form','mmc-chat-form'),input=node('input','mmc-chat-input'),send=node('button','mmc-lobby-button','Send'),error=node('div','mmc-chat-error');
 input.type='text';input.maxLength=LOBBY_CHAT_MAX_LENGTH;input.placeholder='Type a message…';input.setAttribute('aria-label','Chat message');input.autocomplete='off';
 send.type='submit';error.setAttribute('role','status');form.append(input,send);chatPanel.append(chatTitle,chat,chatEmpty,form,error);
 let canChat=false,sending=false,disposed=false,lastMessageId=null,priorChatIds='';
 const chatState=()=>{input.disabled=!canChat;send.disabled=!canChat||sending||!input.value.trim();};
 input.addEventListener('input',chatState);
 form.addEventListener('submit',async e=>{
  e.preventDefault();raceCallAudio?.unlock();
  if(!canChat||sending||!input.value.trim())return;
  const submitted=input.value; sending=true;error.textContent='';chatState();
  try{
   await onSendChat(submitted.trim());
   if(!disposed&&input.value===submitted)input.value='';
  }catch(e){if(!disposed)error.textContent=e instanceof Error?e.message:'Message could not be sent';}
  finally{sending=false;if(!disposed)chatState();}
 });
 main.append(watchPanel,chatPanel);sidebar.append(queuePanel,rosterPanel);root.append(main,sidebar);root.addEventListener('pointerdown',()=>raceCallAudio?.unlock());root.addEventListener('keydown',()=>raceCallAudio?.unlock());parent.append(root);
 function update(view,frame=null){
  if(!Array.isArray(view.roster)||!Array.isArray(view.chat))throw new RangeError('Multiplayer room view required');
  raceCallAudio?.observe(view);
  // The called driver leaves spectator mode before lane-choice appears.
  const watch=!!view.spectatingMatchId&&!view.matchId;
  const actualFrame=watch&&frame?.matchId===view.spectatingMatchId?frame:null;
  spectator.hidden=!actualFrame||!spectatorRenderer;
  empty.hidden=!spectator.hidden;
  empty.textContent=view.chooseLane?'Your race is called':watch?'Waiting for the live race feed':view.matchId?'Preparing your race':'Waiting for the next race';
  spectatorRenderer?.update(actualFrame);
  const queueKey=JSON.stringify([view.waiting,view.position]);
  if(queueKey!==priorQueueKey){priorQueueKey=queueKey;list.replaceChildren(...view.waiting.map(e=>{
   const item=node('li','mmc-queue-entry');
   const name=node('span','mmc-queue-name',e.driverName),format=node('span','mmc-driver-status',e.format==='heads-up'?'Heads-up':'Bracket');
   if(e.position===view.position)item.classList.add('is-own');
   item.append(name,format);return item;
  }));}
  queueEmpty.hidden=view.waiting.length>0;
  active.textContent=view.activeDrivers.length?view.activeDrivers.join(' vs ')+' — '+(view.activeStatus==='racing'?'On track':view.activeStatus==='spawning'?'Called to stage':'Choosing lanes'):'Track available';
  position.textContent=view.chooseLane?'Your race is called':view.waitingForOpponentChoice?'Waiting for opponent’s lane choice':view.assignedLane?'Assigned lane: '+view.assignedLane:view.position!==null?'Queue position: '+view.position:view.callCancelled?(view.callCancelled.missedCall?'Race call missed — rejoin queue (SC penalty)':'Opponent missed race call — rejoin queue'):'Not in queue';
  choiceTitle.textContent='Your race is called — choose lane'+(Number.isSafeInteger(view.laneChoiceSeconds)?' ('+view.laneChoiceSeconds+'s)':'');
  join.hidden=view.position!==null||!!view.matchId;leave.hidden=view.position===null&&!view.chooseLane&&!view.waitingForOpponentChoice;
  choice.hidden=!view.chooseLane;currentMatch=view.matchId;
  if(!view.chooseLane||pendingChoiceMatch!==currentMatch)pendingChoiceMatch=null;
  choicePending=view.chooseLane&&pendingChoiceMatch===null;
  for(const b of choice.querySelectorAll('button'))b.disabled=!choicePending;
  rosterTitle.textContent='Drivers ('+view.roster.length+')';
  const rosterKey=JSON.stringify(view.roster);
  if(rosterKey!==priorRosterKey){priorRosterKey=rosterKey;roster.replaceChildren(...view.roster.map(m=>{
   const entry=node('li','mmc-driver-entry'),name=node('span','mmc-driver-name',m.driverName+(m.own?' (you)':''));
   if(m.own)entry.classList.add('is-own');
   entry.append(name,node('span','mmc-driver-status',m.status));return entry;
  }));}
  // Do not rebuild the chat log on every spectator physics frame. Preserve
  // a reader's scroll position; only auto-follow if already at the bottom.
  const ids=view.chat.map(m=>m.id).join(',');
  if(ids!==priorChatIds){
   const atBottom=lastMessageId===null||chat.scrollHeight-chat.scrollTop-chat.clientHeight<24;
   chat.replaceChildren(...view.chat.map(m=>{
    const message=node('p','mmc-chat-message'),author=node('strong','mmc-chat-author',m.driverName+': ');
    message.append(author,document.createTextNode(m.text));return message;
   }));
   priorChatIds=ids;lastMessageId=view.chat.at(-1)?.id??null;
   if(atBottom)chat.scrollTop=chat.scrollHeight;
  }
  chatEmpty.hidden=view.chat.length>0;canChat=!!view.canChat&&typeof onSendChat==='function';chatState();
 }
 chatState();
 return {update,destroy(){disposed=true;spectatorRenderer?.destroy?.();root.remove();}};
}
