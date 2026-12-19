import {modelIds} from './showroom-v1.15.0.mjs';
// A licence lesson uses the same guest race worker, timing tree, tyre model and
// controls, but a healthy stock training car. Nothing is written to the owned car.
export function trainingPlayer(modelId,transmission,driverName='Learner'){
 if(!modelIds.includes(modelId)||!['automatic','manual'].includes(transmission))throw Error('Choose your car and transmission first.');
 return {modelId,transmission,driverName,plate:'LRN-001',tyreCondition:100,service:null,upgrades:[],cage:'none'};
}
export function licencePassed(frame){
 const lane=frame?.lanes?.find(l=>l.laneId===frame.myLane),slip=frame?.result?.slips?.find(s=>s.laneId===frame.myLane);
 return !!(frame?.mode==='guest'&&frame?.licenceTraining===true&&frame?.phase==='results'&&frame?.result?.finalSlipReady===true&&!frame.result.cancelled&&slip?.finished===true&&!slip.dq&&!slip.crashed&&!slip.fouls?.length&&lane?.phase==='stopped'&&Math.abs(lane.speedMps)<=.2&&lane.distanceM<=frame.track?.timedLengthM+frame.track?.shutdownLengthM);
}
export function licenceCoach(frame,transmission){
 const l=frame?.lanes?.find(x=>x.laneId===frame.myLane),manual=transmission==='manual';
 if(!l)return ['Get ready','Use the on-screen pedals or your keyboard/controller. Take your time.'];
 if(l.engineRunning===false)return ['Restart the engine',manual?'Hold clutch (Space / LT), select neutral and press Start (I).':'Hold brake (S / LT), select N and press Start (I).'];
 if(l.slip?.finished||l.finishOverlay||l.distanceM>=frame.track?.timedLengthM)return ['Stop safely','Lift off now. Hold Brake (S / LT on auto, A on manual controller). For manual, clutch in near rest. Stop before the sand trap.'];
 if(l.tree?.red)return ['Red light','You left before green. Stop safely, then retry the test.'];
 if(l.qte)return ['Correct the slide','Lift off the throttle. Follow the glowing arrow using the on-screen arrow or matching keyboard / D-pad direction.'];
 if(l.tractionLoss)return ['Regain grip','Ease off the throttle until the car settles, then accelerate smoothly. The amber SLIP light means the tyres are losing traction.'];
 if(l.tree?.green)return ['Go! '+(manual?'Shift at the tachometer.':'Automatic shifts for you.'),manual?'Release clutch smoothly and accelerate. Before redline, lift off, clutch in, + Gear (E / B), then release clutch and reapply throttle.':'Release brake and apply throttle (W / RT). Stay straight; do not hold the brake and throttle together.'];
 if(l.tree?.stage)return ['Staged · wait for green',manual?'Hold the clutch and brake. Do not move while the amber lights count down.':'Hold the brake and leave throttle released until the green light.'];
 if(l.gear===-1)return ['Reverse',manual?'Ease back. Lift off and tap F or controller Y to return to first.':'Ease back. Lift off and tap D or controller Y for Drive.'];
 if(l.tree?.overshotStage)return ['Too far forward','Lift off and tap R or controller Y. The car will brake before selecting reverse.'];
 if(l.gear<=0)return [manual?'Select first gear':'Select Drive',manual?'Lift off and tap F for first, or hold clutch and tap + Gear (E / B).':'Lift off and tap D. Q/E or controller X/B cycle R–N–D.'];
 if(l.tree?.preStage)return ['Pre-stage · creep forward','Use tiny throttle taps, then brake as soon as both pre-stage and stage lights are lit.'];
 return ['Move to the staging line',manual?'Ease clutch out with tiny throttle taps (W / RT). Brake (S / controller A) and clutch in when needed.':'Use brief throttle taps (W / RT) to creep forward. Brake (S / LT) to control speed.'];
}
