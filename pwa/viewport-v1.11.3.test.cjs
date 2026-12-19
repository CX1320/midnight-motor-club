// Optional browser regression check. Requires Playwright and Chromium.
// All assets and account fixtures are local. No server or player session needed.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const sizes=[[390,844],[844,390],[1280,800],[1920,840],[360,640],[320,568],[568,320],[768,1024]];
async function test(browser){
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://mmc.test')return route.abort();
  if(url.pathname==='/')return route.fulfill({body:html,contentType:'text/html'});
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
  return route.fulfill({path:file});
 });
 await page.goto('http://mmc.test/');
 await page.addScriptTag({url:'pwa/top-bar-v1.7.0.js'});
 await page.evaluate(()=>{
  window.MMC_ACCOUNT_UID='fixture';
  window.MMCAccount={
   getProfile:()=>({id:'01',cash:500,rep:2,transmission:'automatic'}),
   engineProject:async()=>({plate:'TST-001',parts:['k24/rods'],installed:'stock'}),
   loadLicence:async()=>({licensed:true}),
   ensureStarterVehicle:async()=>({modelId:'01',plate:'TST-001'}),
   getOwnedSpareParts:()=>[],loadMechanic:async()=>({job:null}),
   loadShop:async()=>({items:[],profile:window.MMCAccount.getProfile()})
  };
  document.getElementById('account-gate').hidden=true;
  document.getElementById('game').hidden=false;
 });
 await page.addScriptTag({url:'graphics-overhaul/game-v1.11.3.js'});
 await page.waitForSelector('#game[data-scene=garage]');
 for(const sceneName of ['garage','collection','service','parts','shop','track-map','scrutineering','map','mechanic','choose','transmission']){
  await page.evaluate(async name=>{
   if(name==='mechanic')await enterMechanicShop();
   else show(name);
   closeWalkthrough();
   if(document.getElementById('track-guide-dialog').open)closeTrackGuide();
   if(name==='garage'){
    const original=ownedSpareParts;
    ownedSpareParts=()=>ACTIVE_TOTES;
    renderGarageTotes();
    ownedSpareParts=original;
   }
   if(name==='choose'&&!document.querySelector('.choice')){
    for(const c of cars)document.getElementById('choices').append(makeCarCard(c,'Choose',()=>beginTransmission(c)));
   }
   if(name==='transmission'){const saved=state;state=null;beginTransmission(selected);state=saved}
   if(!bg.hidden)await bg.decode();
   await document.fonts.ready;
  },sceneName);
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   const issues=await page.evaluate(async name=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const issues=[],game=document.getElementById('game');
    if(game.dataset.scene!==name)issues.push('scene did not open');
    const frame=document.getElementById('scene-frame').getBoundingClientRect();
    const mat=document.getElementById('scene-mat').getBoundingClientRect();
    if(Math.abs(frame.width-innerWidth)>1||Math.abs(frame.bottom-innerHeight)>1)issues.push('frame size');
    if(['garage','collection','track-map','map'].includes(name)){
     const ratio=name==='map'?1448/973:1.5;
     if(Math.abs(mat.width/mat.height-ratio)>.001||Math.abs(mat.left+mat.right-innerWidth)>1)issues.push('reference rectangle');
    }
    if(name==='garage'){
     const stand=document.getElementById('engine-stand'),image=stand.querySelector('img');
     await image.decode();
     const art=image.getBoundingClientRect(),car=document.getElementById('car').getBoundingClientRect();
     if(stand.hidden||stand.textContent.trim()||stand.getAttribute('aria-label')!=='Engine stand')issues.push('stand label or visibility');
     if(art.left<car.right||art.bottom>mat.bottom||Math.abs(art.width/mat.width-.098)>.001)issues.push('stand placement or scale');
     if(innerWidth/innerHeight>=1.6&&art.right>frame.right+1)issues.push('stand clipped on wide screen');
    }
    if(name==='garage'&&game.querySelectorAll('.shelf-tote').length!==9)issues.push('missing totes');
    for(const b of document.querySelectorAll('#game button,#options-toggle')){
     // The full engine catalogue scrolls inside the shop. Every row must
     // be reachable, including the last tab at the shortest height.
     if(name==='shop'&&b.matches('#shop-types button,#shop-items button')){
      b.scrollIntoView({block:'nearest',behavior:'instant'});
      const bounds=b.getBoundingClientRect();
      if(!b.contains(document.elementFromPoint(bounds.left+bounds.width/2,bounds.top+bounds.height/2)))issues.push('unreachable '+b.innerText);
     }
     const r=b.getBoundingClientRect();
     if(r.width<1||r.height<1||b.closest('[hidden]')||b.disabled||getComputedStyle(b).visibility==='hidden')continue;
     if(r.right<1||r.left>=innerWidth||r.top>innerHeight||r.bottom<0)issues.push(b.id||b.className);
     if(b.matches('.shelf-tote,#keys,#car-service,#sky-exit,#engine-stand,#track-next-action,.track-map-button,#home')){
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!b.contains(hit))issues.push((b.id||b.className)+' obscured by '+(hit?.id||hit?.tagName));
     }
    }
    return issues;
   },sceneName);
   if(sceneName==='garage'){
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/garage'+width+'.png'});
    await page.locator('#engine-stand').click({timeout:2000});
    await page.locator('#engine-dialog[open] .engine-tabs').waitFor({timeout:2000});
    await page.locator('#eng-close').click();
   }
   assert.deepEqual(issues,[],sceneName+' '+width+'x'+height+' '+issues.join(', '));
  }
 }
 assert.deepEqual(errors,[]);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
