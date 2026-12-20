// Run with Node + Playwright from the project checkout. Exercise a real
// installation in a subdirectory, with no external game or account service.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const vm=require('node:vm'),http=require('node:http');
const root=path.resolve(__dirname,'..'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'mmc-device-sw-'));
const files=Array.from(vm.runInNewContext(fs.readFileSync(path.join(__dirname,'test-files-v1.16.22.js'),'utf8')+';MMC_TEST_FILES'));
const types={'.mp3':'audio/mpeg','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json','.woff':'font/woff'};
for(const name of files)assert(fs.statSync(path.join(root,name)).size>0,name);
assert(!files.some(name=>name.includes('/trash/')||name.includes('v1.13.11')||name.includes('.test.')));
assert.equal(new Set(files).size,files.length);
let disconnected=false,stale=true;
const requests=new Map(),cookies=[];
const server=http.createServer((req,res)=>{
 if(disconnected){req.socket.destroy();return}
 const url=new URL(req.url,'http://127.0.0.1');
 if(!url.pathname.startsWith('/mmc/')){res.writeHead(404);res.end();return}
 const name=url.pathname.slice('/mmc/'.length)||'index.html';
 const send=(type,data)=>{res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(data)};
 if(name==='seed')return send('text/html','<title>Fixture</title>');
 requests.set(name,(requests.get(name)||0)+1);
 if(files.includes(name)&&req.headers.cookie)cookies.push(name);
 if(name==='index.html'&&stale)return send('text/html','<title>Old version</title>');
 const ext=path.extname(name),type=types[ext],file=path.resolve(root,name);
 if(!type||!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return}
 if(fs.statSync(file,{throwIfNoEntry:false})?.isFile())return send(type,fs.readFileSync(file));
 res.writeHead(404);res.end();
});
async function open(){
 const context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'],viewport:{width:844,height:390}});
 context.setDefaultTimeout(15000);
 return context;
}
const rpc=(page,type='MMC_TEST_STATUS',version='1.16.22')=>page.evaluate(async({type,version})=>{
 const worker=(await navigator.serviceWorker.ready).active;
 return new Promise((resolve,reject)=>{
  const port=new MessageChannel(),timer=setTimeout(()=>reject(Error('No '+type+' reply')),20000);
  port.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)};
  worker.postMessage({type,version},[port.port2]);
 });
},{type,version});
async function main(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const scope='http://127.0.0.1:'+server.address().port+'/mmc/';
 let browser=await open();
 try{
  let page=await browser.newPage();
  await page.goto(scope+'seed');
  await page.evaluate(async scope=>{
   document.cookie='private=not-for-the-cache';
   await navigator.serviceWorker.register('./sw.js',{scope:'./'});
   await navigator.serviceWorker.ready;
   // Simulate an earlier installation with a saved race. It must never be
   // picked as the home screen after the change to device careers.
   const prefix='mmc-races|'+scope+'|';
   const pack={entry:scope+'offline-racing-v1.13.10.html',name:prefix+'pack-old'};
   await (await caches.open(prefix+'index')).put(scope+'pwa/.active-races',Response.json(pack));
   await (await caches.open(pack.name)).put(pack.entry,new Response('<title>Old race</title>',{headers:{'Content-Type':'text/html'}}));
  },scope);
  assert.equal((await rpc(page)).ready,false);
  assert.equal((await rpc(page,'MMC_CACHE_TEST','1.13.10')).versionMismatch,true);
  assert.equal((await rpc(page,'MMC_CACHE_RACES','1.13.10')).versionMismatch,true);
  const failed=await rpc(page,'MMC_CACHE_TEST');
  assert.equal(failed.ok,false);assert.match(failed.error,/index.html/);
  assert.equal((await rpc(page)).ready,false);
  disconnected=true;await browser.setOffline(true);
  const preview=await browser.newPage();
  await preview.goto(scope);assert.match(await preview.locator('body').innerText(),/Connect once/);await preview.close();
  disconnected=false;await browser.setOffline(false);stale=false;
  const installed=await Promise.all([rpc(page,'MMC_CACHE_TEST'),rpc(page,'MMC_CACHE_TEST')]);
  for(const result of installed)assert.deepEqual(result,{ok:true,version:'1.16.22',ready:true,enabled:true});
  assert.equal((await rpc(page)).ready,true);
  assert.deepEqual(cookies,[],'Static downloads must omit credentials');
  for(const name of files)assert.equal(requests.get(name),name==='index.html'?2:1,'Only failed files should be retried · '+name);
  const saved=await page.evaluate(async scope=>{
   const cache=await caches.open('mmc-device|'+scope+'|pack-1.16.22');
   return (await cache.keys()).map(k=>k.url.slice(scope.length)).sort();
  },scope);
  assert.deepEqual(saved,files);
  await browser.close();
  // Restart Chromium without an HTTP cache, an open tab or a network.
  disconnected=true;browser=await open();await browser.setOffline(true);
  page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const path of ['index.html?device=1','?device=1','index.html','']){
   await page.goto(scope+path);
   await page.waitForSelector('#choices [data-car="01"]');
   assert.equal(await page.evaluate(()=>MMCAccount.deviceOnly),true);
   assert.equal((await rpc(page)).ready,true);
  }
  await page.reload();await page.waitForSelector('#choices [data-car="01"]');
  await page.goto(scope+'index.html?choose=1');await page.waitForSelector('#device-play:enabled');
  await page.goto(scope+'?device=0');await page.waitForSelector('#google-login',{state:'attached'});
  await page.goto(scope+'offline-racing-v1.13.10.html');
  assert.equal(page.url(),scope+'index.html?device=1');
  await page.waitForSelector('#choices [data-car="01"]');
  await page.locator('#choices [data-car="01"]').click();
  await page.locator('#transmission-auto').click();await page.locator('#transmission-confirm').click();
  await page.waitForSelector('#game[data-scene="garage"]');
  await page.evaluate(()=>MMCAccount.issueLicence('Device Driver'));
  await page.goto(scope);await page.waitForSelector('#game[data-scene="garage"]');
  await page.evaluate(()=>closeWalkthrough(true));
  await page.locator('#garage-town-action').click();
  await page.waitForSelector('#game[data-scene="map"]');
  await page.evaluate(()=>closeWalkthrough(true));
  await page.locator('#mechanic-map').click();await page.waitForSelector('#mechanic .mech-jobs');
  await page.evaluate(()=>closeWalkthrough(true));
  await page.locator('#mechanic-back').click();
  await page.waitForSelector('#game[data-scene="map"]');
  await page.evaluate(()=>closeWalkthrough(true));
  await page.locator('#maccas-map').click();
  await page.getByRole('button',{name:/Challenge Nate/}).click();
  const left=await page.getByRole('button',{name:'Left lane',exact:true}).boundingBox();
  const right=await page.getByRole('button',{name:'Right lane',exact:true}).boundingBox();
  await page.mouse.move(left.x+left.width/2,left.y+left.height/2);await page.mouse.down();
  await page.mouse.move(right.x+right.width/2,right.y+right.height/2,{steps:6});
  assert.equal(await page.locator('.lane-board').getAttribute('data-aim'),'right');
  await page.mouse.up();
  await page.waitForFunction(()=>document.querySelector('.mmc-offline-track')?.dataset.phase==='racing'||
   document.querySelector('#mmc-shell')?.dataset.scene==='race');
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.offline-overlay:not([hidden])').count(),0,await page.locator('body').innerText());
  assert(page.workers().some(w=>w.url().includes('/physics/offline-race-worker-')));
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(async()=>fetch('pwa/account-v1.16.22.js?private=1').then(()=>true,()=>false)),false);
  assert.equal(await page.evaluate(async()=>fetch('release.json').then(()=>true,()=>false)),false);
  // Missing files clear the ready badge and can be repaired independently.
  await page.evaluate(async scope=>{
   const cache=await caches.open('mmc-device|'+scope+'|pack-1.16.22');
   await cache.delete(scope+'pwa/mechanic-v1.14.0.css');
  },scope);
  assert.equal((await rpc(page)).ready,false);
  disconnected=false;await browser.setOffline(false);
  assert.equal((await rpc(page,'MMC_CACHE_TEST')).ready,true);
  assert.equal(requests.get('pwa/mechanic-v1.14.0.css'),2);
  await page.goto(scope+'?choose=1');await page.waitForSelector('#device-play:enabled');
  assert.equal(requests.get('index.html'),3,'Online navigation should fetch the live release');
  console.log('Device offline pack passed · '+files.length+' files, retry, browser restart, selector, garage, town, mechanic, street race worker and online return.');
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{
 server.close();fs.rmSync(profile,{recursive:true,force:true});
});
