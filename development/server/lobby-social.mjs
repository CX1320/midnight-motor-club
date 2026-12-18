// Server-only social reference; accounts are resolved using permanent,
// case-insensitive driver names, never caller-supplied account IDs.
import {randomUUID} from 'node:crypto';
import {cleanDriverName} from '../../pwa/scrutineering-v1.3.28.mjs';
export const INVITE_LIFETIME_MS=60000; // provisional UX value
const MAX_FRIENDS=100,MAX_PENDING=20;
const key=(a,b)=>JSON.stringify([a,b].sort());
export function createLobbySocial({profile,findByName,online,roomFor}){
 const friends=new Map(),requests=new Map(),invites=new Map();
 function name(uid){return profile(uid).driverName;}
 function target(uid,driverName){
  const normalized=cleanDriverName(driverName).name, p=findByName(normalized);
  if(!p||p.driverName.toLowerCase()!==normalized.toLowerCase()||profile(p.accountId).driverName!==p.driverName||p.accountId===uid)throw new RangeError('Driver not found or is yourself');
  return p.accountId;
 }
 function linked(a,b){return friends.has(key(a,b));}
 function count(uid){return [...friends.values()].filter(f=>f.includes(uid)).length;}
 function expire(now){for(const [id,i] of invites)if(i.expiresAtMs<=now||!online(i.sender)||roomFor(i.sender)!==i.roomId||!online(i.target))invites.delete(id);}
 return Object.freeze({
  friendRequest(uid,driverName){
   const other=target(uid,driverName);
   if(linked(uid,other)||[...requests.values()].some(r=>key(r.sender,r.target)===key(uid,other)))throw new RangeError('Friend or request already exists');
   if(count(uid)>=MAX_FRIENDS||count(other)>=MAX_FRIENDS||[...requests.values()].filter(r=>r.sender===uid||r.target===uid||r.sender===other||r.target===other).length>=MAX_PENDING)throw new RangeError('Friend request limit reached');
   const id=randomUUID();requests.set(id,{id,sender:uid,target:other});return id;
  },
  answerFriend(uid,id,accept){
   const r=requests.get(id);if(!r||r.target!==uid||typeof accept!=='boolean')throw new RangeError('No incoming friend request');
   if(accept){if(count(uid)>=MAX_FRIENDS||count(r.sender)>=MAX_FRIENDS)throw new RangeError('Friend list full');friends.set(key(uid,r.sender),[uid,r.sender]);}
   requests.delete(id);
  },
  removeFriend(uid,driverName){const other=target(uid,driverName);if(!friends.delete(key(uid,other)))throw new RangeError('Not a friend');},
  invite(uid,driverName,now){
   expire(now);const other=target(uid,driverName),roomId=roomFor(uid);
   if(!roomId||!online(other)||roomFor(other)===roomId)throw new RangeError('Driver unavailable for lobby invite');
   if([...invites.values()].some(i=>i.sender===uid&&i.target===other)||[...invites.values()].filter(i=>i.sender===uid||i.target===other).length>=MAX_PENDING)throw new RangeError('Invitation already pending or limit reached');
   const id=randomUUID();invites.set(id,{id,sender:uid,target:other,roomId,expiresAtMs:now+INVITE_LIFETIME_MS});return id;
  },
  // Join first; if full/unchecked, do not consume or silently move player.
  answerInvite(uid,id,accept,now,join){
   expire(now);const i=invites.get(id);
   if(!i||i.target!==uid||typeof accept!=='boolean')throw new RangeError('No current lobby invitation');
   if(accept)join(i.roomId);
   invites.delete(id);
  },
  expire,
  view(uid,now){
   expire(now);
   const row=(id)=>({driverName:name(id),online:online(id)});
   const list=[...friends.values()].filter(f=>f.includes(uid)).map(f=>row(f.find(id=>id!==uid))).sort((a,b)=>a.driverName.localeCompare(b.driverName));
   return {friends:list,incomingRequests:[...requests.values()].filter(r=>r.target===uid).map(r=>({requestId:r.id,...row(r.sender)})),outgoingRequests:[...requests.values()].filter(r=>r.sender===uid).map(r=>({requestId:r.id,...row(r.target)})),invitations:[...invites.values()].filter(i=>i.target===uid).map(i=>({inviteId:i.id,driverName:name(i.sender),roomId:i.roomId,secondsRemaining:Math.ceil((i.expiresAtMs-now)/1000)}))};
  }
 });
}
