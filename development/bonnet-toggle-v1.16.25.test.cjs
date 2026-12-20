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
  const result=await page.evaluate(async()=>{
   const roster=cars;
   const art=await import('/graphics-overhaul/physics/vehicle-art-v1.16.25.mjs');
   await art.loadPreviews(loadImage);
   const {CATALOG_BY_ID}=await import('/graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs');
   const kits=[...CATALOG_BY_ID.values()].filter(p=>p.slot==='induction'&&p.adderKind);
   const set=[kits.find(p=>p.adderKind==='supercharger'),kits.find(p=>p.adderKind==='turbo'&&!/twin/i.test(p.name)),kits.find(p=>p.adderKind==='turbo'&&/twin/i.test(p.name))];
   const {openBooth}=await import('/pwa/smash-v1.16.25.mjs');
   const dialog=document.getElementById('smash-shop'),c=roster.find(car=>car.id==='11'),plate='TST-302';
   const click=q=>dialog.querySelector(q).click(),image=()=>dialog.querySelector('canvas').toDataURL();
   const build=(item,reg=plate)=>art.visibleBuild(c.id,{plate:reg,fitted:item?[{catalogId:item.id}]:[]});
   const reflection=await loadImage('/graphics-overhaul/assets/locations/smash-repairs/booth-v1.16.3.webp');
   const open=appearance=>openBooth(dialog,{vehicleArt:art,c,plate,appearance,reflection,current:()=>true});
   const {loadRaceCars,drawRacePose}=await import('/graphics-overhaul/physics/race-car-art-v1.16.25.mjs');
   const sprites=await loadRaceCars(loadImage),cv=document.createElement('canvas');
   cv.width=1024;cv.height=680;
   function laneImage(laneId,appearance){
    const ctx=cv.getContext('2d');
    ctx.clearRect(0,0,1024,680);
    drawRacePose(ctx,sprites[c.id].close[laneId],{modelId:c.id,laneId,appearance,plate,turbo:true});
    return cv.toDataURL();
   }
   open(build());if(dialog.querySelector('[data-hide]'))throw Error('Unfitted control');dialog.close();
   for(const kit of set){
    const a=build(kit);
    if(!a.kitId||a.hideInduction)throw Error('Upgrade should show');
    open(a);
    if(dialog.querySelectorAll('[data-bonnet] button').length!==2)throw Error('Hardware group');
    const shown=image();click('[data-hide=true]');
    if(shown===image())throw Error('Preview unchanged');
    click('header button');
    if(build(kit).hideInduction||a.hideInduction)throw Error('Cancel leaked');
    open(a);click('[data-tint="2"]');click('[data-hide=true]');click('footer button');
    if(!a.hideInduction||!build(kit).hideInduction||build(kit,'TST-303').hideInduction||art.savedTint(c.id,plate)!==2)throw Error('Save failed');
    open(build(kit));if(dialog.querySelector('[data-hide=true]').getAttribute('aria-pressed')!=='true')throw Error('Reopen');
    dialog.close();
   }
   open(build(set[2]));click('[data-hide=false]');click('footer button');
   if(build(set[2]).hideInduction)throw Error('Restore failed');
   for(const lane of ['left','right']){
    const a={...build(set[2]),exit:'hood',hideInduction:true};
    const concealed=laneImage(lane,a);
    if(concealed===laneImage(lane,{...a,hideInduction:false}))throw Error('Race visibility '+lane);
    if(concealed===laneImage(lane,{...a,exit:'standard'}))throw Error('Lost bonnet outlets '+lane);
   }
   open(build(set[2]));
   return set.length;
  });
  assert.equal(result,3);
  for(const [width,height] of [[1280,800],[844,390],[390,844]]){
   await page.setViewportSize({width,height});
   if(width===1280&&process.argv[2])await page.locator('#smash-shop').screenshot({path:process.argv[2]});
   await page.locator('#smash-shop [data-hide=true]').click();
   await page.locator('#smash-shop [data-hide=false]').click();
  }
  console.log('Three kit types, preview, cancel, apply, tint, plate isolation, replacement and restore passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
