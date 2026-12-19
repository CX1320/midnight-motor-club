import assert from 'node:assert/strict';
import {trainingPlayer,licenceCoach,licencePassed} from './licence-lesson-v1.8.0.mjs';
import {createOfflineRace,neutral} from './offline-race-v1.8.0.mjs';
const modelIds=['01','02','03'];
for(const model of modelIds)for(const transmission of ['automatic','manual']){
 const player=trainingPlayer(model,transmission),manual=transmission==='manual';
 assert.equal(player.service,null);assert.deepEqual(player.upgrades,[]);assert.equal(player.tyreCondition,100);
 const race=createOfflineRace({player,mode:'guest',licenceTraining:true,randomUnit:.5});
 let f=race.view(),lastShift=-10,shiftRelease=0,seenStage=false,seenGreen=false;
 for(let i=0;i<1790&&f.phase==='racing';i++){
  const l=f.lanes[0],v=l.speedMps;let c={...neutral(),footBrake:0,clutchPedal:0,throttle:0};
  if(l.slip.finished){c.footBrake=1;c.clutchPedal=manual?1:0;}
  else if(manual&&l.gear===0){c.clutchPedal=1;c.footBrake=1;c.upshift=i%2===0;}
  else if(l.tree.green){
   seenGreen=true;
   c.throttle=l.rpm>3900&&manual?0.35:Math.min(1,.45+Math.max(0,v)/18);
   if(manual&&shiftRelease>0){c.clutchPedal=1;c.throttle=0;shiftRelease--;}
   else if(manual&&l.rpm>4400&&l.gear<5&&f.clockS-lastShift>.85){c.clutchPedal=1;c.throttle=0;c.upshift=true;lastShift=f.clockS;shiftRelease=4;}
  }else if(l.tree.stage){seenStage=true;c.footBrake=1;c.clutchPedal=manual?1:0;}
  else {
   c.throttle=v<.27?(manual?.13:.09):0;c.footBrake=Math.max(0,Math.min(.35,(v-.24)*.75));
   if(manual){c.clutchPedal=v<.27?.57:1;}
  }
  if(!l.engineRunning){c.starter=true;c.clutchPedal=1;c.footBrake=1;}
  f=race.advance(c,.05);
  assert.equal(f.result.rewardsAllowed,false);
 }
 const l=f.lanes[0],s=f.result.slips[0];console.log(model,transmission,JSON.stringify({phase:f.phase,clock:f.clockS,staged:seenStage,green:seenGreen,distance:l.distanceM,gear:l.gear,speed:l.speedMps,carPhase:l.phase,slip:s.finished,dq:s.dq,fouls:s.fouls,passed:licencePassed(f)}));
 assert.ok(licencePassed(f),'licence practical must be achievable for '+model+' '+transmission);
 assert.equal(licencePassed({...f,phase:'aborted'}),false);
 assert.equal(licencePassed({...f,lanes:[{...l,speedMps:8}]}),false);
 assert.equal(licencePassed({...f,lanes:[{...l,distanceM:f.track.timedLengthM+f.track.shutdownLengthM+1}]}),false);
 assert.equal(licencePassed({...f,result:{...f.result,slips:[{...s,dq:true}]}}),false);
 assert.equal(licencePassed({...f,result:{...f.result,slips:[{...s,fouls:[{reason:'red-light'}]}]}}),false);
}
assert.match(licenceCoach(null,'manual')[0],/Get ready/);
console.log('All six training transmissions/models: real clean pass, safe stop and no persistent rewards validated.');
