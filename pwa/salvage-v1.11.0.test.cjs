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
 await page.addScriptTag({url:'pwa/input-v1.11.0.js'});
 await page.evaluate(async()=>{
  const {SETS}=await import('/graphics-overhaul/physics/engine-projects-v1.11.0.mjs');
  window.fixture={plate:'TST-001',parts:[],installed:'stock'};
  window.claims=0;window.begins=0;
  window.MMCAccount.engineProject=async(method,id,previous)=>{
   if(method==='begin'){window.begins++;window.key=id;return}
   if(method==='claim'){
    if(id!==window.key)throw Error('Wrong session');
    window.claims++;window.fixture.parts.push(SETS.ls[0]);
   }
   if(method==='fit'){
    if(window.fixture.installed!==previous)throw Error('Stale install');
    window.fixture.installed=id;
   }
   return structuredClone(window.fixture);
  };
  window.fill=()=>window.fixture.parts=Object.values(SETS).flat();
 });
 await page.addScriptTag({url:'graphics-overhaul/game-v1.11.0.js'});
 await page.waitForSelector('#game[data-scene=garage]');
 await page.evaluate(()=>closeWalkthrough());
 const snap=async name=>{
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'});
 };
 const $=s=>page.locator(s);
 const shotSizes=async name=>{
  for(const [width,height] of [[390,844],[844,390],[1280,800],[320,568],[1920,840]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const target=name==='garage'?'#engine-stand':name==='shop'?'#scrap-pile':'#eng-close';
   const b=await $(target).boundingBox();
   assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,name+' '+width+' '+JSON.stringify(b));
   await $(target).click({trial:true,timeout:1500});
   await snap(name+width);
  }
 };
 assert.equal(await $('#engine-stand').isVisible(),false);
 await page.evaluate(()=>document.getElementById('engine-stand').click());
 assert.equal(await $('#engine-dialog').isVisible(),false);
 await snap('empty');
 await page.evaluate(async()=>{show('map');closeWalkthrough();await enterMechanicShop();closeWalkthrough()});
 await shotSizes('shop');
 await page.setViewportSize({width:1280,height:800});
 const pile=$('#scrap-pile');
 await pile.focus();
 await page.keyboard.down('Space');await page.waitForTimeout(150);await page.keyboard.up('Space');
 const noHints=async()=>{
  assert.equal(await $('.scrap-zone').innerText(),'');
  assert.doesNotMatch(await pile.evaluate(b=>b.getAttribute('aria-label')),/hold\b|unlock|second|search|engine|find/i);
  assert.equal(await pile.evaluate(b=>b.title),'');
  assert.equal(await pile.evaluate(b=>getComputedStyle(b).cursor),'default');
 };
 await noHints();
 await pile.hover();await page.mouse.down();await page.waitForTimeout(150);await page.mouse.up();
 assert.equal(await page.evaluate(()=>window.claims),0);
 await page.evaluate(()=>{
  window.pad={connected:true,index:0,id:'Test pad',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[window.pad]});
  window.dispatchEvent(new Event('gamepadconnected'));
 });
 await pile.focus();
 await page.waitForTimeout(100);
 await page.evaluate(()=>window.pad.buttons[0].value=1);
 await page.waitForFunction(()=>window.begins===3,null,{timeout:2500});
 await page.evaluate(()=>window.pad.buttons[0].value=0);
 await page.waitForFunction(()=>!document.querySelector('#scrap-pile').dataset.searching,null,{timeout:2500});
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true});
 const r=await pile.boundingBox();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
 await page.waitForFunction(()=>window.begins===4,null,{timeout:3000});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 await page.waitForFunction(()=>!document.querySelector('#scrap-pile').dataset.searching,null,{timeout:2500});
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await cdp.detach();
 assert.equal(await page.evaluate(()=>window.claims),0);
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 await page.waitForTimeout(100);
 assert.equal(await $('#engine-stand').isVisible(),false);
 await page.evaluate(async()=>{show('map');closeWalkthrough();await enterMechanicShop();closeWalkthrough()});
 await pile.hover();
 await page.mouse.down();await page.waitForTimeout(250);
 assert.equal(await page.evaluate(()=>window.begins),5);
 await noHints();
 assert.equal(await pile.evaluate(b=>getComputedStyle(b).outlineStyle),'none');
 await snap('holding');
 await page.waitForFunction(()=>window.claims>0,null,{timeout:36000});
 await page.mouse.up();
 assert.equal(await page.evaluate(()=>window.claims),1);
 assert.match(await $('#scrap-result').innerText(),/LS 5.3.*Engine block/);
 await snap('reward');
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 await shotSizes('garage');
 await page.setViewportSize({width:1280,height:800});
 await $('#engine-stand').click();
 await $('.engine-tabs button').first().waitFor();
 assert.equal(await $('.engine-tabs button').count(),1);
 assert.equal(await $('.engine-list .collected').count(),1);
 assert.equal(await $('.engine-list .missing').count(),10);
 assert.equal(await $('.engine-gold').count(),0);
 assert.doesNotMatch(await $('#engine-dialog').innerText(),/hold\b|mechanic|scrap|unlock|seconds/i);
 await snap('firstPart');await $('#eng-close').click();
 await page.evaluate(()=>window.fill());
 await $('#engine-stand').click();
 await shotSizes('complete');
 assert.equal(await $('.engine-tabs button').count(),4);
 for(const [n,id] of ['ls','coyote','barra','k24'].entries()){
  await $('.engine-tabs button').nth(n).click();
  await $('.engine-gold').click();
  await page.getByText('Confirm swap',{exact:true}).click();
  await page.waitForFunction(id=>window.fixture.installed===id,id);
  await $('#eng-close').click();await $('#engine-stand').click();
  assert.match(await $('.engine-current').innerText(),/Fitted/);
 }
 await page.getByText('Refit original',{exact:true}).click();
 await $('.engine-gold').click();
 assert.equal(await page.evaluate(()=>window.fixture.installed),'stock');
 assert.deepEqual(errors,[]);
 console.log('Browser hold, early release, empty stand, discoveries, four swaps and stock restore passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
