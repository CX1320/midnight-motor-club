// Check the painted body alpha at 360 points around each visible race rim.
// Run from the checkout root. This file is outside the offline install.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1280,height:800}});
  const root=process.cwd();
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve(root,'.'+url.pathname);

   if(url.origin!=='https://review.test'||(file!==root&&!file.startsWith(root+path.sep)))return route.abort();
   // Observe the real wheel transforms and final body layer. This is
   // isolated to the review browser and never changes the installed game.
   if(file.endsWith('/vehicle-art-v1.16.23.mjs')){
    const body=fs.readFileSync(file,'utf8')
      .replace('drawRubber(ctx,rx','if(face&&window.hubs)window.hubs.push({m:ctx.getTransform(),rx,ry,rim,slope,key});drawRubber(ctx,rx')
      .replace('ctx.drawImage(finish,ox,512)','window.bodyView={m:ctx.getTransform(),finish,ox};ctx.drawImage(finish,ox,512)');
    return route.fulfill({contentType:'text/javascript',body});
   }
   return url.pathname==='/'?route.fulfill({body:'<!DOCTYPE html>',contentType:'text/html'}):route.fulfill({path:file});
  });
  page.on("pageerror",e=>console.error(e.message));page.setDefaultTimeout(70000);
  await page.goto('https://review.test/index.html?device=1');
  await page.waitForSelector('#choices [data-car="01"]');
  const result=await page.evaluate(async()=>{
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.23.mjs');
   const {visibleBuild}=await import('/graphics-overhaul/physics/vehicle-art-v1.16.23.mjs');
   const sprites=await loadRaceCars(loadImage);
   const canvas=document.createElement('canvas');
   canvas.width=768;canvas.height=512;
   const ctx=canvas.getContext('2d');
   let checked=0,overlap=0,worst=0;
   const errors=[];
   for(const car of cars){
    const parts=[null,...range.filter(p=>p.slot==='tyres'&&!p.factory&&fits(p,car.id,'automatic'))];
    for(const laneId of ['left','right']){
     let last,pixels;
     for(const part of parts){
      const appearance=visibleBuild(car.id,part?{fitted:[part]}:{});
      for(const pitchRad of [0,.024,-.024]){
       window.hubs=[];window.bodyView=null;
       ctx.resetTransform();ctx.clearRect(0,0,768,512);ctx.scale(1/1.31,1/1.31);
       drawRacePose(ctx,sprites[car.id].close[laneId],{modelId:car.id,laneId,appearance,pitchRad});
       if(window.hubs.length!==2||!window.bodyView)throw Error('Missing guard or wheel reference');
       const {m,finish,ox}=window.bodyView;
       if(finish!==last){
        pixels=finish.getContext('2d').getImageData(0,0,768,512).data;
        last=finish;
       }
       const inv=m.inverse();
       for(const hub of window.hubs){
        let hits=0;
        for(let k=0;k<360;k++){
         const theta=k*Math.PI/180,dx=Math.sin(theta)*hub.rx*hub.rim;
         const u=hub.m.e+dx,v=hub.m.f+Math.cos(theta)*hub.ry*hub.rim+dx*hub.slope;
         const x=Math.floor(inv.a*u+inv.c*v+inv.e-ox),y=Math.floor(inv.b*u+inv.d*v+inv.f-512);
         if(x<0||x>=768||y<0||y>=512)throw Error('Rim outside frame');
         if(pixels[(x+y*768)*4+3]>128)hits++;
        }
        checked++;
        if(hits>0){
         overlap++;worst=Math.max(worst,hits);
         if(errors.length<10)errors.push([car.id,laneId,hub.key,part?.size,pitchRad,hits]);
        }
       }
      }
     }
    }
   }
   return {checked,overlap,worst,errors};
  });
  console.log(JSON.stringify(result));
  assert(result.checked>9000);
  assert.equal(result.overlap,0);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
