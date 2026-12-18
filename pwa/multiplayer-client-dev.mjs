// Development transport adapter only. No default live endpoint, no login
// bypass, no credentials/session tokens stored on disk. The actual MMC
// screen will supply the existing signed-in Firebase user's getIdToken.
export function createMultiplayerClient({endpoint,getIdToken,fetchImpl=fetch,now=()=>Date.now()}){
 const base=new URL(endpoint);
 if(base.username||base.password||base.search||base.hash||base.pathname!=='/'||!(base.protocol==='https:'||base.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(base.hostname)))throw new RangeError('Use a secure multiplayer endpoint');
 if(typeof getIdToken!=='function')throw new RangeError('Signed-in Firebase user required');
 let token=null,expiresAtMs=0,renewal=null,epoch=0;
 async function post(path,bearer,body){
  const r=await fetchImpl(new URL(path,base),{method:'POST',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error'});
  const result=await r.json();
  if(!r.ok||result.ok===false){const e=new Error(result.error||'Multiplayer connection unavailable');e.status=r.status;throw e;}
  return result;
 }
 async function ready(){
  if(!token)throw Error('Multiplayer not connected');
  if(expiresAtMs-now()<60000){
   if(!renewal){const previous=token,version=epoch;renewal=(async()=>{const r=await post('/v1/renew',previous,{idToken:await getIdToken(true)});if(epoch!==version||token!==previous)throw Error('Multiplayer session changed');expiresAtMs=r.expiresAtMs;})().finally(()=>{renewal=null;});}
   await renewal;
  }
  return token;
 }
 return Object.freeze({
  async connect(){
   if(token)return;const version=++epoch,r=await post('/v1/connect',await getIdToken(false),{});
   if(epoch!==version){await post('/v1/disconnect',r.sessionToken,{}).catch(()=>{});throw Error('Multiplayer session changed');}
   token=r.sessionToken;expiresAtMs=r.expiresAtMs;
  },
  async action(action,args={}){
   const previous=await ready(),version=epoch;
   try{const r=await post('/v1/action',previous,{action,args});if(epoch!==version)throw Error('Multiplayer session changed');return r.data;}
   catch(e){if(e.status===401&&token===previous){token=null;expiresAtMs=0;epoch++;}throw e;}
  },
  async disconnect(){const previous=token;token=null;expiresAtMs=0;epoch++;if(previous)await post('/v1/disconnect',previous,{});}
 });
}
