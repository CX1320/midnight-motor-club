import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// Actual account module graph, with simulated browser cache and Firebase SDK.
async function fixture(version,{stale=false,optionalUnavailable=false,authUnresponsive=false}={}){
 const root=new URL('../',import.meta.url),modules=new Map(),els=new Map(),timers=new Set(),requests=[];
 const byId=id=>{if(!els.has(id))els.set(id,{hidden:false,disabled:id==='google-login',textContent:id==='login-status'?'Connecting…':'',events:{},addEventListener(k,f){this.events[k]=f;}});return els.get(id);};
 const auth={currentUser:null},window={MMCMenu:{setScene(){}},addEventListener(){}};
 const context=vm.createContext({window,document:{getElementById:byId,addEventListener(){}},localStorage:{},console,
  setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);},setInterval(){},Promise,URL});
 const sdkModules={
  'firebase-app.js':{initializeApp:()=>({})},
  'firebase-auth.js':{getAuth:()=>auth,GoogleAuthProvider:class{setCustomParameters(){}},onAuthStateChanged:(_,cb)=>{if(!authUnresponsive)cb(null);}},
  'firebase-firestore.js':{getFirestore:()=>({})}
 };
 const dynamic=async(spec,parent)=>{
  requests.push(spec);
  if(optionalUnavailable&&(spec.includes('cash-days-store')||spec.includes('maccas-store')))throw Error('Optional race module unavailable');
  if(spec.startsWith('https:')){
   const exports=sdkModules[spec.split('/').pop()];assert.ok(exports);
   const m=new vm.SyntheticModule(Object.keys(exports),function(){for(const [k,v] of Object.entries(exports))this.setExport(k,v);},{context});
   await m.link(()=>{});await m.evaluate();return m;
  }
  const m=load(new URL(spec,parent.identifier));if(m.status==='unlinked')await m.link(linker);if(m.status==='linked')await m.evaluate();return m;
 };
 const load=url=>{
  if(!modules.has(url.href)){
   let source=readFileSync(fileURLToPath(url),'utf8');
   if(stale&&url.pathname.endsWith('/cash-days.mjs'))source=source.replace(/^export const CASH_DAYS_(ENTRY|POT)=.*;\n/gm,'');
   modules.set(url.href,new vm.SourceTextModule(source,{context,identifier:url.href,importModuleDynamically:dynamic}));
  }
  return modules.get(url.href);
 };
 const linker=(spec,parent)=>load(new URL(spec,parent.identifier));
 const entry=load(new URL('pwa/account-v'+version+'.js',root));
 await entry.link(linker);await entry.evaluate();
 // Allow the mocked asynchronous ESM SDK bootstrap to run.
 for(let i=0;i<10;i++)await new Promise(resolve=>setImmediate(resolve));
 return {byId,modules,requests,timers,window};
}
await assert.rejects(fixture('1.6.2',{stale:true}),/does not provide an export named 'CASH_DAYS_(ENTRY|POT)'/);
for(const version of ['1.6.3','1.7.0'])for(const options of [{stale:true},{stale:true,optionalUnavailable:true}]){
 const f=await fixture(version,options);
 assert.equal(f.byId('google-login').disabled,false);
 assert.equal(f.byId('login-status').textContent,'');
 assert.equal(typeof f.byId('google-login').events.click,'function');
 assert.ok(!f.requests.some(s=>s.includes('cash-days')||s.includes('maccas-store')));
 assert.ok(![...f.modules.keys()].some(s=>s.includes('cash-days')||s.includes('maccas-store')));
}
const timed=await fixture('1.7.0',{authUnresponsive:true});
assert.equal(timed.byId('google-login').disabled,true);
for(const fn of timed.timers)fn();
assert.match(timed.byId('login-status').textContent,/timed out/);
console.log('Login cache regression: reproduced V1.6.2 ESM failure; V1.6.3 and V1.7.0 boot with stale or unavailable Cash Days, and reports stalled authentication.');
