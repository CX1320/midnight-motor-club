import assert from 'node:assert/strict';
import {GRAVITY_MPS2 as g,massProperties,resolveVehicleBuild,defineTrack,trackAt} from './vehicle-config.mjs';
import {STARTER_CHASSIS_ANCHORS} from './starter-chassis-anchors.mjs';
import {quasiStaticAxleLoads,wheelRate,suspensionCornerForce,defineSuspension,initialSuspension,suspensionForces,stepSuspension,wheelieBarContact,raceVehiclePose} from './suspension.mjs';
import {tyreVerticalProperties,WHEELS} from './tyre.mjs';
const approx=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
const pos=(xM,yM,zM)=>({xM,yM,zM}), inertia={roll:1,pitch:2,yaw:2};
const masses=[{massKg:100,position:pos(0,0,.5),inertiaKgM2:inertia},{massKg:100,position:pos(2,0,.5),inertiaKgM2:inertia}];
const mass=massProperties(masses);assert.equal(mass.massKg,200);assert.equal(mass.center.xM,1);assert.equal(mass.inertiaKgM2.pitch,204);
assert.equal(massProperties([{massKg:30,position:pos(0,0,0)}]).inertiaKgM2.pitch,null);
const car={id:'fixture-car',platformId:'fixture',variantId:'manual',revision:'v1',baseMassComponents:masses,
 slots:{engine:{category:'engine',factoryPartId:'stock-engine',mounts:[pos(1.8,0,.6)]}}};
const makePart=(id,massKg,platformId='fixture')=>({id,revision:'v1',category:'engine',fitments:[{platformId,slot:'engine'}],massAtMounts:[{massKg,inertiaKgM2:inertia}],physics:{torqueCurve:[[1000,100]]}});
const parts={'stock-engine':makePart('stock-engine',50),'upgrade-engine':makePart('upgrade-engine',80),'wrong-engine':makePart('wrong-engine',100,'other')};
const stock=resolveVehicleBuild(car,parts),upgrade=resolveVehicleBuild(car,parts,{engine:'upgrade-engine'});
assert.equal(stock.mass.massKg,250);assert.equal(upgrade.mass.massKg,280);assert.ok(upgrade.mass.center.xM>stock.mass.center.xM);
assert.equal(upgrade.fitted.engine.id,'upgrade-engine');assert.ok(Object.isFrozen(upgrade.fitted.engine.physics));
assert.throws(()=>resolveVehicleBuild(car,parts,{engine:'wrong-engine'}),/Incompatible/);
assert.throws(()=>resolveVehicleBuild(car,parts,{mystery:'stock-engine'}),/Unavailable/);
assert.equal(STARTER_CHASSIS_ANCHORS['03'].kerbMassKg.manual,961);
assert.equal(STARTER_CHASSIS_ANCHORS['03'].kerbMassKg.automatic,988);
assert.equal(STARTER_CHASSIS_ANCHORS['01'].kerbMassKg.manual,null);
const strip=(id,timedLengthM)=>defineTrack({id,revision:'v1',timedLengthM,shutdownLengthM:200,endM:timedLengthM+260,
 lanes:[{id:'left',leftM:-4,rightM:0},{id:'right',leftM:0,rightM:4}],
 segments:[{fromM:0,toM:timedLengthM,surfaceId:'prepared',zone:'race',gradeRad:0},
 {fromM:timedLengthM,toM:timedLengthM+200,surfaceId:'asphalt',zone:'shutdown',gradeRad:.01},
 {fromM:timedLengthM+200,toM:timedLengthM+260,surfaceId:'sand',zone:'trap',gradeRad:0}]});
const quarter=strip('quarter',402.336),eighth=strip('eighth',201.168);
assert.equal(trackAt(quarter,200,'left').surfaceId,'prepared');
assert.equal(trackAt(eighth,201.168,'right').zone,'shutdown');
assert.equal(trackAt(quarter,402.336,'right').passedFinish,true);
assert.equal(trackAt(quarter,602.336,'right').zone,'trap');
assert.equal(trackAt(quarter,663,'right').zone,'outside');
assert.throws(()=>defineTrack({...quarter,segments:[{...quarter.segments[0],fromM:1},...quarter.segments.slice(1)]}),/gap/);
const geometry={massKg:1200,wheelbaseM:2.5,cgFromRearM:1.5,cgHeightM:.5};
const rest=quasiStaticAxleLoads(geometry),launch=quasiStaticAxleLoads({...geometry,roadLongitudinalForceN:6000}),brake=quasiStaticAxleLoads({...geometry,roadLongitudinalForceN:-6000});
approx(rest.frontN,1200*g*.6);approx(rest.frontN-launch.frontN,1200);approx(launch.rearN-rest.rearN,1200);
assert.ok(brake.frontN>rest.frontN);approx(launch.frontN+launch.rearN,rest.totalN);
const lift=quasiStaticAxleLoads({...geometry,roadLongitudinalForceN:100000});
assert.equal(lift.frontN,0);assert.equal(lift.frontLift,true);assert.equal(lift.staticMomentBalancePossible,false);
approx(wheelRate(50000,.8),32000);
// All suspension parameters below are synthetic physics test fixtures.
const c={unsprungMassKg:35,staticNormalN:(250+35)*g,springRateNPerM:30000,springMotionRatio:.9,
 compressionDamperNsPerM:2500,reboundDamperNsPerM:3500,damperMotionRatio:.9,
 bumpTravelM:.1,droopTravelM:.12,bumpStopRateNPerM:150000,droopStopRateNPerM:150000,
 verticalTyreRateNPerM:180000,verticalTyreDampingNsPerM:200};
const corners=Object.fromEntries(WHEELS.map(key=>[key,{...c,xM:key.startsWith('front')?1.2:-1.2,yM:key.endsWith('Left')?-.7:.7}]));
const raw={sprungMassKg:1000,pitchInertiaKgM2:1400,rollInertiaKgM2:600,corners,antiRollFrontNPerM:10000,antiRollRearNPerM:6000,axleLayouts:{front:{layout:"independent",driven:false},rear:{layout:"independent",driven:true}}};
const config=defineSuspension(raw),flat=Object.fromEntries(WHEELS.map(w=>[w,{heightM:0,velocityMps:0}]));
const input={road:flat,verticalForceN:0,pitchMomentNm:0,rollMomentNm:0};
const stationary=suspensionForces(config,initialSuspension(),input);
approx(stationary.heaveAccelerationMps2,0);approx(stationary.pitchAccelerationRadS2,0);approx(stationary.rollAccelerationRadS2,0);
for(const key of WHEELS)approx(stationary.normalLoadsN[key],c.staticNormalN);
let s=initialSuspension(),r;
for(let i=0;i<240;i++){r=stepSuspension(config,s,{...input,pitchMomentNm:2500},.01);s=r.state;}
assert.ok(s.pitchRad>0);
assert.ok(r.normalLoadsN.frontLeft<c.staticNormalN&&r.normalLoadsN.rearLeft>c.staticNormalN);
assert.ok(r.corners.frontLeft.jounceM<0&&r.corners.rearLeft.jounceM>0);
approx(r.normalLoadsN.frontLeft+r.normalLoadsN.frontRight+r.normalLoadsN.rearLeft+r.normalLoadsN.rearRight,1140*g,50);
const air=initialSuspension();air.wheels.frontLeft.hubM=.2;air.wheels.frontRight.hubM=.2;
const aerial=suspensionForces(config,air,input);assert.equal(aerial.frontAirborne,true);assert.equal(aerial.normalLoadsN.frontLeft,0);
const one=initialSuspension();one.wheels.frontLeft.hubM=.03;const crossed=suspensionForces(config,one,input);
assert.ok(crossed.corners.frontLeft.antiRollForceN>0);approx(crossed.corners.frontLeft.antiRollForceN+crossed.corners.frontRight.antiRollForceN,0);
const bump=suspensionCornerForce(c,{jounceM:.15,jounceVelocityMps:1,staticSpringN:250*g});assert.ok(bump.bumpForceN>0&&bump.dampingPowerW>0);
const rebound=suspensionCornerForce(c,{jounceM:-.15,jounceVelocityMps:-1,staticSpringN:250*g});assert.ok(rebound.droopForceN<0&&rebound.dampingPowerW>0&&Math.abs(rebound.damperN)>bump.damperN);
assert.throws(()=>defineSuspension({...raw,sprungMassKg:500}),/Inconsistent/);
const bar={wheelAxleXFromCgM:-2,wheelAxleZFromCgM:-.3,wheelRadiusM:.07,contactRateNPerM:100000,contactDampingNsPerM:1000};
const barState={cgHeightM:.5,pitchRad:0,cgVerticalVelocityMps:0,pitchRateRadS:0,roadHeightM:0,roadVelocityMps:0};
assert.equal(wheelieBarContact(bar,barState).normalLoadN,0);
const touch=wheelieBarContact(bar,{...barState,pitchRad:.15});
assert.ok(touch.normalLoadN>0&&touch.pitchMomentNm<0);
// Measured-map contract test: reduced pressure changes vertical spring
// rate and footprint. Numerical fixture only, not a real tyre calibration.
const same=[[0,1],[1e6,1]];
const vertical={referenceVerticalRateNPerM:180000,verticalDampingNsPerM:200,unloadedRadiusM:.3,
 stiffnessPressureFactor:[[100000,.8],[200000,1]],stiffnessLoadFactor:same,stiffnessTemperatureFactor:same,
 contactStressByPressure:[[100000,130000],[200000,220000]],contactStressLoadFactor:same,
 patchWidthByPressure:[[100000,.19],[200000,.17]],patchWidthLoadFactor:same};
const vSpec={reinforcement:'steel',verticalProfiles:{intact:vertical,exposed:vertical,failed:{...vertical,unloadedRadiusM:.24,referenceVerticalRateNPerM:100000}}};
const tyreState={condition:1,carcassTempC:20};
const firm=tyreVerticalProperties(vSpec,tyreState,{gaugePressurePa:200000,normalLoadN:c.staticNormalN});
const soft=tyreVerticalProperties(vSpec,tyreState,{gaugePressurePa:100000,normalLoadN:c.staticNormalN});
assert.ok(soft.verticalTyreRateNPerM<firm.verticalTyreRateNPerM&&soft.footprint.areaM2>firm.footprint.areaM2);
const softer=suspensionForces(config,initialSuspension(),{...input,tyreVertical:{frontLeft:{...soft,unloadedRadiusDeltaM:soft.unloadedRadiusM-firm.unloadedRadiusM}}});
assert.ok(softer.normalLoadsN.frontLeft<stationary.normalLoadsN.frontLeft);
const burst=tyreVerticalProperties(vSpec,{...tyreState,condition:0},{gaugePressurePa:200000,normalLoadN:c.staticNormalN});
assert.equal(burst.gaugePressurePa,0);
const failed=suspensionForces(config,initialSuspension(),{...input,tyreVertical:{frontLeft:{...burst,unloadedRadiusDeltaM:burst.unloadedRadiusM-firm.unloadedRadiusM}}});
assert.equal(failed.normalLoadsN.frontLeft,0);
console.log('Build/track data: mass and inertia, part replacement, fitment, variants, track and surface boundaries; suspension: load transfer, equilibrium, pitch, squat/lift, anti-roll, bump/droop/damping, wheelie bars, pressure/footprint/failed-tyre vertical response checked.');

const pose=raceVehiclePose(r,{distanceM:4,lateralM:.18,yawRad:.08,wheelRotationRad:Object.fromEntries(WHEELS.map(w=>[w,1.7]))});
assert.equal(pose.positionM.lateral,.18);assert.equal(pose.orientationRad.yaw,.08);
assert.equal(pose.orientationRad.pitch,r.state.pitchRad);assert.equal(pose.wheels.frontLeft.hubTravelM,r.state.wheels.frontLeft.hubM);
assert.equal(pose.wheels.frontLeft.rotationRad,1.7);
console.log('Race visual pose derived directly from chassis motion and individual wheel states.');
// Same surface bump, same scale-equivalent unsprung masses, different
// architecture. A rigid housing couples the other endpoint's acceleration.
const beamConfig=defineSuspension({...raw,axleLayouts:{...raw.axleLayouts,rear:{layout:'live-axle',driven:true,axleRollInertiaKgM2:18}}});
const bumpRoad={...flat,rearLeft:{heightM:.02,velocityMps:0}};
const irsBump=suspensionForces(config,initialSuspension(),{...input,road:bumpRoad});
const beamBump=suspensionForces(beamConfig,initialSuspension(),{...input,road:bumpRoad});
approx(irsBump.corners.rearRight.hubAccelerationMps2,0);
assert.notEqual(beamBump.corners.rearRight.hubAccelerationMps2,0);
assert.notEqual(beamBump.axleResponse.rear.axleRollRadS2,null);
console.log('Live-axle beam inertia coupled into four-corner vertical suspension; IRS remains independent.');
