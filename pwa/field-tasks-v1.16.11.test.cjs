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
 const groups=await page.evaluate(async()=>{
  window.jobs=await import('/pwa/field-tasks-v1.16.11.mjs');
  const parts=['filter','plug','headGasket','bearings','pistons','intake','exhaust','gearbox','diff','rear-springs','tyres','front-brake','chute0'];
  window.rows=parts.map(slot=>({slot,name:slot,item:{}}));
  return jobs.repairGroups([...rows,{slot:'bad'}]).map(g=>g.id);
 });
 assert.equal(new Set(groups).size,9);
 for(const [width,height] of [[844,390],[390,844],[1280,800]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>{window.result=jobs.garageTasks(rows)});
  for(const kind of groups){
   await page.waitForSelector('#field-task[data-job="'+kind+'"]');
   if(process.env.SHOTS&&width===844)await page.screenshot({path:process.env.SHOTS+'/'+kind+width+'.png'});
   const fit=await page.evaluate(()=>{
    const d=document.querySelector('#field-task'),r=d.getBoundingClientRect();
    return d.scrollWidth<=d.clientWidth+2&&r.bottom<=innerHeight+1&&getComputedStyle(d.querySelector('h2')).userSelect==='none';
   });
   assert(fit,kind+' '+width);
   await page.evaluate(kind=>{
    const root=document.querySelector('#field-task'),list=q=>[...root.querySelectorAll(q)];
    if(list('.sample').length){
     for(let i=0;i<3;i++)list('.sort-tray button').find(b=>b.dataset.part===list('.sample')[0].dataset.part).click();
    }else if(list('.bolt').length){
     const bolts=list('.bolt').sort((a,b)=>+a.textContent-Number(b.textContent));
     bolts[1].click();if(bolts[1].disabled)throw Error('Wrong sequence advanced');
     for(const b of bolts)b.click();
    }else if(list('.lift').length){
     for(const lift of list('.lift')){
      const [n,t]=lift.querySelector('output').textContent.split(' / ').map(Number);
      for(let j=0;j<Math.abs(n-t);j++)lift.querySelectorAll('button')[+(t>n)].click();
     }
    }else if(list('.patch').length){
     for(const b of list('.patch div:first-child button')){
      b.click();list('.patch div:last-child button').find(a=>a.textContent===b.textContent).click();
     }
    }else if(kind==='brakes'){
     const [pump,bleed]=list('.tool-actions button');
     for(let i=0;i<2;i++){pump.click();pump.click();pump.click();bleed.click()}
    }else if(kind==='driveline'){
     const theta=parseInt(list('footer strong')[0].textContent,10);
     for(let j=0;j<Math.abs(theta/30);j++)list('.tool-actions button')[+(theta<0)].click();
    }else throw Error(kind);
   },kind);
  }
  assert(await page.evaluate(()=>result));
 }
 await page.evaluate(()=>{window.result=jobs.garageTasks(rows)});
 await page.tap('#field-task header button');assert.equal(await page.evaluate(()=>result),false);
 assert(await page.evaluate(()=>['selectstart','contextmenu','dragstart'].every(type=>!document.body.dispatchEvent(new Event(type,{cancelable:true,bubbles:true})))));
 assert.deepEqual(errors,[]);
 console.log('All nine job groups, category grouping, invalid steps, cancellation, sizing and selection guards passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
