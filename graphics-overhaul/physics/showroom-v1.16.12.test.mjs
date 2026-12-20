import assert from 'node:assert/strict';
import {roster,stock,classics,cutMotors} from './showroom-v1.16.3.mjs';
import {createOfflineRace,neutral} from './offline-race-v1.16.12.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {carrierInputs} from './race-simulation-v1.16.7.mjs';
import {hubPull} from './dyno-v1.16.7.mjs';
import {raceworksMenu} from './raceworks-v1.16.7.mjs';
import {racePoseGeometry} from './race-car-art-v1.16.10.mjs';
import {fits,range} from './workshop-catalog-v1.16.3.mjs';
import {canSwap,drawFind} from '../../pwa/engine-store-v1.16.11.mjs';
import {plugOffer,shopCatalog} from '../../pwa/ripco-v1.16.11.mjs';
import {SETS,pileParts} from './engine-projects-v1.16.3.mjs';
const plate='NEW-015';
assert.equal(stock.length,11);
assert.deepEqual(classics.map(c=>c.id),['08','09','10']);
let count=0;
for(const c of roster){
 const modelId=c.id;
 for(const lane of ['left','right'])for(const pose of ['close','far']){
  const {t}=racePoseGeometry(modelId,pose,lane);
  assert(t.length===3&&t.every(([x,y,r])=>x>0&&x<1086&&y>0&&y<724&&r>0));
 }
 const project={installed:'stock',parts:[]};
 assert(shopCatalog(modelId,'town',project).length);
 assert(Number.isFinite(plugOffer(modelId,project,'vanta').price));
 for(const transmission of c.boxes){
  const driver={plate,transmission,modelId,laneId:'left'};
  const {spec}=buildOfflineStarter(driver);
  assert.equal(spec.powertrain.transmission.ratios.length,c.spec[transmission].ratios.length);
  assert.equal(spec.build.vehicleId,modelId);
  assert.deepEqual(Object.keys(spec.launch.axles).sort(),c.drive==='AWD'?['front','rear']:modelId==='14'?['front']:['rear']);
  if(c.drive==='AWD'){
   const input=carrierInputs(spec.powertrain,{carrierTorqueNm:424,powerFlow:'drive'},{});
   const ratio=modelId==='17'?.41:.5;assert.equal(input.front.carrierTorqueNm,424*ratio);assert.equal(input.rear.carrierTorqueNm,424*(1-ratio));
  }
  for(const shop of ['rookline','overpass','vanta','raceworks','ripco']){
   const items=range.filter(i=>i.shopId===shop&&fits(i,modelId,transmission));
   assert(items.length>0&&items.every(p=>Number.isFinite(p.price)));
  }
  assert(raceworksMenu({},'stock',modelId,transmission).every(i=>Number.isFinite(i.price)));
  for(const engineId of ['stock',...Object.keys(cutMotors)]){
   const test={...driver,service:{plate},engineId};
   if(modelId==='14'&&engineId!=='stock'){
    assert(!canSwap(modelId,engineId));assert.throws(()=>buildOfflineStarter(test),/drivetrain/);continue;
   }
   const pull=hubPull(test);
   assert(pull.points.length&&pull.points.every(p=>Number.isFinite(p.nm)&&Number.isFinite(p.hub)));
  }
  const race=createOfflineRace({mode:'guest',player:driver});
  let frame;
  for(let i=0;i<26;i++)frame=race.advance({...neutral(),footBrake:0,throttle:i<7?0:1,clutchPedal:i<10?1:.3,upshift:i===2,selectForward:i===2},.05);
  assert(frame.lanes[0].speedMps>0&&frame.lanes[0].gear===1);
  count++;
 }
}
for(const engine of Object.keys(cutMotors)){
 for(const roll of [.02,.5,.999])assert(pileParts.includes(drawFind(SETS[engine],roll)));
}
console.log(count+' stock launches, driven axles, dyno, suppliers, donor compatibility and both race views passed.');
assert.deepEqual(stock.map(({id,make,price})=>[id,make,price]),[
 ['04','Holden',47950],['05','Holden',37400],['06','Ford',3450],['07','Ford',1250],
 ['11','Ford',2600],['12','Datsun',1950],['13','Mazda',6100],['14','Honda',5200],
 ['15','Ford',21800],['16','Suzuki',1550],['17','Subaru',21900]
]);
