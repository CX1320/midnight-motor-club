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
  const result=await page.evaluate(async stock=>{
   const roster=cars;
   const {bars}=await import('/graphics-overhaul/physics/track-marks-v1.16.23.mjs');
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.23.mjs');
   const sprites=await loadRaceCars(loadImage);
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.23.mjs');
   const {drawRaceHardware}=await import('/graphics-overhaul/physics/race-hardware-v1.16.23.mjs');
   function canvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv}
   await art.loadPreviews(loadImage);
   const {damageState}=await import('/graphics-overhaul/physics/failure-art-v1.16.23.mjs');
   const {exhaustPulse}=await import('/graphics-overhaul/physics/exhaust-art-v1.16.23.mjs');
   const cases=[
    ['TWO-STEP','cut','hood'],['LIFT-OFF','liftOff','standard'],['BLOWOUT','burst'],['LOST WHEEL','stud'],
    ['ROD THROUGH BLOCK','rodExit'],['NITROUS BACKFIRE','plenum'],['BLOWER FAILURE','rotors'],['FIRE SUPPRESSION','fireOil'],
    ['TAILSHAFT','uni'],['CHUTE TEAR','tear'],['BRAKE HEAT','caliper'],['BURST HOSE','hose']
   ];
   const sheet=canvas(1420,1542),g=sheet.getContext('2d');
   g.fillStyle='#121c2b';g.fillRect(0,0,1420,1542);g.fillStyle='#ffca75';g.font='bold 25px sans-serif';g.fillText('MIDNIGHT MOTOR CLUB     /     FAILURE & EXHAUST REVIEW',24,47);
   const cv=canvas(1024,680),c=cv.getContext('2d',{willReadFrequently:true}),profile=canvas(635,310);
   function paint(modelId,laneId,id,exit,age){
    const pose=sprites[modelId].close[laneId],side=laneId==='left'?'Right':'Left';
    const appearance=art.visibleBuild(modelId,{engineId:modelId==='11'?'sbf':'stock'});
    appearance.exit=exit??'front';
    const damage={events:[],blower:true,shaft:true,auto:true,corner:'rear'+side,guards:{suppression:id==='fireOil'}};
    const base={modelId,laneId,plate:'MMC-302',speedMps:38,engineRunning:true,throttle:1,rpm:5450,appearance,damage,canopies:id==='tear'?[{phase:'open',airTravelM:24}]:[]};
    const t=.02,clock={};damageState({...base,time:t},clock);
    exhaustPulse(clock,base,t);
    if(id==='cut')base.launchLimit=5400;
    else if(id==='liftOff')base.throttle=0;
    else{damage.events=[id];base.engineRunning=false}
    const state=damageState({...base,time:t+age,pulse:exhaustPulse(clock,base,t+age)},clock);
    if(!state.pulse&&base.engineRunning)throw Error('Missing flame '+id);
    const bg=c.createLinearGradient(0,0,0,680);bg.addColorStop(0,'#152843');bg.addColorStop(.77,'#627a93');bg.addColorStop(.78,'#393e47');bg.addColorStop(1,'#242835');
    c.fillStyle=bg;c.fillRect(0,0,1024,680);
    drawRacePose(c,pose,state);drawRaceHardware(c,state,'close');
    return {appearance,damage};
   }
   let total=0;
   for(const car of roster){
    for(const lane of ['left','right']){
     for(const [i,[title,id,exit]] of cases.entries()){
      const age=[.006,.022,.37,.34,.26,.3,.35,.46,.29,.54,.29,.34][i];
      const {appearance,damage}=paint(car.id,lane,id,exit,age);
      if(car.id==='11'&&lane==='left'){
       const x=14+466*(i%3),y=80+364*Math.floor(i/3);
       g.fillStyle='#23324a';g.fillRect(x,y,458,354);
       g.drawImage(cv,x,y,458,304);g.fillStyle='#fff';g.font='bold 20px sans-serif';g.fillText(title,x+14,y+336);
      }
      if(lane==='left')art.profile(profile,car,{...appearance,damage});
      total++;
     }
    }
   }
   return {total,image:sheet.toDataURL('image/jpeg',.94)};
  });
  assert.equal(result.total,408);console.log('Verified',result.total,'lane renders and 204 garage profiles');
  fs.writeFileSync('development/failures-v1.16.23.jpg',Buffer.from(result.image.split(',')[1],'base64'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
