export const limits=Object.freeze({vanta:25,overpass:50,rookline:75,raceworks:100});
const labels={vanta:'Vanta',overpass:'Overpass',rookline:'Rookline',raceworks:'C&S'};
export function score(rep,sc){
 return Math.max(Number.isFinite(rep)?rep:0,Number.isFinite(sc)?sc:0);
}
export function lockedMessage(shop){
 const n=limits[shop];
 return labels[shop]+' locked · Reach '+n+' REP or '+n+' SC.';
}
// Read the actual wallet. cleanProfile intentionally keeps only the HUD fields.
export async function requireAccess({sdk,db,uid,tx,shop='raceworks'},wallet){
 if(!Object.hasOwn(limits,shop))return;
 if(!uid)throw Error('Player account changed');
 const read=async path=>{
  const ref=sdk.doc(db,path,uid);
  return (await (tx?tx.get(ref):sdk.getDocFromServer(ref))).data()??{};
 };
 const profile=wallet??await read('profiles');
 if(score(profile.rep,profile.sc??profile.streetCred)>=limits[shop])return;
 const driver=await read('driverProfiles');
 if(score(0,driver.sc??driver.streetCred)<limits[shop])throw Error(lockedMessage(shop));
}
