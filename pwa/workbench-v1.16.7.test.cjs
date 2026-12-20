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
 await page.goto(base+'/index.html?device=1');
 for(const sel of ['#choices [data-car="02"]','#transmission-manual','#transmission-confirm'])await press(sel);
 await visible('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Menu Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{cash:0}));
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 const town=()=>page.evaluate(()=>{show('map');closeWalkthrough(true)});
 await town();
 const snap=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})};
 const cv=()=>page.evaluate(()=>document.querySelector('#smash-shop canvas').toDataURL());
 const plate=await page.evaluate(()=>vehicleRegistration.plate);
 const persisted=()=>page.evaluate(plate=>[vehicleArt.savedFinish('02',plate),vehicleArt.savedTint('02',plate)],plate);
 await press('#smash-map');await visible('#smash-shop');
 await press('[data-name="Yellow"]');const clear=await cv();
 await press('#smash-shop [data-tint="3"]');assert.notEqual(clear,await cv());
 assert.deepEqual(await persisted(),['',0]);
 for(const [width,height] of [[844,390],[390,844],[1280,800]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(180);await snap('booth'+width);
 }
 await page.mouse.click(2,2);await page.waitForSelector('#smash-shop',{state:'hidden'});
 assert.deepEqual(await persisted(),['',0]);
 await press('#smash-map');await press('[data-name="White"]');await press('#smash-shop [data-tint="2"]');
 await press('#smash-shop footer button');
 assert.deepEqual(await persisted(),['White',2]);
 await press('#shop-map-raceworks');await press('#shop-dyno');await press('#dyno-tune');await visible('#dyno-timing');
 assert(await page.isDisabled('#dyno-run'));
 const tab=async id=>{
  await press('#tune-tab-'+id);
  await visible('#tune-tab-'+id+'[aria-selected=true]');
  assert.equal(await page.locator('#dyno-categories [aria-selected=true]').count(),1);
 };
 assert.deepEqual(await page.locator('#dyno-categories button').allTextContents(),['Ignition','Fuel','Body','Extras']);
 await page.locator('#tune-tab-ignition').press('ArrowRight');
 await visible('#dyno-mainJet');
 await page.locator('#tune-tab-fuel').press('Home');
 await visible('#dyno-timing');
 for(const [width,height] of [[1280,800],[390,844],[360,720],[568,320],[640,360],[844,390]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(120);
  const top=async()=>Math.round((await page.locator('#dyno-categories').boundingBox()).y);
  const anchor=await top();
  for(const name of ['fuel','body','extras','ignition']){
   await tab(name);
   await snap(name+width);
   assert.equal(await top(),anchor,'Tab position '+name+' '+width);
   const details=await page.locator('#dyno-controls').evaluate(el=>{
    const area=el.querySelector('#dyno-category');
    return [el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight,area.scrollWidth-area.clientWidth,area.scrollHeight-area.clientHeight];
   });
   assert(details.every(n=>n<=1),name+' '+width+' overflow '+details);
   assert.equal(await page.locator('#dyno-timing').isVisible(),name==='ignition');
   assert.equal(await page.locator('#dyno-mainJet').isVisible(),name==='fuel');
   assert.equal(await page.locator('#dyno-empty').isVisible(),['body','extras'].includes(name));
  }
 }
 const val=k=>page.locator('#dyno-'+k).evaluate(b=>+b.value);
 {
  await press('#tune-tab-ignition');
  await page.focus('#dyno-timing');
  const key=async index=>page.evaluate(async i=>{
   const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   if(!window.pad){
    window.pad={index:0,id:'Deck',mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
    window.dispatchEvent(new Event('gamepadconnected'));await frames();
   }
   pad.buttons[i].value=1;await frames();pad.buttons[i].value=0;await frames();
  },index);
  const before=await val('timing');
  await key(15);assert.equal(await val('timing'),before+1);
  await key(14);assert.equal(await val('timing'),before);
  await key(13);assert.equal(await page.evaluate(()=>document.activeElement.id),'dyno-gap');
  await key(12);assert.equal(await page.evaluate(()=>document.activeElement.id),'dyno-timing');
 }
 const values={};
 for(const key of ['timing','gap','heatRange','mixture','mainJet','secondaryJet','secondaryOpen']){
  if(key==='mixture')await tab('fuel');
  await press('#dyno-'+key);
  const tool=page.locator('#dyno-controls .bench-tool svg');
  const r=await tool.boundingBox(),start=await val(key);
  const rotary=key==='timing'||key==='mixture'||key==='secondaryOpen';
  const x=r.x+r.width/2,y=r.y+r.height/2;
  await page.mouse.move(x,y-35);await page.mouse.down();
  await page.mouse.move(x+(key==='gap'?-24:25),y-(rotary?28:35),{steps:10});await page.mouse.up();
  values[key]=await val(key);assert.notEqual(values[key],start,key);
 }
 await tab('body');await tab('ignition');
 assert.equal(await val('timing'),values.timing);
 assert(await page.locator('#dyno-heatRange').evaluate(el=>el.parentElement.classList.contains('chosen')));
 await tab('fuel');assert.equal(await val('mainJet'),values.mainJet);
 await press('#dyno-reset');assert.equal(await val('mainJet'),0);assert.equal(await val('timing'),values.timing);
 await press('#dyno-cancel');await press('#dyno-tune');await visible('#dyno-timing');
 assert.equal(await val('mainJet'),0);
 for(const key of Object.keys(values)){
  if(key==='mixture')await tab('fuel');
  await press('#dyno-'+key+' ~ button:last-child');
 }
 await tab('extras');
 await press('#dyno-save');await page.waitForSelector('#dyno-controls',{state:'hidden'});
 await press('#dyno-tune');await visible('#dyno-timing');assert.equal(await val('mainJet'),1);
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 assert.deepEqual(await persisted(),['White',2]);
 const service=await page.evaluate(async()=>await MMCAccount.loadOfflineRaceService());
 assert.deepEqual(service.carbyByEngine.stock,{mixture:1,mainJet:1,secondaryJet:1,secondaryOpen:70});
 assert.equal(service.ignitionTimingOffsetDegrees,1);assert.equal(service.sparkPlug.gapMm,1.05);
 assert.equal(service.sparkPlug.heatRange,6);assert.equal(await page.evaluate(()=>state.cash),0);
 await page.evaluate(()=>{show('service');closeWalkthrough(true)});
 await press('#service-actions button:enabled');await visible('#timing-dialog .bench-tool');
 await snap('serviceTiming');await press('#timing-close');
 await press('#inspect-plug');await press('#service-actions button:enabled');
 await visible('#plug-service-dialog [data-tool=heatRange]');await snap('servicePlug');
 await press('#plug-service-close');
 for(const editor of ['stall','delay','diff',3]){
  await page.evaluate(async editor=>{
   const {editRatios}=await import('/pwa/ratio-editor-v1.16.7.mjs');
   const slot=({stall:'stallRpm',delay:'delay',diff:'diffRatio'})[editor]??'autoRatios';
   window.choice=editRatios({editor,slot,name:'Test',price:0},'TST-123',0);
  },editor);
  const field=page.locator('#works-gear-0'),before=await field.inputValue();
  const tool=page.locator('#works-ratios .bench-tool svg'),r=await tool.boundingBox();
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2-35);await page.mouse.down();
  await page.mouse.move(r.x+r.width/2+14,r.y+r.height/2-28,{steps:5});await page.mouse.up();
  assert.notEqual(await field.inputValue(),before,editor);
  await press('#works-ratios footer button');assert.equal(await page.evaluate(()=>choice),null);
 }
 for(const level of [1,0]){
  await page.evaluate(async level=>{
   const {wireTask}=await import('/pwa/instruments-v1.16.6.mjs');
   window.wired=wireTask({level,name:'Wide open throttle'});
  },level);
  const from=page.locator('.lead-panel button:not(.live)'),to=page.locator('.lead-panel .live');
  await from.dragTo(to);assert(await page.evaluate(()=>wired));
 }
 assert.deepEqual(errors,[]);
 console.log('Booth, prior finish, tint, cancellation, seven task gestures, account reload and zero cash passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await exercise(browser,true)}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
