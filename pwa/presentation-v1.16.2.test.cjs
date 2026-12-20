// Local, fresh device profile. No real purchases or saved games.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
const types={'.mp3':'audio/mpeg','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json','.woff':'font/woff'};
const server=require('node:http').createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 const file=path.resolve(root,'.'+url.pathname);
 if(!file.startsWith(root+path.sep)||!require('fs').statSync(file,{throwIfNoEntry:false})?.isFile()){
  res.writeHead(404);res.end();return;
 }
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
 require('fs').createReadStream(file).pipe(res);
});
async function exercise(browser,touch){
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const base='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:844,height:390}:{width:1280,height:800},serviceWorkers:'block'});
 page.setDefaultTimeout(20000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const press=sel=>touch?page.tap(sel):page.click(sel);
 const visible=sel=>page.locator(sel).waitFor({state:'visible'});
 await page.addInitScript(()=>{
  window.capture={};const monitor=window.capture;
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(dest,...args){
   if(this instanceof AudioBufferSourceNode&&this.loop&&dest instanceof GainNode)monitor[this.buffer.duration>75?'music':'lot']=dest;
   if(this instanceof GainNode&&dest instanceof GainNode)monitor.radio=dest;
   if(this instanceof AudioWorkletNode){this.onprocessorerror=()=>monitor.broken=true;monitor.worklet=this;monitor.engine=dest;const meter=this.context.createAnalyser();connect.call(dest,meter);monitor.meter=meter;}
   return connect.call(this,dest,...args);
  };
 });
 await page.goto(base+'/index.html?device=1');
 for(const sel of ['#choices [data-car="01"]','#transmission-manual','#transmission-confirm'])await press(sel);
 await visible('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Menu Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash:100000}));
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 await press('#garage-cars-action');await visible('#collection');
 await page.waitForSelector('#factory-finish:enabled');
 const preview=()=>page.evaluate(()=>document.querySelector('#selected-preview').toDataURL());
 const before=await preview();
 await page.selectOption('#factory-finish',{label:'Genesis Blue'});
 const after=await preview();assert(after!==before);
 await press('#collection-select');await visible('#game[data-scene=garage]');
 await page.waitForFunction(()=>capture.music?.gain.value>.02&&capture.engine);
 await page.evaluate(()=>MMCDriveAudio.phase(false,true));
 await page.waitForFunction(()=>capture.lot?.gain.value>.05&&capture.radio?.gain.value>.01&&capture.music.gain.value===0);
 await page.evaluate(async()=>{
  MMCDriveAudio.prepare();await MMCDriveAudio.silent();MMCDriveAudio.phase(true);
  window.drive=setInterval(()=>MMCDriveAudio.drive({phase:'racing',myLane:'left',lanes:[{laneId:'left',modelId:'17',engineRunning:true,rpm:4200,throttle:.8,gear:2}]}),40);
 });
 await page.waitForFunction(()=>{
  const a=new Float32Array(capture.meter.fftSize);capture.meter.getFloatTimeDomainData(a);
  return a.some(v=>Math.abs(v)>.02);
 });
 assert(await page.evaluate(()=>[capture.music,capture.radio,capture.lot].every(g=>g.gain.value===0)));
 await page.evaluate(()=>{clearInterval(drive);MMCDriveAudio.drive(null)});
 await page.waitForFunction(()=>{const data=new Float32Array(capture.meter.fftSize);capture.meter.getFloatTimeDomainData(data);return data.every(v=>Math.abs(v)<.001)});
 assert(await page.evaluate(()=>{
  const a=new Float32Array(capture.meter.fftSize);capture.meter.getFloatTimeDomainData(a);
  return !capture.broken&&capture.music.gain.value===0&&a.every(v=>Math.abs(v)<.001);
 }));
 await page.evaluate(()=>MMCDriveAudio.phase(false));
 await page.waitForFunction(()=>capture.music.gain.value>.03);
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));await press('#garage-cars-action');await visible('#collection');
 await page.waitForSelector('#factory-finish:enabled');
 assert.equal(await page.inputValue('#factory-finish'),'Genesis Blue');
 await press('#collection-select');await page.evaluate(()=>{show('map');closeWalkthrough(true)});
 await press('#dealer-map');await visible('#dealership');
 const box=await page.locator('#lot-list').boundingBox();
 const session=await page.context().newCDPSession(page);
 const swipe=(type,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:box.x+box.width*.36,y:box.y+y}]});
 const choice=()=>page.textContent('#lot-name'),initial=await choice();
 await swipe('touchStart',box.height*.84);
 for(let i=1;i<=9;i++){await swipe('touchMove',box.height*(.84-i*.07));await page.waitForTimeout(23)}
 await swipe('touchEnd');await page.waitForTimeout(80);
 assert.equal(await choice(),initial);
 assert(await page.evaluate(()=>{
  const el=document.querySelector('#lot-list'),style=getComputedStyle(el.querySelector('button'));
  return el.scrollTop>0&&style.userSelect==='none'&&style.webkitTapHighlightColor==='rgba(0, 0, 0, 0)'&&!getSelection().toString();
 }));
 assert.deepEqual(errors,[]);
 console.log('Touch scrolling, plate colour persistence, engine signal, silent racing music, pause, fade return passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await exercise(browser,true)}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
