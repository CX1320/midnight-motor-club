import {applyPartStress} from './engine-stress-v1.16.20.mjs';
import {secondaryCharge} from './secondaries-v1.16.6.mjs';
// Shared engine -> clutch/converter -> compliant gearbox/output -> axle
// carrier integration. Signed reverse gear for staging. No ET-based control.
// A separate input shaft inertia allows neutral and shift interruption;
// the calibrated equivalent torsional path carries torque in both directions.
import {initialEngine,stepEngine,omegaToRpm} from './engine-v1.16.20.mjs';
import {initialAdders,powerAdderStep} from './power-adder-model-v1.16.16.mjs';
import {selectedRatio,resolveTransmissionCommands,factoryShiftRequest,initialClutch,stepDryClutch,validateConverterMap,converterFluidTorques,initialConverter,stepConverterThermal} from './drivetrain.mjs';
import {carrierSpeed,finalDriveOutput} from './differential.mjs';
import {axleShaftForces} from './axle-compliance.mjs';
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function table(points,x,name){
 if(!Array.isArray(points)||points.length<2||points[0][0]!==0||points.at(-1)[0]!==1)throw new RangeError('Missing '+name+' throttle schedule');
 for(let i=0;i<points.length;i++){finite(points[i][0],name+' throttle',0,1);finite(points[i][1],name+' RPM',0);if(i&&points[i][0]<=points[i-1][0])throw new RangeError('Invalid shift schedule');}
 for(let i=1;i<points.length;i++)if(x<=points[i][0]){const [a,b]=points[i-1],[c,d]=points[i];return b+(d-b)*(x-a)/(c-a);}
 return points.at(-1)[1];
}
export function definePowertrain({engine,transmission,launch}){
 if(!engine?.torqueCurve||!['manual','automatic'].includes(transmission?.type)||!transmission.ratios?.length)throw new RangeError('Missing powertrain definitions');
 const axles=Object.keys(launch.axles);
 // Ideal open centre differential. Its speed is the weighted mean of
 // both carriers. The same weights split torque, conserving shaft power.
 const axle=axles[0],awd=axles.length===2&&axles.includes('front')&&axles.includes('rear');
 if(awd&&(transmission.centreShare==null)||!awd&&axles.length!==1)
  throw new RangeError('Integrated centre transfer device required for AWD');
 const centreShare=awd?finite(transmission.centreShare,'centre split',.01,.99):null;
 const ratios=transmission.ratios.map((_,i)=>selectedRatio(transmission,i+1));
 const finalDrive=finite(transmission.finalDrive,'final drive',.001),gearboxEfficiency=finite(transmission.gearboxEfficiency,'gear efficiency',.001,1),finalDriveEfficiency=finite(transmission.finalDriveEfficiency,'final drive efficiency',.001,1);
 const shaftInertia=finite(transmission.inputInertiaKgM2,'gearbox input inertia',1e-6);
 const k=finite(transmission.pathStiffnessNmPerRad,'gearbox path stiffness',.001),c=finite(transmission.pathDampingNmPerRadS,'gearbox path damping',0);
 function mobility(key){
 const diff=launch.axles[key],l=launch.wheels[key+'Left'],r=launch.wheels[key+'Right'];
 const a=finite(diff.nominalShareA,'nominal diff split',.0001,.9999);
 const inverse=(a*a/l.outputInertiaKgM2+(1-a)**2/r.outputInertiaKgM2);
 return inverse/(1+diff.carrierInertiaKgM2*inverse);
 }
 const carrierInverse=awd?centreShare**2*mobility('front')+(1-centreShare)**2*mobility('rear'):mobility(axle);
 const inv=1/shaftInertia+(Math.max(...ratios,transmission.reverseRatio==null?0:Math.abs(selectedRatio(transmission,-1)))*finalDrive)**2*carrierInverse/(gearboxEfficiency*finalDriveEfficiency);
 const safety=launch.integrationSafety??.08;
 const maxStepS=Math.min(launch.maxStepS,safety/Math.sqrt(k*inv),c>0?safety/(c*inv):Infinity);
 if(transmission.synchronizerTorqueNm!==undefined)finite(transmission.synchronizerTorqueNm,'shift friction capacity',1,transmission.gearboxThermal?.designInputNm??Infinity);
 const manual=transmission.type==='manual';
 const shiftTimeS=finite(transmission.shiftTimeS,'shift interruption',.001,5);
 const gt=transmission.gearboxThermal;
 stepConverterThermal(gt??{},{temperatureC:20,wear:0},{heatW:0,ambientC:20},0);
 finite(gt.wearPerLossJ,'mesh wear coefficient',0);
 finite(gt.designInputNm,'gearbox design input torque',.001);
 finite(gt.ultimateInputNm,'gearbox ultimate input torque',gt.designInputNm+.001);
 finite(gt.overloadWearPerS,'gearbox overload wear',0);
 if(!manual&&!transmission.aftermarket){
  if(!Array.isArray(transmission.shiftSchedule)||transmission.shiftSchedule.length!==ratios.length)throw new RangeError('Missing model-specific factory shift schedule');
  for(const schedule of transmission.shiftSchedule){
   for(const th of [...new Set([...schedule.up.map(x=>x[0]),...schedule.down.map(x=>x[0])])])if(table(schedule.up,th,'upshift')<=table(schedule.down,th,'downshift'))throw new RangeError('Overlapping shift schedule');
  }
 }
 if(manual&&!transmission.clutch)throw new RangeError('Missing fitted clutch');
 if(!manual&&!transmission.converter)throw new RangeError('Missing fitted converter');
 if(transmission.transbrakeFitted&&(!transmission.aftermarket||manual))throw new RangeError('Transbrake requires fitted aftermarket auto');
 if(transmission.transbrakeFitted)finite(transmission.transbrakeCarrierCapacityNm,'transbrake holding torque',1);
 if(transmission.bumpBoxFitted){if(!transmission.transbrakeFitted)throw new RangeError('Bump box needs transbrake');finite(transmission.bumpReleaseS,'bump duration',.001,1);}
 const converter=manual?null:{...transmission.converter,driveMap:validateConverterMap(transmission.converter.driveMap),coastMap:validateConverterMap(transmission.converter.coastMap)};
 return Object.freeze({engine,transmission:Object.freeze({...transmission,ratios,finalDrive,gearboxEfficiency,finalDriveEfficiency,shiftTimeS,converter}),launch,axle,centreShare,shaftInertia,carrierInverse,maxStepS});
}
export function initialPowertrain(spec,{engineRpm,engineRunning=true,engineDamage,gear=1,inputOmega=0,couplerCondition,couplerTemperatureC,gearboxCondition,gearboxTemperatureC}){
 if(!Number.isInteger(gear)||gear< -1||gear>spec.transmission.ratios.length||gear===-1&&spec.transmission.reverseRatio==null)throw new RangeError('Invalid initial gear');
 const wear=1-finite(couplerCondition,'saved clutch/converter condition',0,1);
 return {...initialAdders(spec.engine),engine:initialEngine(spec.engine,{rpm:engineRpm,running:engineRunning,damage:engineDamage}),gear,targetGear:null,shiftRemainingS:0,inputOmega:finite(inputOmega,'input shaft speed'),pathTwistRad:0,
  coupler:spec.transmission.type==='manual'?initialClutch({wear,temperatureC:couplerTemperatureC}):initialConverter({wear,temperatureC:couplerTemperatureC}),
  gearbox:initialConverter({temperatureC:gearboxTemperatureC,wear:1-finite(gearboxCondition,'saved gearbox condition',0,1)}),
  heldShift:{upshift:false,downshift:false,selectReverse:false,selectForward:false},heldBump:false,bumpRemainingS:0,shiftCount:0,pathReleaseEnergyJ:0,gearLossJ:0,finalDriveLossJ:0,transbrakeHeatJ:0};
}
function gearRequest(spec,p,controls,commands,carrier,launchState){
 const t=spec.transmission,gear=p.gear;
 if(p.shiftRemainingS>0||p.gearbox.wear>=1)return gear;
 // A manual staging request can engage under load. Keep the ordinary
 // interlocks for automatic selectors and the change back to first.
 const automatic=t.type==='automatic';
 // An automatic selector is a range request, not a manual ratio shift.
 // A held request can succeed once the brakes actually bring the car to rest.
 const reverse=controls.selectReverse===true&&(automatic||!p.heldShift.selectReverse);
 const forward=controls.selectForward===true&&(automatic||!p.heldShift.selectForward);
 const neutral=(automatic||controls.stagingNeutral===true)&&controls.selectNeutral===true;
 if(neutral&&!reverse&&!forward)return 0;
 if(automatic&&Number(reverse)+Number(forward)+Number(neutral)>1)return gear;
 if(!automatic&&reverse&&!forward&&controls.stagingManualReverse===true&&t.reverseRatio!=null)return -1;
 if(reverse!==forward){
  const stopped=Math.hypot(launchState.planar.forwardSpeedMps,launchState.planar.lateralVelocityMps)<.15&&Math.abs(carrier)<1;
  const held=t.type==='manual'?commands.clutchPedal>=.8:controls.footBrake>=.5;
  if(stopped&&held&&controls.throttle<=.05){
   if(reverse&&t.reverseRatio!=null)return -1;
   if(forward&&gear<=0)return 1;
  }
 }
 if(gear===-1||automatic&&gear===0)return gear;
 if(automatic&&t.aftermarket&&controls.manualAuto){
  if(commands.transbrake||commands.upshift===commands.downshift)return gear;
  if(commands.upshift&&!p.heldShift.upshift)return Math.min(gear+1,t.ratios.length);
  if(commands.downshift&&!p.heldShift.downshift&&gear>1){
   const road=Math.abs(launchState.planar.forwardSpeedMps)/t.shiftRadiusM;
   const projected=omegaToRpm(Math.max(road,Math.abs(carrier))*t.finalDrive*t.ratios[gear-2]);
   if(projected<(spec.engine.limiter?.cutRpm??spec.engine.designRpm))return gear-1;
  }
  return gear;
 }
 if(t.proShift&&gear>0&&controls.throttle>.65){
  const rpm=omegaToRpm(p.engine.omega);
  if(gear<t.ratios.length&&rpm>=t.proShift&&omegaToRpm(launchState.planar.forwardSpeedMps/t.shiftRadiusM*t.finalDrive*t.ratios[gear-1])>t.proShift*.66)return gear+1;
  return gear;
 }
 if(commands.automaticShift){
  const schedule=t.shiftSchedule[gear-1];
  const coasting=controls.throttle<=.05||commands.footBrake>.05||controls.handbrake>.05;
  const throttle=coasting?0:controls.throttle;
  const rpm=omegaToRpm(Math.abs(carrier*t.finalDrive))*t.ratios[gear-1];
  const upshiftRpm=table(schedule.up,throttle,'upshift');
  const downshiftRpm=table(schedule.down,throttle,'downshift');
  const request=factoryShiftRequest({gear,gearCount:t.ratios.length,rpm,throttle,upshiftRpm,downshiftRpm});
  if(request===gear)return gear;
  // A lift to catch a slide must not run the box up through the gears.
  // Under power a spinning axle alone cannot demand the next gear.
  if(request>gear){
   if(coasting||p.driveSpin&&omegaToRpm(p.engine.omega)<upshiftRpm)return gear;
   return request;
  }
  // Check again every physics tick, even if the pedal hasn't moved.
  // Don't add torque during wheelspin. A locked wheel must not trick
  // the box into selecting a ratio that's too short for road speed.
  if(!coasting&&p.driveSpin)return gear;
  if(t.shiftRadiusM){
   const roadRpm=omegaToRpm(Math.abs(launchState.planar.forwardSpeedMps)/t.shiftRadiusM*t.finalDrive);
   if(roadRpm*t.ratios[gear-1]>downshiftRpm)return gear;
  }
  return request;
 }
 const up=commands.upshift&&!p.heldShift.upshift,down=commands.downshift&&!p.heldShift.downshift;
 // Separate up/down edges; neither auto-repeats on a held button.
 // Shift to neutral on first downshift; reverse is a separate interlocked selection.
 return clamp(gear+(up===down?0:up?1:-1),0,t.ratios.length);
}
export function measuredCarrier(spec,launchState){
 if(spec.centreShare!=null){
  const w=launchState.wheel,{front,rear}=spec.launch.axles;
  return spec.centreShare*carrierSpeed(front,w.frontLeft.outputOmega,w.frontRight.outputOmega)+
    (1-spec.centreShare)*carrierSpeed(rear,w.rearLeft.outputOmega,w.rearRight.outputOmega);
 }
 const [l,r]=[spec.axle+'Left',spec.axle+'Right'];
 return carrierSpeed(spec.launch.axles[spec.axle],launchState.wheel[l].outputOmega,launchState.wheel[r].outputOmega);
}
// Compute coupling and shaft torque on the same small step as wheel dynamics.
// Complete the gear path after the actual carrier speed comes back.
export function beginPowertrainStep(spec,previous,launchState,controls,environment,dt){
 finite(dt,'powertrain step',1e-8,spec.maxStepS*(1+1e-7));
 const t=spec.transmission,manual=t.type==='manual',commands=resolveTransmissionCommands(t,controls),p={...previous};
 const ambientC=environment.ambientC,damageEnabled=environment.damageEnabled!==false;
 const carrier=measuredCarrier(spec,launchState);
 if(t.transbrakeFitted){
  commands.automaticShift=!controls.manualAuto;
  commands.transbrake=commands.transbrake&&!!controls.atStage&&p.gear===1&&!p.shiftRemainingS&&Math.abs(launchState.planar.forwardSpeedMps)<1.5;
 }
 p.transbrakeActive=commands.transbrake;
 const tune=spec.engine.pro??{};
 const inFirst=p.gear===1&&!p.shiftRemainingS;
 const clutchHeld=manual&&inFirst&&controls.atStage&&commands.clutchPedal>=.8;
 // The launch valve only delays engagement. The pedal always wins.
 if(manual&&tune.slipper){
  if(!inFirst||commands.upshift||commands.downshift||commands.selectReverse||controls.selectNeutral){
   p.slipTimer=null;p.slipArmed=false;
  }else if(commands.clutchPedal>=.8){
   p.slipTimer=null;p.slipArmed=!!clutchHeld;
  }else if(p.slipArmed&&controls.atStage&&controls.throttle>.05){
   p.slipTimer=0;p.slipArmed=false;
  }else p.slipArmed=false;
  if(p.slipTimer!=null){
   const elapsed=p.slipTimer*1000-(tune.biteDelay??40);
   const bite=clamp(elapsed/tune.slipper,0,1);
   const pedal=1-t.clutch.biteStart-(t.clutch.biteEnd-t.clutch.biteStart)*bite;
   if(bite<1)commands.clutchPedal=Math.max(commands.clutchPedal,pedal);
   p.slipTimer=bite>=1?null:p.slipTimer+dt;
  }
 }
 const requestedRpm=tune.twoStep??(manual?3500:0);
 const launchLimit=(commands.transbrake||clutchHeld&&controls.twoStep)&&requestedRpm?
  Math.min(requestedRpm,spec.engine.limiter?.cutRpm??spec.engine.designRpm):0;
 const currentRpm=omegaToRpm(p.engine.omega);
 p.twoStepCut=!!launchLimit&&(currentRpm>=launchLimit||p.twoStepCut&&currentRpm>launchLimit-90);
 p.launchLimit=launchLimit;
 const requested=gearRequest(spec,p,controls,commands,carrier,launchState);
 p.heldShift={upshift:commands.upshift,downshift:commands.downshift,selectReverse:controls.selectReverse===true,selectForward:controls.selectForward===true};
 let reverseWear=0;
 if(p.shiftRemainingS<=0&&requested!==p.gear){
  if(manual&&requested===-1&&damageEnabled&&controls.stagingManualReverse===true){
   // One wear event at engagement, never one per tick. Ignore slow
   // rollback, idle vibration and trigger noise on a stopped car.
   const opposing=Math.max(0,launchState.planar.forwardSpeedMps-.15);
   const load=Math.max(0,controls.throttle-.1);
   if(opposing>0||load>0){
    reverseWear=Math.min(.01,.001+.003*opposing+.005*load);
    p.hardReverseWear=(p.hardReverseWear??0)+reverseWear;
   }
  }
  p.targetGear=requested;p.shiftRemainingS=t.shiftTimeS+(environment.shiftDelay??0);
  // Elastic energy released on opening the gear path is counted as loss,
  // not turned into a new burst of torque in the next ratio.
  p.pathReleaseEnergyJ+=.5*t.pathStiffnessNmPerRad*p.pathTwistRad**2;
  p.pathTwistRad=0;
 }
 const shifting=p.shiftRemainingS>0;
 const synchronizing=shifting&&t.synchronizerTorqueNm!==undefined&&p.targetGear!==null&&p.targetGear!==0;
 const ratio=p.gearbox.wear>=1?0:shifting?(synchronizing?selectedRatio(t,p.targetGear)*t.finalDrive:0):selectedRatio(t,p.gear)*t.finalDrive;
 const slip=ratio?p.inputOmega-carrier*ratio:0;
 // Friction synchronizes the input shaft to the requested gear. It
 // exchanges torque with the output shaft and loses slip energy; it
 // cannot suddenly inject a rigid gear at an incompatible speed.
 const syncInverse=1/spec.shaftInertia+ratio**2*spec.carrierInverse;
 const pathTorqueNm=ratio?synchronizing?clamp(slip/(syncInverse*dt),-t.synchronizerTorqueNm,t.synchronizerTorqueNm):t.pathStiffnessNmPerRad*p.pathTwistRad+t.pathDampingNmPerRadS*slip:0;
 const nextInputFree=p.inputOmega-pathTorqueNm*dt/spec.shaftInertia;
 const motorInput={...environment,throttle:controls.throttle,starter:!!controls.starter,starterTorqueNm:controls.starter?finite(controls.starterTorqueNm??0,'starter torque',0):0,damageEnabled};
 // Cut combustion only. The converter, drag and inertia determine actual RPM.
 if(p.twoStepCut)motorInput.ignitionAvailable=false;
 // A carburettor's transient metering loses a little response at part throttle.
 if(spec.engine.fuelSystem==='Carby')motorInput.throttle*=.96+.04*controls.throttle;
 let compressorHeatW=0;
 if(spec.engine.adders){
  const rpm=omegaToRpm(p.engine.omega),limiter=spec.engine.limiter;
  const cut=limiter&&(rpm>=limiter.cutRpm||p.engine.limiterActive&&rpm>limiter.resumeRpm);
  const loaded=!p.twoStepCut&&ratio>0&&!shifting&&p.engine.running&&!cut&&rpm>=spec.engine.stallRpm&&
   p.coupler.wear<1&&(!manual||commands.clutchPedal<.1)&&environment.ignitionAvailable!==false&&
   (environment.combustionEfficiency??1)>0&&(environment.airChargeFactor??1)>0;
  const fire=controls.nitrous===true&&launchState.planar.forwardSpeedMps>.5&&
   !commands.transbrake&&commands.footBrake<=.05&&(controls.handbrake??0)<=.05;
  const added=powerAdderStep(spec.engine,p,{rpm,throttle:controls.throttle,loaded,fire,boostFraction:controls.boostFraction,nitrousFraction:controls.nitrousFraction,env:environment},dt);
  if(shifting&&spec.engine.pro?.antiLag&&p.targetGear>p.gear&&controls.throttle>.8&&p.turboPsi>0){
   added.state.turboPsi=p.turboPsi*Math.exp(-dt/1.8);
   added.state.boostPsi=added.state.turboPsi;
   added.compressorHeatW+=65000;
  }
  Object.assign(p,added.state);
  motorInput.airChargeFactor=added.airChargeFactor;
  // Fraction of gross charge actually supplied by compressor and/or spray.
  // The existing model has already applied spool, flow, health and bottle limits.
  motorInput.adderShare=loaded&&added.airChargeFactor>0?
   clamp(1-(environment.airChargeFactor??1)/added.airChargeFactor,0,1):0;
  motorInput.addedHp=loaded?added.addedHp:0;
  motorInput.knock=added.knock;
  compressorHeatW=added.compressorHeatW;
 }
 if(spec.engine.fuelSystem==='Carby'){
  motorInput.airChargeFactor=(motorInput.airChargeFactor??1)*secondaryCharge(spec.engine,controls.throttle,omegaToRpm(p.engine.omega));
 }
 let engine,coupler,couplerTorqueNm,couplerHeatJ,converterState=null;
 if(manual){
  // Evaluate combustion once with no clutch load to obtain the free
  // crank speed, then evaluate stress again with the actual load.
  const free=stepEngine(spec.engine,p.engine,{...motorInput,shaftLoadNm:0},dt);
  const c=stepDryClutch(t.clutch,p.coupler,{engineOmega:free.omega,drivenOmega:nextInputFree,engineInertia:spec.engine.inertiaKgM2,drivenInertia:spec.shaftInertia,
   pedal:commands.clutchPedal,ambientC,damageEnabled},dt);
  engine=stepEngine(spec.engine,p.engine,{...motorInput,shaftLoadNm:c.torqueNm},dt);
  // For a stalled crank the engine model prohibits reverse rotation.
  // The dry-clutch impulse is still passive in its two freely coupled inertias.
  p.inputOmega=c.drivenOmega;coupler=c.state;couplerTorqueNm=c.torqueNm;couplerHeatJ=c.slipEnergyJ;
 }else{
  const fluid=converterFluidTorques({pumpOmega:p.engine.omega,turbineOmega:Math.max(0,p.inputOmega),driveMap:t.converter.driveMap,coastMap:t.converter.coastMap});
  // Below zero turbine speed use the stall characteristic as a bounded
  // approximation (rollback), never fabricate reverse-speed map data.
  const factor=1-p.coupler.wear;
  let pumpLoad=fluid.engineLoadNm*factor,turbineTorque=fluid.turbineTorqueNm*factor;
  // A wet lock-up clutch transfers a bounded equal and opposite torque.
  if(t.lockMps&&p.gear===t.ratios.length&&!shifting&&controls.throttle>.5&&launchState.planar.forwardSpeedMps>=t.lockMps){
   const slip=p.engine.omega-p.inputOmega;
   const torque=clamp(slip*75,-5600,5600)*factor;
   pumpLoad+=torque;turbineTorque+=torque;
  }
  engine=stepEngine(spec.engine,p.engine,{...motorInput,shaftLoadNm:pumpLoad},dt);
  const priorInput=p.inputOmega;p.inputOmega=nextInputFree+turbineTorque*dt/spec.shaftInertia;
  const heatW=Math.max(0,pumpLoad*(p.engine.omega+engine.omega)/2-turbineTorque*(priorInput+p.inputOmega)/2);
  coupler=stepConverterThermal(t.converter,p.coupler,{heatW,ambientC,damageEnabled},dt);
  converterState=fluid;couplerTorqueNm=turbineTorque;couplerHeatJ=heatW*dt;
 }
 // Gear meshes convert speed and torque once each, reversing losses on
 // overrun. Determine power direction at the respective synchronous shaft,
 // not from throttle position alone.
 const mesh=ratio?finalDriveOutput({pinionTorqueNm:pathTorqueNm,pinionOmega:carrier*ratio,ratio:Math.abs(ratio/t.finalDrive),efficiency:t.gearboxEfficiency}):{carrierTorqueNm:0,carrierOmega:0,heatW:0};
 // Reversing the gearbox output flips both torque and angular speed, not
 // energy. The differential still has its positive final-drive ratio.
 const direction=Math.sign(ratio),gear={...mesh,carrierTorqueNm:mesh.carrierTorqueNm*direction,carrierOmega:mesh.carrierOmega*direction};
 const final=ratio?finalDriveOutput({pinionTorqueNm:gear.carrierTorqueNm,pinionOmega:gear.carrierOmega,ratio:t.finalDrive,efficiency:t.finalDriveEfficiency}):{carrierTorqueNm:0,heatW:0};
 p.gearLossJ+=gear.heatW*dt;
 p.finalDriveLossJ+=final.heatW*dt;
 const meshHeatJ=gear.heatW*dt+p.pathReleaseEnergyJ-previous.pathReleaseEnergyJ+(synchronizing?Math.max(0,pathTorqueNm*slip*dt):0);
 const gt=t.gearboxThermal,thermal=stepConverterThermal(gt,p.gearbox,{heatW:meshHeatJ/dt,ambientC,damageEnabled},dt);
 if(damageEnabled){
  const excess=Math.max(0,Math.abs(pathTorqueNm)/gt.designInputNm-1);
  thermal.wear=Math.abs(pathTorqueNm)>=gt.ultimateInputNm?1:clamp(thermal.wear+reverseWear+meshHeatJ*gt.wearPerLossJ+excess**2*gt.overloadWearPerS*dt,0,1);
 }
 if(thermal.wear>=1&&p.gearbox.wear<1){
  p.pathReleaseEnergyJ+=.5*t.pathStiffnessNmPerRad*p.pathTwistRad**2;
  p.pathTwistRad=0;
 }
 p.gearbox=thermal;
 // Peak hold with a short decay keeps brief torque spikes visible between UI frames.
 p.gearboxLoad=Math.max(Math.abs(pathTorqueNm)/gt.ultimateInputNm,(previous.gearboxLoad??0)*Math.exp(-dt/.45));
 engine=applyPartStress(spec.engine,engine,motorInput.addedHp??0,previous.engine.partStress,dt,damageEnabled,previous.engine.damage,environment.oilDeficit,environment.ringWear,environment.valveWear);
 p.engine=engine;p.coupler=coupler;
 // A fitted transbrake holds the carrier against its measured reaction
 // torque, instead of applying the foot brakes or freezing car position.
 // Reduced carrier-coordinate constraint; bump briefly removes it.
 if(commands.bump&&!p.heldBump)p.bumpRemainingS=t.bumpReleaseS;
 p.heldBump=commands.bump;
 if(!commands.transbrake)p.bumpRemainingS=0;
 let holdTorqueNm=0;
 if(commands.transbrake&&p.bumpRemainingS<=0&&ratio>0){
  const reactionRate=axle=>{
  const diff=spec.launch.axles[axle],keys=[axle+'Left',axle+'Right'];
  const reaction=keys.map(k=>{const w=launchState.wheel[k],d=spec.launch.wheels[k];return axleShaftForces(d.shaft,{relativeAngleRad:w.shaftTwistRad,relativeOmegaRadS:w.outputOmega-w.rimOmega}).torqueNm;});
  const a=diff.nominalShareA,b=1-a,ia=spec.launch.wheels[keys[0]].outputInertiaKgM2,ib=spec.launch.wheels[keys[1]].outputInertiaKgM2;
  return a*reaction[0]/ia+b*reaction[1]/ib;
  };
  // Use the same centre split and inverse inertia as measuredCarrier.
  const share=spec.centreShare;
  const equivalent=(share==null?reactionRate(spec.axle):share*reactionRate('front')+(1-share)*reactionRate('rear'))/spec.carrierInverse;
  holdTorqueNm=clamp(-carrier/(spec.carrierInverse*dt)-final.carrierTorqueNm+equivalent,-t.transbrakeCarrierCapacityNm,t.transbrakeCarrierCapacityNm);
 }
 p.bumpRemainingS=Math.max(0,p.bumpRemainingS-dt);
 return {state:p,ratio,driveCarrierTorqueNm:final.carrierTorqueNm,holdTorqueNm,carrierBefore:carrier,carrierTorqueNm:final.carrierTorqueNm+holdTorqueNm,powerFlow:final.carrierTorqueNm*carrier<0?'coast':'drive',commands,shifting,synchronizing,
  couplerTorqueNm,couplerHeatJ,converterState,compressorHeatW,pathTorqueNm,pathDampingEnergyJ:t.pathDampingNmPerRad*slip**2*dt};
}
export function finishPowertrainStep(spec,step,launchState,dt){
 const p={...step.state};
 p.transbrakeHeatJ+=Math.max(0,-step.holdTorqueNm*(step.carrierBefore+measuredCarrier(spec,launchState))/2*dt);
 if(step.ratio&&p.gearbox.wear<1&&!step.synchronizing)p.pathTwistRad+=(p.inputOmega-measuredCarrier(spec,launchState)*step.ratio)*dt;
 else p.pathTwistRad=0;
 if(step.shifting){
  p.shiftRemainingS=Math.max(0,p.shiftRemainingS-dt);
  if(p.shiftRemainingS<=1e-10){
   // Continue frictional synchronization until speed match, rather than
   // causing a destructive torque spike when applying a rigid mesh.
   if(step.synchronizing&&Math.abs(p.inputOmega-measuredCarrier(spec,launchState)*step.ratio)>12&&p.gearbox.wear<1)p.shiftRemainingS=dt;
   else{p.shiftRemainingS=0;p.gear=p.targetGear;p.targetGear=null;p.shiftCount++;}
  }
 }
 return p;
}
