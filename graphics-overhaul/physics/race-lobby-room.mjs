// Pure development room model. Identity and timestamps MUST be supplied by
// a trusted authenticated coordinator in production, not client requests.
// No transport, Firestore access, authorization or moderation service here.
import {raceQueueView} from './race-queue.mjs';
import {cleanDriverName} from '../../pwa/scrutineering-v1.3.28.mjs';
export const LOBBY_CHAT_MAX_LENGTH=240;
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
export function raceEntryDestination({checkIn,format}){
 const mode=trackVisitMode(checkIn);
 if(mode==='unchecked')return 'scrutineering';
 if(mode==='singleplayer'&&format==='solo')return 'solo-staging';
 if(mode==='multiplayer'&&['heads-up','bracket'].includes(format))return 'multiplayer-lobby';
 throw new RangeError(mode==='singleplayer'?'Guest check-in permits solo passes only':'Driver check-in enables multiplayer; recheck as guest for solo practice');
}
export function initialRaceLobbyRoom(roomId){
 return {roomId:nonempty(roomId,'room'),members:[],messages:[],nextMessage:0,lastChatMs:0};
}
export function enterRaceLobby(room,{accountId,driverName,checkIn}){
 accountId=nonempty(accountId,'account');
 driverName=nonempty(driverName,'driver name');
 if(trackVisitMode(checkIn)!=='multiplayer'||checkIn.signature!==driverName)throw new RangeError('Signed driver check-in required for multiplayer lobby');
 if(room.members.some(m=>m.accountId===accountId&&m.driverName===driverName))return room;
 if(room.members.some(m=>m.accountId===accountId))throw new RangeError('Driver name cannot change during a lobby visit');
 if(room.members.some(m=>m.driverName.toLowerCase()===driverName.toLowerCase()))throw new RangeError('Driver name already present');
 return {...room,members:[...room.members,{accountId,driverName}]};
}
export function leaveRaceLobby(room,accountId){
 // Queue departure/race disconnect is separately handled by the coordinator.
 return {...room,members:room.members.filter(m=>m.accountId!==accountId)};
}
export function normalizeLobbyChat(text){
 if(typeof text!=='string')throw new RangeError('Enter a message');
 const normalized=text.trim().replace(/[\r\n\t]+/g,' ');
 if(!normalized)throw new RangeError('Enter a message');
 if(normalized.length>LOBBY_CHAT_MAX_LENGTH)throw new RangeError('Message is too long');
 // Do not accept terminal/control characters; ordinary Unicode is welcome.
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(normalized))throw new RangeError('Invalid message characters');
 return normalized;
}
export function postRaceLobbyChat(room,{accountId,text,nowMs}){
 const member=room.members.find(m=>m.accountId===accountId);
 if(!member)throw new RangeError('Join the lobby to chat');
 if(!Number.isSafeInteger(nowMs)||nowMs<room.lastChatMs)throw new RangeError('Invalid coordinator timestamp');
 // Keep recent sender timestamps separately from bounded visible messages:
 // trimming history or reentering the room must not bypass the interval.
 const sender=room.chatLastByAccount?.find(x=>x.accountId===accountId);
 if(sender&&nowMs-sender.nowMs<LOBBY_CHAT_INTERVAL_MS)throw new RangeError('Please wait before sending another message');
 const message={id:room.nextMessage,driverName:member.driverName,text:normalizeLobbyChat(text),nowMs};
 const chatLastByAccount=[...(room.chatLastByAccount??[]).filter(x=>x.accountId!==accountId&&nowMs-x.nowMs<LOBBY_CHAT_INTERVAL_MS),{accountId,nowMs}];
 return {...room,chatLastByAccount,lastChatMs:nowMs,nextMessage:room.nextMessage+1,messages:[...room.messages,message].slice(-LOBBY_CHAT_HISTORY)};
}
export function raceLobbyRoomView(room,queue,accountId){
 if(!room.members.some(m=>m.accountId===accountId))throw new RangeError('Lobby membership required');
 if([...queue.waiting,...(queue.active?.entries??[])].some(e=>e.mode!=='driver'||!['heads-up','bracket'].includes(e.format)))throw new RangeError('Solo runs have a separate staging flow');
 const view=raceQueueView(queue,accountId);
 const roster=room.members.map(member=>{
  const position=queue.waiting.findIndex(e=>e.accountId===member.accountId);
  const active=queue.active?.entries.some(e=>e.accountId===member.accountId);
  const own=member.accountId===accountId;
  return {driverName:member.driverName,own,status:active?(queue.active.status==='racing'?'Racing':'Called'):position>=0?'Queued':'Watching',queuePosition:position>=0?position+1:null};
 }).sort((a,b)=>a.driverName.localeCompare(b.driverName));
 // Do not expose the account IDs, email addresses, private lane choices,
 // car builds or server-side rate-limiting state to other users.
 return {...view,roomId:room.roomId,roster,chat:room.messages.map(m=>({...m})),canChat:true};
}
