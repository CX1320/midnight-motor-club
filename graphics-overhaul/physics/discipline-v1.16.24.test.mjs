import assert from 'node:assert/strict';
import {form,mistakeChance} from './cash-builds-v1.16.11.mjs';
import {localRival} from './npc-access-v1.16.24.mjs';
import {raceSetup,drivers} from './maccas-v1.16.24.mjs';
import {createCashDays} from './cash-days-v1.16.24.mjs';
import {npcControls,progressiveLocalBrake,normalizeLocalControls} from './offline-race-v1.16.24.mjs';
import {buildOfflineStarter,offlineTiming,CASH_DAYS_TRACK} from './offline-starter-build-v1.16.23.mjs';
import {initialDragMeeting,advanceDragMeeting,meetingLaneView} from './drag-meeting-v1.16.23.mjs';
const driver=drivers.find(d=>d.build?.modelId==='01'&&d.build.engineId==='stock'&&d.build.transmission==='automatic');
const build=driver.build,original=JSON.stringify(build);
let prior;
for(const rep of [0,50,100,200,300,500,1000,5000]){
 const counts={'red-light':0,centerline:0,weak:0};
 for(let i=0;i<50000;i++){
  const pass=form(build,()=>(i+.5)/50000,rep);
  if(pass.incident)counts[pass.incident]++;
  if(pass.build.conditions.gearbox<.00001)counts.weak++;
 }
 for(const k in counts)assert(counts[k]>0&&(!prior||counts[k]<prior[k]));
 assert(Math.abs(Object.values(counts).reduce((a,b)=>a+b)/50000-mistakeChance(rep))<.00003);
 prior=counts;
 console.log(rep,counts);
}
assert.equal(JSON.stringify(build),original);
for(const rep of [0,1000]){
 const roll=()=>.13,expected=rep?'':'centerline';
 assert.equal(raceSetup(driver,roll,rep).incident,expected);
 assert.equal(localRival({id:'01'},'strip',roll,rep).incident,expected);
 const tournament=createCashDays('Nick',roll,0,undefined,{'cd-1':rep});
 assert(tournament.entrants.find(n=>n.id==='cd-1').passes.every(p=>p.incident===expected));
}
for(const laneId of ['left','right'])for(const incident of ['centerline','red-light','']){
 const car=buildOfflineStarter({...build,plate:'TST-303',laneId,mode:'guest',track:CASH_DAYS_TRACK});
 car.admission.driverName='Qualifier';car.rival={build,incident,reaction:.15};
 let meeting=initialDragMeeting(offlineTiming(.4,CASH_DAYS_TRACK),{mode:'guest',participants:[car]});
 let brake=0,slip;
 for(let i=0;i<780;i++){
  const applied=progressiveLocalBrake(meeting.lanes[laneId],normalizeLocalControls(npcControls(meeting,laneId,.15)),brake,.05);
  brake=applied.pressure;
  meeting=advanceDragMeeting(meeting,{[laneId]:applied.controls},.05);
  slip=meetingLaneView(meeting,laneId).slip;
  if(slip.finished||slip.fouls.length)break;
 }
 const pose=meeting.lanes[laneId].car.launch.planar;
 console.log(laneId,incident,pose.distanceM,pose.lateralM,slip.fouls);
 if(incident)assert(slip.fouls.some(f=>f.reason===incident));
 else assert(slip.finished&&!slip.fouls.length);
}
