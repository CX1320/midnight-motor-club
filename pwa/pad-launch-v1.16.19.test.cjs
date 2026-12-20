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
 for(const transmission of ['manual','automatic']){
 const page=await browser.newPage({hasTouch:true,viewport:{width:844,height:390},serviceWorkers:'block'});
 page.setDefaultTimeout(20000);page.on('pageerror',e=>console.log(e.message));
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 await page.goto(base+'/index.html?device=1');
 await page.waitForSelector('#choices [data-car="01"]:visible');
 await page.waitForFunction(()=>window.MMCInput&&window.MMCMenu);
 await page.evaluate(async transmission=>{
 const {openOfflineTrack}=await import('/graphics-overhaul/physics/offline-track-ui-v1.16.19.mjs');
 const host=document.createElement('main');
 host.style.cssText='position:fixed;inset:0;z-index:2147483600';
 document.body.append(host);
 const pad={connected:true,index:0,id:'Test controller',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))};
 window.pressPad=(i,v)=>pad.buttons[i].value=v;
 Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
 dispatchEvent(new Event('gamepadconnected'));
 // Feed a deterministic stage beam to the UI while recording real controller commands.
 window.Worker=class extends Worker{
  constructor(...args){
   super(...args);
   this.addEventListener('message',({data})=>{
    if(data.type==='frame')Object.assign(data.frame.lanes.find(l=>l.laneId===data.frame.myLane),{atStage:!!window.onBeam,gear:1,canToggleDirection:true});
   });
  }
  postMessage(m,...args){if(m.type==='step'){window.latest=m.controls;if(m.controls.selectReverse)window.reversed=true}super.postMessage(m,...args)}
 };
 await openOfflineTrack(host,{onPhase:name=>MMCMenu.setScene(name),mode:'guest',player:{plate:'TST-001',modelId:'01',transmission,upgrades:transmission==='automatic'?[{catalogId:'mm10_vanta_01_auto',condition:100}]:[]}});
 },transmission);
 await page.locator('main:last-child .mmc-offline-track').last().getByRole('button',{name:'Start',exact:true}).click();
 await page.waitForSelector('.mmc-launch-button:visible');
 const auto=transmission==='automatic';
 assert.equal(await page.locator('.mmc-handbrake').isVisible(),!auto);
 await page.evaluate(auto=>{if(!auto)pressPad(6,1);pressPad(0,1)},auto);
 await page.waitForFunction(auto=>(auto||window.latest?.clutchPedal===1)&&MMCInput.getState().race.launch,auto);
 await page.evaluate(()=>window.onBeam=true);
 await page.waitForFunction(auto=>auto?window.latest?.transbrake:window.latest?.twoStep,auto);
 assert(!await page.evaluate(()=>window.reversed||latest.handbrake||latest.footBrake));
 assert.equal(await page.locator('.mmc-launch-button small').textContent(),'A');
 await page.evaluate(auto=>pressPad(0,0),auto);
 await page.waitForFunction(()=>!latest.transbrake&&!latest.twoStep);
 assert.deepEqual(errors,[]);
 console.log(transmission,'controller across stage and release passed');
 await page.close();
 }
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
