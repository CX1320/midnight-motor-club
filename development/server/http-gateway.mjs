// Small Node HTTP JSON transport for local integration. Deploy only behind
// trusted HTTPS termination after credential, throughput and abuse testing.
// Session tokens are server-issued, never included in URLs or logged.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
const MAX_BODY=16384,MAX_SESSIONS=200,SESSION_SILENCE_MS=15000,REQUESTS_PER_SECOND=160;
const token=()=>randomBytes(32).toString('base64url');
const fail=(code,message)=>Object.assign(new Error(message),{httpStatus:code});
function bearer(req){const match=/^Bearer ([A-Za-z0-9._~-]{1,8192})$/.exec(req.headers.authorization??'');if(!match)throw fail(401,'Authentication required');return match[1];}
async function json(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']??''))throw fail(415,'JSON required');
 if(Number(req.headers['content-length']??0)>MAX_BODY)throw fail(413,'Request too large');
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>MAX_BODY)throw fail(413,'Request too large');chunks.push(chunk);}
 try{const o=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!o||typeof o!=='object'||Array.isArray(o))throw Error();return o;}catch{throw fail(400,'Invalid JSON');}
}
function exact(o,keys){if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k)))throw fail(400,'Unknown or invalid request field');}
export function createLobbyHttpGateway({directory,verifyIdentity,allowedOrigins=[],now=()=>Date.now(),autoTick=true,onFault=()=>{}}){
 if(typeof verifyIdentity!=='function'||!directory||!Array.isArray(allowedOrigins))throw new RangeError('Trusted gateway configuration required');
 const sessions=new Map(),ipWindows=new Map();
 function write(res,status,data){if(res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
 function drop(key,s){
  // Local reference directory still has a fail-closed recovery path.
  // In a server fault keep the account/session locked rather than inventing
  // a successful disconnect or refund.
  directory.disconnectConfirmed(s.handle);sessions.delete(key);
 }
 function checkedSession(key){
  const s=sessions.get(key),t=now();
  if(!s)throw fail(401,'Session expired');
  if(t>=s.expiresAtMs||t-s.lastSeen>=SESSION_SILENCE_MS){try{drop(key,s);}catch{onFault('disconnect-recovery');}throw fail(401,'Session expired');}
  if(t-s.windowAt>=1000){s.windowAt=t;s.count=0;}
  if(++s.count>REQUESTS_PER_SECOND)throw fail(429,'Rate limit');
  s.lastSeen=t;return s;
 }
 // Explicit dispatch only: no dynamic invocation of directory host methods.
 function dispatch(handle,action,args){
  switch(action){
   case 'view':{exact(args,[]);const state=directory.view(handle);return {state,race:state.roomId?directory.raceSnapshot(handle):null};}
   case 'join':exact(args,[]);return directory.join(handle);
   case 'leave':exact(args,[]);return directory.leave(handle);
   case 'activity':exact(args,[]);return directory.userActivity(handle);
   case 'friend-request':exact(args,['driverName']);return directory.friendRequest(handle,args.driverName);
   case 'friend-answer':exact(args,['requestId','accept']);return directory.answerFriend(handle,args.requestId,args.accept);
   case 'friend-remove':exact(args,['driverName']);return directory.removeFriend(handle,args.driverName);
   case 'invite':exact(args,['driverName']);return directory.invite(handle,args.driverName);
   case 'invite-answer':exact(args,['inviteId','accept']);return directory.answerInvite(handle,args.inviteId,args.accept);
   case 'ping':exact(args,[]);return directory.issuePing(handle);
   case 'pong':exact(args,['nonce']);return directory.acknowledgePing(handle,args.nonce);
   case 'challenge-cars':exact(args,['driverName']);return directory.challengeCars(handle,args.driverName);
   case 'challenge':exact(args,['driverName','ownPlate','opponentPlate','stakeCash']);return directory.challenge(handle,args);
   case 'challenge-answer':exact(args,['challengeId','accept']);return directory.answerChallenge(handle,args.challengeId,args.accept);
   case 'choose-lane':exact(args,['matchId','choice']);return directory.chooseLane(handle,args.matchId,args.choice);
   case 'race-input':exact(args,['raceId','packet']);return directory.receiveRaceInput(handle,args.raceId,args.packet);
   case 'rematch':exact(args,['challengeId']);return directory.rematch(handle,args.challengeId);
   case 'dismiss-results':exact(args,[]);return directory.dismissResults(handle);
   case 'chat':exact(args,['sequence','text']);return directory.sendChat(handle,args);
   default:throw fail(404,'Unknown multiplayer action');
  }
 }
 async function authenticate(idToken){
  try{const identity=await verifyIdentity(idToken);if(!identity||typeof identity.uid!=='string'||!identity.uid||!Number.isSafeInteger(identity.expiresAtMs)||identity.expiresAtMs<=now())throw Error();return identity;}catch{throw fail(401,'Invalid or expired Firebase session');}
 }
 const server=createServer(async(req,res)=>{
  try{
   const origin=req.headers.origin;
   if(origin){if(!allowedOrigins.includes(origin))throw fail(403,'Origin not allowed');res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
   if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'300'});res.end();return;}
   if(req.method!=='POST')throw fail(405,'POST required');
   const path=req.url;
   if(path==='/v1/connect'){
    const ip=req.socket.remoteAddress??'unknown',t=now(),old=ipWindows.get(ip);
    const w=!old||t-old.start>=60000?{start:t,count:0}:old;w.count++;ipWindows.set(ip,w);
    if(w.count>30||sessions.size>=MAX_SESSIONS)throw fail(429,'Too many connections');
    const body=await json(req);exact(body,[]);
    const identity=await authenticate(bearer(req));
    if(sessions.size>=MAX_SESSIONS)throw fail(429,'Too many connections');
    const handle=directory.connectAuthenticated(identity.uid),key=token();
    sessions.set(key,{handle,uid:identity.uid,expiresAtMs:identity.expiresAtMs,lastSeen:now(),windowAt:now(),count:0});
    return write(res,200,{sessionToken:key,expiresAtMs:identity.expiresAtMs});
   }
   const key=bearer(req),s=checkedSession(key),body=await json(req);
   // Do not dispatch a stale request completing after concurrent disconnect.
   if(sessions.get(key)!==s||now()>=s.expiresAtMs)throw fail(401,'Session expired');
   if(path==='/v1/renew'){
    exact(body,['idToken']);const identity=await authenticate(body.idToken);
    if(identity.uid!==s.uid||sessions.get(key)!==s)throw fail(401,'Account changed');
    s.expiresAtMs=identity.expiresAtMs;return write(res,200,{expiresAtMs:s.expiresAtMs});
   }
   if(path==='/v1/disconnect'){exact(body,[]);drop(key,s);return write(res,200,{ok:true});}
   if(path!=='/v1/action')throw fail(404,'Unknown route');
   exact(body,['action','args']);if(typeof body.action!=='string')throw fail(400,'Action required');
   return write(res,200,{ok:true,data:dispatch(s.handle,body.action,body.args??{})??null});
  }catch(e){
   const status=e.httpStatus??(e instanceof RangeError?400:500);
   if(status===500)onFault('request-failed');
   write(res,status,{ok:false,error:status===500?'Multiplayer temporarily unavailable':String(e.message).slice(0,180)});
  }
 });
 server.requestTimeout=5000;server.headersTimeout=5000;server.maxHeadersCount=32;
 function tick(){
  const t=now();
  for(const [key,s] of sessions)if(t>=s.expiresAtMs||t-s.lastSeen>=SESSION_SILENCE_MS){try{drop(key,s);}catch{onFault('disconnect-recovery');}}
  for(const [ip,w] of ipWindows)if(t-w.start>=60000)ipWindows.delete(ip);
  try{directory.tick();}catch{onFault('directory-tick');}
 }
 const timer=autoTick?setInterval(tick,50):null;timer?.unref();
 return {server,tick,close(){if(timer)clearInterval(timer);for(const [key,s] of sessions){try{drop(key,s);}catch{onFault('disconnect-recovery');}}return new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}};
}
