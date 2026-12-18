import assert from 'node:assert/strict';
import {CASH_DAYS_NPCS,createCashDays,cashDaysOpponent,settleCashDays} from './cash-days.mjs';
import {createOfflineRace,neutral} from './offline-race.mjs';
import {OFFLINE_TRACK,CASH_DAYS_TRACK,offlineTiming,buildOfflineStarter} from './offline-starter-build.mjs';
assert.equal(CASH_DAYS_NPCS.length,7);assert.equal(new Set(CASH_DAYS_NPCS.map(x=>x.plate)).size,7);
const event=createCashDays('Player',()=>.4);assert.equal(event.entrants.length,8);
let e=event;const opponents=[];
while(e.status==='active'){opponents.push(cashDaysOpponent(e).id);e=settleCashDays(e,true,()=>.3);}
assert.equal(e.status,'champion');assert.equal(e.round,3);assert.equal(new Set(opponents).size,3);assert.deepEqual(e.history.map(x=>x.length),[4,2,1]);
let l=settleCashDays(event,false,()=>.6);assert.equal(l.status,'eliminated');assert.equal(cashDaysOpponent(l),null);
assert.equal(CASH_DAYS_TRACK.requiresScrutineering,false);assert.equal(OFFLINE_TRACK.requiresScrutineering,true);
assert.equal(offlineTiming(.5,CASH_DAYS_TRACK).trackId,'cash-days');
assert.equal(offlineTiming(.5,CASH_DAYS_TRACK).reactionOffsetS,0);
const player={modelId:'01',transmission:'automatic',plate:'TST-001',tyreCondition:85,driverName:'Player'};
const race=createOfflineRace({player,venue:'cash-days',opponentId:'cd-4',randomUnit:.3});
let f=race.view();assert.equal(f.track.id,'cash-days');assert.equal(f.lanes.length,2);assert.equal(f.lanes[1].driverName,'Brock');assert.equal(f.lanes[1].modelId,'01');assert.equal(f.result.rewardsAllowed,false);
assert.equal(buildOfflineStarter({...player,laneId:'left',track:CASH_DAYS_TRACK}).spec.boundaries.left.kind,'grass');
f=race.advance(neutral(),.05);assert.ok(f.clockS>0);assert.equal(race.abort().phase,'aborted');console.log('Cash Days bracket, track policy, shared simulation, unique entrants, no payout and loss handling passed.');
