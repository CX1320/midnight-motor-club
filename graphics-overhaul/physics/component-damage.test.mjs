import assert from 'node:assert/strict';
import {catalogPartForBuild} from './part-catalog.mjs';
import {resolveDamageManifest,initialComponentDamage,applyComponentCondition,applyImpactDamage,serviceDamageDiagnosis,rebuildQuote} from './component-damage.mjs';
import {resolveCrashImpact} from './impact-mechanics.mjs';
import {defineRaceBoundaries,initialBoundaryOutcome,evaluateRaceBoundaries} from './race-boundaries.mjs';
import {initialRaceStability,advanceRaceStability} from './race-stability.mjs';
// Synthetic parts/price/impact calibrations; no claims about real parts.
const make=(slot,category,componentType,price,share=.1,extra={})=>({id:slot+'-stock',revision:'r1',category,componentType,name:slot,price,
 available:true,fitments:[{platformId:'fixture',slot}],service:{replaceable:true,replacementIds:[slot+'-stock'],laborHours:1,serviceMinimumCondition:.7},
 physics:{impactDamage:{energyShareByZone:{front:share,'front-left':share,left:share},onsetJ:10,failureJ:3000,calibrationSource:'synthetic'}},...extra});
const bumper=make('bumper','body-panels','bumpers',400,.4);
const tyre=make('tyre','tyres','tyres',200,.2);
const frame=make('frame','body-panels','body-panels',1,.8,{structural:true});
const unknown=make('unknown','unknown','unknown-fastener',1,.8);
const discontinued=make('discontinued','brakes','front-brakes',600,.2,{available:false});
const all=[bumper,tyre,frame,unknown,discontinued],parts=Object.fromEntries(all.map(p=>[p.id,p]));
const build={vehicleId:'01',platformId:'fixture',variantId:'manual',fitted:Object.fromEntries(all.map((p,i)=>[[ 'bumper','tyre','frame','unknown','discontinued'][i],{id:p.id,revision:p.revision,category:p.category}]))};
const manifest=resolveDamageManifest(build,parts);
assert.deepEqual(Object.keys(manifest.eligible),['bumper','tyre']);
assert.deepEqual(manifest.protectedSlots,['frame','unknown','discontinued']);
const initial=initialComponentDamage(manifest,{bumper:1,tyre:1});
const crash=applyImpactDamage(manifest,initial,{id:'impact-one',zone:'front',absorbedEnergyJ:20000});
assert.equal(crash.conditions.bumper,0);assert.equal(crash.conditions.tyre,0);assert.ok(!('frame' in crash.conditions));
assert.deepEqual(applyImpactDamage(manifest,crash,{id:'impact-one',zone:'front',absorbedEnergyJ:20000}),crash);
assert.deepEqual(applyImpactDamage(manifest,initial,{id:'guest-impact',zone:'front',absorbedEnergyJ:20000,mode:'guest'}),initial);
const noRestore=applyComponentCondition(manifest,crash,{id:'attempt-reset',conditions:{bumper:1,frame:0},cause:'test'});
assert.deepEqual(noRestore.conditions,crash.conditions);
const report=serviceDamageDiagnosis(manifest,crash);
assert.deepEqual(report.map(x=>x.toteId),['body-safety','wheels-tyres']);
const quote=rebuildQuote(manifest,crash,{vehicleValue:600,labourRate:100});
assert.equal(quote.total,800);assert.equal(quote.writtenOff,true);assert.equal(quote.recoverable,true);assert.equal(quote.raceBlocked,true);
const worn=applyComponentCondition(manifest,initial,{id:'wear',conditions:{tyre:.95,bumper:.99},cause:'wear'});
assert.equal(rebuildQuote(manifest,worn,{vehicleValue:50,labourRate:100}).writtenOff,false);
assert.equal(rebuildQuote(manifest,worn,{vehicleValue:50,labourRate:100}).raceBlocked,false);
assert.equal(rebuildQuote(manifest,initial,{vehicleValue:600,labourRate:100}).total,0);
const bad={...parts,[tyre.id]:{...tyre,physics:{impactDamage:{...tyre.physics.impactDamage,energyShareByZone:{front:.9}}}}};
assert.throws(()=>resolveDamageManifest(build,bad),/double counted/);
// A new compatible revision uses the same catalog data and replacement
// family; neither the original part list nor the rules needs another entry.
const entry={catalogId:'tyre-new-r1',partId:'tyre-new',revision:'r1',name:'Test equivalent',componentType:'tyres',toteId:'wheels-tyres',
 fitmentCategory:'tyres',fitments:tyre.fitments,massAtMounts:[{massKg:10}],physics:tyre.physics,price:250,enabled:true,
 service:{replaceable:true,replacementFamily:'fixture-tyres',laborHours:1,serviceMinimumCondition:.7}};
const old={...tyre,available:false,service:{...tyre.service,replacementFamily:'fixture-tyres'}};
const equivalent=catalogPartForBuild(entry);
const withUpgrade={...parts,[tyre.id]:old,[equivalent.id]:equivalent};
assert.equal(resolveDamageManifest(build,withUpgrade).eligible.tyre.replacements[0].id,entry.catalogId);
assert.throws(()=>catalogPartForBuild({...entry,fitments:undefined}),/engineering definition/);
assert.throws(()=>catalogPartForBuild({...entry,toteId:'engine'}),/tote mismatch/);
// Oblique collision removes only physical normal and friction-coupled
// energy. A glancing fast pass is not treated as a full head-on impact.
const car={massKg:1200,yawInertiaKgM2:1500,widthM:1.8,lengthM:4,bodyCenterXFromCgM:0,bodyCenterYFromCgM:0,corners:Object.fromEntries(['frontLeft','frontRight','rearLeft','rearRight'].map(k=>[k,{xM:k.startsWith('front')?1.2:-1.2,yM:k.endsWith('Left')?-.7:.7,tyreHalfWidthM:.1}]))};
const pose=(distanceM,lateralM,forwardSpeedMps,lateralVelocityMps=0,yawRad=0)=>({distanceM,lateralM,forwardSpeedMps,lateralVelocityMps,yawRad,yawRateRadS:0,lateralAccelerationMps2:0});
const bounds=defineRaceBoundaries({left:{kind:'wall',lateralM:-4},right:{kind:'grass',lateralM:4},endArrestorM:100});
const pre=pose(97,0,30),post=pose(101,0,30);
const hit=evaluateRaceBoundaries(bounds,car,pre,post,initialBoundaryOutcome(),.05).events[0];
assert.deepEqual(hit.contactPointBodyM,{xM:2,yM:0});
const material={restitution:.1,friction:.3,vehicleEnergyFraction:1};
const impact=resolveCrashImpact(car,pre,post,hit,material);
assert.equal(impact.region,'front');assert.ok(Math.abs(impact.vehicle.forwardSpeedMps+3)<1e-8);
assert.ok(Math.abs(impact.dissipatedEnergyJ-.5*1200*(30**2-3**2))<1e-6);
assert.ok(Math.abs(impact.vehicle.distanceM-98)<1e-7);
const glancingPre=pose(20,-3,70,-1),glancingPost=pose(22,-3.5,70,-1);
const glancingHit=evaluateRaceBoundaries(bounds,car,glancingPre,glancingPost,initialBoundaryOutcome(),.05).events[0];
const glancing=resolveCrashImpact(car,glancingPre,glancingPost,glancingHit,material);
assert.equal(glancing.region,'left');assert.ok(glancing.dissipatedEnergyJ<impact.dissipatedEnergyJ/10);
const grassPre=pose(20,3,50,2),grassPost=pose(22,3.8,50,2);
const grassHit=evaluateRaceBoundaries(bounds,car,grassPre,grassPost,initialBoundaryOutcome(),.05).events[0];
assert.equal(resolveCrashImpact(car,grassPre,grassPost,grassHit,null).needsOffTrackSurfaceResponse,true);
// Randomness here is deterministic regression fixture sampling, not game
// damage randomness. Check non-increasing collision kinetic energy.
for(let i=0;i<150;i++){
 const y=-.8+1.6*i/149,x=2,ang=-.6+1.2*i/149;
 const a=pose(97,0,15+i*.3,-4+i*.06,ang);
 const event={kind:'end-arrestor',side:'end',fraction:.5,contactPointBodyM:{xM:x,yM:y},outwardNormal:{x:1,y:0}};
 const r=resolveCrashImpact(car,a,a,event,{restitution:.4,friction:.75,vehicleEnergyFraction:.8});
 assert.ok(r.dissipatedEnergyJ>=0);
}
const settings={active:true,mode:'driver',nowS:1,nextCueDelayS:.1,heldDirections:{},impactSurfaces:{end:material},damageManifest:manifest};
const driver=advanceRaceStability(bounds,car,pre,post,initialRaceStability({damageManifest:manifest,componentConditions:{bumper:1,tyre:1}}),settings,.05);
assert.equal(driver.state.boundary.crashed,true);assert.equal(driver.state.componentDamage.conditions.bumper,0);
assert.equal(driver.state.streetCredEvents[0].kind,'crash');assert.ok(driver.vehicle.forwardSpeedMps<0);
const guest=advanceRaceStability(bounds,car,pre,post,initialRaceStability({damageManifest:manifest,componentConditions:{bumper:1,tyre:1}}),{...settings,mode:'guest'},.05);
assert.deepEqual(guest.state.componentDamage,initial);assert.equal(guest.state.streetCredEvents.length,0);
console.log('Replaceable-only damage, unavailable parts protected, guest/duplicate safeguards, recoverable economic write-off, actual collision impulses and energy routing checked.');
