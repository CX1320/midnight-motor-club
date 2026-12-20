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
 const visible=sel=>page.locator(sel).first().waitFor({state:'visible'});
 await page.goto(base+'/index.html?device=1');
 for(const sel of ['#choices [data-car="01"]','#transmission-auto','#transmission-confirm'])await press(sel);
 await visible('#game[data-scene=garage]');
 await page.evaluate(async()=>{
  await MMCAccount.issueLicence('Menu Driver');
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {sdk,db,uid}=await openTestStore();
  const car=await MMCAccount.ensureStarterVehicle();
  const {SETS}=await import('/graphics-overhaul/physics/engine-projects-v1.16.3.mjs');
  await sdk.runTransaction(db,tx=>{
   tx.update(sdk.doc(db,'profiles',uid),{cash:2000000,rep:25});
   tx.set(sdk.doc(db,'engineProjects',uid),{plate:car.plate,installed:'stock',parts:[...SETS.ls,...SETS.coyote,...SETS.barra,...SETS.k24],spareRevision:0,spares:{}});
   tx.set(sdk.doc(db,'vehicleWear',car.plate),{epoch:0,health:{'stock/bearings':20e6,tyres:100e6},removed:{}});
  });
 });
 await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
 await page.evaluate(()=>closeWalkthrough(true));
 for(const [shop,rep] of [['vanta',75],['overpass',75],['rookline',75]]){
  await page.evaluate(async({shop,rep})=>{
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
   const {sdk,db,uid}=await openTestStore(),a=MMCAccount;
   await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{rep}));
   await a.engineProject('remove','stock','stock');
   const list=async store=>(await a.loadPerformanceShop(store)).items;
   const {supplier}=await import('/graphics-overhaul/physics/progression-v1.16.20.mjs');
   for(const slot of ['block','crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket']){
    const store=supplier({shopId:shop,slot,requiredMotor:'hemi'});
    const item=(await list(store)).find(p=>p.id.startsWith('pro16_'+shop+'_')&&p.slot===slot);
    if(!item)throw Error(shop+' missing '+slot);
    await a.buyAndInstall(item,store);
   }
   const lead=(await list('overpass')).find(p=>p.kitLead&&p.kitId.startsWith('pro16_'+shop+'_'));
   if(!lead)throw Error(shop+' missing kit');
   const cash=a.getProfile().cash;
   for(const wrong of ['vanta','rookline']){
    if((await list(wrong)).some(p=>p.adderKind==='turbo'))throw Error('Wrong turbo shelf');
    try{await a.kitAction(wrong,lead.kitId,'kit');throw Error('Wrong seller accepted')}
    catch(e){if(!/Wrong kit or supplier/.test(e.message))throw e}
   }
   if(a.getProfile().cash!==cash)throw Error('Wrong shop charged');
   if(shop==='vanta'){
    const stages=(await list('overpass')).filter(p=>p.kitLead&&p.kitId.startsWith('step17_'));
    if(stages.length!==3)throw Error('Missing intermediate turbos');
    let prior=0;
    for(const stage of stages){
     const order=await a.kitAction('overpass',stage.kitId,'kit');
     for(const piece of order.parts)await a.kitAction('overpass',stage.kitId,'buyPiece',piece.key);
     await a.kitAction('overpass',stage.kitId,'installKit');
     const {sheet}=await a.dyno((await a.engineProject()).plate,crypto.randomUUID());
     if(sheet.crankHp<=prior)throw Error('Turbo progression');
     prior=sheet.crankHp;
    }
   }
   const kit=await a.kitAction('overpass',lead.kitId,'kit');
   if(kit.parts.length!==6)throw Error('Kit size');
   for(const part of kit.parts)await a.kitAction('overpass',lead.kitId,'buyPiece',part.key);
   await a.kitAction('overpass',lead.kitId,'installKit');
  },{shop,rep});
  await page.reload();await visible('#game[data-scene=garage][data-licence=issued]');
  await page.evaluate(async shop=>{
   const a=MMCAccount,p=await a.engineProject();
   const info=await a.inspectWear();
   if(info.fitted.filter(p=>p.catalogId?.startsWith('pro16_')).length!==11)throw Error('Incomplete saved engine');
   const progress=(await a.loadPerformanceShop(shop)).swapStatus;
   if(!progress.includes('9/9')||progress.includes('undefined'))throw Error('Wrong engine '+progress);
   const {sheet:base}=await a.dyno(info.plate,crypto.randomUUID());
   if(!(base.crankHp>=5000))throw Error(shop+' base pull '+base.crankHp);
   if(shop==='rookline'){
    const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
    const {sdk,db,uid}=await openTestStore();
    await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{rep:100}));
    const order=async(slot,level,ratios)=>{
     const {jobSupplier}=await import('/graphics-overhaul/physics/progression-v1.16.20.mjs');
     const seller=jobSupplier({slot,level});
     const {items,plate}=await a.raceworks(null,seller);
     const item=items.find(i=>i.slot===slot&&(level==null||level===i.level)&&(!ratios||i.editor));
     if(!item)throw Error('Missing job '+slot+' '+level);
     if(!item.installed)await a.raceworks({...item,plate,ratios},seller);
    };
    const startCash=a.getProfile().cash;
    for(const shop of ['overpass','rookline','raceworks','vanta']){
     const coolers=(await a.raceworks(null,shop)).items.filter(i=>i.slot==='transCooler');
     if(coolers.length!==2||coolers[0].price!==450||coolers[1].price!==950)throw Error('Missing coolers '+shop);
    }
    const plateJob=await a.raceworks(null,'vanta');
    const fan=plateJob.items.find(i=>i.slot==='transCooler'&&i.level===2);
    await a.raceworks({...plateJob.items.find(i=>i.slot==='transCooler'&&i.level===1),plate:plateJob.plate},'vanta');
    let stale=false;
    try{await a.raceworks({...fan,plate:plateJob.plate},'vanta')}catch(e){stale=/changed/i.test(e.message)}
    if(!stale||startCash-a.getProfile().cash!==450)throw Error('Stale cooler quote');
    await order('transCooler',2);
    const ctx=await a.inspectWear();
    const {installedParts}=await import('/pwa/clipboard-v1.16.20.mjs');
    if(startCash-a.getProfile().cash!==950||ctx.controllers.transCooler!==2||!installedParts(ctx).some(p=>p.slot==='transCooler'&&p.line==='Fan-assisted'))throw Error('Cooler checkout');
    await order('frame',4);await order('bars',1);await order('chutes',2);
    for(const [store,id] of [['raceworks','cs161-01-hoo-320-140-15'],['vanta','mm10_vanta_01_auto'],['vanta','mm10_vanta_01_converter'],['rookline','mm10_rookline_01_bravex-diff']]){
     const item=(await a.loadPerformanceShop(store)).items.find(i=>i.id===id);
     if(!item)throw Error('Missing '+id);
     await a.buyAndInstall(item,store);
    }
    const retrofit=(await a.raceworks(null,'rookline')).items.find(i=>i.slot==='transLaunch');
    if(!retrofit.installed||retrofit.price!==0)throw Error('Aftermarket transbrake charged twice');
    const balance=a.getProfile().cash;
    await order('twoStep',4000);await order('launchBoost',15);
    const saved=(await a.inspectWear()).controllers;
    if(saved.twoStep!==4000||saved.launchBoost!==15||a.getProfile().cash!==balance)throw Error('ECU tuning lost');
    for(const seller of ['vanta','rookline','overpass']){
     const jobs=(await a.raceworks(null,seller)).items;
     if(jobs.some(i=>i.editor&&/Ratio/.test(i.slot)))throw Error('Custom gearing outside C&S');
    }
    await order('autoRatios',3,[240,145,100]);
    await order('autoRatios',2,[155,100]);await order('diffRatio',null,[305]);await order('stallRpm',null,[3200]);
    if((await a.dynoOptions(info.plate)).fuel!=='Carby')await order('fuel-hemi','Carby');
    for(const slot of ['boostRamp','transLaunch','proShift','coupling','antiLag','aero','squat','lockup','boostMode','nitrousRamp','nitrousTime','nitrousStart'])await order(slot);
    await order('proShift',8400);
    await a.saveDynoTune(info.plate,{timing:0,gap:100,heatRange:5,mixture:1,mainJet:2,secondaryJet:2});
    const {sheet}=await a.dyno(info.plate,crypto.randomUUID());
    if(!(sheet.crankHp>5000))throw Error('Garage pull '+sheet.crankHp);
    if((await a.dyno(info.plate))[0].crankHp!==sheet.crankHp)throw Error('Dyno history');
   }
   if(!(await a.kitAction('overpass','pro16_'+shop+'_01_588_twins','kit')).installed)throw Error('Kit missing on reload');
   await a.fitPerformanceItem(p.swapBlock.instanceId,true);
   if(!(await a.engineProject()).emptyBay)throw Error('Block removal failed');
   await a.engineProject('fit','stock','stock');
  },shop);
  console.log(shop,'passed');
 }
 await page.evaluate(async()=>{
  const a=MMCAccount;
  async function buy(shop,slot,level){
   const {items,plate}=await a.raceworks(null,shop),item=items.find(i=>i.slot===slot&&i.level===level);
   if(!item)throw Error('Missing '+slot);
   await a.raceworks({...item,plate},shop);
  }
  await buy('raceworks','swap','manual');
  const {items,plate}=await a.raceworks(null,'raceworks');
  if(items.some(i=>i.slot==='transCooler'))throw Error('Cooler offered on a manual');
  const gear=items.find(i=>i.slot==='manualRatios'&&i.editor===5);
  const quote={...gear,plate,ratios:[310,200,150,110,82]};
  const wallet=a.getProfile().cash;
  let refused=false;
  try{await a.raceworks(quote,'rookline')}catch(e){refused=e.message==='Order changed'}
  if(!refused||a.getProfile().cash!==wallet)throw Error('Stale ratio quote accepted');
  await a.raceworks(quote,'raceworks');
  const before=a.getProfile().cash;
  await buy('vanta','slipper',750);await buy('vanta','slipper',1000);await buy('vanta','biteDelay',80);
  if(before-a.getProfile().cash!==1650)throw Error('Slipper checkout');
 });
 await page.reload();await visible('#game[data-scene=garage]');
 const jobs=await page.evaluate(async()=>(await MMCAccount.raceworks(null,'raceworks')).items);
 assert.deepEqual(jobs.find(i=>i.slot==='manualRatios').prior,[310,200,150,110,82]);
 assert.deepEqual(jobs.find(i=>i.slot==='diffRatio').prior,[305]);
 const tune=await page.evaluate(async()=>(await MMCAccount.inspectWear()).controllers);
 assert.equal(tune.transCooler,2);assert.equal(tune.slipper,1000);assert.equal(tune.biteDelay,80);
 assert.deepEqual(errors,[]);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
