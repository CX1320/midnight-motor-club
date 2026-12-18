import assert from 'node:assert/strict';
import {createOfflineRace,neutral} from './offline-race.mjs';
import {buildOfflineStarter,offlineTiming} from './offline-starter-build.mjs';
import {initialRaceSimulation} from './race-simulation.mjs';
import {sampleDragPhysics} from './drag-meeting.mjs';
import {tyreVerticalProperties,warmGaugePressurePa} from './tyre.mjs';
import {CATALOG} from './performance-catalog.mjs';
import {stagingOverlayLayout,drawContactTread,drawStagingPositionOverlay} from './staging-position-overlay.mjs';
const player={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test Driver'};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual'])for(const drag of [false,true]){
 const tyre=CATALOG.find(x=>x.family==='tyres'&&x.fitmentModelIds.includes(modelId));
 const upgrades=drag?[{catalogId:tyre.id,condition:100}]:[];
 const input={...player,modelId,transmission,upgrades};
 const r=createOfflineRace({player:input,mode:'guest'}),lane=r.view().lanes[0],l=stagingOverlayLayout(lane,1200,625);
 assert.ok(l&&l.y+l.h<625-198,'Directly above the tacho');
 assert.equal(l.x+l.w/2,102,'Aligned with the tacho centre');
 assert.ok(l.stageY<l.preStageY,'Forward is UP; beams are horizontal');
 for(const wheel of l.wheels){
  const g=lane.geometry[wheel.key];assert.equal(wheel.treadPattern,drag?'drag-radial':'street');
  near(wheel.patch.height/l.scale,g.footprint.meanLengthM);
  near(wheel.patch.width/l.scale,g.footprint.effectiveWidthM);
  near(g.footprint.effectiveWidthM*g.footprint.meanLengthM,g.footprint.areaM2);
  near((wheel.shadow.bottom-wheel.shadow.top)/l.scale,g.beamShadow.leadingM-g.beamShadow.trailingM);
  assert.ok(wheel.shadow.top>=l.top&&wheel.shadow.bottom<=l.bottom,'Complete beam shadow visible at spawn');
 }
 // Compare displayed metadata directly against the real tyre/beam inputs,
 // not the previous artificial white circle's diameter.
 const {spec,initial}=buildOfflineStarter({...input,laneId:'left',mode:'guest'}),timing=offlineTiming(.5);
 const car=initialRaceSimulation(spec,initial),sample=sampleDragPhysics(spec,car,timing);
 for(const k of ['frontLeft','frontRight']){
  const def=spec.tyreDefinitions[k],state=car.tyreStates[k],pressure=warmGaugePressurePa({coldGaugePa:def.coldGaugePa,coldTempC:def.coldTempC,carcassTempC:state.carcassTempC,ambientPressurePa:spec.weather.stationPressurePa});
  assert.deepEqual(sample.wheelGeometry[k].footprint,tyreVerticalProperties(def.tyreSpec,state,{gaugePressurePa:pressure,normalLoadN:car.launch.loadN[k]}).footprint);
  assert.deepEqual(sample.wheelGeometry[k].beamShadow,sample.front[k]);
 }
}
const lane=createOfflineRace({player,mode:'guest'}).view().lanes[0];
const setCenter=z=>({...lane,geometry:Object.fromEntries(Object.entries(lane.geometry).map(([k,g])=>[k,{...g,headingRad:.18,centerM:z,beamShadow:{trailingM:z-g.halfChordM,leadingM:z+g.halfChordM}}]))});
const approach=stagingOverlayLayout(setCenter(-.35),1200,625),staged=stagingOverlayLayout(setCenter(-.15),1200,625);
assert.ok(staged.wheels[0].y<approach.wheels[0].y,'Footprint travels upward into the beams');
for(const z of [-3,-.7,-.2,.1,1.5]){const l=stagingOverlayLayout(setCenter(z),1200,625);for(const wheel of l.wheels){assert.ok(wheel.shadow.top>=l.top-1e-8&&wheel.shadow.bottom<=l.bottom+1e-8);assert.ok(wheel.y-wheel.patch.height/2>=l.top-1e-8&&wheel.y+wheel.patch.height/2<=l.bottom+1e-8);}}
assert.equal(stagingOverlayLayout({...lane,stagingPopup:false},1200,625),null);
const calls=[];
const ctx=new Proxy({stroke(){calls.push('stroke')},fillRect(...a){calls.push(['fill',...a]);},strokeRect(...a){calls.push(['strokeRect',...a]);},moveTo(x,y){calls.push(['move',x,y]);},lineTo(x,y){calls.push(['line',x,y]);},fillText(t){calls.push(['text',t]);}},{get:(o,k)=>o[k]??(()=>{})});
for(const type of ['street','drag-radial','slick']){
 calls.length=0;drawContactTread(ctx,type,38,32,0,.3,220);const strokes=calls.filter(c=>c==='stroke').length;
 if(type==='street')assert.ok(strokes>=9);
 if(type==='drag-radial')assert.ok(strokes>0&&strokes<9+7);
 if(type==='slick')assert.equal(strokes,0,'Slick is a full solid patch, no fake grooves');
}
calls.length=0;drawStagingPositionOverlay(ctx,lane,1200,625);
assert.ok(calls.some(c=>c[0]==='text'&&c[1]==='STAGING BEAMS'));
assert.ok(calls.some(c=>Array.isArray(c)&&c[0]==='strokeRect'&&c[1]<200&&c[2]>0));
calls.length=0;drawStagingPositionOverlay(ctx,{...lane,stagingPopup:false},1200,625);assert.equal(calls.length,0);
console.log('All 12 model/transmission/tyre-class builds, actual ground patch, exact beam shadow, complete vertical staging range, tyre tread variation, slick tread absence, and HUD placement passed');
