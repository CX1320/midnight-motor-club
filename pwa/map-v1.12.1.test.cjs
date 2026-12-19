// Optional browser regression check. Requires Playwright and Chromium.
// All assets and account fixtures are local. No server or player session needed.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
async function test(browser){
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='https://mmc.test')return route.abort();
  if(url.pathname==='/')return route.fulfill({body:html,contentType:'text/html'});
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
  return route.fulfill({path:file});
 });
 page.on('pageerror',e=>console.log(e.message));
 await page.goto('https://mmc.test/');
 await page.addScriptTag({url:'pwa/top-bar-v1.7.0.js'});
 await page.evaluate(()=>{
  window.MMC_ACCOUNT_UID='fixture';
  window.MMCAccount={
   getProfile:()=>({id:'01',cash:80000,rep:2,transmission:'automatic'}),
   loadLicence:async()=>({licensed:true}),
   ensureStarterVehicle:async()=>({modelId:'01',plate:'TST-001'}),
   getOwnedSpareParts:()=>[],loadMechanic:async()=>({job:null}),
   loadShop:async()=>({items:[],profile:window.MMCAccount.getProfile()})
  };
  document.getElementById('account-gate').hidden=true;
  document.getElementById('game').hidden=false;
 });
 await page.addScriptTag({url:'pwa/input-v1.11.3.js'});
 await page.addScriptTag({url:'pwa/sound-v1.11.2.js'});
 await page.evaluate(async()=>{
  const {shopCatalog}=await import('/pwa/ripco-v1.12.0.mjs');
  const {createEngineStore,toteSpares}=await import('/pwa/engine-store-v1.12.0.mjs');
  const uid='fixture',plate='TST-001',auth={currentUser:{uid}};
  const db={profiles:window.MMCAccount.getProfile()};
  const snap=k=>({exists:()=>!!db[k],data:()=>structuredClone(db[k])});
  const sdk={doc:(_,k)=>k,serverTimestamp:()=>1,getDocFromServer:snap,runTransaction:(_,fn)=>fn({
   get:snap,set:(k,v)=>db[k]=v,update:(k,v)=>Object.assign(db[k],v)
  })};
  const store=createEngineStore({sdk,auth,db,modelId:'01',random:()=>0});
  window.stock=db;
  const {createRaceworks}=await import('/pwa/raceworks-store-v1.12.1.mjs');
  const shop=createRaceworks({sdk,db,auth});
  window.MMCAccount.raceworks=quote=>shop.order(uid,{plate,modelId:'01'},quote);
  Object.assign(window.MMCAccount,{
   getProfile:()=>({...db.profiles}),
   getOwnedSpareParts:()=>toteSpares(db.engineProjects??{}),
   loadShop:async()=>{const project=await store(uid,plate);return {profile:{...db.profiles},items:shopCatalog('01','town',project),project}},
   engineProject:(...args)=>store(uid,plate,...args),
   loadPerformanceShop:async id=>({profile:{...db.profiles},items:id==='pits'?[]:[{id:'std',name:'Road cam',type:'Camshafts',price:160}]})
  });
 });
 await page.addScriptTag({url:'graphics-overhaul/game-v1.12.1.js'});
 page.setDefaultTimeout(4000);
 await page.waitForSelector('#game[data-scene=garage]');
 page.setDefaultTimeout(3000);
 const $=s=>page.locator(s);
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})};
 const group=name=>$('#shop-groups button').filter({hasText:name}).click();
 for(const [width,height] of [[390,844],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>{closeWalkthrough();show('map')});
  const logo=$('#budget-shop-map img'),circle=$('#budget-shop-map .map-shop-bubble');
  await logo.waitFor();
  await logo.evaluate(im=>im.decode());
  const r=await circle.boundingBox(),im=await logo.boundingBox();
  for(const x of [im.x,im.x+im.width])for(const y of [im.y,im.y+im.height])
   assert(Math.hypot(x-r.x-r.width/2,y-r.y-r.height/2)<r.width/2);
  assert.equal(await circle.evaluate(el=>getComputedStyle(el).borderRadius),'50%');
  await shot('town'+width);
  await $('#budget-shop-map').click();
  await page.waitForFunction(()=>shopReady);
  await page.evaluate(()=>closeWalkthrough());
  assert.equal(await $('#shop-title').textContent(),'Ripco');
  assert.deepEqual(await $('#shop-groups button').allTextContents(),width===390?['V6 parts']:['V6 parts','V8 parts']);
  if(width===390){
   await $('#shop-types button').filter({hasText:'Short block'}).click();
   await shot('ripco'+width);
   await $('#shop-buy').click();
   await page.waitForFunction(()=>!busy);
   assert.equal(await page.evaluate(()=>window.stock.engineProjects.spares['v6/block']),1);
   await page.evaluate(()=>window.stock.engineProjects.parts.push('ls/cams'));
  }else{
   await group('V8 parts');
   assert.equal(await $('#shop-items button').count(),1);
   assert.match(await $('#shop-items button').textContent(),/V8 · Camshaft set/);
   await shot('ripco'+width);
  }
  await $('#shop-back').click();
  await $('#shop-map-raceworks').click();
  await page.waitForFunction(()=>shopReady);
  assert.equal(await $('#shop-title').textContent(),'Cut & Shut Raceworks');
  const [section,name,price,key,level]=width===390?['Chassis','Pro Mod',50000,'frame',4]:
   width===844?['Safety','Twin chutes',4500,'chutes',2]:['Engine','Extreme turbo',3800,'stock',3];
  await group(section);
  if(section==='Safety')await $('#shop-types button').filter({hasText:'Parachutes'}).click();
  await $('#shop-items button').filter({hasText:name}).click();
  assert.equal(await $('#shop-buy').textContent(),'Build $'+price.toLocaleString('en-AU'));
  await shot('works'+width);
  const bounds=await $('#shop').boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width+.1);
  const balance=()=>page.evaluate(()=>window.stock.profiles.cash),before=await balance();
  await $('#shop-buy').click();
  await shot('order'+width);
  assert.equal(await balance(),before);
  assert.match(await $('#shop-buy').textContent(),/^Confirm/);
  await $('#shop-buy').click();
  await page.waitForFunction(()=>!busy);
  assert.equal(await balance(),before-price);
  assert.equal(await page.evaluate(k=>window.stock.raceworks.work[k],key),level);
  assert(await $('#shop-buy').isDisabled());
  await $('#shop-back').click();
 }
 assert.equal(await page.evaluate(()=>window.stock.profiles.cash),21580);
 assert.deepEqual(errors,[]);
 console.log('Ripco stays inside the circle and Raceworks orders pass on portrait, landscape and Steam Deck.');

}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
