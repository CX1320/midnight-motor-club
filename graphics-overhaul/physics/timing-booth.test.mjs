import assert from 'node:assert/strict';
import {createTimingModelCatalog,verifiedMultiplayerRuns,appendTimingRuns,timingBoothView,TIMING_DAY_MS,QUARTER_MILE_MM} from './timing-booth.mjs';
const catalog=createTimingModelCatalog([
 {id:'vx',name:'Holden VX Commodore Executive',variantIds:['vx-manual','vx-auto']},
 {id:'ke70',name:'Toyota KE70 Corolla',variantIds:['ke70-manual','ke70-auto']},
 {id:'x3',name:'Hyundai Excel X3',variantIds:['x3-manual','x3-auto']},
]);
assert.equal(catalog.modelForVariant('vx-manual').id,catalog.modelForVariant('vx-auto').id);
assert.throws(()=>createTimingModelCatalog([{id:'a',name:'A',variantIds:['v']},{id:'b',name:'B',variantIds:['v']}]),/already mapped/);
const now=2_000_000_000_000;
const makeRace=({raceId='global-race-1',when=now-1000,left={},right={},distanceMm=QUARTER_MILE_MM,mode='driver',format='heads-up',n=2,status='racing',keepRunning=false}={})=>{
 const track={id:'drag-strip',revision:'r1',timedLengthM:distanceMm/1000};
 const defs=[
  {id:'left',plate:'TST-001',accountId:'private-alice',driverName:'Alice',variant:'vx-manual',etS:12,trapMph:118,clockS:14,rtS:.1,cage:'unlimited',parachutes:2,...left},
  {id:'right',plate:'TST-002',accountId:'private-bob',driverName:'Bob',variant:'ke70-auto',etS:12.5,trapMph:110,clockS:14.5,rtS:.05,cage:'unlimited',parachutes:2,...right}
 ].slice(0,n);
 const entries=defs.map(d=>({accountId:d.accountId,driverName:d.driverName,plate:d.plate,mode,format}));
 const queue={track,active:{matchId:'race-0',status,entries,assignments:Object.fromEntries(defs.map(d=>[d.accountId,d.id]))}};
 const lanes={},timingLanes={};
 for(const d of defs){
  const safety={plate:d.plate,cage:d.cage,parachutes:d.parachutes,tyreCondition:100,flag:null};
  lanes[d.id]={car:{phase:keepRunning?'running':d.crash?'impact':'stopped'},spec:{plate:d.plate,build:{vehicleId:d.variant}},safety,safetyOutcome:{dq:!!d.safetyDQ,kickOut:!!d.safetyDQ}};
  if(d.missingSafety)lanes[d.id].safetyOutcome=null;
  timingLanes[d.id]={plate:d.plate,driverName:d.driverName,departedAtS:1,dialInS:d.dialInS??null,rtS:d.rtS,
   finish:d.dnf?null:{clockS:d.clockS,etS:d.etS,trapMph:d.trapMph},checkpoints:{},fouls:d.dq?[{reason:d.reason??'red-light'}]:[],retired:!!d.dnf};
 }
 const meeting={clockS:25,timingSpec:{trackId:track.id,trackRevision:track.revision,finishM:track.timedLengthM},timing:{mode,laneMode:format,lanes:timingLanes},lanes};
 return {queue,matchId:'race-0',meeting,raceId,raceStartedAtMs:when-14000,verifiedAtMs:when+11000,modelCatalog:catalog};
};
const extract=args=>verifiedMultiplayerRuns(makeRace(args));
const nonTrack=makeRace();nonTrack.queue.track.requiresScrutineering=false;assert.deepEqual(verifiedMultiplayerRuns(nonTrack),[]);
const clean=extract({when:now-20_000});assert.equal(clean.length,2);
assert.equal(clean[0].won,true);assert.equal(clean[1].won,false,'legal losing pass counts');
assert.equal(clean[0].etMs,12000);assert.equal(clean[0].finishAtMs,now-20_000);
assert.equal(extract({n:1,mode:'guest',format:'solo'}).length,0);
assert.equal(extract({n:1,mode:'driver',format:'solo'}).length,0);
assert.equal(extract({n:2,mode:'guest'}).length,0);
assert.equal(extract({keepRunning:true}).length,0);
assert.equal(extract({status:'lane-choice'}).length,0);
assert.equal(extract({left:{dq:true}}).length,1);
assert.equal(extract({left:{safetyDQ:true,dq:true,reason:'scrutineering',etS:8.3}}).length,1);
assert.equal(extract({left:{cage:'none',etS:9.99,trapMph:130}}).length,1,'actual cage break cannot set record even with erroneous upstream success');
assert.equal(extract({left:{cage:'none',etS:10,trapMph:130}}).length,2);
assert.equal(extract({left:{cage:'unlimited',etS:7.5,trapMph:200,parachutes:1}}).length,1,'actual chute threshold blocks record');
assert.equal(extract({left:{missingSafety:true}}).length,1);
assert.equal(extract({left:{dnf:true}}).length,1);
assert.equal(extract({left:{crash:true}}).length,0,'pending crash recovery is not a finalized meeting');
assert.equal(extract({format:'bracket',left:{dialInS:13},right:{dialInS:12}}).length,1,'breakout currently excluded');
assert.throws(()=>extract({left:{variant:'unknown'}}),/canonical timing model/);
let journal=appendTimingRuns([],clean);
journal=appendTimingRuns(journal,clean);assert.equal(journal.length,2);
assert.throws(()=>appendTimingRuns(journal,[{...clean[0],etMs:1}]),/Conflicting/);
const other=(id,name,variant,etS,when)=>extract({raceId:id,when,left:{accountId:'private-'+name,driverName:name,variant,etS},right:{dq:true}});
journal=appendTimingRuns(journal,other('repeat-alice','Alice','vx-auto',11.0,now-20_000).map(r=>({...r,accountId:'private-alice'})));
journal=appendTimingRuns(journal,other('old-record','Derek','vx-manual',8.5,now-TIMING_DAY_MS-1000));
journal=appendTimingRuns(journal,other('cutoff','Ethan','x3-auto',10.0,now-TIMING_DAY_MS));
journal=appendTimingRuns(journal,other('recent','Frank','ke70-manual',10.1,now-20_000));
journal=appendTimingRuns(journal,other('recent2','Gary','x3-manual',10.2,now-20_000));
journal=appendTimingRuns(journal,other('recent3','Henry','vx-auto',10.3,now-20_000));
journal=appendTimingRuns(journal,other('recent4','Isaac','vx-auto',10.4,now-20_000));
journal=appendTimingRuns(journal,extract({raceId:'eighth',when:now-20_000,distanceMm:201168,left:{etS:5.5},right:{dq:true}}));
journal=appendTimingRuns(journal,other('not-verified-yet','Future','vx-manual',7.0,now-1000));
const view=timingBoothView(journal,{nowMs:now,modelCatalog:catalog,modelId:'vx'});
assert.deepEqual(view.fastest24h.map(r=>r.driverName),['Ethan','Frank','Gary','Henry','Isaac']);
assert.deepEqual(view.fastestAllTime.map(r=>r.driverName),['Derek','Ethan','Frank']);
assert.equal(view.models.find(m=>m.id==='vx').worldRecord.driverName,'Derek');
assert.equal(view.models.find(m=>m.id==='ke70').worldRecord.driverName,'Frank');
assert.equal(view.modelStandings.filter(r=>r.driverName==='Alice').length,1);
assert.equal(view.modelStandings.find(r=>r.driverName==='Alice').etMs,11000);
assert.ok(!JSON.stringify(view).includes('private-'),'public boards never expose account IDs');
assert.equal(timingBoothView(journal,{nowMs:now,modelCatalog:catalog,distanceMm:201168}).fastestAllTime[0].etMs,5500);
assert.ok(!timingBoothView(journal,{nowMs:now+1,modelCatalog:catalog}).fastest24h.some(r=>r.driverName==='Ethan'));
assert.equal(timingBoothView([],{nowMs:now,modelCatalog:catalog}).models[0].worldRecord,null);
console.log('Timing booth: paired legal runs only, scrutineering rejection including exact thresholds, rolling 24h, worldwide model/overall records, variant grouping, dedupe, private identity and distance separation verified.');
