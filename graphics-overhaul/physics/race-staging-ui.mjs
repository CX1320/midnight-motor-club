import {validRaceStake,MAX_RACE_WAGER_CASH} from './race-queue.mjs';
import {LOBBY_CHAT_MAX_LENGTH,normalizeLobbyChat} from './race-lobby-room.mjs';
import {createChatMutes,localChatMuteStore} from './chat-mutes.mjs';
import {driverAvatarKey,validateDriverAvatarUpload,DRIVER_AVATAR_ACCEPT} from './driver-avatar.mjs';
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
  const stageSeconds=tree.stagingSeconds??tree.startStagingSeconds??null;
  clock.hidden=stageSeconds===null;
  if(!clock.hidden)clock.textContent=(tree.stagingSeconds!=null?'STAGE IN ':'START MOVING IN ')+Math.max(0,stageSeconds).toFixed(1)+'s';
  const message=tree.overshotStage?'REVERSE TO RE-STAGE':tree.deepStage?'DEEP STAGED':tree.stage?'STAGED':tree.preStage?'PRE-STAGED':'APPROACH';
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
export function mountRaceLobby(parent,{onJoin,onLeave,onLaneChoice,onSendChat,raceCallAudio,mountSpectator,onInspectDriver,onChallenge,onAnswerChallenge,onRematch,renderWinnerCar,avatarUrlForKey,onUploadAvatar,chatMuteStore,viewerAccountId,onChatAttempt}){
 const root=node('section','mmc-race-lobby');
 const main=node('div','mmc-lobby-main'),sidebar=node('aside','mmc-lobby-sidebar');
 const watchPanel=node('section','mmc-lobby-panel mmc-lobby-watch'),watchTitle=node('h2','mmc-lobby-title','Race view'),active=node('p','mmc-lobby-active');
 const spectator=node('div','mmc-spectator-view'),empty=node('p','mmc-watch-empty','Waiting for the next race');
 const spectatorRenderer=mountSpectator?.(spectator);
 const activeProfiles=node('div','mmc-active-profiles'),viewport=node('div','mmc-race-viewport'),resultsPane=node('section','mmc-race-results');
 resultsPane.hidden=true;
 viewport.append(spectator,empty,resultsPane);
 watchPanel.append(watchTitle,active,activeProfiles,viewport);
 let seenResultIds=new Set(),currentResult=null,resultActions=null,lastView=null,lastFrame=null,activeProfileKey=null;
 function closeResults(){
  currentResult=null;resultActions?.destroy();resultActions=null;resultsPane.replaceChildren();resultsPane.hidden=true;
 }
 function renderWatch(){
  if(!lastView)return;
  const watch=!!lastView.spectatingMatchId&&!lastView.matchId;
  const actualFrame=watch&&lastFrame?.matchId===lastView.spectatingMatchId?lastFrame:null;
  spectator.hidden=!!currentResult||!actualFrame||!spectatorRenderer;
  empty.hidden=!!currentResult||!spectator.hidden;
  resultsPane.hidden=!currentResult;
  empty.textContent=lastView.chooseLane?'Your race is called':watch?'Waiting for the live race feed':lastView.matchId?'Preparing your race':'Waiting for the next race';
  spectatorRenderer?.update(currentResult?null:actualFrame);
 }
 function avatar(driver){
  const label=driver.driverName??'Driver',fallback=node('span','mmc-driver-avatar',label.slice(0,2).toUpperCase());
  fallback.setAttribute('aria-hidden','true');
  const key=driverAvatarKey(driver.avatarKey),src=key&&avatarUrlForKey?.(key);
  if(typeof src!=='string'||!src)return fallback;
  const img=node('img','mmc-driver-avatar');img.alt='';img.src=src;img.referrerPolicy='no-referrer';
  const holder=node('span','mmc-avatar-holder');holder.append(img,fallback);fallback.hidden=true;
  img.addEventListener('error',()=>{img.hidden=true;fallback.hidden=false;});return holder;
 }
 function displayResults(result){
  currentResult=result;seenResultIds.add(result.resultId);
  const winner=result.lanes.find(l=>l.laneId===result.winnerLaneId);
  const wagerWinner=result.lanes.find(l=>l.laneId===result.wagerWinnerLaneId);
  const header=node('h3','mmc-result-heading',winner?winner.driverName+' wins':result.lanes.every(l=>l.dq)?'Both drivers disqualified':'No official winner');
  const summary=node('div','mmc-result-summary'),car=node('div','mmc-result-car'),details=node('div','mmc-result-details');
  if(winner){
   const portrait=node('div','mmc-result-profile');portrait.append(avatar(lastView.roster.find(r=>r.driverName===winner.driverName)??winner),node('strong','',winner.driverName));car.append(portrait);
   if(renderWinnerCar)renderWinnerCar(car,{modelName:winner.modelName,plate:winner.plate});
   car.append(node('p','',winner.modelName+' · '+winner.plate));
  }else if(wagerWinner)car.append(node('p','','Wager winner: '+wagerWinner.driverName));
  else car.append(node('p','','Wager refunded'));
  const table=node('table','mmc-result-table'),head=node('tr','');
  for(const label of ['Driver','RT','ET','MPH'])head.append(node('th','',label));table.append(head);
  const time=(v,d)=>Number.isFinite(v)?v.toFixed(d):'—';
  for(const l of result.lanes){
   const row=node('tr',l.dq?'mmc-result-dq':l.laneId===result.winnerLaneId?'mmc-result-win':'');
   row.append(node('td','',l.driverName+(l.dq?' · DQ':!l.finished?' · DNF':l.breakout?' · Breakout':'')),node('td','',time(l.rtS,3)),node('td','',time(l.etS,3)),node('td','',time(l.trapMph,2)));table.append(row);
   if(l.dq||l.requiresRecheck){const reason=node('tr','mmc-result-dq'),cell=node('td','',[...l.fouls,l.requiresRecheck?'Repair and recheck required':''].filter(Boolean).join(' · '));cell.colSpan=4;reason.append(cell);table.append(reason);}
  }
  const signed=(v,prefix='')=>(v<0?'−':'+')+prefix+Math.abs(v).toLocaleString('en-AU');
  details.append(table,node('p','mmc-result-money','Cash '+signed(result.personal.netCashChange,'$')+' · SC '+signed(result.personal.scChange)),node('p','mmc-result-prize','Track prize $'+result.personal.trackPrizeCash.toLocaleString('en-AU')));
  summary.append(car,details);resultsPane.replaceChildren(header,summary);
  resultActions=mountMultiplayerTimeSlipActions(resultsPane,{onRematch,onReturnToLobby(){closeResults();renderWatch();}});
  resultActions.update(result.rematch&&typeof onRematch==='function'?result.rematch:null);
 }

 const queuePanel=node('section','mmc-lobby-panel mmc-lobby-queue'),queueTitle=node('h2','mmc-lobby-title','Race queue'),list=node('ol','mmc-queue-list');
 const queueEmpty=node('p','mmc-lobby-empty','Queue is empty');
 const position=node('p','mmc-lobby-position'),actions=node('div','mmc-lobby-actions'),join=node('button','mmc-lobby-button','Join queue'),leave=node('button','mmc-lobby-button','Leave queue');
 position.setAttribute('aria-live','polite');
 const wagerLabel=node('label','mmc-wager-label','Cash wager ($)'),wager=node('input','mmc-lobby-wager'),queueError=node('div','mmc-chat-error');
 wager.type='number';wager.min='0';wager.max=String(MAX_RACE_WAGER_CASH);wager.step='1';wager.value='0';wager.setAttribute('aria-label','Cash wager in game dollars');
 wagerLabel.append(wager);queueError.setAttribute('role','status');
 let joining=false,queued=false,challengeOnly=false,availableFormats=['heads-up'];
 const refreshJoin=()=>{join.disabled=joining||queued||challengeOnly||wager.value.trim()===''||!validRaceStake(Number(wager.value));};
 wager.addEventListener('input',refreshJoin);
 join.type=leave.type='button';join.onclick=async()=>{
  if(joining||queued||challengeOnly||wager.value.trim()===''||!validRaceStake(Number(wager.value)))return;
  raceCallAudio?.unlock();joining=true;queueError.textContent='';refreshJoin();
  try{await onJoin({stakeCash:Number(wager.value)});}
  catch(e){queueError.textContent=e instanceof Error?e.message:'Unable to join queue';}
  finally{joining=false;refreshJoin();}
 };leave.onclick=()=>onLeave();actions.append(wagerLabel,join,leave,queueError);refreshJoin();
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
 const challengePanel=node('section','mmc-challenge-panel'),challengeTitle=node('h3','','Driver profile'),profileCard=node('div','mmc-driver-profile'),openChallenge=node('button','mmc-lobby-button','Challenge'),challengeForm=node('div','mmc-challenge-form'),carLabel=node('label','','Opponent car'),targetCar=node('select','mmc-challenge-car'),raceTypeLabel=node('label','','Race type'),raceType=node('select','mmc-challenge-format'),betLabel=node('label','','Cash wager ($)'),bet=node('input','mmc-lobby-wager'),sendChallenge=node('button','mmc-lobby-button','Send challenge'),cancelChallenge=node('button','mmc-lobby-button','Close'),challengeStatus=node('p','mmc-chat-error'),pendingChallenges=node('div','mmc-pending-challenges');
 challengePanel.hidden=true;challengeForm.hidden=true;
 bet.type='number';bet.min='0';bet.max=String(MAX_RACE_WAGER_CASH);bet.step='1';bet.value='0';
 carLabel.append(targetCar);raceTypeLabel.append(raceType);betLabel.append(bet);
 challengeForm.append(carLabel,raceTypeLabel,betLabel,sendChallenge);
 challengePanel.append(challengeTitle,profileCard,openChallenge,challengeForm,challengeStatus,cancelChallenge);
 const avatarForm=node('div','mmc-avatar-form'),avatarLabel=node('label','','Your profile picture'),avatarInput=node('input','mmc-avatar-input'),avatarStatus=node('p','mmc-avatar-status');
 avatarInput.type='file';avatarInput.accept=DRIVER_AVATAR_ACCEPT;
 avatarLabel.append(avatarInput);avatarForm.append(avatarLabel,avatarStatus);avatarForm.hidden=typeof onUploadAvatar!=='function';
 avatarStatus.setAttribute('role','status');
 avatarInput.addEventListener('change',async()=>{
  if(!avatarInput.files?.length||avatarInput.disabled)return;
  try{const file=validateDriverAvatarUpload(avatarInput.files[0]);avatarInput.disabled=true;avatarStatus.textContent='Uploading…';await onUploadAvatar(file);avatarStatus.textContent='Profile picture updated';}
  catch(e){avatarStatus.textContent=e instanceof Error?e.message:'Upload failed';}
  finally{avatarInput.value='';avatarInput.disabled=false;}
 });
 rosterPanel.append(rosterTitle,roster,avatarForm,pendingChallenges,challengePanel);
 let targetName=null,challengeRequest=0,challengeSending=false,challengeListKey=null,profileViewKey=null;
 const closeChallenge=()=>{challengeRequest++;targetName=null;profileViewKey=null;challengePanel.hidden=true;challengeForm.hidden=true;challengeStatus.textContent='';};
 cancelChallenge.onclick=closeChallenge;
 const refreshChallenge=()=>{sendChallenge.disabled=challengeSending||!targetCar.value||!raceType.value||bet.value.trim()===''||!validRaceStake(Number(bet.value));};
 targetCar.addEventListener('change',refreshChallenge);raceType.addEventListener('change',refreshChallenge);bet.addEventListener('input',refreshChallenge);
 const renderDriverProfile=()=>{
  const target=lastView?.roster.find(r=>r.driverName===targetName);
  if(!target){closeChallenge();return;}
  const key=JSON.stringify([target.driverName,target.avatarKey,target.streetCred]);
  if(profileViewKey!==key){profileViewKey=key;profileCard.replaceChildren(avatar(target),node('strong','',target.driverName),node('p','mmc-profile-sc','SC '+(Number.isSafeInteger(target.streetCred)?target.streetCred.toLocaleString('en-AU'):'—')));}
  openChallenge.hidden=target.own||challengeForm.hidden===false||!challengeOnly||typeof onInspectDriver!=='function'||typeof onChallenge!=='function';
  openChallenge.disabled=queued;
 };
 const showDriver=name=>{closeChallenge();targetName=name;challengePanel.hidden=false;challengeTitle.textContent='Driver profile';renderDriverProfile();};
 function profileButton(driver,content,cls){
  const button=node('button',cls);button.type='button';button.setAttribute('aria-label','View '+driver.driverName+' profile');button.append(content);button.onclick=()=>showDriver(driver.driverName);return button;
 }
 openChallenge.onclick=async()=>{
  if(!targetName||queued||openChallenge.hidden||typeof onInspectDriver!=='function')return;
  const request=++challengeRequest;openChallenge.disabled=true;challengeStatus.textContent='Loading cars…';
  try{
   const cars=await onInspectDriver({driverName:targetName});
   if(request!==challengeRequest)return;
   if(!Array.isArray(cars))throw new Error('Unable to load owned cars');
   const options=cars.map(c=>{const o=node('option','',c.modelName+' · '+c.plate+(c.safetyLocked?' (repair and recheck)':''));o.value=c.plate;o.disabled=!!c.safetyLocked;return o;});
   targetCar.replaceChildren(...options);targetCar.value=cars.find(c=>!c.safetyLocked)?.plate??'';
   raceType.replaceChildren(...availableFormats.map(f=>{const o=node('option','',f==='heads-up'?'Heads-up':'Bracket');o.value=f;return o;}));raceType.value=availableFormats[0]??'';
   challengeForm.hidden=false;openChallenge.hidden=true;challengeStatus.textContent=targetCar.value?'':'No eligible cars';refreshChallenge();
  }catch(e){if(request===challengeRequest)challengeStatus.textContent=e instanceof Error?e.message:'Unable to load owned cars';}
  finally{if(request===challengeRequest)openChallenge.disabled=queued;}
 };
 sendChallenge.onclick=async()=>{
  if(!targetName||queued||challengeSending||!targetCar.value||!raceType.value||bet.value.trim()===''||!validRaceStake(Number(bet.value))||typeof onChallenge!=='function')return;
  challengeSending=true;refreshChallenge();
  try{await onChallenge({targetDriverName:targetName,opponentPlate:targetCar.value,format:raceType.value,stakeCash:Number(bet.value)});closeChallenge();}
  catch(e){challengeStatus.textContent=e instanceof Error?e.message:'Unable to send challenge';}
  finally{challengeSending=false;refreshChallenge();}
 };
 const chatPanel=node('section','mmc-lobby-panel mmc-lobby-chat'),chatTitle=node('h2','mmc-lobby-title','Lobby chat'),chat=node('div','mmc-chat-log');
 chat.setAttribute('role','log');chat.setAttribute('aria-live','polite');chat.setAttribute('aria-label','Lobby messages');chat.tabIndex=0;
 const chatEmpty=node('p','mmc-lobby-empty','No messages yet');
 let store=chatMuteStore;
 if(!store&&viewerAccountId){try{if(globalThis.localStorage)store=localChatMuteStore(globalThis.localStorage,viewerAccountId);}catch{/* Browser storage unavailable; session mutes remain. */}}
 const chatMutes=createChatMutes(store);
 const chatActions=node('div','mmc-chat-mute-actions'),selectedSender=node('strong',''),muteButton=node('button','mmc-lobby-button','Mute'),cancelMute=node('button','mmc-lobby-button','Close');
 const mutedToggle=node('button','mmc-muted-toggle','Muted drivers'),mutedList=node('div','mmc-muted-list');
 chatActions.hidden=true;mutedToggle.hidden=true;mutedList.hidden=true;muteButton.type=cancelMute.type=mutedToggle.type='button';
 chatActions.append(selectedSender,muteButton,cancelMute);
 let muteTarget=null,mutedExpanded=false,mutedListKey='';
 const ownName=()=>lastView?.roster.find(d=>d.own)?.driverName;
 function closeMute(){muteTarget=null;chatActions.hidden=true;}
 cancelMute.onclick=closeMute;
 muteButton.onclick=()=>{
  if(!muteTarget||!lastView)return;
  chatMutes.setMuted(muteTarget,true,lastView.chat,ownName());closeMute();renderChat();
 };
 mutedToggle.onclick=()=>{mutedExpanded=!mutedExpanded;renderMutedDrivers();};
 function renderMutedDrivers(){
  const names=chatMutes.mutedDrivers(),key=JSON.stringify(names);
  mutedToggle.hidden=names.length===0;mutedToggle.textContent='Muted drivers ('+names.length+')';
  mutedList.hidden=!mutedExpanded||!names.length;
  mutedToggle.setAttribute('aria-expanded',String(!mutedList.hidden));
  if(key!==mutedListKey){
   mutedListKey=key;mutedList.replaceChildren(...names.map(name=>{
    const row=node('div','mmc-muted-driver'),unmute=node('button','mmc-lobby-button','Unmute');
    unmute.type='button';unmute.setAttribute('aria-label','Unmute '+name);
    unmute.onclick=()=>{chatMutes.setMuted(name,false,lastView?.chat??[],ownName());renderChat();};
    row.append(node('span','',name),unmute);return row;
   }));
  }
 }
 function renderChat(){
  if(!lastView)return;
  const visible=chatMutes.visible(lastView.chat),own=ownName()?.toLowerCase();
  // No DOM re-render on physics frames or hidden messages arriving.
  const ids=JSON.stringify(visible.map(m=>[m.id,m.nowMs,m.paidMember===true]));
  if(ids!==priorChatIds){
   const atBottom=lastMessageId===null||chat.scrollHeight-chat.scrollTop-chat.clientHeight<24;
   chat.replaceChildren(...visible.map(m=>{
    const mine=m.driverName.toLowerCase()===own;
    const message=node(mine?'p':'button','mmc-chat-message'+(mine?'':' mmc-chat-select')),author=node('strong','mmc-chat-author'+(m.paidMember===true?' is-paid-member':''),m.driverName+': ');
    if(!mine){message.type='button';message.onclick=()=>{muteTarget=m.driverName;selectedSender.textContent=m.driverName;chatActions.hidden=false;};}
    message.append(author,document.createTextNode(m.text));return message;
   }));
   priorChatIds=ids;lastMessageId=visible.at(-1)?.id??null;
   if(atBottom)chat.scrollTop=chat.scrollHeight;
  }
  chatEmpty.hidden=visible.length>0;chatEmpty.textContent=lastView.chat.length?'No visible messages':'No messages yet';
  renderMutedDrivers();
 }

 const form=node('form','mmc-chat-form'),input=node('input','mmc-chat-input'),send=node('button','mmc-lobby-button','Send'),error=node('div','mmc-chat-error');
 input.type='text';input.maxLength=LOBBY_CHAT_MAX_LENGTH;input.placeholder='Type a message…';input.setAttribute('aria-label','Chat message');input.autocomplete='off';
 send.type='submit';error.setAttribute('role','status');form.append(input,send);chatPanel.append(chatTitle,chat,chatEmpty,chatActions,mutedToggle,mutedList,form,error);
 let canChat=false,sending=false,disposed=false,lastMessageId=null,priorChatIds='';
 const chatState=()=>{input.disabled=!canChat;send.disabled=!canChat||sending||!input.value.trim();};
 input.addEventListener('input',chatState);
 form.addEventListener('submit',async e=>{
  e.preventDefault();raceCallAudio?.unlock();
  if(!canChat||sending||!input.value.trim())return;
  const submitted=input.value; sending=true;error.textContent='';chatState();
  try{
   if(typeof onChatAttempt==='function'){
    // Trusted adapter adjudicates the original text and commits any SC
    // penalty exactly once. A rejected attempt is never sent for display.
    const outcome=await onChatAttempt(submitted);
    if(!outcome||typeof outcome.accepted!=='boolean')throw new Error('Unable to verify chat attempt');
    if(!outcome.accepted){
     if(!disposed)error.textContent=(outcome.message??'Message blocked')+(outcome.warning?' First warning.':Number.isSafeInteger(outcome.deductedSC)&&outcome.deductedSC>0?' −'+outcome.deductedSC.toLocaleString('en-AU')+' SC.':'');
     return;
    }
   }else await onSendChat(normalizeLobbyChat(submitted));
   if(!disposed&&input.value===submitted)input.value='';
  }catch(e){if(!disposed)error.textContent=e instanceof Error?e.message:'Message could not be sent';}
  finally{sending=false;if(!disposed)chatState();}
 });
 main.append(watchPanel,chatPanel);sidebar.append(queuePanel,rosterPanel);root.append(main,sidebar);root.addEventListener('pointerdown',()=>raceCallAudio?.unlock());root.addEventListener('keydown',()=>raceCallAudio?.unlock());parent.append(root);
 function update(view,frame=null,result=null){
  if(!Array.isArray(view.roster)||!Array.isArray(view.chat))throw new RangeError('Multiplayer room view required');
  raceCallAudio?.observe(view);lastView=view;lastFrame=frame;
  // A new personal race call beats the old result; a spectator's next race
  // never replaces a personal result until Return or a new own race call.
  if(view.matchId){
   if(result?.resultId)seenResultIds.add(result.resultId);
   if(currentResult)closeResults();
  }else if(result?.resultId&&result.lanes?.filter(l=>l.own).length===1&&result.personal){
   if(!seenResultIds.has(result.resultId)){if(currentResult)closeResults();displayResults(result);}
   else if(currentResult?.resultId===result.resultId){currentResult=result;resultActions?.update(typeof onRematch==='function'?result.rematch:null);}
  }
  renderWatch();
  const profiles=view.activeDrivers.map(name=>view.roster.find(r=>r.driverName===name)??{driverName:name});
  const profileKey=JSON.stringify(profiles.map(r=>[r.driverName,r.avatarKey]));
  if(profileKey!==activeProfileKey){
   activeProfileKey=profileKey;activeProfiles.replaceChildren(...profiles.map(r=>{const row=node('span','mmc-active-driver');row.append(avatar(r),node('strong','',r.driverName));return profileButton(r,row,'mmc-active-profile-button');}));
  }
  activeProfiles.hidden=!profiles.length;
  const queueKey=JSON.stringify([view.waiting,view.position]);
  if(queueKey!==priorQueueKey){priorQueueKey=queueKey;list.replaceChildren(...view.waiting.map(e=>{
   const item=node('li','mmc-queue-entry');
   const name=node('span','mmc-queue-name',e.driverName),format=node('span','mmc-driver-status',(e.format==='heads-up'?'Heads-up':'Bracket')+' · $'+(e.stakeCash??0).toLocaleString('en-AU'));
   if(e.position===view.position)item.classList.add('is-own');
   item.append(name,format);return item;
  }));}
  queueEmpty.hidden=view.waiting.length>0;
  active.textContent=view.activeDrivers.length?view.activeDrivers.join(' vs ')+' — '+(view.activeStatus==='racing'?'On track':view.activeStatus==='spawning'?'Called to stage':'Choosing lanes'):'Track available';
  position.textContent=view.chooseLane?'Your race is called':view.waitingForOpponentChoice?'Waiting for opponent’s lane choice':view.assignedLane?'Assigned lane: '+view.assignedLane:view.position!==null?'Queue position: '+view.position:view.callCancelled?(view.callCancelled.missedCall?'Race call missed — '+(view.challengeOnly?'challenge again':'rejoin queue')+' (SC penalty)':'Opponent missed race call — '+(view.challengeOnly?'challenge again':'rejoin queue')):'Not in queue';
  choiceTitle.textContent='Your race is called — choose lane'+(Number.isSafeInteger(view.laneChoiceSeconds)?' ('+view.laneChoiceSeconds+'s)':'')+(Number.isSafeInteger(view.ownStakeCash)?' · $'+view.ownStakeCash.toLocaleString('en-AU'):'');
  if(view.setupLocked)position.textContent+=' · Cars and setups locked';
  queued=view.setupLocked===true||view.position!==null||!!view.matchId;challengeOnly=view.challengeOnly===true;availableFormats=view.allowedFormats??['heads-up'];join.hidden=queued||challengeOnly;wagerLabel.hidden=queued||challengeOnly;wager.disabled=queued||challengeOnly;refreshJoin();if(queued&&!challengeForm.hidden)closeChallenge();leave.hidden=view.position===null&&!view.chooseLane&&!view.waitingForOpponentChoice;
  choice.hidden=!view.chooseLane;currentMatch=view.matchId;
  if(!view.chooseLane||pendingChoiceMatch!==currentMatch)pendingChoiceMatch=null;
  choicePending=view.chooseLane&&pendingChoiceMatch===null;
  for(const b of choice.querySelectorAll('button'))b.disabled=!choicePending;
  rosterTitle.textContent='Drivers ('+view.roster.length+')';
  const rosterKey=JSON.stringify([view.roster,challengeOnly,queued]);
  if(rosterKey!==priorRosterKey){priorRosterKey=rosterKey;roster.replaceChildren(...view.roster.map(m=>{
   const entry=node('li','mmc-driver-entry'),name=node('button','mmc-driver-name',m.driverName+(m.own?' (you)':''));
   name.type='button';name.onclick=()=>showDriver(m.driverName);
   if(m.own)entry.classList.add('is-own');
   entry.append(profileButton(m,avatar(m),'mmc-avatar-profile-button'),name,node('span','mmc-driver-status',m.status));return entry;
  }));}
  if(targetName)renderDriverProfile();
  const challengeKey=JSON.stringify(view.challenges??[]);
  if(challengeKey!==challengeListKey){
   challengeListKey=challengeKey;pendingChallenges.replaceChildren(...(view.challenges??[]).map(c=>{
    const item=node('div','mmc-pending-challenge'),summary=node('p','',c.cars.map(car=>car.driverName+' ('+car.modelName+' · '+car.plate+')').join(' vs ')+' · $'+c.stakeCash.toLocaleString('en-AU')+(Number.isSafeInteger(c.secondsRemaining)?' · '+c.secondsRemaining+'s':''));
    item.append(summary);
    if(c.incoming&&c.status==='offered'&&c.secondsRemaining!==0&&typeof onAnswerChallenge==='function'){
     for(const [accept,label] of [[true,'Accept'],[false,'Decline']]){
      const b=node('button','mmc-lobby-button',label);b.type='button';
      b.onclick=async()=>{for(const n of item.querySelectorAll('button'))n.disabled=true;try{await onAnswerChallenge({challengeId:c.challengeId,accept});}catch{for(const n of item.querySelectorAll('button'))n.disabled=false;}};
      item.append(b);
     }
    }else item.append(node('p','',c.status==='accepted'?'Accepted — preparing race':'Awaiting response'));
    return item;
   }));
  }
  renderChat();canChat=!!view.canChat&&(typeof onSendChat==='function'||typeof onChatAttempt==='function');input.placeholder=view.chatUnavailableReason??'Type a message…';chatState();
 }
 chatState();
 return {update,destroy(){disposed=true;closeResults();spectatorRenderer?.destroy?.();root.remove();}};
}

// Development time-slip action bar. Real race renderer will mount this
// only after the authoritative settlement; never creates a client payout.
export function mountMultiplayerTimeSlipActions(parent,{onRematch,onReturnToLobby}){
 const panel=node('div','mmc-timeslip-actions'),rematch=node('button','mmc-lobby-button','Rematch'),back=node('button','mmc-lobby-button','Return to lobby'),status=node('p','mmc-timeslip-action-status');
 rematch.type=back.type='button';status.setAttribute('aria-live','polite');
 panel.append(rematch,back,status);parent.append(panel);
 let current=null,pending=false,sent=false,disposed=false;
 function render(){
  rematch.hidden=!current;rematch.disabled=!current?.canRematch||pending||sent;
  if(!pending&&!sent)status.textContent=current?.unavailableReason??'';
 }
 rematch.onclick=async()=>{
  if(!current?.canRematch||pending||sent||disposed||typeof onRematch!=='function')return;
  const id=current.completedChallengeId;
  pending=true;status.textContent='Sending rematch…';render();
  try{
   await onRematch({completedChallengeId:id});
   if(!disposed&&current?.completedChallengeId===id){sent=true;status.textContent='Rematch sent — waiting for opponent. Accepted rematches join the back of the queue.';}
  }catch(e){if(!disposed)status.textContent=e instanceof Error?e.message:'Unable to send rematch';}
  finally{pending=false;if(!disposed){rematch.disabled=!current?.canRematch||sent;}}
 };
 back.onclick=()=>{if(!disposed)onReturnToLobby();};
 render();
 return {update(view){if(view?.completedChallengeId!==current?.completedChallengeId){sent=false;pending=false;}current=view;render();},destroy(){disposed=true;panel.remove();}};
}
