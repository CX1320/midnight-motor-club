const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
 const page=await browser.newPage({hasTouch:true,serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8500);
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,'.'+u.pathname);
  return u.origin==='https://mmc.test'&&file.startsWith(root+path.sep)?route.fulfill({path:file}):route.abort();
 });
 await page.goto('https://mmc.test/index.html?device=1');
 await page.waitForSelector('#choices button');
 await page.evaluate(async()=>{
  const {task}=await import('/pwa/field-tasks-v1.16.9.mjs');
  const sheet={gear:3,points:Array.from({length:51},(_,i)=>({rpm:1200+i*100,hub:300+i*25}))};
  window.startPull=()=>{window.success=null;task('dyno',{sheet}).then(v=>window.success=v)};
 });
 const now=new Date('2026-12-20T00:00:00Z');
 await page.clock.install({time:now});
 await page.clock.pauseAt(new Date(now.getTime()+1500));
 const advance=ms=>page.clock.runFor(ms);
 const task=page.locator('#field-task');
 const stage=()=>task.getAttribute('data-stage');
 const timer=()=>page.textContent('.dyno-clock');
 const cdp=await page.context().newCDPSession(page);
 for(const [width,height,mode] of [[844,390,'touch'],[390,844,'touch'],[1280,800,'keyboard']]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>startPull());
  await advance(64);
  const b=await page.locator('.pedal').boundingBox();
  const gas=down=>mode==='touch'?cdp.send('Input.dispatchTouchEvent',{
   type:down?'touchStart':'touchEnd',touchPoints:down?[{x:b.x+b.width/2,y:b.y+b.height/2}]:[]
  }):down?page.keyboard.down('w'):page.keyboard.up('w');
  assert.equal(await timer(),'3.0 s');
  await gas(true);await advance(1600);
  assert.equal(await stage(),'hold');
  assert.equal(await timer(),'2.7 s');
  await advance(600);assert.equal(await stage(),'high');assert.equal(await timer(),'3.0 s');
  await gas(false);await advance(1152);assert.equal(await stage(),'hold');
  await advance(900);assert.equal(await stage(),'low');assert.equal(await timer(),'3.0 s');
  await gas(true);await advance(512);await gas(false);
  assert.equal(await stage(),'hold');
  await advance(496);await gas(true);await advance(256);await gas(false);
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'hold'+width+'.jpg'),quality:92});
  assert(await task.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  for(let i=0;i<2;i++){
   await advance(496);await gas(true);await advance(256);await gas(false);
  }
  assert.equal(await stage(),'hold');
  assert.equal(await page.evaluate(()=>success),null);
  await advance(496);await gas(true);await advance(256);await gas(false);
  await advance(64);
  assert.equal(await page.evaluate(()=>success),true);
 }
 await page.evaluate(()=>startPull());await advance(96);
 await page.keyboard.down('w');await advance(1600);await page.keyboard.up('w');
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await advance(32);assert.equal(await timer(),'3.0 s');
 await page.keyboard.press('Escape');await advance(64);
 assert.equal(await page.evaluate(()=>success),false);
 assert.deepEqual(errors,[]);
 console.log('Continuous three-second hold, overshoot, undershoot, touch, W, focus loss and cancellation passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
