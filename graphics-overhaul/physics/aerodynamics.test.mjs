import assert from 'node:assert/strict';
import {moistAirDensity,defineAeroPackage,aerodynamicLoads,interpolatedAeroCoefficients,resolveVehicleAerodynamics,aeroPoseFromChassis} from './aerodynamics.mjs';
import {STARTER_AERO_ANCHORS} from './starter-aero-anchors.mjs';
// Deliberately synthetic wind-tunnel fixture data, not production cars.
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
const weather={temperatureC:15,stationPressurePa:101325,relativeHumidity:0,windDowntrackMps:0,windLateralMps:0};
const cg={xM:1.2,yM:0,zM:.5};
const base=(changes={})=>({cd:.3,cy:0,cl:0,cp:0,cr:0,cn:0,...changes});
const makeElement=(id,area,origin,coefficient)=>{
 const yawRad=[-Math.PI,0,Math.PI],frontRideHeightM=[0,.2],rearRideHeightM=[0,.2];
 return {id,referenceAreaM2:area,referenceLengthM:2.4,originM:origin,axes:{yawRad,frontRideHeightM,rearRideHeightM},
  coefficients:yawRad.flatMap(yaw=>frontRideHeightM.flatMap(front=>rearRideHeightM.map(rear=>coefficient(yaw,front,rear)))),calibrationSource:'synthetic fixture'};
};
const body=makeElement('body',2,cg,()=>base());
const pack={id:'stock-test',frontReferenceRideHeightM:.1,rearReferenceRideHeightM:.1,elements:[body]};
const spec=defineAeroPackage(pack,cg);
const pose={forwardSpeedMps:30,lateralVelocityMps:0,yawRad:0,frontRideHeightM:.1,rearRideHeightM:.1};
const rho=moistAirDensity(weather);
approx(rho,1.2250122659906946,.0001);
assert.ok(moistAirDensity({...weather,stationPressurePa:80000})<rho);
assert.ok(moistAirDensity({...weather,temperatureC:35})<rho);
assert.ok(moistAirDensity({...weather,relativeHumidity:1})<rho);
assert.throws(()=>moistAirDensity({...weather,temperatureC:55}),/Invalid/);
const a=aerodynamicLoads(spec,pose,weather);
approx(a.dragN,.5*rho*30**2*.3*2);approx(a.forceXN,-a.dragN);approx(a.forceYN,0);approx(a.yawMomentNm,0);
approx(a.dragPowerW,a.dragN*30);
const double=aerodynamicLoads(spec,{...pose,forwardSpeedMps:60},weather);
approx(double.dragN/a.dragN,4);approx(double.dragPowerW/a.dragPowerW,8);
const head=aerodynamicLoads(spec,pose,{...weather,windDowntrackMps:-10});
const tail=aerodynamicLoads(spec,pose,{...weather,windDowntrackMps:10});
assert.ok(head.dragN>a.dragN&&tail.dragN<a.dragN);
const standing=aerodynamicLoads(spec,{...pose,forwardSpeedMps:0},weather);
approx(standing.dragN,0);approx(standing.verticalForceN,0);
const overspeedTail=aerodynamicLoads(spec,pose,{...weather,windDowntrackMps:40});
assert.ok(overspeedTail.forceXN>0&&overspeedTail.dragPowerW>0);
const cross=aerodynamicLoads(spec,pose,{...weather,windLateralMps:10});
assert.ok(cross.forceYN>0&&cross.relativeYawRad<0);
const rotated=aerodynamicLoads(spec,{...pose,forwardSpeedMps:0,lateralVelocityMps:30,yawRad:Math.PI/2},weather);
approx(rotated.forceYN,-a.dragN);approx(rotated.forceXN,0);approx(rotated.relativeYawRad,0);
// Rear wing with measured installed load curves. Rear vertical thrust
// creates pitch, extra drag costs speed. A front element has opposite pitch.
const wing=makeElement('rear-wing',.6,{xM:-.35,yM:0,zM:.9},()=>base({cd:.15,cl:-1.1}));
const aeroWing=defineAeroPackage({...pack,id:'wing-test',elements:[body,wing]},cg);
const w=aerodynamicLoads(aeroWing,pose,weather);
assert.ok(w.dragN>a.dragN&&w.verticalForceN<0&&w.pitchMomentNm>0);
const frontWing={...wing,id:'front-wing',originM:{xM:2.8,yM:0,zM:.5}};
const f=aerodynamicLoads(defineAeroPackage({...pack,elements:[body,frontWing]},cg),pose,weather);
assert.ok(f.pitchMomentNm<0);
const highSide=makeElement('side-cp',2,{xM:2,yM:0,zM:1},yaw=>base({cd:.15,cy:-.25*Math.sin(yaw),cn:-.05*Math.sin(yaw)}));
const s=aerodynamicLoads(defineAeroPackage({...pack,elements:[highSide]},cg),pose,{...weather,windLateralMps:10});
assert.ok(s.forceYN>0&&s.yawMomentNm>0&&s.rollMomentNm<0);
// Full grid interpolation, positive/negative yaw both supported, and
// mark when wheelie or unusual ride height leaves measured range.
const variable=makeElement('ride-map',2,cg,(yaw,front,rear)=>base({cd:.3+.1*front+.2*rear,cl:-.2+.4*front-.3*rear,cy:-yaw*.1}));
const calibrated=defineAeroPackage({...pack,elements:[variable]},cg).elements[0];
const c=interpolatedAeroCoefficients(calibrated,{yawRad:.2,frontRideHeightM:.10,rearRideHeightM:.15});
approx(c.cd,.34);approx(c.cl,-.205);approx(c.cy,-.02);
assert.deepEqual(c.clampedAxes,[]);
const out=aerodynamicLoads(defineAeroPackage({...pack,elements:[variable]},cg),{...pose,frontRideHeightM:.4},weather);
assert.ok(out.calibrationClamped);assert.deepEqual(out.elements['ride-map'].coefficients.clampedAxes,['frontRideHeightM']);
assert.throws(()=>defineAeroPackage({...pack,elements:[{...body,coefficients:[]}]},cg),/Incomplete/);
assert.throws(()=>defineAeroPackage({...pack,elements:[{...body,coefficients:body.coefficients.map(x=>({...x,cd:-.1}))}]},cg),/Invalid cd/);
const build={vehicleId:'fixture',variantId:'manual',revision:'v1',mass:{center:cg},chassis:{aeroSlots:['wing']},
 fitted:{wing:{id:'factory',revision:'a',physics:{}},engine:{id:'stock',revision:'a',physics:{}}}};
const saved={...pack,vehicleId:'fixture',variantId:'manual',vehicleRevision:'v1',partRevisions:{wing:{id:'factory',revision:'a'}},settings:{angle:0}};
assert.equal(resolveVehicleAerodynamics(build,[saved],{angle:0}).id,pack.id);
assert.throws(()=>resolveVehicleAerodynamics({...build,fitted:{...build.fitted,wing:{id:'aftermarket',revision:'b',physics:{}}}},[saved],{angle:0}),/Missing or ambiguous/);
assert.throws(()=>resolveVehicleAerodynamics(build,[saved],{angle:5}),/Missing or ambiguous/);
assert.throws(()=>resolveVehicleAerodynamics({...build,fitted:{...build.fitted,engine:{id:'stock',revision:'a',physics:{affectsAerodynamics:true}}}},[saved],{angle:0}),/Missing or ambiguous/);
const changed=resolveVehicleAerodynamics({...build,mass:{center:{...cg,xM:1.3}}},[saved],{angle:0});
approx(changed.elements[0].originFromCgM.xM,-.1);
const suspension={corners:{frontLeft:{xM:1,yM:-.7},frontRight:{xM:1,yM:.7},rearLeft:{xM:-1,yM:-.7},rearRight:{xM:-1,yM:.7}}};
const road=Object.fromEntries(Object.keys(suspension.corners).map(k=>[k,{heightM:.01}]));
const ride=aeroPoseFromChassis(spec,suspension,pose,{heaveM:.01,pitchRad:.03,rollRad:.01},road);
approx(ride.frontRideHeightM,.13);approx(ride.rearRideHeightM,.07);
assert.equal(STARTER_AERO_ANCHORS['01'].frontalAreaM2,null);
assert.equal(STARTER_AERO_ANCHORS['02'].quality,'related export body estimate');
console.log('Aerodynamics: atmosphere, square-law forces/cube-law power, relative wind, drag and wing tradeoff, side/yaw/roll/pitch, ride-height interpolation, fitment/revision gates and incomplete-data flags.');
