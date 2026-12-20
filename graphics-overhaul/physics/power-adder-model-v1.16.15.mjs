// MMC estimates. Boost and bottle flow act on the existing crank map before
// the clutch/converter, so the same service, wear and thermal model still runs.
import {engineDragNm,interpolateTorque,rpmToOmega} from './engine-v1.16.15.mjs';
const ambientPsi=14.696,wattsPerHp=745.69987158227;
const unit=x=>Math.min(1,Math.max(0,x));
const health=part=>part?unit(part.health??1):0;
export function initialAdders(engine){
 const bottle=engine.adders?.nitrous;
 return {boostPsi:0,turboPsi:0,nitrousRemaining:bottle?unit(bottle.remaining??1):0,nitrousActive:false,sprayedLb:0};
}

// lagS is a time constant. An open throttle alone cannot spool an unloaded
// turbo. Retain residual pressure across short shifts but vent on lift.
function induction(adders,previous,rpm,throttle,loaded,baseHp,dt,steady,boostFraction){
 const {turbo,supercharger:blower}=adders;
 const demand=loaded?unit((throttle-.18)/.82)*unit(boostFraction):0;
 let turboPsi=0,blowerPsi=0,gain=0,beltLoss=0,heat=0;
 if(health(turbo)>0){
  const rise=unit((rpm/Math.max(1,turbo.spoolRpm)-.42)/.58);
  const target=turbo.psi*health(turbo)*demand*rise*rise*(3-2*rise);
  const prior=previous.turboPsi??0;
  const lag=target<prior ? .10 : Math.max(.01,turbo.lagS);
  const psi=steady?target:prior+(target-prior)*(-Math.expm1(-dt/lag));
  const efficiency=unit(turbo.efficiency);
  const ceiling=ambientPsi*Math.max(0,turbo.flowHp/baseHp-1)/Math.max(.01,efficiency);
  turboPsi=Math.min(psi,ceiling);
  if(loaded){
   gain=turboPsi/ambientPsi*efficiency;
   heat=turboPsi/ambientPsi*(1-efficiency);
  }
 }
 if(health(blower)>0&&demand>0){
  // The crank drives the compressor. Airflow rises quickly on a Roots
  // blower. Centrifugal pressure scales with the square of shaft speed.
  // The drive consumes some of the gross output at the crank.
  const drive=unit(rpm/Math.max(1,blower.spoolRpm));
  const efficiency=unit(blower.efficiency);
  const ceiling=ambientPsi*Math.max(0,blower.flowHp/baseHp-1-gain)/Math.max(.01,efficiency);
  const prior=Math.max(0,previous.boostPsi-previous.turboPsi);
  const target=blower.psi*health(blower)*demand*(blower.centrifugal?drive*drive:drive);
  const psi=steady?target:prior+(target-prior)*(-Math.expm1(-dt/Math.max(.01,blower.lagS)));
  blowerPsi=Math.min(ceiling,psi);
  const pressure=blowerPsi/ambientPsi;
  gain+=pressure*efficiency;
  beltLoss=pressure*(.075+.045*drive);
  heat+=pressure*(1-efficiency)+beltLoss;
 }
 return {turboPsi,boostPsi:turboPsi+blowerPsi,gain:Math.max(0,gain-beltLoss),heat};
}

// One consumption calculation per physics tick, even when the dry-clutch
// solver evaluates both free and loaded crank motion in the same tick.
export function powerAdderStep(engine,previous,{rpm,throttle,loaded,fire,env,boostFraction=1,nitrousFraction=1},dt,steady=false){
 const omega=rpmToOmega(rpm),nm=interpolateTorque(engine.torqueCurve,rpm);
 const hp=Math.max(1,nm*omega/wattsPerHp);
 const {turboPsi,boostPsi,gain,heat}=induction(engine.adders??{},previous,rpm,throttle,loaded,hp,dt,steady,boostFraction);
 const kit=engine.adders?.nitrous;
 let nitrousRemaining=previous.nitrousRemaining,sprayedLb=previous.sprayedLb,shotW=0;
 const shotHp=(kit?.shotHp??0)*unit(nitrousFraction);
 if(fire&&loaded&&throttle>=.9&&rpm>=3000&&rpm<(engine.limiter?.cutRpm??engine.designRpm)-100&&
    health(kit)>0&&shotHp>0&&kit.bottleLb>0&&nitrousRemaining>0&&dt>0){
  // Nominal consumption is 0.16 lb/s per 100 hp. Prorate the last
  // injection pulse to the available mass, including partially full bottles.
  const delivery=({Plate:.94,Fogger:.98}[kit.delivery]??1);
  const request=shotHp*.0016*dt,available=nitrousRemaining*kit.bottleLb;
  const used=Math.min(request,available);
  nitrousRemaining=(available-used)/kit.bottleLb;
  sprayedLb+=used;
  shotW=delivery*shotHp*wattsPerHp*health(kit)*(used/request);
 }
 // The engine scales gross combustion by airChargeFactor. Convert boost
 // and the shot to added crank torque without amplifying internal friction.
 const gross=nm+engineDragNm(engine,rpm);
 const extraNm=nm*gain+(shotW?shotW/(omega*throttle):0);
 const charge=gross>0?extraNm/gross:0;
 const airChargeFactor=(env.airChargeFactor??1)*(1+charge);
 // High-compression pistons leave less margin for a hot, dense charge.
 // Apply the penalty only while extra charge is actually being delivered.
 const compression=Math.max(0,engine.staticCompressionIncrease??0);
 const knock=unit((env.knock??0)+charge*throttle*(.08+.24*compression+Math.max(0,(env.coolantC??90)-95)*.004));
 const compressorHeatW=(nm*omega*heat*throttle+shotW*.08)*(env.combustionEfficiency??1);
 return {state:{turboPsi,boostPsi,nitrousRemaining,sprayedLb,nitrousActive:shotW>0},
  // Delivered extra power before internal wear losses. A partial pulse,
  // flow restriction or weak kit must never count as a full hit.
  addedHp:Math.max(0,extraNm*omega*throttle/wattsPerHp),airChargeFactor,knock,compressorHeatW};
}

// A stabilised hub pull has time to reach the compressor target. Never fire
// the bottle or mutate race state in the dyno.
export function dynoAdderInputs(engine,rpm,env){
 if(!engine.adders?.turbo&&!engine.adders?.supercharger)return env;
 const {airChargeFactor,knock}=powerAdderStep(engine,initialAdders(engine),
  {rpm,throttle:1,loaded:true,fire:false,env},0,true);
 return {...env,airChargeFactor,knock};
}
