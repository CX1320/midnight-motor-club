// Trusted coordinator projection: send ONLY to the two completed racers.
// The public feed already displays finish times during shutdown. Never
// show a settled result to spectators or expose another player's wallet.
const lanes=['left','right'];
const finite=v=>Number.isFinite(v)?v:null;
export function projectMultiplayerRaceResults({completedChallenge:c,activeRace:a,finalSlip:s,cashSettlements,scSettlements,accountId,rematch}){
 if(c?.status!=='completed'||s?.finalSlipReady!==true||s.decided!==true||s.cancelled===true)return null;
 const own=c.drivers.find(d=>d.accountId===accountId);
 if(!own)return null;
 if(a?.matchId!==c.completedMatchId||a.status!=='racing'||a.entries.length!==2||c.drivers.length!==2||s.slips.length!==2)throw new RangeError('Completed race identity mismatch');
 const results=lanes.map(laneId=>{
  const entry=a.entries.find(e=>a.assignments[e.accountId]===laneId);
  const d=c.drivers.find(d=>d.accountId===entry?.accountId&&d.plate===entry.plate&&d.setupRevision===entry.setupRevision);
  const slip=s.slips.find(t=>t.laneId===laneId);
  if(!d||entry.challengeId!==c.challengeId||entry.stakeCash!==c.stakeCash||entry.format!==c.format||!slip||slip.plate!==d.plate||slip.driverName!==d.driverName)throw new RangeError('Completed race lane mismatch');
  return {laneId,driverName:d.driverName,modelName:d.modelName,plate:d.plate,own:d.accountId===accountId,
   rtS:finite(slip.rtS),etS:finite(slip.etS),trapMph:finite(slip.trapMph),
   splits:Object.fromEntries(['60','330','660','1000'].map(key=>[key,finite(slip.intervals?.[key]?.etS)])),eighthTrapMph:finite(slip.intervals?.['660']?.trapMph),
   dq:slip.dq===true,finished:slip.finished===true,breakout:slip.breakout===true,crashed:slip.crashed===true,
   requiresRecheck:slip.kickOut===true,fouls:(slip.fouls??[]).map(f=>String(f.reason))};
 });
 if(results.filter(r=>r.own).length!==1||[s.winnerLaneId,s.wagerWinnerLaneId].some(id=>id!==null&&!lanes.includes(id)))throw new RangeError('Invalid result lanes');
 const cash=cashSettlements?.find(x=>x.accountId===accountId),sc=scSettlements?.find(x=>x.accountId===accountId);
 if(!cash||!sc||![cash.netCashChange,cash.trackPrizeCash,sc.change].every(Number.isSafeInteger))throw new RangeError('Committed personal settlement required');
 if(rematch&&rematch.completedChallengeId!==c.challengeId)throw new RangeError('Rematch identity mismatch');
 return {resultId:c.challengeId,winnerLaneId:s.winnerLaneId,wagerWinnerLaneId:s.wagerWinnerLaneId,lanes:results,
  stakeCash:c.stakeCash,personal:{netCashChange:cash.netCashChange,trackPrizeCash:cash.trackPrizeCash,scChange:sc.change},
  rematch:rematch?{completedChallengeId:c.challengeId,canRematch:rematch.canRematch===true,unavailableReason:rematch.unavailableReason??null}:null};
}
