// Inspect the projected tread before bodywork masks the upper half of each wheel.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1280,height:800}});
  const root=path.resolve(__dirname,'..');
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(root,'.'+url.pathname);
   if(url.origin!=='https://review.test'||(file!==root&&!file.startsWith(root+path.sep)))return route.abort();
   return url.pathname==='/'?route.fulfill({body:'<!DOCTYPE html>',contentType:'text/html'}):route.fulfill({path:file});
  });
  await page.route('**/rubber-v1.16.10.mjs',route=>{
   const file=path.join(root,'graphics-overhaul/physics/rubber-v1.16.10.mjs');
   const code=fs.readFileSync(file,'utf8').replace('export function drawRubber(','function rubber(');
   return route.fulfill({contentType:'text/javascript',body:code+`
    export function drawRubber(...args){
     const [ctx,rx,ry,d,sign,,,,roll,,face,slope]=args;
     const centre=ctx.getTransform().transformPoint({x:-sign*d/2,y:0});
     window.wheels?.push({sign,roll,face,slope,rx,ry,x:centre.x});
     rubber(...args);
    }`});
  });
  await page.route('**/drag-wheel-v1.16.3.mjs',route=>{
   const code=fs.readFileSync(path.join(root,'graphics-overhaul/physics/drag-wheel-v1.16.3.mjs'),'utf8');
   return route.fulfill({contentType:'text/javascript',body:code.replace('export function roadLettering(','function mark(')+`
    export function roadLettering(...args){
     if(window.wheels?.length)window.wheels.at(-1).marked=true;
     mark(...args);
    }`});
  });
  await page.goto('https://review.test/index.html?device=1');
  await page.waitForSelector('#choices [data-car="01"]');
  const count=await page.evaluate(async()=>{
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.10.mjs');
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.10.mjs');
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs');
   const cv=document.createElement('canvas');cv.width=1024;cv.height=608;
   const ctx=cv.getContext('2d'),sprites=await loadRaceCars(loadImage);
   await art.loadPreviews(loadImage);
   let checked=0;
   function checkLetters(appearance,order=['rear','front']){
    for(const [i,axle] of order.entries()){
     const gear=appearance[axle];
     if(!!wheels.at(-1-i).marked!==!!(gear.mark&&!gear.skinny))throw Error('Wrong lettering '+axle);
    }
   }
   function expect(sign,id,angle,appearance){
    checkLetters(appearance,angle===0?['front','rear']:['rear','front']);
    if(!wheels.every(w=>Number.isFinite(w.slope)&&w.slope===wheels[0].slope)||
       wheels[1].rx/wheels[1].ry>=wheels[2].rx/wheels[2].ry)throw Error('Perspective '+id+JSON.stringify(wheels));
    if(wheels.length!==3||wheels[0].face||!wheels[1].face||!wheels[2].face||
       wheels.some(w=>w.sign!==sign||w.roll!==angle))throw Error('Wrong tyre direction '+id+' '+JSON.stringify(wheels));
    checked++;
   }
   for(const car of cars)for(const type of ['stock','Street','Track']){
    const id=car.id,tyre=range.find(p=>p.dragUse===type&&fits(p,id,'automatic'));
    if(!tyre&&type!=='stock')throw Error('Missing test tyre');
    const appearance=art.visibleBuild(id,tyre?{fitted:[tyre]}:{});
    window.wheels=[];
    art.preview(cv,{id,appearance,plate:'TST-123'});
    expect(-1,id,0,appearance);
    window.wheels=[];
    art.profile(cv,car,appearance);
    if(wheels.length!==2||wheels.some(w=>w.slope||w.rx!==w.ry))throw Error('Profile '+id);
    // Profile draws rear first. Preview also draws rear before front.
    checkLetters(appearance,['front','rear']);
    for(const laneId of ['left','right'])for(const angle of [-.13,.13]){
     window.wheels=[];
     const pose=sprites[id].close[laneId],state={modelId:id,laneId,appearance,plate:'TST-123',
      wheelRotation:{rearLeft:angle,rearRight:angle,frontLeft:angle,frontRight:angle}};
     drawRacePose(ctx,pose,state);
     expect(laneId==='left'?1:-1,id,angle,appearance);
     const centres=pose.contacts(state).tread;
     for(const [i,k] of [0,2,1].entries()){
      if(Math.abs(wheels[i].x-centres[k][0])>.01)throw Error('Shadow alignment '+id);
     }
    }
   }
   return checked;
  });
  assert.equal(count,255);
  console.log(count+' views with matched tread direction, both rotation signs and aligned race contact centres.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
