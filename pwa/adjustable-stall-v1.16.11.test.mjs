// Chromium fixture using an isolated local device profile and real order transactions.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {validRatios,checkedBuild,raceworksMenu} from '../graphics-overhaul/physics/raceworks-v1.16.7.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const stall=p=>p.slot==='stallRpm';
for(const model of ['01','02','03']){
 assert(!raceworksMenu({},'stock',model,'manual').some(stall));
 assert.equal(raceworksMenu({},'stock',model,'automatic').filter(stall).length,1);
}
for(let rpm=1800;rpm<=5500;rpm+=100)assert(validRatios('stallRpm',[rpm]));
for(const bad of [1800,[1700],[5501],[5550],[5600],[3101],['3000'],[3000.1],[3000,3200],[],[NaN]]){
 assert(!validRatios('stallRpm',bad));
 assert.throws(()=>checkedBuild({stallRpm:bad}));
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='https://mmc.test')return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Stall test</title>'});
  if(!/^\/(pwa|graphics-overhaul\/physics)\/[\w.-]+\.mjs$/.test(url.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('..'+url.pathname,import.meta.url))});
 });
 await page.goto('https://mmc.test/');
 const totals=await page.evaluate(async()=>{
  const {openTestStore}=await import('/pwa/device-store-v1.14.0.mjs');
  const {createRaceworks}=await import('/pwa/raceworks-store-v1.16.11.mjs');
  const {editRatios}=await import('/pwa/ratio-editor-v1.16.7.mjs');
  const {uid,db,sdk}=await openTestStore(),plate='TST-105',modelId='01';
  const works=createRaceworks({db,sdk,auth:{currentUser:{uid}}}),car={plate,modelId};
  const profile=sdk.doc(db,'profiles',uid);
  const seed=cash=>sdk.setDoc(profile,{id:modelId,transmission:'automatic',cash,rep:0});
  const order=q=>works.order(uid,car,q);
  const item=async slot=>(await order()).items.find(p=>p.slot===slot);
  const check=(ok,label)=>{if(!ok)throw Error(label)};
  const reject=async q=>{
   try{await order(q)}catch(e){if(/changed|invalid|Insufficient/.test(e.message))return;throw e}
   throw Error('Invalid order accepted');
  };
  await seed(2499);
  const original=await item('stallRpm');
  const purchase={...original,plate,ratios:[3100]};
  await reject(purchase);
  await seed(20000);
  await reject({...purchase,price:0});
  await reject({...purchase,ratios:[3101]});
  const show=(p,cash)=>{
   const answer=editRatios(p,plate,cash);
   const dialog=document.getElementById('works-ratios'),field=dialog.querySelector('input'),button=dialog.querySelector('.ratio-pay');
   const click=label=>[...dialog.querySelectorAll('button')].find(b=>b.textContent===label).click();
   return {field,button,click,answer};
  };
  const unpaid=show(original,2499);
  check(unpaid.button.disabled,'Unaffordable order');
  unpaid.click('Cancel');check((await unpaid.answer)===null,'Cancel');
  const editor=show(original,20000);
  check(editor.button.textContent==='Confirm $2,500'&&editor.field.value==='3000','Initial cost or target');
  editor.field.value='3030';editor.field.dispatchEvent(new Event('input'));
  check(editor.button.disabled,'Bad RPM increment');
  editor.click('Reset');editor.click('+');
  check(editor.field.value==='3100'&&!editor.button.disabled,'100 RPM step');
  editor.button.click();
  const bought=await order({...purchase,ratios:await editor.answer});
  await reject(purchase);
  const adjust=await item('stallRpm'),free=show(adjust,0);
  check(free.field.value==='3100'&&free.button.textContent==='Apply free'&&free.button.disabled,'Read back stall');
  free.field.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown'}));
  check(free.field.value==='3000'&&!free.button.disabled,'Free adjustment at zero cash');
  free.button.click();
  const retune={...adjust,plate,ratios:await free.answer};
  const changed=await order(retune);
  await reject(retune);
  await reject({...retune,ratios:[3400]});
  check((await works.read(uid,plate)).stallRpm[0]===3000,'Retune not stored');
  const conversion=await item('swap');
  check(conversion.description.includes('stall'),'Conversion must warn about stall');
  const manual=await order({...conversion,plate});
  check(!(await item('stallRpm'))&&!(await works.read(uid,plate)).stallRpm,'Stall still installed after swap');
  await reject(purchase);
  const auto=await order({...await item('swap'),plate});
  check((await item('stallRpm')).price===2500,'Reinstallation must be a new purchase');
  return [bought,changed,manual,auto].map(x=>x.profile.cash);
 });
 assert.deepEqual(totals,[17500,17500,11000,2500]);
 console.log('Converter RPM bounds, editor, payment, free retune, stale quotes and both transmission swaps passed.');
}finally{await browser.close()}
