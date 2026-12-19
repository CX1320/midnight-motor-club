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
  const {SETS}=await import('/graphics-overhaul/physics/engine-projects-v1.11.0.mjs');
  window.fixture={plate:'TST-001',parts:[],installed:'stock'};
  window.claims=0;window.begins=0;window.all=Object.values(SETS).flat();
  window.MMCAccount.engineProject=async(method,id,previous)=>{
   if(method==='begin'){window.begins++;window.key=id;return}
   if(method==='claim'){
    if(id!==window.key)throw Error('Wrong session');
    if(window.failSave)throw Error('Save failed');
    window.fixture.parts.push(window.all[window.claims++]);
   }
   if(method==='fit'){
    if(window.fixture.installed!==previous)throw Error('Stale install');
    window.fixture.installed=id;
   }
   return structuredClone(window.fixture);
  };

 });
 await page.addScriptTag({url:'graphics-overhaul/game-v1.11.3.js'});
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
  assert.equal(await $('#scrap-result').isVisible(),false);
  assert.equal(await $('#find-dialog').isVisible(),false);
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
 await page.waitForSelector('#scrap-result:not([hidden])',{timeout:1500});
 await page.evaluate(()=>window.pad.buttons[0].value=0);
 await page.waitForFunction(()=>!document.querySelector('#scrap-pile').dataset.searching,null,{timeout:2500});
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true});
 const r=await pile.boundingBox();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
 await page.waitForFunction(()=>window.begins===4,null,{timeout:3000});
 await page.waitForTimeout(730);
 assert.equal(await $('#scrap-result').isVisible(),true);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 assert.equal(await $('#scrap-result').getAttribute('data-phase'),'stopped');
 await page.waitForFunction(()=>!document.querySelector('#scrap-pile').dataset.searching,null,{timeout:2500});
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await cdp.detach();
 assert.equal(await page.evaluate(()=>window.claims),0);
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
 await page.waitForTimeout(100);
 assert.equal(await $('#engine-stand').isVisible(),false);
 // Simulate a job list arriving after the user has already begun.
 await page.evaluate(async()=>{
  const load=window.MMCAccount.loadMechanic;
  window.MMCAccount.loadMechanic=()=>new Promise(done=>{
   window.finishList=()=>{window.MMCAccount.loadMechanic=load;done({job:null})};
  });
  show('map');closeWalkthrough();await enterMechanicShop();closeWalkthrough();
 });
 await pile.hover();
 await page.mouse.down();await page.waitForTimeout(425);
 await page.evaluate(()=>window.finishList());
 await page.waitForSelector('.mech-job');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'scrap-pile');
 assert.equal(await page.evaluate(()=>window.begins),5);
 const indicator=$('#scrap-result');
 assert.equal(await indicator.getAttribute('data-phase'),'searching');
 assert.ok(await $('.dig-fx i').count()>0);
 assert.equal(await $('#find-dialog').isVisible(),false);
 assert.equal(await pile.evaluate(b=>getComputedStyle(b).outlineStyle),'none');
 await snap('holding');
 await page.waitForTimeout(2400);
 const seconds=Number.parseInt(await $('.dig-time').textContent());
 assert.ok(seconds>15&&seconds<30);
 assert.match(await $('.dig-track i').evaluate(b=>b.style.transform),/scaleX\(0\./);
 await snap('progress');
 await page.waitForFunction(()=>window.claims>0,null,{timeout:36000});
 await page.mouse.up();
 assert.equal(await page.evaluate(()=>window.claims),1);
 const receipt=$('#find-dialog'),dismiss=$('#find-ok');
 await receipt.waitFor({timeout:2500});
 assert.equal(await indicator.isVisible(),false);
 assert.equal(await $('#find-heading').innerText().then(t=>t.toLowerCase()),'engine stand unlocked');
 assert.equal(await $('#find-engine').innerText(),'LS 5.3');
 assert.equal(await $('#find-part').innerText(),'Engine block');
 assert.equal(await $('#find-bars .filled').count(),1);
 await snap('reward');
 await page.waitForTimeout(5700);
 assert.equal(await receipt.isVisible(),true);
 await dismiss.click();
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
 // The first find used the real clock. Advance only this fixture's elapsed
 // clock for the remaining finds and the failed-write path.
 await page.evaluate(async()=>{
  show('map');closeWalkthrough();await enterMechanicShop();closeWalkthrough();
  const now=performance.now.bind(performance);
  window.advanceBy=0;performance.now=()=>now()+window.advanceBy;
  window.nextPart=async()=>{
   const b=document.getElementById('scrap-pile');
   b.focus();b.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));
   await new Promise(r=>setTimeout(r,0));window.advanceBy+=30100;
   b.dispatchEvent(new KeyboardEvent('keyup',{key:'Enter'}));
  };
 });
 await page.evaluate(()=>{
  const send=window.MMCAccount.engineProject;
  window.MMCAccount.engineProject=async(method,...args)=>{
   if(method==='begin')throw Error('Offline');
   return send(method,...args);
  };
  window.restoreEngine=()=>{window.MMCAccount.engineProject=send};
 });
 await pile.focus();await page.keyboard.down('Space');
 await receipt.waitFor({timeout:3000});
 await page.keyboard.up('Space');
 assert.equal(await $('#find-heading').textContent(),'Search unavailable');
 assert.equal(await page.evaluate(()=>window.claims),1);
 await dismiss.click();await page.evaluate(()=>window.restoreEngine());
 await page.evaluate(()=>{window.failSave=true;return window.nextPart()});
 await receipt.waitFor({timeout:3000});
 assert.equal(await receipt.getAttribute('data-saved'),'false');
 assert.equal(await $('#find-info').isVisible(),false);
 assert.equal(await page.evaluate(()=>window.claims),1);
 await snap('failed');await dismiss.click();await page.evaluate(()=>window.failSave=false);
 const {MOTORS,ALL,PART_LABELS}=await import('../graphics-overhaul/physics/engine-projects-v1.11.0.mjs');
 for(let i=1;i<ALL.length;i++){
  if(i===1)await page.setViewportSize({width:390,height:844});
  if(i===10)await page.setViewportSize({width:568,height:320});
  if(i===11)await page.setViewportSize({width:1280,height:800});
  await page.evaluate(()=>window.nextPart());
  await receipt.waitFor({timeout:2500});
  const [id,key]=ALL[i].split('/'),n=1+i%11;
  assert.equal(await $('#find-engine').innerText(),MOTORS[id].name);
  assert.equal(await $('#find-part').innerText(),PART_LABELS[key]);
  assert.equal(await $('#find-count').innerText(),n+' / 11 parts collected');
  assert.equal(await $('#find-bars .filled').count(),n);
  assert.equal(await $('#find-heading').textContent(),n===11?'Engine complete':'Part unlocked');
  assert.equal(await receipt.evaluate(d=>d.scrollHeight<=d.clientHeight+1),true);
  if([1,10,43].includes(i))await snap('find'+(i+1));
  if(i===1)await page.keyboard.press('Escape');
  else if(i===2)await page.keyboard.press('Enter');
  else await dismiss.click();
  assert.equal(await receipt.isVisible(),false);
 }
 await page.evaluate(()=>{show('garage');closeWalkthrough()});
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
 // Repeat the complete catalogue on the FWD starter.
 await $('#eng-close').click();
 await page.evaluate(()=>{selected=cars.find(c=>c.id==='03');show('garage');closeWalkthrough()});
 await page.setViewportSize({width:390,height:844});
 await $('#engine-stand').click();
 for(let i=0;i<3;i++){
  await $('.engine-tabs button').nth(i).click();
  assert.equal(await $('.engine-gold').count(),0);
  assert.match(await $('.engine-actions').innerText(),/Requires RWD or AWD/);
 }
 await snap('fwd');
 await $('.engine-tabs button').nth(3).click();
 assert.equal(await $('.engine-gold').count(),1);
 await $('.engine-gold').click();
 await page.getByText('Confirm swap',{exact:true}).click();
 await page.waitForFunction(()=>window.fixture.installed==='k24');
 assert.deepEqual(errors,[]);
 console.log('Browser hold, timer, controller feedback, cancellation, failed save, 44 receipts, four swaps and stock restore passed.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
