// Local viewer preference. Never modifies the shared room history. A
// permanent unique driver name identifies the sender without public UIDs.
import {cleanDriverName} from '../../pwa/scrutineering-v1.3.28.mjs';
function driverIdentity(name){
 try{return cleanDriverName(name);}catch{return null;}
}
const validMs=ms=>Number.isSafeInteger(ms)&&ms>=0;
function loadRecords(store){
 try{
  const data=store?.load();
  if(!Array.isArray(data))return [];
  return data.flatMap(r=>{
   const d=driverIdentity(r?.name);
   return d&&typeof r.muted==='boolean'&&(r.throughMs===null||validMs(r.throughMs))?[{name:d.name,key:d.key,muted:r.muted,throughMs:r.throughMs}]:[];
  });
 }catch{return [];}
}
export function localChatMuteStore(storage,viewerAccountId){
 if(typeof viewerAccountId!=='string'||!viewerAccountId.trim())throw new RangeError('Viewer account required');
 const key='mmc.chat-mutes.v1.'+encodeURIComponent(viewerAccountId);
 return {load:()=>JSON.parse(storage.getItem(key)??'[]'),save:records=>storage.setItem(key,JSON.stringify(records))};
}
export function createChatMutes(store=null){
 const records=new Map(loadRecords(store).map(r=>[r.key,r]));
 const persist=()=>{try{store?.save([...records.values()].map(({name,muted,throughMs})=>({name,muted,throughMs})));}catch{/* Session filtering still works if storage is unavailable. */}};
 function observe(messages){
  let changed=false;
  for(const m of messages){
   const r=records.get(driverIdentity(m.driverName)?.key);
   if(r?.muted&&validMs(m.nowMs)&&(r.throughMs===null||m.nowMs>r.throughMs)){r.throughMs=m.nowMs;changed=true;}
  }
  if(changed)persist();
 }
 function setMuted(name,muted,messages=[],ownName=null){
  const d=driverIdentity(name),own=driverIdentity(ownName);
  if(!d||d.key===own?.key||typeof muted!=='boolean')throw new RangeError('Choose another driver');
  if(muted){
   const r=records.get(d.key)??{...d,muted:false,throughMs:null};
   r.muted=true;records.set(d.key,r);observe(messages);persist();
  }else{
   const r=records.get(d.key);
   if(!r?.muted)return;
   // Clear every message seen during the mute; unmuting does not revive
   // deleted local history. The coordinator supplies monotonic timestamps.
   observe(messages);r.muted=false;persist();
  }
 }
 function visible(messages){
  observe(messages);
  return messages.filter(m=>{
   const r=records.get(driverIdentity(m.driverName)?.key);
   return !r||(!r.muted&&!(validMs(m.nowMs)&&r.throughMs!==null&&m.nowMs<=r.throughMs));
  });
 }
 return {setMuted,visible,mutedDrivers:()=>[...records.values()].filter(r=>r.muted).map(r=>r.name).sort((a,b)=>a.localeCompare(b))};
}
