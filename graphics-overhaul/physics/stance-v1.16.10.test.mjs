import assert from 'node:assert/strict';
import {range,fits,CATALOG_BY_ID} from './workshop-catalog-v1.16.3.mjs';
import {createOfflineRace,normalizeLocalControls} from './offline-race-v1.16.10.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {advanceRaceSimulation,initialRaceSimulation} from './race-simulation-v1.16.7.mjs';
import {raceworksMenu} from './raceworks-v1.16.7.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {drivetrain} from './cs-hardware-v1.16.3.mjs';
import {stockFit,trimAt} from './factory-stance-v1.16.3.mjs';
import {visibleBuild,stageStrength,stance,tyreMotion} from './visible-build-v1.16.6.mjs';
import {roadMarks} from './track-marks-v1.16.10.mjs';
import {tuneOrders} from '../../pwa/dyno-ui-v1.16.10.mjs';
const vehicle={modelId:'01',transmission:'automatic',plate:'TST-101',laneId:'left'};
for(const model of modelIds){
 const stock=stockFit(model);
 const {spec}=buildOfflineStarter({...vehicle,modelId:model});
 assert(Math.abs(spec.tyreDefinitions.frontLeft.referenceUnloadedRadiusM-stock.radius/1000)<1e-6);
 for(const axle of ['front','rear'])for(let view=0;view<4;view++)assert(Math.abs(trimAt(model,view,axle))<=.12);
 const products=range.filter(p=>p.slot==='tyres'&&p.shopId==='raceworks'&&fits(p,model,'automatic'));
 assert.equal(products.length,33);
 const drive=drivetrain(model);
 for(const use of ['Street','Track'])for(const type of ['Small Tyre','Big Tyre']){
  const tyre=products.find(p=>p.dragUse===use&&p.type===type);
  assert(tyre&&tyre.size.includes('×')&&!tyre.name.includes('mm'));
  const upgrades=[{catalogId:tyre.id,condition:100}];
  const appearance=visibleBuild(model,{upgrades});
  assert.equal(appearance.front.skinny,drive==='RWD');assert.equal(appearance.rear.skinny,drive==='FWD');
  const build=buildOfflineStarter({...vehicle,modelId:model,upgrades,work:{tubs:1}});
  for(const end of ['front','rear']){
   const radius=build.spec.tyreDefinitions[end+'Left'].referenceUnloadedRadiusM;
   if(appearance[end].skinny)assert(radius<tyre.diameterIn*.0127);
   else assert.equal(radius,tyre.diameterIn*.0127);
  }
 }
}
assert(CATALOG_BY_ID.has('mm9_raceworks_01_tyres'));
const menu=work=>raceworksMenu(work,'stock','01','automatic');
assert.equal(tuneOrders(menu({autoRatios:[180,100]})).length,0);
assert.equal(tuneOrders(menu({autoRatios:[180,100],customBox:1})).length,1);
assert.deepEqual(tuneOrders(menu({stallRpm:[2900],autoRatios:[192,100],wot:0,button:1,timer:1,diffRatio:[390]})).map(p=>p.slot).sort(),
 ['autoRatios','button','delay','diffRatio','stallRpm','timer','wot']);
assert(menu({}).some(p=>p.slot==='bars'&&p.price===1450));
const appearance=visibleBuild('01',{upgrades:[{catalogId:'mm10_overpass_01_front-springs'}]});
assert(stance({appearance},'front')>stance({appearance},'rear'));
assert.equal(stageStrength(),0);assert(stageStrength({engineId:'ls',work:{'ls-block':1}})>0);
assert(tyreMotion({wheelContacts:{rearLeft:{loadN:5000,twist:.1}}},'rearLeft').compression>tyreMotion({},'rearLeft').compression);
const mu=(use,surface)=>{
 const p=range.find(p=>p.dragUse===use&&p.fitmentModelIds[0]==='01');
 const {spec}=buildOfflineStarter({...vehicle,upgrades:[{catalogId:p.id,condition:100}],work:{tubs:1}});
 return Math.max(...spec.tyreDefinitions.rearLeft.tyreSpec.surfaces[surface].intact.driveMu.map(v=>v[1]));
};
assert(mu('Street','dry')>mu('Track','dry'));assert(mu('Track','prepped')>mu('Street','prepped'));
const cam={fx:500,fy:320,x:500,cameraM:0,horizon:200,h:800};
const ctx=new Proxy({},{get:()=>()=>{}}),canvas={};
const points={left:{rearLeft:{x:100,y:500,width:50},rearRight:{x:450,y:500,width:50}}};
function draw(clockS,touch,slip,lift=0){
 const lane={laneId:'left',appearance:{bars:true},bar:{inContact:touch,normalLoadN:touch?900:0},
  wheelContacts:{rearLeft:{slipping:slip,slipSpeedMps:7,liftM:lift,loadN:2100}}};
 return roadMarks(ctx,canvas,cam,{clockS,lanes:[lane]},points);
}
assert.equal(draw(0,false,false),0);assert.equal(draw(.05,true,false),2);
assert.equal(draw(.1,false,true),3);assert.equal(draw(.15,false,true,.06),3);
assert.equal(draw(0,false,false),0);
const tyreState=(w,omega=0,gear={})=>tyreMotion({appearance:{rear:gear},wheelContacts:{rearRight:w},wheelAngularSpeed:{rearRight:omega}},'rearRight');
const resting=tyreState(),loaded=tyreState({loadN:7200,staticN:3600});
assert(resting.compression>0&&loaded.compression>resting.compression&&loaded.bulge>resting.bulge);
const slick={drag:true,treadPattern:'slick',depth:1.8};
const airborne=tyreState({loadN:0,twist:.12,slipSpeedMps:20},240,slick);
assert.equal(airborne.compression,0);assert.equal(airborne.bulge,0);assert.equal(airborne.wrinkle,0);
assert(airborne.growth>tyreState({loadN:0},240).growth);
assert(tyreState({loadN:4000,twist:.12},12,slick).wrinkle>.5);
assert.equal(tyreState({loadN:4000,deflectionM:.01575}).compression,.05);
const speeds=[];
for(const parachutes of [0,1,2]){
 const {spec,initial}=buildOfflineStarter({...vehicle,parachutes});
 const wheelOmega=Object.fromEntries(Object.entries(spec.tyreDefinitions).map(([k,d])=>[k,70/d.referenceUnloadedRadiusM/.97]));
 let state=initialRaceSimulation(spec,{...initial,gear:0,pose:{forwardSpeedMps:70,wheelOmega,distanceM:399}});
 for(let i=0;i<12;i++)state=advanceRaceSimulation(spec,state,normalizeLocalControls({footBrake:0,autoArmed:true}),.125);
 speeds.push(state.launch.planar.forwardSpeedMps);
 if(parachutes)assert(Object.values(state.launch.parachutes.canopies).every(c=>c.phase==='open'));
}
assert(speeds[0]>speeds[1]+3&&speeds[1]>speeds[2]+3);
console.log('Shutdown speeds at 1.5 s in km/h (0/1/2 chutes)',speeds.map(n=>Math.round(n*3.6)));
for(const modelId of ['01','02','03','16']){
 const player={...vehicle,modelId,transmission:'manual',work:{bars:1}};
 const race=createOfflineRace({player,mode:'guest'});
 const step=p=>race.advance({throttle:0,footBrake:0,clutchPedal:0,...p},.04).lanes[0];
 let lane;
 for(let i=0;i<130;i++){lane=step({throttle:.1});if(lane.tree.stage)break}
 assert(lane.tree.stage&&lane.needsClutch&&lane.gear===1);
 for(let i=0;i<20;i++)lane=step({footBrake:1});
 assert(lane.engineRunning&&lane.tree.stage);
 for(let i=0;i<20;i++)lane=step({clutchPedal:1,handbrake:1,throttle:.36});
 assert(!lane.needsClutch);
 let contact=false;
 for(let i=0;i<20;i++){lane=step({throttle:1});contact||=lane.bar.inContact}
 assert(lane.speedMps>1&&lane.engineRunning&&contact);
}
console.log('Stock geometry, drag fitment, suspension, tuning gates, wheelie bars, contact marks and manual staging passed.');
