// No credentials in the repository. Production uses the official Admin SDK
// with Application Default Credentials and an explicitly selected project.
// https://firebase.google.com/docs/auth/admin/verify-id-tokens
// https://firebase.google.com/docs/auth/admin/manage-sessions
export function createFirebaseIdentityVerifier({auth,projectId,now=()=>Date.now()}){
 if(typeof auth?.verifyIdToken!=='function'||typeof projectId!=='string'||!projectId)throw new RangeError('Configured Firebase Admin authentication required');
 return async function verifyIdentity(token){
  if(typeof token!=='string'||token.length<20||token.length>8192)throw new RangeError('Invalid Firebase session');
  let d;
  try{d=await auth.verifyIdToken(token,true);}catch{throw new RangeError('Invalid or expired Firebase session');}
  if(typeof d.uid!=='string'||!d.uid||d.uid.length>128||d.aud!==projectId||d.iss!=='https://securetoken.google.com/'+projectId||
    d.firebase?.sign_in_provider!=='google.com'||d.email_verified!==true||!Number.isSafeInteger(d.exp)||d.exp*1000<=now())throw new RangeError('Verified Google account required');
  return {uid:d.uid,expiresAtMs:d.exp*1000};
 };
}
export async function initializeFirebaseAdmin(projectId){
 if(projectId!=='midnight-motor-club')throw new RangeError('Explicit MMC Firebase project required');
 // Optional dependency at deployment. Never install or contact production
 // automatically just to run local tests.
 const {initializeApp,applicationDefault}=await import('firebase-admin/app');
 const {getAuth}=await import('firebase-admin/auth');
 const {getFirestore}=await import('firebase-admin/firestore');
 const app=initializeApp({credential:applicationDefault(),projectId},'mmc-authoritative');
 return {verifyIdentity:createFirebaseIdentityVerifier({auth:getAuth(app),projectId}),db:getFirestore(app)};
}
