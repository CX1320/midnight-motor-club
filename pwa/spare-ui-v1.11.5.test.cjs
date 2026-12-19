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
 await page.goto('https://mmc.test/');
 await page.addScriptTag({url:'pwa/top-bar-v1.7.0.js'});
 await page.evaluate(()=>{
  window.MMC_ACCOUNT_UID='fixture';
  window.MMCAccount={
   getProfile:()=>({id:'01',cash:500,rep:2,transmission:'automatic'}),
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
  const {createEngineStore,toteSpares}=await import('/pwa/engine-store-v1.11.3.mjs');
  const uid='fixture',plate='TST-001',auth={currentUser:{uid}};
  const db={profiles:window.MMCAccount.getProfile()};
  const snap=k=>({exists:()=>!!db[k],data:()=>structuredClone(db[k])});
  const sdk={doc:(_,k)=>k,serverTimestamp:()=>1,getDocFromServer:snap,runTransaction:(_,fn)=>fn({
   get:snap,set:(k,v)=>db[k]=v,update:(k,v)=>Object.assign(db[k],v)
  })};
  const store=createEngineStore({sdk,auth,db,modelId:'01',random:()=>0});
  window.stock=db;
  Object.assign(window.MMCAccount,{
   getProfile:()=>({...db.profiles}),
   getOwnedSpareParts:()=>toteSpares(db.engineProjects??{}),
   engineProject:(...args)=>store(uid,plate,...args),
   loadPerformanceShop:async id=>({profile:{...db.profiles},items:id==='pits'?[]:[{id:'std',name:'Road cam',type:'Camshafts',price:160}]})
  });
 });
 await page.addScriptTag({url:'graphics-overhaul/game-v1.11.5.js'});
 await page.waitForSelector('#game[data-scene=garage]');
 page.setDefaultTimeout(3000);
 const $=s=>page.locator(s);
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})};
 const shop=async id=>{
  await page.evaluate(id=>{show('map');closeWalkthrough();document.getElementById(id).click();closeWalkthrough()},id);
  await page.waitForFunction(()=>shopReady);
 };
 const group=name=>$('#shop-groups button').filter({hasText:name}).click();
 const checkTypes=async()=>{
  for(const name of ['Cooling','Engine']){
   await group(name);
   for(const label of tabs.filter(t=>['Radiator','Cooling system'].includes(t)===(name==='Cooling')))
    assert.equal(await tab(label).count(),1);
  }
 };
 const tab=name=>$('#shop-types button').filter({hasText:name});
 const {tabs}=await import('./engine-store-v1.11.3.mjs');
 await shop('budget-shop-map');
 await checkTypes();
 assert.equal(await $('#shop-items button').count(),0);
 assert.equal(await $('#shop-buy').isDisabled(),true);
 assert.doesNotMatch(await $('#shop').innerText(),/Barra|Coyote|K24|LS 5.3/);
 await page.evaluate(async()=>{
  show('map');closeWalkthrough();await enterMechanicShop();closeWalkthrough();
  const clock=performance.now.bind(performance);
  let plus=0;performance.now=()=>clock()+plus;
  window.dig=async()=>{
   const b=document.getElementById('scrap-pile');b.focus();
   b.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
   await new Promise(r=>setTimeout(r,2));plus+=30100;
   b.dispatchEvent(new KeyboardEvent('keyup',{key:'Enter'}));
  };
 });
 const dig=async()=>{await page.evaluate(()=>window.dig());await $('#find-dialog').waitFor()};
 await dig();assert.equal(await $('#find-sell').isVisible(),false);
 await $('#find-ok').click();
 for(const [width,height] of [[390,844],[568,320],[1280,800]]){
  await page.setViewportSize({width,height});await dig();
  assert.equal(await $('#find-heading').textContent(),'Duplicate found');
  assert.equal(await $('#find-ok').textContent(),'Keep in tote');
  assert.equal(await $('#find-sell').textContent(),'Sell for $10');
  assert.equal(await $('#find-dialog').evaluate(d=>d.scrollHeight<=d.clientHeight+1),true);
  await shot('dup'+width);
  if(width===1280){
   await $('#find-sell').click();
   await page.waitForFunction(()=>document.getElementById('find-heading').textContent==='Part sold');
   assert.equal(await $('#money').textContent(),'$510');
  }
  await $('#find-ok').click();
 }
 assert.deepEqual(await page.evaluate(()=>stock.engineProjects.parts),['ls/block']);
 await page.setViewportSize({width:390,height:844});
 for(const id of ['shop-map-rookline','shop-map-vanta','shop-map-overpass','budget-shop-map']){
  await shop(id);
  await checkTypes();
  if(id!=='budget-shop-map'){
   await tab('Camshaft set').click();
   assert.match(await $('#shop-items').innerText(),/Road cam/);
  }
  await group('Cooling');await tab('Cooling system').click();assert.equal(await $('#shop-buy').isDisabled(),true);
  await group('Engine');await tab('Engine block').click();assert.equal(await $('#shop-items button').count(),1);
  assert.match(await $('#shop-items').innerText(),/LS 5.3/);
  await shot(id);
 }
 await $('#shop-buy').click();
 await page.waitForFunction(()=>document.getElementById('money').textContent==='$390');
 await shot('bought');
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 await $('.shelf-tote[data-category=Engine]').click();
 await $('#part-items button').first().click();
 assert.equal(await $('#parts-total').textContent(),'3 stored');
 await shot('tote');
 await $('#part-sell').click();await $('#find-ok').click();
 for(const n of [2,1,0]){
  await $('#part-sell').click();await $('#find-sell').click();await $('#find-ok').click();
  if(n)assert.equal(await $('#parts-total').textContent(),n+' stored');
 }
 assert.equal(await $('#money').textContent(),'$420');
 assert.equal(await $('.shelf-tote[data-category=Engine]').count(),0);
 assert.equal(await $('#engine-stand').isVisible(),true);
 await shop('budget-shop-map');await group('Engine');
 assert.match(await $('#shop-items').innerText(),/LS 5.3/);
 assert.deepEqual(errors,[]);
 console.log('Hidden stock, 11 grouped part types at all four shops, duplicate receipts, keep, buy, sell, tote counts and permanent unlock passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
