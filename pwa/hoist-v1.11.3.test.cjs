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
  window.writes=[];
  window.MMCAccount.engineProject=async(method='load')=>{
   if(method!=='load')window.writes.push(method);
   return {plate:'TST-001',parts:[],installed:'stock'};
  };
 });
 await page.addScriptTag({url:'graphics-overhaul/game-v1.11.3.js'});
 await page.waitForSelector('#game[data-scene=garage]');
 page.setDefaultTimeout(3000);
 const $=s=>page.locator(s);
 const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})};
 const hoist=$('#hoist-car'),pile=$('#scrap-pile'),receipt=$('#find-dialog');
 await page.evaluate(async()=>{show('map');closeWalkthrough();await enterMechanicShop();closeWalkthrough()});
 await $('#mechanic[data-working=false]').waitFor();
 for(const [width,height] of [[320,568],[390,844],[768,1024],[568,320],[844,390],[1280,800],[1920,840]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  for(const button of [hoist,pile]){
   const b=await button.boundingBox();
   assert.ok(b&&b.y>=0&&b.x>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,JSON.stringify({width,b}));
   await button.click({trial:true});
  }
  await shot('hoist'+width);
 }
 await page.setViewportSize({width:390,height:844});
 await hoist.hover();await page.mouse.down();
 await page.waitForTimeout(770);
 assert.equal(await $('#scrap-result .dig-title').textContent(),'Searching…');
 await shot('searching');await page.mouse.up();
 assert.equal(await $('#scrap-result .dig-title').textContent(),'Search stopped');
 assert.equal(await receipt.isVisible(),false);
 await hoist.focus();await page.keyboard.down('Space');
 await page.waitForTimeout(300);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await page.keyboard.up('Space');
 assert.equal(await hoist.getAttribute('data-searching'),null);
 await hoist.dispatchEvent('mmc-hold-start');await page.waitForTimeout(400);
 await hoist.dispatchEvent('mmc-hold-end');
 assert.equal(await receipt.isVisible(),false);
 const accelerated=!process.env.REAL_HOLD;
 if(accelerated)await page.evaluate(()=>{
  const now=performance.now.bind(performance);window.delta=0;
  performance.now=()=>now()+window.delta;
 });
 await hoist.hover();await page.mouse.down();
 if(accelerated)await page.evaluate(()=>window.delta=30100);
 await receipt.waitFor({timeout:32000});await page.mouse.up();
 assert.equal(await $('#find-heading').textContent(),'Nothing found');
 assert.equal(await $('#find-info').isVisible(),false);
 assert.equal(await $('#find-sell').isVisible(),false);
 assert.equal(await $('#find-status').textContent(),'Search complete');
 await shot('nothing');await $('#find-ok').click();
 assert.deepEqual(await page.evaluate(()=>window.writes),[]);
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 assert.equal(await $('#engine-stand').isVisible(),false);
 assert.equal(await page.evaluate(()=>MMCGarage.requestGarageSpace(1)),true);
 assert.equal(await page.evaluate(()=>MMCGarage.canStoreCars(2)),false);
 assert.equal(await $('#mum-phone').isVisible(),false);
 for(const [width,height] of [[390,844],[1280,800],[568,320]]){
  await page.setViewportSize({width,height});
  assert.equal(await page.evaluate(()=>{
   try{MMCGarage.requireGarageSpace(2);return false}catch{return true}
  }),true);
  await $('#mum-phone[open]').waitFor();await page.waitForTimeout(400);
  assert.equal(await $('#mum-text').textContent(),'no more shit boxes at the house');
  const f=await $('#mum-phone').boundingBox();
  assert.ok(f.x>=0&&f.y>=0&&f.x+f.width<=width+1&&f.y+f.height<=height+1,JSON.stringify(f));
  await shot('phone'+width);await $('#phone-close').click();
 }
 assert.equal(await page.evaluate(()=>MMCGarage.getStatus().occupied),1);
 assert.deepEqual(errors,[]);
 console.log('Hoist targets, cancellation, empty result, no writes, full garage repeat and dismissal passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
