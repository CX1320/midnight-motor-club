// Pure development room model. Identity and timestamps MUST be supplied by
// a trusted authenticated coordinator in production, not client requests.
// No transport, Firestore access, authorization or moderation service here.
import {initialRaceQueue,raceQueueView} from './race-queue.mjs';
import {challengeView,challengeSetupLock,cancelChallengesOnLobbyExit} from './race-challenge.mjs';
import {driverAvatarKey} from './driver-avatar.mjs';
import {assertAllowedLobbyChat} from './chat-moderation.mjs';
import {TRACK_RULES_VERSION,acceptedTrackRules,validTrackRulesVersion} from '../../pwa/track-rules-v1.3.29.mjs';
import {cleanDriverName} from '../../pwa/scrutineering-v1.3.28.mjs';
// A public heads-up room holds twenty drivers. The server directory creates
// overflow rooms and routes new joiners to the fullest available room.
export const PUBLIC_TRACK_ROOM_ID='quarter-heads-up';
export const PUBLIC_TRACK_ROOM_CAPACITY=20;
export const PUBLIC_LANE_CHOICE_WINDOW_MS=15000;
export function initialPublicTrackLobby(track,{roomId=PUBLIC_TRACK_ROOM_ID}={}){
 if(track?.requiresScrutineering!==true)throw new RangeError('Public racetrack lobby requires the configured tech policy');
 const allowedFormats=['heads-up'];
 return {room:initialRaceLobbyRoom(roomId,{requiresScrutineering:true,allowedFormats,requiredRulesVersion:TRACK_RULES_VERSION,capacity:PUBLIC_TRACK_ROOM_CAPACITY}),queue:initialRaceQueue(track,{allowedFormats,laneChoiceWindowMs:PUBLIC_LANE_CHOICE_WINDOW_MS,challengeOnly:true})};
}
export const LOBBY_CHAT_MAX_LENGTH=240;
export const LOBBY_CHAT_MIN_SC=10;
export const canUseLobbyChat=rating=>Number.isSafeInteger(rating)&&rating>=LOBBY_CHAT_MIN_SC;
export const LOBBY_CHAT_HISTORY=100;
export const LOBBY_CHAT_INTERVAL_MS=1000;
const nonempty=(value,label)=>{
 if(typeof value!=='string'||!value.trim())throw new RangeError('Missing '+label);
 return value.trim();
};
// The check-in contract mirrors MMCTrack.getCheckIn(). This is only UI
// routing; the trusted coordinator must independently validate visit,
// current car ownership/fitment and the signed driver's saved profile.
export function trackVisitMode(checkIn){
 if(checkIn===null||checkIn===undefined)return 'unchecked';
 if(!/^[A-Z]{3}-[0-9]{3}$/.test(checkIn.plate))throw new RangeError('Valid track check-in required');
 if(checkIn.mode==='guest'&&checkIn.signature==='Guest'&&checkIn.declared===null)return 'singleplayer';
 if(checkIn.mode==='driver'&&cleanDriverName(checkIn.signature).name===checkIn.signature
   &&((checkIn.inspection==='automatic'&&checkIn.declared===null)
   ||Number.isSafeInteger(checkIn.declared?.etHundredths)&&checkIn.declared.etHundredths>0
   &&Number.isFinite(checkIn.declared.trapMph)&&checkIn.declared.trapMph>0))return 'multiplayer';
 throw new RangeError('Valid track check-in required');
}
export function raceEntryDestination({checkIn,format,requiresScrutineering=true}){
 // This policy comes from the trusted venue configuration, never a player flag.
 if(typeof requiresScrutineering!=='boolean')throw new RangeError('Invalid venue tech policy');
 if(!requiresScrutineering){
  if(format==='solo')return 'solo-staging';
  if(['heads-up','bracket'].includes(format))return 'multiplayer-lobby';
  throw new RangeError('Invalid race type');
 }
 const mode=trackVisitMode(checkIn);
 if(mode==='unchecked')return 'scrutineering';
 if(mode==='singleplayer'&&format==='solo')return 'solo-staging';
 if(mode==='multiplayer'&&['heads-up','bracket'].includes(format))return 'multiplayer-lobby';
 throw new RangeError(mode==='singleplayer'?'Guest check-in permits solo passes only':'Driver check-in enables multiplayer; recheck as guest for solo practice');
}
export function initialRaceLobbyRoom(roomId,{requiresScrutineering=true,allowedFormats=['heads-up','bracket'],requiredRulesVersion=null,capacity=null}={}){
 if(typeof requiresScrutineering!=='boolean')throw new RangeError('Invalid venue tech policy');
 if(capacity!==null&&(!Number.isSafeInteger(capacity)||capacity<=0))throw new RangeError('Invalid room capacity');
 if(!Array.isArray(allowedFormats)||!allowedFormats.length||allowedFormats.some(f=>!['heads-up','bracket'].includes(f))||new Set(allowedFormats).size!==allowedFormats.length)throw new RangeError('Invalid lobby race formats');
 if(requiredRulesVersion!==null&&!validTrackRulesVersion(requiredRulesVersion))throw new RangeError('Invalid required rules version');
 return {roomId:nonempty(roomId,'room'),requiresScrutineering,requiredRulesVersion,capacity,allowedFormats:[...allowedFormats],members:[],messages:[],nextMessage:0,lastChatMs:0};
}
export function enterRaceLobby(room,{accountId,driverName,checkIn,avatarKey=null,verifiedRulesAcceptance=null}){
 accountId=nonempty(accountId,'account');
 driverName=nonempty(driverName,'driver name');
 if(room.requiresScrutineering!==false&&(trackVisitMode(checkIn)!=='multiplayer'||checkIn.signature!==driverName))throw new RangeError('Signed driver check-in required for multiplayer lobby');
 if(room.requiredRulesVersion!==null&&room.requiredRulesVersion!==undefined&&(checkIn?.rulesVersion!==room.requiredRulesVersion||!acceptedTrackRules(verifiedRulesAcceptance,room.requiredRulesVersion)))throw new RangeError('Accept the current multiplayer rules before checking in');
 if(cleanDriverName(driverName).name!==driverName)throw new RangeError('Invalid verified driver name');
 if(room.members.some(m=>m.accountId===accountId&&m.driverName===driverName))return room;
 if(room.members.some(m=>m.accountId===accountId))throw new RangeError('Driver name cannot change during a lobby visit');
 if(room.members.some(m=>m.driverName.toLowerCase()===driverName.toLowerCase()))throw new RangeError('Driver name already present');
 if(room.capacity!=null&&room.members.length>=room.capacity)throw new RangeError('Race lobby full');
 return {...room,members:[...room.members,{accountId,driverName,avatarKey:driverAvatarKey(avatarKey)}]};
}
// Trusted coordinator updates only the authenticated member after a verified upload.
export function updateLobbyDriverAvatar(room,accountId,verifiedAvatarKey){
 if(!room.members.some(m=>m.accountId===accountId))throw new RangeError('Lobby membership required');
 const avatarKey=driverAvatarKey(verifiedAvatarKey);
 if(verifiedAvatarKey!==null&&!avatarKey)throw new RangeError('Verified avatar asset required');
 return {...room,members:room.members.map(m=>m.accountId===accountId?{...m,avatarKey}:m)};
}
export function leaveRaceLobby(room,accountId){
 // Queue departure/race disconnect is separately handled by the coordinator.
 return {...room,members:room.members.filter(m=>m.accountId!==accountId)};
}
// Aggregate room departure path for a public challenge lobby. Internal
// transition to staging is not a lobby exit and must not cancel its race.
export function leavePublicChallengeLobby({room,board,queue},accountId){
 const result=cancelChallengesOnLobbyExit(board,queue,accountId);
 return {...result,room:leaveRaceLobby(room,accountId)};
}
export function normalizeLobbyChat(text){
 if(typeof text!=='string')throw new RangeError('Enter a message');
 const normalized=text.trim().replace(/[\r\n\t]+/g,' ');
 if(!normalized)throw new RangeError('Enter a message');
 if(normalized.length>LOBBY_CHAT_MAX_LENGTH)throw new RangeError('Message is too long');
 // Do not accept terminal/control characters; ordinary Unicode is welcome.
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(normalized))throw new RangeError('Invalid message characters');
 return assertAllowedLobbyChat(normalized);
}
export function postRaceLobbyChat(room,{accountId,text,nowMs,rating}){
 const member=room.members.find(m=>m.accountId===accountId);
 if(!member)throw new RangeError('Join the lobby to chat');
 if(!canUseLobbyChat(rating))throw new RangeError('Earn 10 SC to chat.');
 if(!Number.isSafeInteger(nowMs)||nowMs<room.lastChatMs)throw new RangeError('Invalid coordinator timestamp');
 // Keep recent sender timestamps separately from bounded visible messages:
 // trimming history or reentering the room must not bypass the interval.
 const sender=room.chatLastByAccount?.find(x=>x.accountId===accountId);
 if(sender&&nowMs-sender.nowMs<LOBBY_CHAT_INTERVAL_MS)throw new RangeError('Please wait before sending another message');
 const message={id:room.nextMessage,driverName:member.driverName,text:normalizeLobbyChat(text),nowMs};
 const chatLastByAccount=[...(room.chatLastByAccount??[]).filter(x=>x.accountId!==accountId&&nowMs-x.nowMs<LOBBY_CHAT_INTERVAL_MS),{accountId,nowMs}];
 return {...room,chatLastByAccount,lastChatMs:nowMs,nextMessage:room.nextMessage+1,messages:[...room.messages,message].slice(-LOBBY_CHAT_HISTORY)};
}
export function raceLobbyRoomView(room,queue,accountId,options={}){
 if(!room.members.some(m=>m.accountId===accountId))throw new RangeError('Lobby membership required');
 if((room.requiresScrutineering!==false)!==(queue.track.requiresScrutineering!==false))throw new RangeError('Room venue policy mismatch');
 if([...queue.waiting,...(queue.active?.entries??[])].some(e=>e.mode!=='driver'||!['heads-up','bracket'].includes(e.format)))throw new RangeError('Solo runs have a separate staging flow');
 if([...queue.waiting,...(queue.active?.entries??[])].some(e=>!room.allowedFormats.includes(e.format)))throw new RangeError('Race format is not enabled in this lobby');
 const view=raceQueueView(queue,accountId,options);
 const roster=room.members.map(member=>{
  const position=queue.waiting.findIndex(e=>e.accountId===member.accountId);
  const active=queue.active?.entries.some(e=>e.accountId===member.accountId);
  const own=member.accountId===accountId;
  const rating=options.driverRatings?.[member.accountId];
  const streetCred=Number.isSafeInteger(rating)&&rating>=0?rating:null;
  return {driverName:member.driverName,avatarKey:member.avatarKey??null,streetCred,own,status:active?(queue.active.status==='racing'?'Racing':'Called'):position>=0?'Queued':'Watching',queuePosition:position>=0?position+1:null};
 }).sort((a,b)=>a.driverName.localeCompare(b.driverName));
 // Do not expose the account IDs, email addresses, private lane choices,
 // car builds or server-side rate-limiting state to other users.
 return {...view,setupLocked:options.challengeBoard?!!challengeSetupLock(options.challengeBoard,queue,accountId):!!(view.challengeOnly&&(view.matchId||view.position!==null)),roomId:room.roomId,roster,chat:room.messages.map(m=>({...m})),canChat:canUseLobbyChat(options.driverRatings?.[accountId]),chatUnavailableReason:canUseLobbyChat(options.driverRatings?.[accountId])?null:'Earn 10 SC to chat.',allowedFormats:[...room.allowedFormats],challenges:options.challengeBoard?challengeView(options.challengeBoard,accountId,options):[]};
}
