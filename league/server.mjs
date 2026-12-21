import {createServer} from 'node:http';
import {league} from './store.mjs';
import {firebaseConfig} from '../pwa/firebase-config.js';
const handle=league(process.env.MMC_DB||'league.sqlite');
createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
 function fail(code,message){res.writeHead(code);res.end(JSON.stringify({error:message}))}
 try{
  if(req.method==='GET'&&req.url==='/club-api')return res.end(JSON.stringify({service:'mmc-league-1'}));
  if(req.method!=='POST'||req.url!=='/club-api')return fail(404,'Unavailable');
  if(!req.headers.authorization?.startsWith('Bearer '))return fail(401,'Sign in first');
  let body='';
  req.setEncoding('utf8');
  for await(const chunk of req){body+=chunk;if(body.length>32000)return fail(413,'Replay too long')}
  const auth=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+firebaseConfig.apiKey,{
   method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),
   body:JSON.stringify({idToken:req.headers.authorization.slice(7)})});
  const user=(await auth.json()).users?.[0];
  if(!auth.ok||!user?.emailVerified||user.disabled||!user.localId)return fail(401,'Sign in again');
  try{res.end(JSON.stringify(handle(user.localId,JSON.parse(body))))}
  catch(e){fail(400,e.code?'Request rejected':e.message)}
 }catch{fail(503,'League offline')}
}).listen(8765,'127.0.0.1');
