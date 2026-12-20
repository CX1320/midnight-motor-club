import assert from 'node:assert/strict';
import {range,fits} from '../graphics-overhaul/physics/workshop-catalog-v1.16.3.mjs';
import {piecesFor} from '../graphics-overhaul/physics/kit-pieces-v1.16.3.mjs';
import {readyNitrous,raceUpgrades} from './nitrous-fit-v1.16.11.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.16.7.mjs';
import {initialRaceSimulation,advanceRaceSimulationStep} from '../graphics-overhaul/physics/race-simulation-v1.16.10.mjs';
import {saleBenchmark} from './car-sale-v1.16.11.mjs';

const plate='TST-001',id='kit-on-current-car',modelId='01',transmission='automatic';
const conditions={nitrous:1},work={button:1,jet:500,solenoid:'Wet',nozzle:'Plate'};
const item=product=>({...product,catalogId:product.id,id,fittedPlate:plate,fittedSlot:'nitrous',bottleRemaining:1,condition:100});
const bottle=item(range.find(p=>p.id==='cs16-bottle-10'));
const pack=item(range.find(p=>p.adderKind==='nitrous'&&fits(p,modelId,transmission)&&!p.requiredMotor));
const pieces=piecesFor(pack);
assert(pieces.length>2);
pack.pieceHealth=Object.fromEntries(pieces.map(p=>[p.key,100000000]));
const ready=(part,w=work)=>readyNitrous(part,plate,id,w,'EFI');
function run(part,w=work,loose=[]){
 const fitted=part?[{...part,sprayReady:ready(part,w)}]:[];
 const upgrades=raceUpgrades([...fitted,...loose]);
 const {spec,initial}=buildOfflineStarter({plate,modelId,transmission,conditions,work:w,upgrades,mode:'driver',laneId:'left'});
 const start=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:3800,pose:{forwardSpeedMps:10}});
 return advanceRaceSimulationStep(spec,start,{throttle:1,nitrous:true,footBrake:0,handbrake:0,clutchPedal:0}).powertrain;
}
const baseline=run(null);
const inactive=p=>{
 assert(!p.nitrousActive&&p.sprayedLb===0);
 assert.deepEqual(p.engine.damage,baseline.engine.damage);
 assert.deepEqual(p.engine.stress,baseline.engine.stress);
 assert.equal(p.engine.netTorqueNm,baseline.engine.netTorqueNm);
};
for(const slot of ['jet','button','solenoid','nozzle']){
 const missing={...work};delete missing[slot];
 inactive(run(bottle,missing));
}
assert(!readyNitrous(bottle,plate,id,{...work,solenoid:'Dry'},'Carby'));
for(const part of [bottle,pack]){
 assert(ready(part)&&run(part).nitrousActive);
 assert(!readyNitrous(part,plate,'wrong-instance',work,'EFI'));
 for(const patch of [{condition:0},{bottleRemaining:0},{fittedPlate:'TST-002'},{fittedPlate:''},{fittedSlot:''}]){
  inactive(run({...part,...patch}));
 }
}
for(const piece of pieces){
 const pieceHealth={...pack.pieceHealth};
 delete pieceHealth[piece.key];
 inactive(run({...pack,pieceHealth},work,[{...piece,source:'kitPiece',fittedPlate:'',condition:100}]));
}
assert.deepEqual(Object.values(saleBenchmark).sort((a,b)=>a-b).map(n=>Math.round(n*.7)),[2170,2275,2660,87675,133000,245000]);
console.log('Loose jets, all missing pieces, failed/stale mounts, C&S gates, complete kits and stock engine comparison passed.');
