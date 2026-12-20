// Generate the review sheet with the same canvas renderers as the game.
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
   return url.pathname==='/'?route.fulfill({body:'<!DOCTYPE html>',contentType:'text/html'}):route.fulfill({path:file});
  });
  await page.goto('https://review.test/index.html?device=1');
  await page.waitForSelector('#choices [data-car="01"]');
  const stock=process.argv.includes('--stock');
  const {grid,guards,url,count}=await page.evaluate(async stock=>{
   const roster=cars;
   const {bars}=await import('/graphics-overhaul/physics/track-marks-v1.16.24.mjs');
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.24.mjs');
   const sprites=await loadRaceCars(loadImage);
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.24.mjs');
   const {drawRaceHardware}=await import('/graphics-overhaul/physics/race-hardware-v1.16.23.mjs');
   function canvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv}
   await art.loadPreviews(loadImage);
   const panel=canvas(1300,1128),ctx=panel.getContext('2d');
   function label(text,x,y,size,tint='#fff'){
    ctx.fillStyle=tint;ctx.font='bold '+size+'px sans-serif';ctx.fillText(text,x,y);
   }
   ctx.fillStyle='#101723';ctx.fillRect(0,0,panel.width,panel.height);
   label('MIDNIGHT MOTOR CLUB     /     EXHAUST SYSTEMS',32,48,28);
   label('TD CORTINA     •     302 WINDSOR',902,46,20,'#ffc76b');
   const check=canvas(1440,17*200),grid=check.getContext('2d');
   grid.fillStyle='#475565';grid.fillRect(0,0,check.width,check.height);
   const close=canvas(1300,506),detail=close.getContext('2d');
   detail.fillStyle='#111b2a';detail.fillRect(0,0,1300,506);
   detail.fillStyle='#fff';detail.font='bold 26px sans-serif';
   detail.fillText('MIDNIGHT MOTOR CLUB     /     TURBO OUTLETS',30,48);
   let count=0;
   for(const car of roster){
    const parts=range.filter(p=>p.slot==='exhaust'&&fits(p,car.id,'automatic'));
    for(const [i,exit] of ['standard','hood','bumper','front','zoomies','horns'].entries()){
     const p=parts.find(p=>p.exit===exit);
     const appearance=art.visibleBuild(car.id,{engineId:car.id==='11'?'sbf':'stock',fitted:[{catalogId:p.id}]});
     if(appearance.exit!==exit)throw Error('Fit '+car.id+' '+exit);
     const side=canvas(635,310),lot=canvas(1024,608),plate='MMC-302';
     art.profile(side,car,appearance);art.preview(lot,{id:car.id,plate,appearance});
     const views=[side,lot];
     for(const laneId of ['left','right']){
      const cv=canvas(1024,680);
      drawRacePose(cv.getContext('2d'),sprites[car.id].close[laneId],{modelId:car.id,laneId,appearance,plate,engineRunning:true,coolantC:95,time:.3,speedMps:0});
      views.push(cv);
     }
     for(const cv of views){
      const data=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
      if(!data.some(v=>v))throw Error('Blank view '+car.id);
      count++;
     }
     const selected=[0,1,2,3,4,5].indexOf(i);
     const tile=views[[2,1,1,0,2,2][selected]];
     grid.drawImage(tile,selected*240,(Number(car.id)-1)*200,240,157);
     if(car.id!=='11')continue;
     if([0,1,5].includes(i)){
      const col=[0,5,1].indexOf(i),x=col*428+14;
      const twin=art.visibleBuild('11',{engineId:'hemi',fitted:[p,{slot:'induction',adderKind:'turbo',name:'Twin turbo'}]});
      const view=canvas(1024,680);
      drawRacePose(view.getContext('2d'),sprites[car.id].close.left,{modelId:car.id,laneId:'left',appearance:twin,plate});
      detail.fillStyle='#374960';detail.fillRect(x,85,418,324);
      if(i===0)detail.drawImage(view,60,380,402,312,x,85,418,324);
      else{
       art.profile(view,car,twin);
       const [rx,ry]=car.axles[0],[fx,fy]=car.axles[1];
       detail.drawImage(view,i===1?fx-68:rx+10,i===1?fy-148:ry-45,139,108,x,85,418,324);
      }
      detail.fillStyle='#ffca71';detail.font='bold 21px sans-serif';
      detail.fillText(['STANDARD REAR','BULL HORNS','BONNET EXIT'][col],x+10,450);
      detail.fillStyle='#e7edf8';detail.font='18px sans-serif';
      detail.fillText(i===1?'Open outlet':'Internal X guard',x+10,480);
     }
     const x=i%2*640+16,y=Math.floor(i/2)*348+78;
     const g=ctx.createLinearGradient(0,y,0,y+338);
     g.addColorStop(0,'#1e2c40');g.addColorStop(.78,'#485e75');g.addColorStop(1,'#1e2b40');
     ctx.fillStyle=g;ctx.fillRect(x,y,628,336);
     label(p.name.split(' · ')[0],x+20,y+36,24);
     label(({ripco:'RIPCO',raceworks:'C&S'})[p.shopId]??p.shopId.toUpperCase(),x+480,y+36,18,'#ffcb74');
     ctx.drawImage(side,x+4,y+27,620,303);
    }
   }
   return {grid:check.toDataURL('image/jpeg',.94),guards:close.toDataURL('image/jpeg',.97),count,url:panel.toDataURL('image/jpeg',.97)};
  },stock);
  if(process.env.MMC_REVIEW_GRID)fs.writeFileSync(process.env.MMC_REVIEW_GRID,Buffer.from(grid.split(',')[1],'base64'));
  fs.writeFileSync('development/turbo-outlets-v1.16.24.jpg',Buffer.from(guards.split(',')[1],'base64'));
  assert.equal(count,408);console.log(count,'rendered views');
  fs.writeFileSync(process.argv[2]??'development/exhaust-review-v1.16.24.jpg',Buffer.from(url.split(',')[1],'base64'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
