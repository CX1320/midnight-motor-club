// One account and car can be away from the server at a time. Keep the name
// stable across patches so a pending race survives an automatic update.
const DATABASE='mmc-device-ledger',STORE='device',KEY='key',RECORD='record';
const algorithm={name:'HMAC',hash:'SHA-256',length:256};
const integrity=()=>Error('Offline save could not be verified. No changes were made.');
const conflict=()=>Error('Offline save changed in another tab. Reopen the game before retrying.');
const unavailable=()=>Error('Offline saves need IndexedDB and Web Crypto. Check browser storage permissions.');
const validState=value=>value===null||(
 typeof value==='object'&&!Array.isArray(value)&&typeof value.then!=='function'&&
 [null,Object.prototype].includes(Object.getPrototypeOf(value))
);
const bytes=text=>new TextEncoder().encode(text);
async function seal(key,state){
 if(!validState(state))throw TypeError('Offline updates must return a JSON object or null synchronously.');
 // The random revision also changes on a reset to null or an identical save.
 const body=JSON.stringify({revision:crypto.randomUUID(),state},(_,v)=>{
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
  const {revision,state}=JSON.parse(body);
  if(typeof revision!=='string'||!validState(state))throw integrity();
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
 return {key,record:await seal(key,null)};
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
  let tx,failed,verifiedState;
  try{tx=db.transaction(STORE,write?'readwrite':'readonly')}catch{reject(unavailable());return}
  const store=tx.objectStore(STORE);
  const key=store.get(KEY),record=store.get(RECORD);
  const abort=error=>{failed=error;tx.abort()};
  tx.onabort=()=>reject(failed??unavailable());
  tx.oncomplete=()=>resolve(write?verifiedState:{key:key.result,record:record.result});
  if(write)record.onsuccess=()=>{
   if(record.result!==expected){abort(conflict());return}
   // Verify the new signature with the key read inside this same write
   // transaction. A key replacement since the initial read must never commit.
   whileActive(store,unseal(key.result,next),state=>{
    verifiedState=state;
    store.put(next,RECORD);
   },abort);
  };
 });
}
export async function openDeviceLedger(scope='racing'){
 if(!['racing','search'].includes(scope))throw Error('Unknown save type.');
 if(!globalThis.indexedDB||!globalThis.crypto?.subtle||!globalThis.crypto.randomUUID)throw unavailable();
 const db=await connect(scope==='search'?'mmc-pile-ledger':DATABASE);
 async function read(){
  const {key,record}=await access(db);
  return unseal(key,record);
 }
 async function update(mutator){
  const {key,record}=await access(db);
  const previous=await unseal(key,record);
  const next=await seal(key,mutator(previous));
  // Give the caller the exact JSON persisted, independent of its inputs.
  return access(db,record,next);
 }
 return {read,update};
}
