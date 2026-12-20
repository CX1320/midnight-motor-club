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
  const {url,colours,count,rolling,painted}=await page.evaluate(async stock=>{
   const roster=cars;
   const {bars}=await import('/graphics-overhaul/physics/track-marks-v1.16.24.mjs');
   const {range,fits}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.24.mjs');
   const sprites=await loadRaceCars(loadImage);
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.24.mjs');
   const {drawRaceHardware}=await import('/graphics-overhaul/physics/race-hardware-v1.16.23.mjs');
   function canvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv}
   await art.loadPreviews(loadImage);
   const panel=canvas(1440,124+roster.length*248),ctx=panel.getContext('2d');
   ctx.fillStyle='#111a27';ctx.fillRect(0,0,panel.width,panel.height);
   function text(label,x,y,font,colour){ctx.fillStyle=colour;ctx.font=font;ctx.fillText(label,x,y)}
   text('MIDNIGHT MOTOR CLUB',30,54,'italic 900 36px Arial','#f2f6ff');
   text('V1.16.24    /    VEHICLE REVIEW',1088,52,'bold 21px Arial','#ffcb64');
   ['PREVIEW · MACCA’S','GARAGE',stock?'LEFT':'LEFT · M/T STREET',stock?'RIGHT':'RIGHT · HOOSIER TRACK'].forEach((name,i)=>text(name,28+i*355,102,'bold 18px Arial','#9eb5cb'));
   const paintSheet=canvas(panel.width,panel.height),proof=paintSheet.getContext('2d');
   proof.drawImage(panel,0,0);
   proof.fillStyle='#111a27';proof.fillRect(0,0,panel.width,124);
   proof.fillStyle='#f2f6ff';proof.font='italic 900 34px Arial';proof.fillText('MIDNIGHT MOTOR CLUB    /    FACTORY PAINT',30,52);
   proof.fillStyle='#ffcb64';proof.font='bold 21px Arial';proof.fillText('V1.16.24',1320,52);
   proof.fillStyle='#9eb5cb';proof.font='bold 18px Arial';
   ['PREVIEW','GARAGE','LEFT LANE','RIGHT LANE'].forEach((v,j)=>proof.fillText(v,28+j*355,101));
   let count=0,rolling=0,painted=0;
   for(const [i,car] of roster.entries()){
    const y=124+i*248;
    const g=ctx.createLinearGradient(0,y,0,y+248);
    g.addColorStop(0,'#1e2d3f');g.addColorStop(.56,'#334963');g.addColorStop(1,'#101924');
    ctx.fillStyle=g;ctx.fillRect(0,y,1440,246);
    text(car.id,28,y+33,'bold 22px Arial','#ffcb64');text(car.name,72,y+33,'bold 23px Arial','#fff');
    text(car.starter?'STARTER':car.price===null?'HOIST':('$'+car.price.toLocaleString('en-AU')),1296,y+33,'bold 22px Arial','#ffcb64');
    // Exercise tint and cache invalidation on all four views without
    // changing the untinted wheel-review sheet.
    const checkFilm=(name,target,paint)=>{
     const view=target.getContext('2d',{willReadFrequently:true});
     const read=tint=>{
      view.resetTransform();view.clearRect(0,0,target.width,target.height);
      paint(tint,view);return view.getImageData(0,0,target.width,target.height).data;
     };
     const clear=read(0),dark=read(3),reset=read(0);
     if(!dark.some((value,i)=>value!==clear[i])||!clear.every((value,i)=>value===reset[i]))
      throw Error('Tint or reset failure '+car.id+' '+name);
    };
    const sample=canvas(1024,608);
    checkFilm('preview',sample,tint=>art.preview(sample,{id:car.id,plate:'TST-123',tint}));
    checkFilm('profile',sample,tint=>art.profile(sample,car,undefined,0,0,'',tint));
    for(const laneId of ['left','right']){
     checkFilm(laneId,sample,(tint,c)=>{
      c.scale(.88,.88);c.translate(30,-22);
      drawRacePose(c,sprites[car.id].close[laneId],{modelId:car.id,plate:'TST-123',laneId,tint});
     });
    }
    {
     // Every factory finish must reach the booth, garage and both lanes.
     const seen=[new Set(),new Set(),new Set(),new Set()];
     const fingerprint=cv=>{
      const pixels=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
      let sum=0;
      for(let k=0;k<pixels.length;k+=16)sum+=pixels[k]*65536+pixels[k+1]*256+pixels[k+2];
      return sum;
     };
     for(const {name} of art.finishes(car.id)){
      if(!art.saveFinish(car.id,'RAF-342',name))throw Error('Paint save failed');
      const paint=art.savedFinish(car.id,'RAF-342');
      if(name!==paint)throw Error('Incorrect saved finish');
      const featured=art.finishes(car.id)[[3,2,1,1,4,4,1,1,1,2,1,2,1,1,2,3,4][+car.id-1]];
      const show=name===featured.name;
      if(show){
       proof.fillStyle=g;proof.fillRect(0,y,panel.width,246);proof.fillStyle='#fff';proof.font='bold 22px Arial';
       proof.fillText(car.name,28,y+34);
       proof.fillStyle=featured.hex;proof.fillRect(1132,y+14,32,22);
       proof.fillStyle='#f2f6ff';proof.fillText(name,1178,y+34);
      }
      const cv=canvas(1024,608),c=cv.getContext('2d',{willReadFrequently:true});
      art.preview(cv,{id:car.id,plate:'RAF-342',finish:paint});
      seen[0].add(fingerprint(cv));
      if(show)proof.drawImage(cv,10,y+40,345,206);
      c.clearRect(0,0,1024,608);art.profile(cv,car,undefined,0,0,paint);
      seen[1].add(fingerprint(cv));
      if(show)proof.drawImage(cv,0,0,635,310,365,y+56,345,169);
      for(const [i,laneId] of ['left','right'].entries()){
       c.clearRect(0,0,1024,608);c.save();c.scale(.88,.88);
       drawRacePose(c,sprites[car.id].close[laneId],{modelId:car.id,plate:'RAF-342',laneId,paint});
       c.restore();seen[i+2].add(fingerprint(cv));
       if(show)proof.drawImage(cv,720+355*i,y+40,345,206);
      }
     }
     if(seen.some(x=>x.size!==art.finishes(car.id).length))throw Error('Missing finish on '+car.id);
     painted+=4*art.finishes(car.id).length;
    }
    for(let j=0;j<4;j++){
     const use=j===2||j===0&&i%2?'Street':'Track';
     const tyre=range.find(p=>p.dragUse===use&&p.size===(use==='Street'?'26 × 9.5 R15':'32 × 14-15')&&fits(p,car.id,'automatic'));
     const appearance=art.visibleBuild(car.id,stock?{}:{fitted:[tyre],work:{tubs:1,bars:j===3||j===1?1:0}});
     const cv=canvas(1020,610),c=cv.getContext('2d',{willReadFrequently:true});
     if(j===0){
      const plate='MMC-'+car.id.padStart(3,'0');
      art.preview(cv,{id:car.id,plate,appearance});
      const other=canvas(cv.width,cv.height);
      for(const venue of ['strip','maccas']){
       art.preview(cv,{id:car.id,plate,appearance,atNight:venue==='maccas'});
       if(!drawDriverCarPreview(other,car.id,venue,plate,appearance)||other.toDataURL()!==cv.toDataURL())throw Error('Mismatched preview '+car.id+' '+venue);
      }
     }
     else if(j===1){
      const profile=canvas(635,390);garageBuilds.set(plateLabel(car),appearance);drawGarage(profile,car,0,0,stock?0:1+i%2);
      c.drawImage(profile,0,0,1020,627);
     }else{
      const laneId=j===2?'left':'right',pose=sprites[car.id].close[laneId];
      const state={laneId,appearance,modelId:car.id,plate:'MMC-'+car.id.padStart(3,'0')};
      const render=angle=>{
       c.resetTransform();c.clearRect(0,0,1020,610);c.scale(.88,.88);c.translate(30,-22);
       state.wheelRotation=Object.fromEntries(pose.geometry.t.map(t=>[t[3],angle]));
       drawRacePose(c,pose,state);
      };
      render(.63);
      const [x,y1,r]=pose.geometry.t[1],pixels=()=>c.getImageData((x+30)*.88-r,(y1-22)*.88-170,2*r,170).data;
      const a=pixels();render(0);
      if(pixels().some((v,k)=>v!==a[k]))rolling++;
      c.save();
      bars(c,state,Object.fromEntries(pose.geometry.t.map(([x,y,,key])=>[key,{x,y}])));
      art.shiftEquipment(c,state);
      if(!stock)drawRaceHardware(c,{...state,cage:'unlimited',canopies:Array(j-1).fill({phase:'packed'})},'close');
      c.restore();
     }
     ctx.drawImage(cv,10+j*355,y+40,345,206);count++;
    }
   }
   return {count,rolling,painted,colours:paintSheet.toDataURL('image/webp',.94),url:panel.toDataURL('image/webp',.92)};
  },stock);
  if(!stock)fs.writeFileSync(path.join(__dirname,'paint-review-v1.16.24.webp'),Buffer.from(colours.split(',')[1],'base64'));
  assert.equal(count,68);assert.equal(rolling,34);
  fs.writeFileSync(path.join(__dirname,stock?'stock-review-v1.16.24.webp':'vehicle-review-v1.16.24.webp'),Buffer.from(url.split(',')[1],'base64'));
  console.log(painted+' factory finish renders verified.');
  console.log('68 views rendered, tint and reset checked, preview parity checked and 34 independent rear wheel animations verified.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
