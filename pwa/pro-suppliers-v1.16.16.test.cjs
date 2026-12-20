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
 for(const [shop,rep] of [['vanta',25],['overpass',50],['rookline',75]]){
  await page.evaluate(async({shop,rep})=>{
   const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
   const {sdk,db,uid}=await openTestStore(),a=MMCAccount;
   await sdk.runTransaction(db,tx=>tx.update(sdk.doc(db,'profiles',uid),{rep}));
   await a.engineProject('remove','stock','stock');
   const list=async()=>(await a.loadPerformanceShop(shop)).items;
   for(const slot of ['block','crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket']){
    const item=(await list()).find(p=>p.id.startsWith('pro16_'+shop+'_')&&p.slot===slot);
    if(!item)throw Error(shop+' missing '+slot);
    await a.buyAndInstall(item,shop);
   }
   const lead=(await list()).find(p=>p.kitLead&&p.kitId.startsWith('pro16_'+shop+'_'));
   if(!lead)throw Error(shop+' missing kit');
   const kit=await a.kitAction(shop,lead.kitId,'kit');
   if(kit.parts.length!==6)throw Error('Kit size');
   for(const part of kit.parts)await a.kitAction(shop,lead.kitId,'buyPiece',part.key);
   await a.kitAction(shop,lead.kitId,'installKit');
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
     const {items,plate}=await a.raceworks();
     const item=items.find(i=>i.slot===slot&&(level==null||level===i.level)&&(!ratios||i.editor));
     if(!item)throw Error('Missing job '+slot+' '+level);
     if(!item.installed)await a.raceworks({...item,plate,ratios});
    };
    await order('frame',4);await order('bars',1);await order('chutes',2);
    for(const [store,id] of [['raceworks','cs161-01-hoo-320-140-15'],['vanta','mm10_vanta_01_auto'],['vanta','mm10_vanta_01_converter'],['rookline','mm10_rookline_01_bravex-diff']]){
     const item=(await a.loadPerformanceShop(store)).items.find(i=>i.id===id);
     if(!item)throw Error('Missing '+id);
     await a.buyAndInstall(item,store);
    }
    await order('autoRatios',2,[155,100]);await order('diffRatio',null,[305]);await order('stallRpm',null,[3200]);
    if((await a.dynoOptions(info.plate)).fuel!=='Carby')await order('fuel-hemi','Carby');
    for(const slot of ['boostRamp','transLaunch','proShift','coupling','antiLag','aero','squat','lockup','boostMode','nitrousRamp','nitrousTime','nitrousStart'])await order(slot);
    await order('proShift',8400);
    await a.saveDynoTune(info.plate,{timing:0,gap:100,heatRange:5,mixture:1,mainJet:2,secondaryJet:2});
    const {sheet}=await a.dyno(info.plate,crypto.randomUUID());
    if(!(sheet.crankHp>5000))throw Error('Garage pull '+sheet.crankHp);
    if((await a.dyno(info.plate))[0].crankHp!==sheet.crankHp)throw Error('Dyno history');
   }
   if(!(await a.kitAction(shop,'pro16_'+shop+'_01_588_twins','kit')).installed)throw Error('Kit missing on reload');
   await a.fitPerformanceItem(p.swapBlock.instanceId,true);
   if(!(await a.engineProject()).emptyBay)throw Error('Block removal failed');
   await a.engineProject('fit','stock','stock');
  },shop);
  console.log(shop,'passed');
 }
 assert.deepEqual(errors,[]);
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{await exercise(browser,true)}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
