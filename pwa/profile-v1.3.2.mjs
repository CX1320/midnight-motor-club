// Account profile persistence. No unauthenticated or account-agnostic cloud writes.
const IDS=new Set(['01','02','03']);
export function cleanProfile(value){
  if(!value||!IDS.has(value.id)||typeof value.cash!=='number'||typeof value.rep!=='number'||!Number.isFinite(value.cash)||!Number.isFinite(value.rep)||value.cash<0||value.rep<0||value.cash>1e12||value.rep>1e12)throw Error('Invalid saved profile');
  return {id:value.id,cash:value.cash,rep:value.rep};
}
export function createProfileStore({sdk,db,auth,storage,confirmImport,deadline}){
  const key=uid=>'mmc-v1-profile:'+uid;
  const claimKey='mmc-v1-legacy-claimed';
  function assertAccount(uid){if(!uid||auth.currentUser?.uid!==uid)throw Error('Player account changed');}
  function backup(uid,profile){
    try{
      const existing=storage.getItem(key(uid)), encoded=JSON.stringify(profile);
      const old='mmc-v1-precloud-backup:'+uid;
      if(existing&&existing!==encoded&&!storage.getItem(old))storage.setItem(old,existing);
      storage.setItem(key(uid),encoded);
    }catch{} // A confirmed cloud profile remains authoritative even if local storage is unavailable.
  }
  async function createOnce(uid,value){
    assertAccount(uid);const candidate=cleanProfile(value);
    const ref=sdk.doc(db,'profiles',uid);
    const profile=await deadline(sdk.runTransaction(db,async tx=>{
      assertAccount(uid);
      const snapshot=await tx.get(ref);
      if(snapshot.exists())return cleanProfile(snapshot.data());
      tx.set(ref,{...candidate,createdAt:sdk.serverTimestamp()});
      return candidate;
    }));
    assertAccount(uid);backup(uid,profile);return profile;
  }
  async function load(uid){
    assertAccount(uid);
    // Only a successful server response may prove that a new player has no profile.
    const snapshot=await deadline(sdk.getDocFromServer(sdk.doc(db,'profiles',uid)));
    assertAccount(uid);
    if(snapshot.exists()){const profile=cleanProfile(snapshot.data());backup(uid,profile);return profile;}
    const scoped=storage.getItem(key(uid));
    if(scoped!==null)return createOnce(uid,cleanProfile(JSON.parse(scoped)));
    const legacy=storage.getItem('mmc-v1-profile');
    if(legacy&&!storage.getItem(claimKey)){
      let previous=null;try{previous=cleanProfile(JSON.parse(legacy));}catch{}
      if(previous&&confirmImport()){
        const profile=await createOnce(uid,previous);
        try{storage.setItem(claimKey,uid);}catch{}
        return profile;
      }
    }
    return null;
  }
  return {load,createOnce};
}
