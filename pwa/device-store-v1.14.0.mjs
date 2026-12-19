// Device-only testing uses an independent signed document set. Keep this
// namespace stable through patch releases. Nothing here reads account saves.
import {CATALOG_BY_ID} from '../graphics-overhaul/physics/performance-catalog.mjs';
const uid='mmc-local-tester';
class Timestamp{
 constructor(ms){this.ms=ms;Object.freeze(this)}
 toMillis(){return this.ms}
 toDate(){return new Date(this.ms)}
 get seconds(){return Math.floor(this.ms/1000)}
 get nanoseconds(){return (this.ms-this.seconds*1000)*1e6}
}
const DATABASE='mmc-device-test-v1',STORE='device',KEY='key',RECORD='record';
const algorithm={name:'HMAC',hash:'SHA-256',length:256};
const integrity=()=>Error('Offline save could not be verified. No changes were made.');
const conflict=()=>Object.assign(Error('Save changed in another tab. Please retry.'),{code:'device/conflict'});
const unavailable=()=>Error('Offline saves need IndexedDB and Web Crypto. Check browser storage permissions.');
const isMap=value=>value!==null&&(
 typeof value==='object'&&!Array.isArray(value)&&typeof value.then!=='function'&&
 [null,Object.prototype].includes(Object.getPrototypeOf(value))
);
const bytes=text=>new TextEncoder().encode(text);
async function seal(key,state){
 const now=Date.now();
 const body=JSON.stringify({revision:crypto.randomUUID(),state},(_,v)=>{
  if(v instanceof Timestamp)return {__mmcTimestamp:v.ms??now};
  if(typeof v==='number'&&!Number.isFinite(v))throw TypeError('Offline save contains a non-finite number.');
  return v;
 });
 const sig=await crypto.subtle.sign('HMAC',key,bytes(body));
 return btoa(String.fromCharCode(...new Uint8Array(sig)))+'.'+body;
}
async function unseal(key,record){
 try{
  if(key?.type!=='secret'||key.extractable!==false||key.algorithm.name!=='HMAC'||
    key.algorithm.hash.name!=='SHA-256'||key.algorithm.length!==256||
    !key.usages.includes('sign')||!key.usages.includes('verify')||
    typeof record!=='string'||record[44]!=='.')throw integrity();
  const tag=record.slice(0,44),body=record.slice(45),raw=atob(tag);
  if(btoa(raw)!==tag||!await crypto.subtle.verify('HMAC',key,Uint8Array.from(raw,c=>c.charCodeAt(0)),bytes(body)))throw integrity();
  const {revision,state}=JSON.parse(body,(_,v)=>isMap(v)&&Object.hasOwn(v,'__mmcTimestamp')&&Object.keys(v).length===1
    ?new Timestamp(v.__mmcTimestamp):v);
  if(typeof revision!=='string'||!isMap(state))throw integrity();
  return state;
 }catch{throw integrity()}
}
// CryptoKey objects are cloned by IndexedDB, so identity cannot be checked
// with ===. A tiny outstanding request keeps the transaction alive while
// Web Crypto runs. All writes happen in an active IndexedDB event callback.
function whileActive(store,promise,apply,abort){
 let finish;
 promise.then(value=>{finish=()=>apply(value)},error=>{finish=()=>abort(error)});
 function poll(){
  store.getKey(KEY).onsuccess=()=>{
   try{if(finish)finish();else poll()}catch(e){abort(e)}
  };
 }
 poll();
}
async function firstRecord(){
 const key=await crypto.subtle.generateKey(algorithm,false,['sign','verify']);
 return {key,record:await seal(key,{})};
}
function connect(name){
 return new Promise((resolve,reject)=>{
  const opening=indexedDB.open(name,1);
  let failed;
  opening.onupgradeneeded=e=>{
   if(e.oldVersion!==0)return;
   // Initialise only at database creation. Never replace a lost key or
   // silently reset a missing record on an existing device.
   const store=opening.result.createObjectStore(STORE);
   whileActive(store,firstRecord(),({key,record})=>{
    store.add(key,KEY);store.add(record,RECORD);
   },error=>{failed=error;opening.transaction.abort()});
  };
  opening.onblocked=()=>{failed=conflict();reject(failed)};
  opening.onerror=()=>reject(failed??unavailable());
  opening.onsuccess=()=>{
   const db=opening.result;
   if(failed||!db.objectStoreNames.contains(STORE)){db.close();reject(failed??integrity());return}
   db.onversionchange=()=>db.close();
   resolve(db);
  };
 });
}
function access(db,expected,next){
 return new Promise((resolve,reject)=>{
  const write=next!==undefined;
  let tx,failed;
  try{tx=db.transaction(STORE,write?'readwrite':'readonly')}catch{reject(unavailable());return}
  const store=tx.objectStore(STORE);
  const key=store.get(KEY),record=store.get(RECORD);
  const abort=error=>{failed=error;tx.abort()};
  tx.onabort=()=>reject(failed??unavailable());
  tx.oncomplete=()=>resolve(write?undefined:{key:key.result,record:record.result});
  if(write)record.onsuccess=()=>{
   if(record.result!==expected){abort(conflict());return}
   // Verify the new signature with the key read inside this same write
   // transaction. A key replacement since the initial read must never commit.
   whileActive(store,unseal(key.result,next),()=>{
    store.put(next,RECORD);
   },abort);
  };
 });
}
// The game uses plain maps, arrays, scalar values and server timestamps.
// Keep snapshots independent from writes and the shared, read-only catalogue.
function copy(value){
 if(Array.isArray(value))return value.map(copy);
 if(isMap(value))return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,copy(v)]));
 if(value===null||value instanceof Timestamp||['number','string','boolean'].includes(typeof value))return value;
 throw TypeError('Unsupported device save value.');
}
function merge(previous,changes){
 const output={...previous};
 for(const [k,v] of Object.entries(changes)){
  const nested=isMap(v)&&Object.keys(v).length&&Object.hasOwn(output,k)&&isMap(output[k]);
  Object.defineProperty(output,k,{value:nested?merge(output[k],v):v,writable:true,enumerable:true,configurable:true});
 }
 return output;
}
const db=Object.freeze({name:DATABASE});
function reference(kind,parent,segments){
 if(parent!==db&&parent?.db!==db)throw TypeError('Invalid device store.');
 if(!segments.length&&kind==='doc'&&parent.kind==='collection')segments=[crypto.randomUUID()];
 if(!segments.length||segments.some(s=>typeof s!=='string'))throw TypeError('Missing document or collection path.');
 const path=(parent===db?'':parent.path+'/')+segments.join('/');
 const parts=path.split('/');
 if(parts.some(s=>!s)||parts.length%2!==(kind==='doc'?0:1))throw TypeError('Invalid '+kind+' path.');
 return Object.freeze({kind,db,path,id:parts.at(-1)});
}
const doc=(parent,...path)=>reference('doc',parent,path);
const collection=(parent,...path)=>reference('collection',parent,path);
function requireRef(ref,kind){
 if(ref?.db!==db||ref.kind!==kind)throw TypeError('Expected '+kind+' reference.');
}
function where(field,op,value){
 if(op!=='=='||typeof field!=='string')throw Error('Only equality filters are supported.');
 return {field,value};
}
function query(ref,...filters){
 requireRef(ref,'collection');
 return {...ref,filters:[...(ref.filters??[]),...filters]};
}
const fieldValue=(value,path)=>path.split('.').reduce((v,k)=>v!=null&&Object.hasOwn(v,k)?v[k]:undefined,value);
function snapshot(state,ref){
 requireRef(ref,'doc');
 const path=ref.path.split('/');
 const value=path[0]==='partsCatalog'&&path.length===2?CATALOG_BY_ID.get(ref.id):state[ref.path];
 return {id:ref.id,ref,exists:()=>value!==undefined,data:()=>value===undefined?undefined:copy(value),
  get:key=>{const v=fieldValue(value,key);return v===undefined?undefined:copy(v)}};
}
function readCollection(state,ref){
 requireRef(ref,'collection');
 const prefix=ref.path+'/';
 const ids=ref.path==='partsCatalog'?[...CATALOG_BY_ID.keys()]:Object.keys(state)
  .filter(path=>path.startsWith(prefix)&&!path.slice(prefix.length).includes('/')).map(path=>path.slice(prefix.length));
 const docs=ids.sort().map(id=>snapshot(state,doc(ref,id))).filter(s=>(ref.filters??[]).every(f=>s.get(f.field)===f.value));
 return {docs,size:docs.length,empty:!docs.length,forEach:fn=>docs.forEach(fn)};
}
function stagedWrites(state){
 let changed=false;
 function write(ref,data,mode){
  requireRef(ref,'doc');
  if(ref.path.startsWith('partsCatalog/'))throw Error('Parts catalogue is read-only.');
  const old=state[ref.path];
  if(mode==='delete')delete state[ref.path];
  else{
   if(!isMap(data))throw TypeError('Expected a document.');
   const next=copy(data);
   if(mode==='update'){
    if(!old)throw Error('Cannot update a missing document.');
    const result=copy(old);
    for(const [path,value] of Object.entries(next)){
     const keys=path.split('.');
     if(keys.some(k=>!k||k==='__proto__'))throw TypeError('Invalid field path.');
     let target=result;
     for(const key of keys.slice(0,-1)){
      if(!Object.hasOwn(target,key)||!isMap(target[key]))target[key]={};
      target=target[key];
     }
     target[keys.at(-1)]=value;
    }
    state[ref.path]=result;
   }else state[ref.path]=mode==='merge'?merge(old,next):next;
  }
  changed=true;
  return tx;
 }
 const tx={
  get:async ref=>snapshot(state,ref),
  set:(ref,data,options)=>write(ref,data,options?.merge?'merge':'set'),
  update:(ref,data)=>write(ref,data,'update'),
  delete:ref=>write(ref,null,'delete')
 };
 return {tx,get changed(){return changed}};
}
let queue=Promise.resolve();
function exclusive(task){
 if(globalThis.navigator?.locks?.request)return navigator.locks.request(DATABASE,task);
 const result=queue.then(task);
 queue=result.catch(()=>{});
 return result;
}
export async function openTestStore(){
 if(!globalThis.indexedDB||!globalThis.crypto?.subtle||!globalThis.crypto.randomUUID)throw unavailable();
 const connection=await connect(DATABASE);
 async function read(){
  const {key,record}=await access(connection);
  return {key,record,state:await unseal(key,record)};
 }
 await read();
 // Never hold a native write transaction across a game callback. In particular
 // fitting paired brakes queries the committed inventory inside the callback.
 // Compare the signed record inside IndexedDB at commit as well, so tabs
 // without Web Locks retry from fresh data instead of losing each other's writes.
 async function runTransaction(handle,callback){
  if(handle!==db)throw TypeError('Invalid device store.');
  return exclusive(async()=>{
   for(let attempt=0;;attempt++){
    const {key,record,state}=await read();
    const staged=stagedWrites(state);
    const result=await callback(staged.tx);
    if(!staged.changed)return result;
    try{
     await access(connection,record,await seal(key,state));
     return result;
    }catch(error){
     if(error.code!=='device/conflict'||attempt>=9)throw error;
    }
   }
  });
 }
 const sdk={doc,collection,where,query,runTransaction,serverTimestamp:()=>new Timestamp(null),
  getDocFromServer:async ref=>snapshot((await read()).state,ref),
  getDocsFromServer:async ref=>readCollection((await read()).state,ref),
  setDoc:(ref,data,options)=>runTransaction(db,tx=>{tx.set(ref,data,options)}),
  updateDoc:(ref,data)=>runTransaction(db,tx=>{tx.update(ref,data)}),
  deleteDoc:ref=>runTransaction(db,tx=>{tx.delete(ref)})
 };
 return {sdk,db,uid};
}
