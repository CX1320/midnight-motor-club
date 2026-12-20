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
 await page.addScriptTag({url:'pwa/top-bar-v1.15.1.js'});
 await page.evaluate(()=>{
  window.MMC_ACCOUNT_UID='fixture';
  window.MMCAccount={
   getProfile:()=>({id:'01',cash:150000,rep:2,transmission:'automatic'}),
   loadLicence:async()=>({licensed:true}),
   ensureStarterVehicle:async()=>({modelId:'01',plate:'TST-001'}),
   getOwnedSpareParts:()=>[],loadMechanic:async()=>({job:null}),
   loadShop:async()=>({items:[],profile:window.MMCAccount.getProfile()})
  };
  document.getElementById('account-gate').hidden=true;
  document.getElementById('game').hidden=false;
 });
 await page.addScriptTag({url:'pwa/input-v1.16.7.js'});
 await page.addScriptTag({url:'pwa/sound-v1.11.2.js'});
 await page.evaluate(async()=>{
  const {shopCatalog}=await import('/pwa/ripco-v1.16.11.mjs');
  const {createEngineStore,toteSpares}=await import('/pwa/engine-store-v1.16.11.mjs');
  const {piecesFor}=await import('/graphics-overhaul/physics/kit-pieces-v1.16.3.mjs');
  const {CATALOG_BY_ID}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
  const loose=new Set(),mounted=new Set();
  window.looseKitParts=()=>[...loose].map(pieceKey=>({pieceKey,source:'kitPiece'}));
  window.kitCalls=[];
  window.piecesOf=id=>piecesFor(CATALOG_BY_ID.get(id));
  const uid='fixture',plate='TST-001',auth={currentUser:{uid}};
  const db={profiles:window.MMCAccount.getProfile()};
  const snap=k=>({exists:()=>!!db[k],data:()=>structuredClone(db[k])});
  const sdk={doc:(_,k)=>k,serverTimestamp:()=>1,getDocFromServer:snap,runTransaction:(_,fn)=>fn({
   get:snap,set:(k,v)=>db[k]=v,update:(k,v)=>Object.assign(db[k],v)
  })};
  window.checkoutFixture={sdk:{...sdk,doc:(_,key,...rest)=>key==='serviceStock'?[key,...rest].join('/'):key},db,auth};
  const store=createEngineStore({sdk,auth,db,modelId:'01',random:()=>0});
  window.stock=db;
  const api=await import('/pwa/wear-v1.16.11.mjs');
  window.MMCAccount.installTotePart=async item=>api.installEnginePart({sdk,auth,db,uid,plate,modelId:'01',item,snapshot:api.currentParts(db.vehicleWear??{epoch:0,health:{}},db.engineProjects,[])});
  window.MMCAccount.getVehicleDiagnostics=()=>api.currentParts(db.vehicleWear??{epoch:0,health:{}},db.engineProjects,[]).rows;
  const {createRaceworks}=await import('/pwa/raceworks-store-v1.16.11.mjs');
  const shop=createRaceworks({sdk,db,auth});
  window.MMCAccount.raceworks=quote=>shop.order(uid,{plate,modelId:'01'},quote);
  Object.assign(window.MMCAccount,{
   getProfile:()=>({...db.profiles}),
   getOwnedSpareParts:()=>[...toteSpares(db.engineProjects??{}),...api.takeoffs(db.vehicleWear??{})],
   loadShop:async()=>{const project=await store(uid,plate);return {profile:{...db.profiles},items:shopCatalog('01','town',project),project}},
   engineProject:(...args)=>store(uid,plate,...args),
   kitAction:async(shop,id,action,key)=>{
    const required=window.piecesOf(id);
    if(required.length!==6||CATALOG_BY_ID.get(id).shopId!==shop)throw Error('Wrong assembly');
    window.kitCalls.push([shop,id,action,key]);
    if(action==='buyPiece'){
     const part=required.find(p=>p.key===key);
     if(!part||loose.has(key)||part.price>db.profiles.cash)throw Error('Invalid purchase');
     loose.add(key);db.profiles.cash-=part.price;
    }else if(action==='installKit'){
     if(!required.every(p=>loose.has(p.key)))throw Error('Missing parts');
     mounted.add(id);
    }else if(action!=='kit')throw Error('Unknown action');
    return {profile:{...db.profiles},installed:mounted.has(id),parts:required.map(p=>({...p,owned:loose.has(p.key)}))};
   },
   loadPerformanceShop:async id=>id==='pits'?{profile:{...db.profiles},items:[]}:window.checkout.loadPerformanceShop(id),
   purchasePerformanceItem:async(item,shop)=>{window.sale=[item.id,shop];return {profile:{...db.profiles}}},
   purchaseShopItem:(...args)=>window.checkout.purchaseShopItem(...args)
  });
 });
 // Keep the real account catalogue and plug purchase routes. Substitute boot/login
 // and data dependencies so no request can reach a player's account.
 const account=fs.readFileSync(path.join(root,'pwa/account-v1.16.11.js'),'utf8');
 assert.match(account,/\nboot\(\);\s*$/);
 await page.route('**/pwa/account-v1.16.11.js',route=>route.fulfill({
  contentType:'text/javascript',body:account.replace('window.MMCAccount={','window.checkout={').replace(/\nboot\(\);\s*$/, `
  ({sdk,db,auth}=window.checkoutFixture);
  starterVehicle={plate:'TST-001',modelId:'01'};
  loaded=true;accountProfile=db.profiles;componentsLoaded=true;
  performanceStore={load:async()=>({profile:accountProfile,fitted:window.fixtureFitted??[],inventory:window.looseKitParts()})};
  shopStore=createShopStore({sdk,db,auth,deadline});
  `)
 }));
 await page.addScriptTag({type:'module',url:'pwa/account-v1.16.11.js'});
 await page.addScriptTag({url:'graphics-overhaul/game-v1.16.11.js'});
 page.setDefaultTimeout(12000);
 await page.waitForSelector('#game[data-scene=garage]');
 page.setDefaultTimeout(10000);
 const $=s=>page.locator(s);
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})};
 const chooseItem=async name=>{
  const item=$('#shop-items button').filter({hasText:name});
  for(let i=0;i<12&&!(await item.isVisible());i++)await $('#shop .shop-column:last-child .shop-pages button:last-child').click();
  await item.click();
 };
 const selectShopRow=async(column,name)=>{
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const row=$('#shop-'+column).getByText(name,{exact:true});
  assert.equal(await row.count(),1,column+' / '+name);
  for(let i=0;i<5&&!(await row.isVisible());i++){
   const previous=await row.evaluate(label=>{
    const button=label.closest('button'),active=button.parentElement.querySelector('[aria-pressed=true]');
    return !!(button.compareDocumentPosition(active)&Node.DOCUMENT_POSITION_FOLLOWING);
   });
   await $('#shop button[aria-label="'+(previous?'Previous':'Next')+' '+column+'"]').click();
  }
  await row.click();
 };
 const group=name=>selectShopRow('groups',name);
 const priceOf=n=>'$'+n.toLocaleString('en-AU');
 const checkSwapPart=async part=>{
  const label=part.name+' · '+priceOf(part.price);
  const row=$('#shop-items').getByRole('button',{name:label,exact:true,includeHidden:true});
  assert.equal(await row.count(),1,label);
  for(let i=0;i<10&&!await row.isVisible();i++){
   const direction=await row.evaluate(el=>el.compareDocumentPosition(el.parentElement.querySelector('[aria-pressed=true]'))&
    Node.DOCUMENT_POSITION_FOLLOWING?'Previous':'Next');
   await $('#shop button[aria-label="'+direction+' items"]').click();
  }
  await row.click();
  assert.equal(await page.evaluate(()=>shopSelected),part.id);
  assert.equal(await $('#shop-buy').textContent(),'Buy '+priceOf(part.price));
  assert.equal(await row.locator('.parts-count').innerText(),priceOf(part.price));
  assert(await row.evaluate(el=>[el,...el.children,...el.querySelectorAll('small')].every(n=>
   n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)),part.id+' clipped at '+page.viewportSize().width);
 };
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
  assert.equal(await $('#shop-groups').getByText('Complete engines').count(),0);
  assert.deepEqual((await $('#shop-groups button').allTextContents()).filter(n=>/parts|consumables/.test(n)),width===390?['Service consumables','V6 parts']:['Service consumables','V6 parts','V8 parts']);
  assert(!/Service/.test(await $('#shop-types').textContent()));
  await group('Service consumables');
  assert.equal(await $('#shop-items .part-copy').count(),0);
  await chooseItem('V6 service pack');assert.equal(await $('#shop-items .part-copy').count(),1);
  await group('V6 parts');
  if(width===390){
   await $('#shop-types button').filter({hasText:'Short block'}).click();
   assert(!/Engine block/i.test(await $('#shop-items').textContent()));
   await chooseItem('Crankshaft');
   await shot('ripco'+width);
   await $('#shop-buy').click();
   await page.waitForFunction(()=>!busy);
   assert.equal(await page.evaluate(()=>window.stock.engineProjects.spares['v6/crankshaft']),1);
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
  const sections=await $('#shop-groups button').allTextContents();
  assert.equal(new Set(sections).size,sections.length);
  assert(!sections.includes('Engine')&&!sections.includes('Transmission'));
  assert.deepEqual(await $('#shop .shop-caption h2').allTextContents(),['Category','Part type','Parts & work']);
  await group('Cylinder head');await selectShopRow('types','Head assemblies');
  await chooseItem('CNC ported heads');assert.match(await $('#shop-buy').textContent(),/^Buy /);
  await chooseItem('CNC billet heads');assert.match(await $('#shop-buy').textContent(),/^Build /);
  await group('Gearbox & diff');
  const shelves=await $('#shop-types button').allTextContents();
  assert.deepEqual(shelves.sort(),['Conversion','Differentials','Gearboxes',width===1280?'Clutches':'Torque converters'].sort());
  await selectShopRow('types','Differentials');
  assert.equal(await $('#shop-items button').count(),1);
  await chooseItem('Custom final drive');assert.equal(await $('#shop-buy').textContent(),'Set ratios');
  await shot('cs-diff'+width);
  await selectShopRow('types','Conversion');assert.doesNotMatch(await $('#shop-items').innerText(),/Carby|EFI/);
  await group('Fuel system');await selectShopRow('types','Conversion');await chooseItem('EFI to Carby');
  await group('Wheels & tyres');
  for(const type of ['Small Tyre','Big Tyre']){
   await selectShopRow('types',type);
   const rubber=await $('#shop-items').textContent();
   assert.match(rubber,/Hoosier/);assert.match(rubber,/Mickey Thompson/);assert.doesNotMatch(rubber,/mm/);
  }
  await shot('tyres'+width);
  await group('Nitrous');
  assert.deepEqual((await $('#shop-types button').allTextContents()).sort(),['Bottles','Jets','Nozzles','Solenoids','Wiring']);
  await selectShopRow('types','Jets');
  assert.equal(await $('#shop-items button').count(),22);
  await shot('nitrous'+width);
  await group('Complete engines');
  assert.equal(await $('#shop-type-heading').textContent(),'Make');
  assert.equal(await $('#shop-types button').count(),9);
  await selectShopRow('types','Holden');await chooseItem('RB30ET');
  assert.equal(await page.evaluate(()=>shopItems.filter(p=>p.crate).length),17);
  const category=$('#shop-groups button[aria-pressed=true]');
  assert(await category.evaluate(row=>row.scrollWidth<=row.clientWidth+1&&row.firstElementChild.scrollWidth<=row.firstElementChild.clientWidth+1));
  await shot('complete-engines'+width);
  await group('Short block');
  await $('#shop-types button').filter({hasText:'Blocks'}).click();
  assert.equal(await $('#shop-items button').count(),10);
  const blocks=await page.evaluate(()=>shopItems.filter(p=>p.blockMotor));
  assert.deepEqual(blocks.map(p=>p.blockMotor).sort(),['barra','bbf','coyote','hemi','k24','ls60','sbf']);
  assert(!(await page.evaluate(()=>shopItems.some(p=>p.requiredMotor&&!p.blockMotor))));
  if(width!==1280)assert(await $('#shop button[aria-label="Next items"]').isEnabled());
  for(const block of blocks)await checkSwapPart(block);
  // Walk back through the pager after expanding the final swap block.
  for(let i=0;i<10&&!await $('#shop-items button').first().isVisible();i++)await $('#shop button[aria-label="Previous items"]').click();
  assert(await $('#shop-items button').first().isVisible());
  await selectShopRow('types','Blocks');
  await chooseItem('Reinforced factory block');
  assert.equal(await $('#shop-buy').textContent(),'Buy $1,200');
  await chooseItem('Aftermarket race block');
  assert.equal(await $('#shop-buy').textContent(),'Buy $6,000');
  await shot('blocks'+width);
  if(width===390){
   await group('Chassis');
   await $('#shop-types button').filter({hasText:'Wheel tubs'}).click();
   await chooseItem('Rear mini tubs');
   assert.equal(await $('#shop-buy').textContent(),'Fit $1,650');
   await chooseItem('Rear wheel tubs');
   assert.equal(await $('#shop-buy').textContent(),'Fit $2,950');
   await shot('wheel-tubs');
   await group('Ignition');
   await $('#shop-types button').filter({hasText:'ECUs'}).click();
   await chooseItem('programmable ECU');
   assert.equal(await $('#shop-buy').textContent(),'Fit $3,350');
  }
  const [section,name,price,key,level]=width===390?['Chassis','Pro Mod',50000,'frame',4]:
   width===844?['Safety','Twin chutes',4500,'chutes',2]:['Short block','CNC billet block',16000,'stock-block',1];
  await group(section);
  if(section==='Chassis')await selectShopRow('types','Fabrication');
  if(section==='Safety')await $('#shop-types button').filter({hasText:'Parachutes'}).click();
  await chooseItem(name);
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
  await group('Gearbox & diff');
  const chooseType=async name=>$('#shop-types button').filter({hasText:name}).click();
  const purchaseSwap=async()=>{
   await chooseType('Conversion');
   await chooseItem(width===844?'Auto to manual':'Manual to auto');
   await $('#shop-buy').click();await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
   assert.equal(await page.evaluate(()=>window.stock.raceworks.work.autoRatios??window.stock.raceworks.work.manualRatios),undefined);
  };
  if(width===390){
   await chooseType('Torque converters');
   const stall=await balance();
   for(const [rpm,cost] of [['3100',2500],['3600',0]]){
    assert.equal(await $('#shop-buy').textContent(),'Set stall');
    const previous=await balance();
    await $('#shop-buy').click();await $('#works-ratios').waitFor();
    await $('#works-gear-0').fill('2850');assert(await $('.ratio-pay').isDisabled());
    await $('#works-gear-0').fill(rpm);assert(await $('.ratio-pay').isEnabled());
    await $('.ratio-pay').click();await page.waitForFunction(()=>!busy);
    assert.equal(await balance(),previous-cost);
    assert.equal(await page.evaluate(()=>window.stock.raceworks.work.stallRpm[0]),Number(rpm));
   }
   assert.equal(await balance(),stall-2500);
  }
  if(width===844)await purchaseSwap();
  if(width===1280)await purchaseSwap();
  await chooseType('Gearboxes');
  const count=width===390?2:width===844?5:3;
  await chooseItem(count+' custom ratios');
  await $('#shop-buy').click();
  const modal=$('#works-ratios');await modal.waitFor();
  assert.equal(await modal.locator('input').count(),count);
  const pay=modal.locator('.ratio-pay');
  await $('#works-gear-0').fill('0.60');assert(await pay.isDisabled());
  await $('#works-gear-0').fill(count===2?'1.85':'3.33');
  assert(await pay.isEnabled());await shot('ratio'+width);
  assert(await modal.evaluate(n=>n.scrollHeight<=n.clientHeight+1&&n.scrollWidth<=n.clientWidth+1));
  await pay.click();await page.waitForFunction(()=>!busy);
  assert.equal(await page.evaluate(()=>window.stock.raceworks.work.autoRatios?.[0]??window.stock.raceworks.work.manualRatios?.[0]),count===2?185:333);
  await $('#shop-buy').click();await modal.waitFor();assert(await pay.isDisabled());
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!busy);
  if(width===390){
   await chooseType('Differentials');await $('#shop-buy').click();await modal.waitFor();
   await $('#works-gear-0').fill('4.11');await pay.click();await page.waitForFunction(()=>!busy);
  }
  assert.equal(await page.evaluate(()=>window.stock.raceworks.work.diffRatio[0]),411);
  await $('#shop-back').click();
 }
 assert.equal(await page.evaluate(()=>window.stock.profiles.cash),150000-80-50000-4500-16000-2500-3500-10000-1500-8500-6500-2500);
 // Supply filters use the selected car. Include the three work orders and
 // retail castings available before any swap, with only K24 added on FWD.
 for(const [id,count] of [['02',10],['03',4]]){
  const blocks=await page.evaluate(async id=>{
   const {raceworksMenu}=await import('/graphics-overhaul/physics/raceworks-v1.16.7.mjs');
   const base=window.MMCAccount.getProfile;
   window.MMCAccount.getProfile=()=>({...base(),id});
   try{
    const {items}=await window.checkout.loadPerformanceShop('raceworks');
    return raceworksStock(raceworksMenu({},'stock',id,'automatic'),items).filter(p=>p.type==='Blocks');
   }finally{window.MMCAccount.getProfile=base}
  },id);
  assert.equal(blocks.length,count,'Compatible blocks for '+id);
  if(id==='03')assert.deepEqual(blocks.filter(p=>p.blockMotor).map(p=>p.blockMotor),['k24']);
 }
 await page.evaluate(()=>{
  window.stock.engineProjects.installed='bbf';
  window.stock.engineProjects.swapBlock={motor:'bbf',instanceId:'fixture-bbf-block',previous:'stock'};
 });
 await $('#shop-map-raceworks').click();await page.waitForFunction(()=>shopReady);
 const internals=await page.evaluate(()=>shopItems.filter(p=>p.requiredMotor&&!p.blockMotor&&!p.adderKind));
 assert.equal(await page.evaluate(()=>shopItems.filter(p=>p.requiredMotor==='bbf'&&p.kitLead&&p.adderKind==='nitrous').length),0);
 assert.equal(internals.length,9);
 assert.equal(new Set(internals.map(p=>p.slot)).size,9);
 assert(internals.every(p=>p.requiredMotor==='bbf'));
 assert(await page.evaluate(()=>shopItems.every(p=>!p.retail||!['crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket'].includes(p.slot)||p.requiredMotor==='bbf')));
 for(const part of internals){
  await group(part.group);await selectShopRow('types',part.type);
  await checkSwapPart(part);
 }
 await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
 assert.deepEqual(await page.evaluate(()=>window.sale),[internals.at(-1).id,'raceworks']);
 await $('#shop-back').click();
 await page.evaluate(()=>{
  window.stock.engineProjects.installed='hemi';
  window.stock.engineProjects.swapBlock.motor='hemi';
 });
 for(const [shop,type] of [['rookline','Superchargers'],['overpass','Turbochargers']]){
  await $('#shop-map-'+shop).click();await page.waitForFunction(()=>shopReady);
  await group(shop==='raceworks'?'Nitrous':'Intake & exhaust');await selectShopRow('types',type);
  const leads=await page.evaluate(()=>shopItems.filter(p=>p.kitLead));
  assert(leads.length===2&&leads.every(p=>p.requiredMotor==='hemi'));
  for(const [width,height] of [[390,844],[844,390],[1280,800]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   for(const [i,part] of leads.entries()){
    const el=$('#shop-items button').nth(i);
    if(!await el.isVisible())await $('#shop button[aria-label="Next items"]').click();
    await el.click();
    assert(await el.evaluate(row=>[row,...row.children,...row.querySelectorAll('small')].every(n=>
     n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)),part.id+' clipped at '+width);
    await $('#shop-buy').click();await $('#kit-dialog li').first().waitFor();
    assert.equal(await $('#kit-dialog li').count(),6);
    assert(await $('#kit-install').isDisabled());
    assert(await $('#kit-dialog').evaluate(el=>[el,...el.querySelectorAll('li,button')].every(n=>
     n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)),part.kitId+' overflow at '+width);
    await $('#kit-close').click();await page.waitForFunction(()=>!busy&&shopReady);
   }
  }
  await $('#shop-back').click();
 }
 await page.evaluate(()=>{
  window.stock.engineProjects.installed='stock';
  delete window.stock.engineProjects.swapBlock;
 });
 console.log('C&S swap block pagination, FWD fitment and BBF internals passed.');
 const kitTypes={rookline:['Superchargers',4],overpass:['Turbochargers',5]};
 const checkKits=async shop=>{
  const [type,count]=kitTypes[shop];
  const {pieces,expected}=await page.evaluate(async shop=>{
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
   const assemblies=range.filter(p=>p.shopId===shop&&p.adderKind&&fits(p,'01','automatic'));
   const expected=new Map();
   for(const kit of assemblies)for(const p of window.piecesOf(kit.id))if(!expected.has(p.key))expected.set(p.key,{...p,kitId:kit.id});
   return {pieces:shopItems.filter(p=>p.pieceKey),expected:[...expected.values()]};
  },shop);
  assert.equal(pieces.length,expected.length);
  for(const p of expected){
   const item=pieces.find(q=>q.pieceKey===p.key);
   assert(item&&item.id==='piece-'+p.key&&item.price===p.price&&item.kitId===p.kitId&&item.name,p.key);
   assert(shop==='raceworks'?item.group==='Nitrous':['Intake & exhaust','Cooling','Short block','Ignition'].includes(item.group),item.group+' / '+item.name);
  }
  const leads=pieces.filter(p=>p.kitLead);
  assert.equal(leads.length,count);
  assert(leads.every(p=>p.type===type&&p.group===(shop==='raceworks'?'Nitrous':'Intake & exhaust')));
  const chosen=leads[0],required=await page.evaluate(id=>window.piecesOf(id),chosen.kitId);
  const before=await page.evaluate(()=>window.stock.profiles.cash);
  for(const [width,height] of [[390,844],[844,390],[1280,800]]){
   await page.setViewportSize({width,height});
   // Allow the ResizeObserver to re-page the active group before navigating.
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   await group(shop==='raceworks'?'Nitrous':'Intake & exhaust');await selectShopRow('types',type);
   if(shop==='raceworks')await shot('nitrous'+width);
   assert.equal(await $('#shop-items button').count(),count);
   for(const [i,part] of leads.entries()){
    const product=$('#shop-items button').nth(i);
    if(!await product.isVisible())await $('#shop button[aria-label="Next items"]').click();
    assert.equal(await product.getAttribute('aria-label'),part.name+' · '+priceOf(part.price));
    await product.click();
    assert.equal(await page.evaluate(()=>shopSelected),part.id);
    assert.equal(await product.locator('.parts-count').innerText(),priceOf(part.price));
    assert.equal(await $('#shop-buy').textContent(),'View kit');
    assert.doesNotMatch(await $('#shop').innerText(),/\b(best|recommend\w*|ideal for|perfect for|suited to|top pick|suggested|better for)\b/i);
    assert(await product.evaluate(el=>[el,...el.children,...el.querySelectorAll('small')].every(n=>
     n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)),part.id+' clipped at '+width);
   }
   await selectShopRow('types',type);
   await $('#shop-buy').click();await $('#kit-dialog li').first().waitFor();
   assert.equal(await $('#kit-dialog li').count(),6);
   assert.equal(await $('#kit-dialog button[data-piece]').count(),6);
   assert(await $('#kit-install').isDisabled());
   assert(await $('#kit-dialog').evaluate(el=>[el,...el.querySelectorAll('li,button')].every(n=>
    n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)),'Kit overflow at '+width);
   for(const p of required)assert.equal(await $('#kit-dialog button[data-piece="'+p.key+'"]').textContent(),'Buy '+priceOf(p.price));
   if(width!==1280){
    await $('#kit-close').click();await page.waitForFunction(()=>!busy&&shopReady);continue;
   }
   for(const [i,p] of required.entries()){
    assert(await $('#kit-install').isDisabled());
    await $('#kit-dialog button[data-piece="'+p.key+'"]').click();
    assert.equal(await $('#kit-dialog .kit-owned').count(),i+1);
   }
   await $('#kit-ready .kit-accept').waitFor();
   assert.match(await $('#kit-ready').innerText(),/Install full kit/i);
   await $('#kit-ready .kit-accept').click();await $('#kit-dialog').waitFor({state:'detached'});
   await page.waitForFunction(()=>!busy&&shopReady);
   if(shop==='raceworks'){
    assert.deepEqual(await page.evaluate(()=>[shopGroup,shopType]),['Nitrous','Jets & kits']);
    assert(await page.evaluate(()=>shopItems.every(p=>(p.adderKind==='nitrous')===(p.group==='Nitrous'))));
   }
   const calls=await page.evaluate(shop=>window.kitCalls.filter(c=>c[0]===shop),shop);
   assert.deepEqual(calls.filter(c=>c[2]==='buyPiece').map(c=>c[3]),required.map(p=>p.key));
   assert.deepEqual(calls.at(-1).slice(0,3),[shop,chosen.kitId,'installKit']);
   assert.equal(await page.evaluate(()=>window.stock.profiles.cash),before-required.reduce((n,p)=>n+p.price,0));
  }
  // A separate support part uses the shelf price and can only be bought once.
  const spare=pieces.find(p=>!p.kitLead&&!required.some(r=>r.key===p.key));
  await group(spare.group);await selectShopRow('types',spare.type);
  const row=$('#shop-items button[aria-label="'+spare.name+' · '+priceOf(spare.price)+'"]');
  for(let i=0;i<8&&!await row.isVisible();i++)await $('#shop button[aria-label="Next items"]').click();
  await row.click();assert.equal(await $('#shop-buy').textContent(),'Buy '+priceOf(spare.price));
  await $('#shop-buy').click();await page.waitForFunction(()=>!busy&&shopReady);
  assert.deepEqual(await page.evaluate(()=>window.kitCalls.at(-1)),[shop,spare.kitId,'buyPiece',spare.pieceKey]);
  assert.equal(await $('#shop-buy').textContent(),'Owned');assert(await $('#shop-buy').isDisabled());
 };
 const checkSupplierStock=async shop=>{
  await page.evaluate(()=>closeWalkthrough());
  assert(await page.evaluate(()=>shopItems.every(p=>!['Power adders','High comp NA'].includes(p.group)&&(!p.adderKind||p.pieceKey))));
  const groups=shop==='raceworks'?[]:[['Suspension','Springs',2],['Suspension','Dampers',2],['Wheels & tyres','Tyres',3]];
  if(shop==='vanta')groups.push(['Short block','Pistons',2,true],['Cylinder head','Camshafts',2,true],['Intake & exhaust','Throttle bodies',2,true]);
  else if(shop!=='raceworks')await checkKits(shop);
  for(const [width,height] of [[390,844],[844,390],[1280,800]]){
   await page.setViewportSize({width,height});
   for(const [section,type,count,na] of groups){
    await group(section);
    await selectShopRow('types',type);
    const items=await page.evaluate(([g,t])=>shopItems.filter(p=>p.group===g&&p.type===t),[section,type]);
    assert.equal(items.filter(p=>!na||p.revision==='mm11').length,count);
    assert.equal(await $('#shop-items button').count(),items.length);
    for(const [index,part] of items.entries()){
     if(na&&part.revision!=='mm11')continue;
     const price='$'+part.price.toLocaleString('en-AU');
     const product=$('#shop-items button').nth(index);
     if(!await product.isVisible())await $('button[aria-label="Next items"]').click();
     assert.equal(await product.getAttribute('aria-label'),part.name+' · '+price);
     assert.equal(await product.locator('small').textContent(),part.name.split(' · ').slice(1).join(' · '));
     await product.click();
     const row=$('#shop-items button[aria-expanded=true]');
     assert.equal(await page.evaluate(()=>shopSelected),part.id);
     assert.equal(await row.locator('.parts-count').innerText(),price);
     assert.equal(await row.locator('.part-copy').textContent(),part.description);
     if(part.adderKind)assert.equal(await row.getAttribute('data-illustration'),part.adderKind);
     assert.equal(await row.locator('.part-kg').count(),0);
     assert.equal(await $('#shop-buy').textContent(),'Buy '+price);
     assert.doesNotMatch(await $('#shop').innerText(),/\b(best|recommend\w*|ideal for|perfect for|suited to|top pick|suggested|better for)\b/i);
     const clipped=await row.evaluate(el=>{
      const outside=(r,b)=>r.left<b.left-1||r.top<b.top-1||r.right>b.right+1||r.bottom>b.bottom+1;
      return [...el.children,el.querySelector('small'),document.getElementById('shop-buy')].filter(n=>{
       const r=n.getBoundingClientRect();
       if(!r.width||!r.height||n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)return true;
       if(outside(r,{left:0,top:0,right:innerWidth,bottom:innerHeight}))return true;
       for(let parent=n.parentElement;parent;parent=parent.parentElement){
        if(getComputedStyle(parent).overflow!=='visible'&&outside(r,parent.getBoundingClientRect()))return true;
       }
       return false;
      }).map(n=>n.innerText);
     });
     assert.deepEqual(clipped,[],part.id+' at '+width+'×'+height+' clipped '+clipped.join(', '));
     await page.evaluate(()=>window.sale=null);
     await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
     assert.deepEqual(await page.evaluate(()=>window.sale),[part.id,shop]);
     assert.match(await $('#shop-status').textContent(),/added to your totes/);
    }
   }
  }
 };
 // All town suppliers route bolt-ons to the tote, including Raceworks.
 const v6PlugPrice={raceworks:210,rookline:108,vanta:132,overpass:156};
 for(const shop of ['raceworks','ripco','rookline','vanta','overpass']){
  await $(shop==='ripco'?'#budget-shop-map':'#shop-map-'+shop).click();
  await page.waitForFunction(()=>shopReady);
  assert.equal(await page.evaluate(()=>shopItems.some(p=>p.refill)),false);
  if(shop!=='raceworks')assert(await page.evaluate(()=>shopItems.every(p=>p.slot!=='block'&&p.componentType!=='block')));
  if(shop!=='raceworks'&&shop!=='ripco'){
   const ids=await page.evaluate(()=>shopItems.map(p=>p.id));
   assert.equal(new Set(ids).size,ids.length);
   assert.equal(ids.filter(id=>id.startsWith('mm10_'+shop+'_01_')).length,37);
   assert(ids.includes('shop-'+shop+'-v6'));
   assert.equal(ids.filter(id=>!id.startsWith('piece-')).length,shop==='vanta'?44:38);
   for(const key of ['front-springs','rear-springs','front-shocks','rear-shocks'])assert(ids.includes('mm10_'+shop+'_01_'+key));
  }
  await group('Brakes');
  await $('#shop-types button').filter({hasText:'Rear brakes'}).click();
  await chooseItem('Rear brakes');
  assert.equal(await $('#shop-items .part-copy').count(),1);
  assert.match(await $('#shop-buy').textContent(),/^Buy /);
  await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
  const revision=shop==='raceworks'?'mm9':shop==='ripco'?'mm7':'mm10';
  assert.deepEqual(await page.evaluate(()=>window.sale),[revision+'_'+shop+'_01_rear-brake',shop]);
  if(shop!=='ripco'){
   await checkSupplierStock(shop);
   await group('Ignition');
   if(shop==='raceworks'){
    await $('#shop-types button').filter({hasText:'ECUs'}).click();await chooseItem('programmable ECU');
    const cash=await page.evaluate(()=>window.stock.profiles.cash);
    assert.equal(await $('#shop-buy').textContent(),'Fit $3,350');
    await $('#shop-buy').click();await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
    assert.equal(await page.evaluate(()=>window.stock.profiles.cash),cash-3350);
    assert.equal(await page.evaluate(()=>window.stock.raceworks.work.ecu),1);
    assert(await $('#shop-buy').isDisabled());
    await $('#shop-types button').filter({hasText:'Spark plugs'}).click();
   }
   await chooseItem('iridium');
   assert.equal(await $('#shop-buy').textContent(),'Buy $'+v6PlugPrice[shop]);
   const before=await page.evaluate(()=>window.stock.profiles.cash);
   const sku='shop-'+shop+'-v6';
   await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
   assert.match(await $('#shop-status').textContent(),/added to your totes/,shop);
   assert.deepEqual(await page.evaluate(id=>[
    window.stock.profiles.cash,window.stock.profiles.shopPurchase,
    window.stock['serviceStock/fixture/items/'+id]?.quantity,
    window.checkout.getOwnedSpareParts().find(p=>p.stockId===id)?.quantity
   ],sku),[before-v6PlugPrice[shop],sku,1,1]);
   assert(await $('#shop-buy').isEnabled());
  }
  await $('#shop-back').click();
 }
 await page.evaluate(async()=>{
  const cash=window.stock.profiles.cash;
  for(const [shop,price] of [['pits',210],['town',210],['overpass',210],['raceworks',1],['unknown',210]]){
   let rejected=false;
   try{await window.checkout.purchaseShopItem('shop-raceworks-v6',shop,price)}catch{rejected=true}
   if(!rejected||cash!==window.stock.profiles.cash)throw Error('Unexpected purchase at '+shop);
  }
 });
 // A full bottle has no refill offer. A fitted, 40% full one needs 6 lb.
 await page.evaluate(async()=>{
  const {items}=await window.checkout.loadPerformanceShop('raceworks');
  const {CATALOG_BY_ID}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
  const kit=CATALOG_BY_ID.get(items.find(p=>p.modular&&p.physics.bottleLb===10).id);
  window.fixtureFitted=[{...kit,id:'mounted-bottle-001',catalogId:kit.id,
   fittedSlot:'nitrous',fittedPlate:'TST-001',condition:100,bottleRemaining:1}];
 });
 assert(!(await page.evaluate(async()=>(await window.checkout.loadPerformanceShop('raceworks')).items.some(p=>p.refill))));
 await page.evaluate(()=>window.fixtureFitted[0].bottleRemaining=.4);
 await $('#shop-map-raceworks').click();await page.waitForFunction(()=>shopReady);
 await group('Nitrous');await selectShopRow('types','Refills');
 assert.deepEqual((await $('#shop-types button').allTextContents()).sort(),['Bottles','Jets','Nozzles','Refills','Solenoids','Wiring']);
 await chooseItem('Top Up');
 assert.equal(await $('#shop-buy').textContent(),'Refill $108');
 assert.match(await $('#shop-items .part-copy').textContent(),/6\.00 lb at \$18\/lb/);
 await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
 assert.deepEqual(await page.evaluate(()=>window.sale),['refill-mounted-bottle-001','raceworks']);
 assert.equal(await $('#shop-status').textContent(),'Bottle filled to 10 lb. Paid $108.');
 assert.equal(await $('#shop-types').getByText('Refills').count(),0);
 assert.deepEqual(await page.evaluate(()=>[shopGroup,shopType]),['Nitrous','Bottles']);
 await page.evaluate(()=>delete window.fixtureFitted);
 const confirmOrder=async()=>{
  await $('#shop-buy').click();await $('#shop-buy').click();await page.waitForFunction(()=>!busy);
  assert(await page.evaluate(()=>shopReady));
 };
 await selectShopRow('types','Wiring');await chooseItem('Timed opening');await confirmOrder();
 await chooseItem('Delay ·');await $('#shop-buy').click();
 await $('#works-gear-0').fill('30.01');assert(await $('.ratio-pay').isDisabled());
 await $('#works-gear-0').fill('1.25');await $('.ratio-pay').click();await page.waitForFunction(()=>!busy);
 assert.deepEqual(await page.evaluate(()=>window.stock.raceworks.work.delay),[125]);
 await group('Fuel system');await selectShopRow('types','Conversion');
 await chooseItem('EFI to Carby');await confirmOrder();
 await chooseItem('Carby to EFI');await confirmOrder();
 await group('Complete engines');await selectShopRow('types','Holden');await chooseItem('RB30ET');
 await confirmOrder();assert(await $('#shop-buy').isDisabled());
 assert.equal(await page.evaluate(()=>window.stock.engineProjects.parts.filter(k=>k.startsWith('oem04/')).length),11);
 await $('#shop-back').click();
 console.log('Five shops, 9 kits with individual pieces, six NA parts, suspension and tyre orders across three viewports, bottle refills, brake routing, four plug checkouts, tote quantities and invalid orders passed.');
 await page.evaluate(()=>{window.stock.engineProjects.spares={'v6/block':1};window.stock.vehicleWear={epoch:0,health:{'stock/block':55000000},removed:{}};delete window.stock.raceworks.work['stock-block'];});
 const engineJob=async()=>{
  await $('#field-task[data-job=engine]').waitFor();
  await page.evaluate(()=>{for(const b of [...document.querySelectorAll('#field-task .bolt')].sort((a,b)=>+a.textContent-Number(b.textContent)))b.click()});
  await $('#field-task').waitFor({state:'detached'});
 };
 for(const [width,height] of [[390,844],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>{closeWalkthrough();requestedPartCategory='Engine';show('parts')});
  await $('#part-fit').waitFor();assert.equal(await $('#part-fit').textContent(),'Install');
  assert.equal(await $('#part-items .part-copy').count(),0);await $('#part-items button').first().click();
  assert.match(await $('#part-info').textContent(),/wear/i);assert.match(await $('#part-items .part-copy').first().textContent(),/cylinder/i);
  await shot('tote'+width);
  assert(await $('#parts-details').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.getBoundingClientRect().bottom<=innerHeight+1));
  await $('#part-fit').click();await page.waitForFunction(()=>!busy);
  assert.equal(await page.evaluate(()=>window.stock.vehicleWear.health['stock/block']),width===844?55000000:100000000);
  assert.match(await $('#part-info').textContent(),width===844?/0% wear/:/45% wear/);
  await page.evaluate(()=>show('service'));await shot('wear'+width);
 }
 await page.evaluate(async()=>{
  const {replacementPlan}=await import('/pwa/replacements-v1.16.11.mjs');
  const {currentParts}=await import('/pwa/wear-v1.16.11.mjs');
  const account=window.MMCAccount;
  window.testParts=Array.from({length:11},(_,i)=>({id:'test-'+i,source:'takeoff',wearKey:'stock/bearings',
   name:'K24 2.4 · Bearing set '+String(i+1).padStart(2,'0'),componentType:'bearings',quantity:1,category:'Engine',type:'Bearings',condition:100-i*10}));
  account.getOwnedSpareParts=()=>window.testParts;
  account.replacementQuote=async paid=>{
   const context={...currentParts({health:{tyres:86e6,'stock/bearings':33e6,gearbox:0},epoch:1},window.stock.engineProjects,[]),
    modelId:'01',transmission:'automatic',plate:'TST-001',fitted:[],work:{}};
   const rows=replacementPlan(context,window.testParts,{},paid);
   return {paid,rows,labour:20,total:rows.reduce((n,r)=>n+(r.total||0),0),profile:paid?{...account.getProfile(),cash:600}:account.getProfile(),context};
  };
  account.scrapSummary=async()=>({count:3,kg:21.6});
  account.loadServiceComponents=async()=>({});
  account.replaceParts=async(q,k)=>{window.lastJob=[q.paid,k];window.submitted=[q.rows.map(r=>r.key),q.total];return {profile:account.getProfile(),completed:1,spent:q.total}};
  account.disposePart=async item=>{window.testParts=window.testParts.filter(p=>p.id!==item.id);return account.getProfile()};
 });
 for(const [width,height] of [[390,844],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>{closeWalkthrough();requestedPartCategory='Engine';show('parts')});
  const next=$('#parts .parts-column:last-child .shop-pages button:last-child');
  let seen=0;
  for(let i=0;i<12;i++){
   const rows=$('#part-items button:visible');
   assert.equal(await $('#part-items .part-copy').count(),0);
   assert(await rows.count()>1||seen>0);
   seen+=await rows.count();
   if(!i){
    await rows.nth(1).click();
    const copy=$('#part-items .part-copy');
    assert.equal(await copy.count(),1);
    assert(await copy.evaluate(n=>n.getBoundingClientRect().top>=n.parentElement.firstChild.getBoundingClientRect().bottom-1&&
     n.parentElement.getBoundingClientRect().bottom<=n.parentElement.parentElement.getBoundingClientRect().bottom+1&&
     parseFloat(getComputedStyle(n).fontSize)>=14&&getComputedStyle(n.parentElement,'::before').backgroundImage.startsWith('url(')));
    assert(await $('#parts').evaluate(n=>n.getBoundingClientRect().left>=-1&&n.getBoundingClientRect().right<=innerWidth+1),'Tote shifted outside screen');
    await shot('bearing'+width);
    await $('#part-items [aria-expanded=true]').click();
   }
   if(!await next.isVisible()||await next.isDisabled())break;await next.click();
  }
  assert.equal(seen,11);
  await $('#part-items button').last().click();assert.equal(await $('#part-sell').textContent(),'Scrap');assert(await $('#part-fit').isDisabled());
  if(width===1280){await $('#part-sell').click();await $('#exchange-go').click();await $('#exchange-close').click();assert.equal(await page.evaluate(()=>window.testParts.length),10)}
  await page.evaluate(()=>{show('garage');closeWalkthrough()});
  await shot('toolbox'+width);await $('#garage-toolbox').click();await $('#exchange-go').waitFor();await shot('all'+width);assert.equal(await $('#exchange-list input').count(),3);assert(await $('#exchange-select').isVisible());
  assert.equal(await $('#exchange-list .part-copy').count(),0);
  assert(await $('#exchange-go').isDisabled());
  assert.equal(await $('#exchange-list input:checked').count(),1);
  assert.equal(await $('#exchange-go').textContent(),'Repair · $2,500');
  await $('#exchange-select').click();await $('#exchange-list input').nth(1).check();
  assert.equal(await $('#exchange-go').textContent(),'Repair · $20');
  await $('#exchange-close').click();await page.evaluate(()=>show('service'));await $('#service-faults .wear-fix').first().waitFor();
  await shot('diag'+width);
  assert.equal(await $('.spare-key').count(),0);
  assert.equal(await $('#service-faults .wear-fix').count(),3);
  await $('#service-faults .wear-fix').nth(1).click();await $('#exchange-go').click();await engineJob();
  assert.deepEqual(await page.evaluate(()=>window.lastJob),['garage','stock/bearings']);await $('#exchange-close').click();
  await page.evaluate(async()=>{show('map');closeWalkthrough();await enterMechanicShop()});
  await $('#mechanic-fix').click();await $('#exchange-go').waitFor();await shot('fix'+width);
  const checks=$('#exchange-list input[type=checkbox]'),pay=$('#exchange-go'),toggle=$('#exchange-select');
  assert.equal(await checks.count(),3);assert.equal(await $('#exchange-list input:checked').count(),1);
  assert.equal(await pay.textContent(),'Pay $3,000');
  await toggle.click();await toggle.click();
  assert.equal(await pay.textContent(),'Pay $3,624');assert(await pay.isDisabled());
  await checks.first().uncheck();assert.equal(await pay.textContent(),'Pay $624');
  await $('#exchange-list label').nth(1).locator('strong').click();
  assert.equal(await pay.textContent(),'Pay $600');assert(await pay.isEnabled());
  assert.equal(await $('#exchange-cost').textContent(),'Parts $500 + 20% labour $100');
  await toggle.click();assert.equal(await pay.textContent(),'Pay $0');assert(await pay.isDisabled());
  await toggle.click();assert.equal(await $('#exchange-list input:checked').count(),3);
  await toggle.click();await checks.last().check();assert(await pay.isEnabled());
  assert(await $('#exchange').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await shot('subset'+width);
  await $('#exchange-go').click();assert.equal(await page.evaluate(()=>window.lastJob[0]),true);assert.deepEqual(await page.evaluate(()=>window.submitted),[['tyres'],600]);await $('#exchange-close').click();
  await $('#mechanic-back').click();
 }
 // Exercise controller B through the real polling loop, including a held press.
 const pressB=()=>page.evaluate(async()=>{
  const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(!window.fixturePad){
   const pad=window.fixturePad={index:0,id:'Steam Deck',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
   window.dispatchEvent(new Event('gamepadconnected'));await frames();
  }
  window.fixturePad.buttons[1].value=1;await frames();await frames();
  window.fixturePad.buttons[1].value=0;await frames();
 });
 const expectScene=async (name,open=false)=>{
  assert.deepEqual(await page.evaluate(()=>[scene,document.getElementById('exchange').open]),[name,open]);
 };
 await page.setViewportSize({width:1280,height:800});
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 const toolbox=async()=>{await $('#garage-toolbox').click();await $('#exchange-go').waitFor()};
 await toolbox();await pressB();await expectScene('garage');
 await pressB();await page.waitForSelector('#game[data-scene=map]');await expectScene('map');
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 await toolbox();await page.keyboard.press('Escape');await expectScene('garage');
 await toolbox();await page.evaluate(()=>document.getElementById('universal-back').click());await expectScene('garage');
 await toolbox();await $('#exchange-close').click();await expectScene('garage');
 // A cancelled, late quote must never overwrite the next one.
 await page.evaluate(()=>{
  const account=window.MMCAccount,quote=account.replacementQuote;
  account.replacementQuote=()=>{account.replacementQuote=quote;return new Promise((_,reject)=>window.failQuote=()=>reject(Error('Stale quote')))};
  document.getElementById('garage-toolbox').click();
  document.getElementById('exchange-close').click();
  document.getElementById('garage-toolbox').click();
 });
 await $('#exchange-go').waitFor();await page.evaluate(()=>window.failQuote());
 assert.doesNotMatch(await $('#exchange-note').textContent(),/Stale quote/);
 await pressB();await expectScene('garage');
 // An unregistered dialog still owns Back and can veto a close request.
 await page.evaluate(()=>{
  const d=document.createElement('dialog');d.id='fixture-modal';document.body.append(d);
  d.addEventListener('cancel',e=>e.preventDefault(),{once:true});d.showModal();
 });
 await pressB();assert(await $('#fixture-modal').isVisible());await expectScene('garage');
 await pressB();assert(!await $('#fixture-modal').isVisible());await expectScene('garage');
 await toolbox();await page.evaluate(()=>show('map'));await expectScene('map');
 await page.evaluate(async()=>{closeWalkthrough();await enterMechanicShop()});
 await $('#mechanic-fix').click();await $('#exchange-go').waitFor();await pressB();await expectScene('mechanic');
 await pressB();await expectScene('map');
 await page.evaluate(()=>{show('service');closeWalkthrough()});
 await $('#service-faults .wear-fix').first().click();await page.keyboard.press('Escape');await expectScene('service');
 await page.evaluate(()=>{requestedPartCategory='Engine';show('parts');closeWalkthrough()});
 await $('#part-sell').click();await pressB();await expectScene('parts');
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 await toolbox();
 await $('#exchange-select').click();await $('#exchange-list input').nth(1).check();
 await page.evaluate(()=>{window.MMCAccount.replaceParts=()=>new Promise(resolve=>window.finishSwap=()=>resolve({profile:window.MMCAccount.getProfile(),completed:1,spent:0}))});
 await $('#exchange-go').click();await $('#field-task').waitFor();await pressB();
 await page.waitForFunction(()=>!busy);assert(await $('#exchange').isVisible());
 assert.equal(await page.evaluate(()=>typeof window.finishSwap),'undefined');
 await $('#exchange-go').click();await engineJob();await page.waitForFunction(()=>!!window.finishSwap);
 await pressB();await page.keyboard.press('Escape');await expectScene('garage',true);
 await page.evaluate(()=>window.finishSwap());await page.waitForFunction(()=>!busy);
 await pressB();await expectScene('garage');
 console.log('Back closes only the current menu. Busy swaps and scene transitions passed.');
 await page.evaluate(()=>{
  window.ySales=[];window.yLimit=1;
  window.MMCAccount.yardStock=async()=>({profile:window.MMCAccount.getProfile(),minimum:window.yLimit,
   scrap:[{id:'sx',grams:34500},{id:'sy',grams:10000}],
   worn:[1,12,20,45,73,86,97].map(n=>({item:{name:'Original · Tyres'},id:'p'+n,score:(100-n)*1e6})),
   cuts:[]});
  window.MMCAccount.yardMinimum=async(_,n)=>{window.yLimit=n};
  window.MMCAccount.yardTrade=async(_,action,ids,min)=>{
   window.ySales.push([action,ids,min]);return window.MMCAccount.getProfile()
  }
 });
 for(const [width,height] of [[390,844],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>{closeWalkthrough();show('map');window.yLimit=1;window.ySales=[]});
  await $('#yard-map').click({timeout:3500});await $('#yard-go').waitFor();
  assert.match(await $('#yard-quote').textContent(),/2 pieces · \$10/);
  await shot('scrap'+width);
  await $('#yard-go').click();assert.equal(await page.evaluate(()=>window.ySales.length),0);
  await $('#yard-go').click();await $('#yard-go').waitFor();
  await $('[data-yard=worn]').click();await $('#yard-min').fill('45');
  await $('#yard-all').click();assert.match(await $('#yard-quote').textContent(),/4 selected · \$40/);
  await shot('yard'+width);
  assert(await $('#yard').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  await page.keyboard.press('Escape');await expectScene('map');assert(!await $('#yard').isVisible());
  await $('#yard-map').click();await $('#yard-go').waitFor();await $('[data-yard=worn]').click();
  assert.equal(await $('#yard-min').inputValue(),'45');
  await $('#yard-list button').first().click();await $('#yard-go').click();await $('#yard-go').click();
  await $('#yard-list button').first().waitFor();
  await $('[data-yard=cuts]').click();
  assert.match(await $('#yard-list').textContent(),/No compatible donors/);
  assert.equal(await $('#yard-list button').count(),0);assert(await $('#yard-go').isHidden());
  assert.deepEqual(await page.evaluate(()=>window.ySales),[['scrap',[],1],['worn',['p45'],45]]);
  await pressB();assert(!await $('#yard').isVisible());await expectScene('map');
 }
 console.log('Scrapyard tabs, remembered wear, confirmation, correct payment requests, portrait, landscape and Deck passed.');
 await page.evaluate(async()=>{
  const {currentParts}=await import('/pwa/wear-v1.16.11.mjs');
  const work={frame:3,cage:2,ecu:1,autoRatios:[180,100],diffRatio:[390],'ls-head':1,chutes:2};
  Object.assign(window.MMCAccount,{
   loadServiceComponents:async()=>({filter:{installed:false},sparkPlug:{installed:true,condition:75}}),
   loadOilService:async()=>({oilPercent:90}),
   inspectWear:async()=>({...currentParts({health:{tyres:86e6},epoch:0},{installed:'ls',parts:[]},[],work,'automatic'),
    modelId:'01',plate:'TST-001',work,fitted:[],transmission:'automatic'})
  });
  show('garage');closeWalkthrough();
 });
 const checkClipboardFit=async()=>assert.deepEqual(await $('#clipboard').evaluate(dialog=>{
  const list=dialog.querySelector('#clipboard-list');
  return [dialog,list,...list.children].filter(el=>el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)
   .map(el=>el.id||el.innerText);
 }),[]);
 for(const [width,height] of [[844,390],[390,844],[1280,800]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(160);
  await shot('wall'+width);
  await $('#garage-clipboard').click({timeout:2200});await $('.clipboard-row').first().waitFor({timeout:2600});
  assert.match(await $('#clipboard-car').textContent(),/LS 5.3/);
  const rows=$('.clipboard-row'),parts=await $('.clipboard-row>span:first-child').allTextContents();
  assert.equal(parts.length,30);
  const details=await $('.clipboard-row .build-name').allTextContents();
  for(const name of ['Tubs','ECU','Heads','Spark plugs','Chassis'])assert(parts.includes(name),name);
  for(const name of ['Programmable','CNC billet heads (pair)','Tube front','Back half'])assert(details.includes(name),name);
  assert(!parts.includes('Air filter'));assert.equal(details.length,parts.length);
  assert.equal(await $('#clipboard-next,#clipboard-prev').count(),0);
  assert.equal(await $('#clipboard-list button,#clipboard-list [tabindex],#clipboard-list [aria-expanded]').count(),0);
  await rows.first().click();
  await rows.last().click();
  assert.equal(await $('#clipboard .part-copy,#clipboard-detail').count(),0);
  await checkClipboardFit();
  await shot('clip'+width);
  if(width===844)await page.keyboard.press('Escape');else if(width===1280)await pressB();else await $('#clipboard-close').click();
  await $('#clipboard').waitFor({state:'hidden',timeout:1500});
 }
 // Reopen with stock hardware, then rotate the read-only list.
 await page.evaluate(async()=>{
  const {currentParts}=await import('/pwa/wear-v1.16.11.mjs');
  window.tunedInspection=window.MMCAccount.inspectWear;
  window.MMCAccount.inspectWear=async()=>({...currentParts({health:{tyres:86e6},epoch:0},{installed:'stock',parts:[]},[],{},'automatic'),
    modelId:'01',plate:'YUB-002',work:{},fitted:[],transmission:'automatic'});
 });
 await $('#garage-clipboard').click();await $('.clipboard-row').first().waitFor();
 assert.equal(await $('.clipboard-row').count(),21);
 assert.match(await $('.clipboard-row').filter({hasText:'Tyres'}).textContent(),/14% wear/);
 await checkClipboardFit();await shot('clip-stock');
 await $('.clipboard-row').last().click();
 for(const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,800]]){
  await page.setViewportSize({width,height});
  await checkClipboardFit();
  assert.equal(await $('.clipboard-row>span:first-child').last().textContent(),'Spark plugs');
 }
 // Select only one turbo and one bottle for the two optional slots.
 const addedNames=await page.evaluate(async()=>{
  const {currentParts}=await import('/pwa/wear-v1.16.11.mjs');
  const {renderClipboard}=await import('/pwa/clipboard-v1.16.11.mjs');
  const {inspectPlug}=await import('/pwa/service-v1.16.11.mjs');
  const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
  const work={frame:3,cage:2,ecu:1,autoRatios:[180,100],diffRatio:[390],chutes:2};
  const compatible=range.filter(p=>fits(p,'01','automatic'));
  const extras=['turbo','nitrous'].map(kind=>compatible.find(p=>p.adderKind===kind));
  const fitted=compatible.filter(p=>p.revision==='mm10'&&p.shopId==='overpass'&&p.brand==='Overpass')
    .concat(extras).map(p=>({...p,fittedSlot:p.slot,condition:65,health:64454335}));
  const ctx={...currentParts({health:{tyres:86e6},epoch:0},{installed:'stock',parts:[]},fitted,work,'automatic'),
    modelId:'01',plate:'TST-001',work,fitted,transmission:'automatic'};
  renderClipboard(document.getElementById('clipboard'),'Holden VX Commodore Executive',ctx,
    {filter:{installed:true,condition:100},sparkPlug:inspectPlug({installed:true,condition:90,stockId:'shop-vanta-v6'})});
  return extras.map(p=>p.name);
 });
 assert.equal(await $('.clipboard-row').count(),37);
 for(const name of addedNames)assert.equal(await $('.clipboard-row').evaluateAll((els,name)=>els.filter(e=>e.title===name).length,name),1);
 assert.equal(await $('.clipboard-row[title*="Arcflash I5"]').count(),1);
 for(const [width,height] of [[390,844],[844,390],[320,568],[568,320],[1280,800]]){
  await page.setViewportSize({width,height});
  await checkClipboardFit();
  assert.match(await $('#clipboard-list').innerText(),/Arcflash I5/);
  assert.equal(await $('.build-name[data-shop=vanta]').count(),1);
  assert((await $('.build-name[data-shop=overpass]').count())>5);
  await shot('mix'+width);
 }
 await page.evaluate(()=>{window.MMCAccount.inspectWear=window.tunedInspection;show('map')});assert(!await $('#clipboard').isVisible());
 console.log('Garage wall clipboard, one-page stock and modified lists, rotation, read-only rows and Back passed.');
 await page.evaluate(()=>{
  closeWalkthrough();
  Object.assign(window.MMCAccount,{
   loadTrackInspection:async({street})=>{
    if(!street)throw Error('Wrong inspection mode');
    window.inspectCount=0;
    return {vehicle:{modelId:'01',plate:'TST-001'},safety:{plate:'TST-001',tyreCondition:100},
     inspection:{transmission:'automatic',plate:'TST-001',engine:'stock',conditions:{tyres:1},rows:[],fitted:[],ratings:{},project:{plate:'TST-001',installed:'stock'},work:{}}};
   },
   loadOfflineRaceService:async()=>({}),
   inspectWear:async({fittedOnly})=>{
    if(!fittedOnly)throw Error('Read all spares');
    window.inspectCount++;
    throw Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'});
   },
   getProfile:()=>({id:'01',cash:0,rep:2,transmission:'automatic'}),
   enterMaccas:async()=>{throw Error('Unexpected debit')}
  });
  show('map');closeWalkthrough();
 });
 await $('#maccas-map').click();
 await $('.maccas-car').first().waitFor();
 assert.equal(await page.evaluate(()=>window.inspectCount),0);
 for(const [width,height] of [[844,390],[390,844],[1280,800]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(190);await shot('park'+width);
  const names=await $('.maccas-driver-name').allTextContents();
  assert.equal(new Set(names).size,5);
  assert(names.includes('Nate'));
  const prices=await $('.maccas-driver-tag .maccas-prize').allTextContents();
  assert.equal(prices.length,5);assert.equal(prices[names.indexOf('Nate')],'$100');
  const facing=await $('.maccas-car').evaluateAll(nodes=>nodes.map(n=>{
   const direction=el=>new DOMMatrix(getComputedStyle(el).transform==='none'?undefined:getComputedStyle(el).transform).a;
   return [direction(n),direction(n.querySelector('canvas')),direction(n.querySelector('.maccas-driver-tag'))];
  }));
  assert.deepEqual(facing,Array(5).fill([1,1,1]));
  const cars=await $('.maccas-car').evaluateAll(nodes=>nodes.map(n=>{
   const r=n.getBoundingClientRect(),t=n.querySelector('.maccas-driver-tag').getBoundingClientRect();
   return [r.left,r.right,t.top,t.bottom,t.left,t.right];
  }));
  for(const [i,r] of cars.entries()){
   assert(r[0]>=-1&&r[1]<=width+1&&r[2]>0&&r[3]<=height&&r[4]>=0&&r[5]<=width);
   if(i)assert(cars[i-1][5]<r[4]);
   const car=$('.maccas-car').nth(i);
   const prize=car.locator('.maccas-prize'),level=await prize.getAttribute('data-difficulty');
   const colour={Easy:'rgb(155, 255, 177)',Close:'rgb(255, 202, 88)',Hard:'rgb(255, 119, 119)',Impossible:'rgb(0, 0, 0)'}[level];
   assert(colour,level);
   await car.hover();
   assert.equal(await prize.evaluate(el=>getComputedStyle(el).color),colour);
   if(level==='Impossible')assert.equal(await prize.evaluate(el=>getComputedStyle(el).webkitTextStrokeColor),'rgb(255, 255, 255)');
   assert(await car.evaluate(b=>getComputedStyle(b).outlineStyle==='none'&&
    getComputedStyle(b.querySelector('.maccas-driver-name')).outlineWidth==='1px'&&
    !getComputedStyle(b.querySelector('.maccas-driver-tag')).boxShadow.includes('255, 179')));
   if(!i)await shot('outline'+width);
   await car.click();
   assert((await $('.offline-overlay:not([hidden])').textContent()).includes('Win '+prices[i]));
   assert((await $('.maccas-offer').innerText()).includes(level));
   const table=$('.maccas-specs');
   assert.deepEqual(await table.locator('th').allTextContents(),['Engine','Gearbox']);
   const [engine,gearbox]=await table.locator('td').allTextContents();
   assert(engine&&!engine.includes('undefined'));assert.match(gearbox,/manual|auto/i);
   if(names[i]==='Nate'){assert.equal(engine,'G4FK DOHC');assert.match(gearbox,/A4AF2/)}
   if(i===0){
    await shot('rival'+width);
    await table.click();assert(await table.isVisible());
    await page.mouse.click(3,height-6);
   }else if(i===1)await page.mouse.click(4,5);
   else await page.getByRole('button',{name:'Cancel',exact:true}).click();
   assert(!await table.isVisible());
   assert.deepEqual(await $('.maccas-driver-name').allTextContents(),names);
  }
 }
 await $('.maccas-car').first().click();
 await page.getByRole('button',{name:'Left lane',exact:true}).click();
 await page.getByRole('button',{name:'Free practice',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.inspectCount),1);
 assert.match(await $('.offline-overlay:not([hidden])').textContent(),/No cash, REP or wear/);
 await $('.offline-overlay:not([hidden])').getByRole('button',{name:'Back',exact:true}).click();
 await $('.offline-header button').click();await page.waitForSelector('#game[data-scene=map]');
 console.log('Five bays, no clipped prices, all five challenges and free entry at $0 passed.');
 // The device-play test covers a real offline garage and Macca’s settlement.
 await page.evaluate(async()=>{
  const {currentParts}=await import('/pwa/wear-v1.16.11.mjs');
  const {dynoStore,dynoMeasurement}=await import('/pwa/dyno-store-v1.16.11.mjs');
  const plate='TST-001',uid='fixture',db=window.dynoDB=new Map();
  db.set('profiles/fixture',{id:'01',transmission:'automatic',cash:1000,rep:1});
  const snap=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
  const sdk={doc:(_, ...p)=>p.join('/'),serverTimestamp:()=>new Date(),getDocFromServer:snap,
   runTransaction:(_,fn)=>fn({get:snap,set:(k,v)=>db.set(k,v),update:(k,v)=>Object.assign(db.get(k),v)})};
  const store=dynoStore({sdk,db,uid,plate,auth:{currentUser:{uid}}});
  const {createRaceworks}=await import('/pwa/raceworks-store-v1.16.11.mjs');
  const tuneWorks=createRaceworks({sdk,db,auth:{currentUser:{uid}}});
  let timing=0,gap=100,heatRange=5;
  const profile=()=>({...db.get('profiles/fixture')});
  const project={installed:'stock',plate,parts:[]};
  const inspect=async()=>({...currentParts({health:{},epoch:0},project,[],{},'automatic'),
    modelId:'01',plate,work:{},fitted:[],project,transmission:'automatic'});
  Object.assign(window.MMCAccount,{inspectWear:inspect,getProfile:profile,
   loadServiceComponents:async()=>({}),loadOilService:async()=>({}),loadTiming:async()=>timing,loadPlugSettings:async()=>({gap,heatRange}),
   dynoOptions:()=>store.options(),saveDynoTune:async(p,d)=>{await store.tune(d);({timing,gap,heatRange}=d)},
   loadRaceBuild:async p=>db.get('raceworks/'+p)?.work??{},raceworks:async quote=>tuneWorks.order(uid,{plate,modelId:'01'},quote),
   dyno:async(p,id,drive)=>{
    if(p!==plate)throw Error('Wrong car');
    if(!id)return store.read();
    const pull=dynoMeasurement(await inspect(),{plate,ignitionTimingOffsetDegrees:timing,sparkPlug:{installed:true,appearance:"normal",condition:1,gapMm:gap/100,heatRange}});
    return await drive(pull)?store.save(id,pull):null;
   }
  });
  show('map');closeWalkthrough();
 });
 // Hold each write open long enough to exercise the real update gates.
 await page.evaluate(()=>{
  for(const method of ['dyno','saveDynoTune']){
   const original=MMCAccount[method];
   MMCAccount[method]=async(...args)=>{
    if(window.holdWrite===method&&args[1]){
     window.holdWrite=null;
     await new Promise(resolve=>{window.finishWrite=resolve});
    }
    return original(...args);
   };
  }
 });
 const canUpdate=()=>page.evaluate(()=>safeToUpdate());
 const simulateRefresh=async()=>{
  assert(await canUpdate());
  assert(await page.evaluate(()=>saveForUpdate()));
  await page.evaluate(()=>{
   for(const key of ['dyno-controls','dyno','clipboard'])document.getElementById(key).close();
   show('garage');closeWalkthrough();
  });
  await page.waitForTimeout(60);
  await page.evaluate(()=>restoreUpdateScene());
 };
 const dynoCash=()=>page.evaluate(()=>window.dynoDB.get('profiles/fixture').cash);
 await $('#shop-map-raceworks').click();await page.waitForFunction(()=>shopReady);
 await $('#shop-dyno').click();await $('#dyno-run').waitFor();
 assert.equal(await dynoCash(),1000);
 await $('#dyno-tune').click();await $('#dyno-timing').waitFor();
 await $('#tune-tab-fuel').click();
 assert.match(await $('#dyno-empty').textContent(),/EFI/);
 assert.equal(await $('#dyno-mainJet').count(),0);
 assert(await $('#dyno-save').isEnabled());await $('#dyno-cancel').click();
 await $('#dyno-leave').click();assert.equal(await dynoCash(),1000);
 await page.evaluate(()=>window.dynoDB.set('raceworks/TST-001',{work:{autoRatios:[180,100],stallRpm:[2800],diffRatio:[390],timer:1,wot:0}}));
 await $('#shop-dyno').click();await $('#dyno-tune').click();
 await $('#tune-tab-body').click();
 assert.equal(await $('#dyno-equipment button').count(),2);
 assert(await $('#dyno-save').isVisible());assert(!await $('#dyno-equipment [data-slot=autoRatios]').count());
 await $('#dyno-equipment [data-slot=stallRpm]').click();
 await $('#works-gear-0').fill('3200');await $('.ratio-pay').click();
 await page.waitForFunction(()=>document.getElementById('dyno-equipment').textContent.includes('3200'));
 await $('#tune-tab-extras').click();
 assert.equal(await $('#dyno-equipment button').count(),3);
 await $('#dyno-equipment [data-slot=wot]').click();await $('.wire-task .live').click();
 await page.waitForFunction(()=>window.dynoDB.get('raceworks/TST-001').work.wot===1);
 await $('#dyno-cancel').click();await $('#dyno-leave').click();assert.equal(await dynoCash(),1000);
 await page.evaluate(()=>window.dynoDB.set('raceworks/TST-001',{work:{ecu:1,autoRatios:[190,100]}}));
 await $('#shop-dyno').click();
 assert(await canUpdate());
 await $('#dyno-tune').click();await $('#dyno-timing').waitFor();
 await $('#tune-tab-body').click();await simulateRefresh();
 await $('#tune-tab-body[aria-selected=true]').waitFor();
 await $('#tune-tab-ignition').click();await $('#dyno-timing').waitFor();
 await $('#dyno-save').click();await $('#dyno-controls').waitFor({state:'hidden'});
 assert.equal(await dynoCash(),1000);assert.equal(await page.evaluate(async()=>(await MMCAccount.dyno('TST-001')).length),0);
 let usePad=true;
 const drivePull=async()=>{
  await $('#field-task[data-job=dyno]').waitFor();
  if(usePad){
   usePad=false;
   await page.evaluate(()=>{
    const pad=window.fixturePad={index:0,id:'Steam Deck',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad],configurable:true});
    window.dispatchEvent(new Event('gamepadconnected'));
   });
   const gas=v=>page.evaluate(value=>{fixturePad.buttons[7].value=value},v);
   await gas(.65);
   await page.waitForFunction(()=>MMCInput.getState().dynoThrottle>.6);
   assert.equal(await page.evaluate(()=>MMCInput.getState().race.throttle),0);
   await $('#field-task[data-stage=hold]').waitFor();
   await $('#field-task').waitFor({state:'detached'});
   await gas(0);
  }else{
   await page.evaluate(()=>{
    const pedal=document.querySelector('#field-task .pedal');
    const needle=document.querySelector('#field-task .rpm-rail i');
    function tick(){
     if(!pedal.isConnected)return;
     const pos=parseFloat(needle.style.left)||0;
     const on=pedal.getAttribute('aria-pressed')==='true';
     if((pos<60&&!on)||(pos>70&&on))pedal.click();
     requestAnimationFrame(tick);
    }
    tick();
   });
  }
  await $('#field-task').waitFor({state:'detached'});
 };
 await $('#dyno-run').click();await $('#field-task header button').click();await page.waitForFunction(()=>document.getElementById('dyno').dataset.pending==='false');
 assert.equal(await dynoCash(),1000);
 await page.evaluate(()=>window.holdWrite='dyno');
 await $('#dyno-run').click();
 assert.equal(await canUpdate(),false);
 await page.evaluate(()=>window.finishWrite());await drivePull();
 await page.waitForFunction(()=>document.getElementById('dyno-hp').textContent.includes('WHP'));
 assert(await canUpdate());
 const originalHP=await $('#dyno-hp').textContent();
 assert.equal(await $('#dyno-tq').textContent(),'246.6 Nm @ 4600 rpm');
 const sheetTorque=async()=>{
  const readout=await $('#dyno-readout').textContent();
  const [,rpm,hp,tq,unit]=readout.match(/^(\d+) rpm · ([.\d]+) WHP · ([.\d]+) (Nm|lb-ft)/);
  const expected=Number(hp)*745.69987158227*30/(Number(rpm)*Math.PI)*(unit==='Nm'?1:.737562149277);
  assert(Math.abs(expected-Number(tq))<.25,readout);
 };
 await sheetTorque();
 await $('#dyno-chart').press('ArrowLeft');await sheetTorque();
 await $('#dyno-unit').click();await sheetTorque();
 assert.equal(await $('#dyno-tq').textContent(),'181.9 lb-ft @ 4600 rpm');
 await $('#dyno-unit').click();
 const paidPeaks=[];
 assert.match(originalHP,/178\.5 WHP/);assert.equal(await dynoCash(),750);
 for(const [width,height] of [[844,390],[390,844],[1280,800]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(250);await shot('dyno'+width);
  assert(await $('#dyno').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1));
  assert.equal(await $('#dyno-chart path').count(),2);
  await $('#dyno-tune').click();await $('#dyno-timing').waitFor();assert((await $('#dyno-timing').boundingBox()).width>110);await page.waitForTimeout(120);await shot('overlay'+width);
  await page.getByRole('button',{name:'Increase Ignition timing'}).click();
  await page.getByRole('button',{name:'Decrease Spark plug gap'}).click();
  await page.getByRole('button',{name:'Increase Plug heat range'}).click();
  if(width===844){
   await simulateRefresh();
   await $('#dyno-timing').waitFor();
   assert.equal(await $('#dyno-timing').evaluate(el=>el.value),'1');
   assert.equal(await $('#dyno-gap').evaluate(el=>el.value),'95');
   assert.equal(await $('#dyno-heatRange').evaluate(el=>el.value),'6');
   assert.equal(await $('#dyno-hp').textContent(),originalHP);
   assert.equal(await dynoCash(),750);
   await page.evaluate(()=>window.holdWrite='saveDynoTune');
  }
  await $('#dyno-save').click();
  if(width===844){
   assert.equal(await canUpdate(),false);
   await page.evaluate(()=>window.finishWrite());
  }
  await $('#dyno-controls').waitFor({state:'hidden'});
  assert(await canUpdate());
  assert(await $('#dyno').isVisible());assert.match(await $('#dyno-status').textContent(),/Tune saved/);
  const prior=await dynoCash();
  await $('#dyno-run').click();await drivePull();
  await page.waitForFunction(()=>document.getElementById('dyno').dataset.pending==='false');
  paidPeaks.unshift(await $('#dyno-tq').textContent());
  assert.equal(await dynoCash(),prior-250);assert.notEqual(await $('#dyno-hp').textContent(),originalHP);
 }
 assert(await $('#dyno-run').isDisabled());assert.equal(await dynoCash(),0);
 await $('#dyno-leave').click();await $('#shop-dyno').click();
 await $('#dyno-tune').click();await $('#dyno-timing').waitFor();
 await $('#dyno-save').click();await $('#dyno-controls').waitFor({state:'hidden'});assert.equal(await dynoCash(),0);
 await $('#dyno-leave').click();await $('#shop-back').click();
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 await $('#garage-clipboard').click();await $('#clipboard-dyno').click();
 await $('#dyno-tabs button').first().waitFor({timeout:3500});
 assert.deepEqual(await $('#dyno-tabs button').allTextContents(),['Run 4','Run 3','Run 2']);
 for(const [i,[width,height]] of [[844,390],[390,844],[1280,800]].entries()){
  await page.setViewportSize({width,height});
  await $('#dyno-tabs button').nth(i).click();await page.waitForTimeout(130);await shot('history'+width);
  assert.equal(await $('#dyno-tq').textContent(),paidPeaks[i]);
  await sheetTorque();
  const meta=await $('#dyno-meta').textContent();
  assert(meta.includes('Timing +'+(3-i)+'°')&&meta.includes('Heat '+(8-i))&&meta.includes('Gap '+((85+i*5)/100).toFixed(2)));
  assert(await $('#dyno').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1));
 }
 await $('#dyno-unit').click();assert.match(await $('#dyno-tq').textContent(),/lb-ft/);
 await simulateRefresh();
 assert.equal(await $('#dyno-tabs [aria-pressed=true]').textContent(),'Run 2');
 assert.match(await $('#dyno-tq').textContent(),/lb-ft/);
 assert(await canUpdate());
 assert(await $('#dyno-run').isHidden());assert(await $('#dyno-tune').isHidden());
 await pressB();assert(await $('#clipboard').isVisible());
 await $('#clipboard-close').click();assert.equal(await dynoCash(),0);
 console.log('Dyno sheets, paid runs, tuning overlay, fresh pulls, history, free viewing and no overflow passed.');
 assert.deepEqual(await page.evaluate(()=>{
  const previous=scene,ui=offlineTrackUI;
  try{
   scene='offline-track';offlineTrackUI={isRaceActive:()=>true};
   return [canPoll(),safeToUpdate()];
  }finally{scene=previous;offlineTrackUI=ui}
 }),[false,false]);
 console.log('Dyno update gates, restore tune draft, selected clipboard run, no extra charges and active race protection passed.');
 // Provide a local next version and verify a real navigation out of the open dyno.
 await page.evaluate(()=>{show('map');closeWalkthrough()});
 await $('#shop-map-raceworks').click();await page.waitForFunction(()=>shopReady);
 await $('#shop-dyno').click();await $('#dyno-run').waitFor();
 const next='1.16.12';
 await page.route('**/release.json*',r=>r.fulfill({json:{version:next}}));
 await page.route('**/index.html*',r=>r.fulfill({
  body:'<title>Midnight Motor Club V'+next+'</title><script id="game-entry" type="application/json">"graphics-overhaul/game-v'+next+'.js"</script>',
  contentType:'text/html'}));
 await page.route('**/graphics-overhaul/game-v'+next+'.js',r=>r.fulfill({body:"const VERSION='"+next+"'",contentType:'text/javascript'}));
 await page.evaluate(()=>{lastUpdateCheck=-Infinity;void checkForUpdate()});
 await page.waitForURL('**/index.html?device=1&v='+next+'&_reload=*',{timeout:12000});
 const resume=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('mmc-update-return-scene:fixture:dyno')));
 assert.equal(resume.plate,'TST-001');assert.equal(resume.history,false);
 console.log('Automatic update fetched the new manifest, verified the next game and reloaded from the dyno.');
 assert.deepEqual(errors,[]);
 console.log('Ripco stays inside the circle and Raceworks orders pass on portrait, landscape and Steam Deck.');

}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
