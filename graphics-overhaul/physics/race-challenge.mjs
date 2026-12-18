// Development-only direct challenges. The coordinator—not client input—
// supplies verified room membership, owned cars, signed visit and lockout
// status. No financial transaction or real transport is performed here.
import {enqueueAcceptedChallenge,validRaceStake,finishQueuedRace} from './race-queue.mjs';
export const CHALLENGE_OFFER_WINDOW_MS=15000;
const trustedTime=t=>{if(!Number.isSafeInteger(t)||t<0)throw new RangeError('Trusted coordinator timestamp required');return t;};
const platePattern=/^[A-Z]{3}-[0-9]{3}$/;
function member(room,id){
 const m=room.members.find(m=>m.accountId===id);
 if(!m)throw new RangeError('Driver is not in the lobby');
 return m;
}
function car(cars,accountId,plate){
 if(!platePattern.test(plate))throw new RangeError('Invalid selected car');
 const c=cars.find(c=>c.accountId===accountId&&c.plate===plate);
 if(!c)throw new RangeError('Selected car is not owned by this driver');
 return c;
}
export function ownedChallengeCars(room,verifiedCars,requesterId,targetId){
 member(room,requesterId);member(room,targetId);
 if(requesterId===targetId)throw new RangeError('Cannot challenge yourself');
 // Do not expose balances, build internals, account IDs or private saves.
 return verifiedCars.filter(c=>c.accountId===targetId).map(c=>({plate:c.plate,modelName:c.modelName,safetyLocked:c.safetyLocked===true}));
}
export function initialChallengeBoard(){return {challenges:[]};}
// The revision must be a trusted immutable snapshot identity covering the
// entire installed build, tune, tyre pressure and condition, not merely
// the car model or plate. Never expose it in another player's car list.
function setupRevision(current){
 if(typeof current.setupRevision!=='string'||!current.setupRevision.trim())throw new RangeError('Verified full car setup revision required');
 return current.setupRevision;
}
export function challengeSetupLock(board,queue,accountId){
 const accepted=board.challenges.find(c=>c.status==='accepted'&&c.drivers.some(d=>d.accountId===accountId));
 const entry=[...queue.waiting,...(queue.active?.entries??[])].find(e=>e.accountId===accountId&&e.challengeId);
 const d=accepted?.drivers.find(d=>d.accountId===accountId)??entry;
 return d?{challengeId:accepted?.challengeId??entry.challengeId,plate:d.plate,setupRevision:d.setupRevision}:null;
}
export function assertChallengeSetupUnlocked(board,queue,accountId){
 if(challengeSetupLock(board,queue,accountId))throw new RangeError('Cars and setups locked — leave the lobby to cancel the challenge');
}

export function offerRaceChallenge(board,room,verifiedCars,{challengeId,challengerId,opponentId,challengerPlate,opponentPlate,format,stakeCash,nowMs,queue}){
 trustedTime(nowMs);if(!Number.isSafeInteger(nowMs+CHALLENGE_OFFER_WINDOW_MS))throw new RangeError('Challenge deadline overflow');
 if(typeof challengeId!=='string'||!challengeId.trim()||board.challenges.some(c=>c.challengeId===challengeId))throw new RangeError('Invalid or duplicate challenge ID');
 if(!queue)throw new RangeError('Verified current race queue required');
 assertChallengeSetupUnlocked(board,queue,challengerId);assertChallengeSetupUnlocked(board,queue,opponentId);
 if(challengerId===opponentId)throw new RangeError('Cannot challenge yourself');
 const a=member(room,challengerId),b=member(room,opponentId);
 if(!room.allowedFormats.includes(format)||!validRaceStake(stakeCash))throw new RangeError('Race format or cash wager unavailable');
 const first=car(verifiedCars,challengerId,challengerPlate),second=car(verifiedCars,opponentId,opponentPlate);
 if(first.plate===second.plate)throw new RangeError('Duplicate car');
 if(first.safetyLocked||second.safetyLocked)throw new RangeError('Safety DQ car requires repair and recheck');
 if(board.challenges.some(c=>['offered','accepted'].includes(c.status)&&c.drivers.some(d=>d.accountId===challengerId||d.accountId===opponentId)))throw new RangeError('Driver already has an outstanding challenge');
 const challenge={challengeId,status:'offered',format,stakeCash,offeredAtMs:nowMs,expiresAtMs:nowMs+CHALLENGE_OFFER_WINDOW_MS,drivers:[{accountId:a.accountId,driverName:a.driverName,plate:first.plate,modelName:first.modelName},{accountId:b.accountId,driverName:b.driverName,plate:second.plate,modelName:second.modelName}]};
 return {...board,challenges:[...board.challenges,challenge]};
}
export function answerRaceChallenge(board,{challengeId,accountId,accept,nowMs,room,verifiedCars,queue}){
 const c=board.challenges.find(c=>c.challengeId===challengeId);
 if(!c||c.status!=='offered'||c.drivers[1].accountId!==accountId||typeof accept!=='boolean')throw new RangeError('No pending challenge for this driver');
 if(trustedTime(nowMs)<c.offeredAtMs||nowMs>=c.expiresAtMs)throw new RangeError('Challenge offer expired');
 if(!accept)return {...board,challenges:board.challenges.map(x=>x===c?{...c,status:'declined'}:x)};
 if(!room||!Array.isArray(verifiedCars)||!queue)throw new RangeError('Verified live lobby, cars and queue required');
 const drivers=c.drivers.map(d=>{
  member(room,d.accountId);
  assertChallengeSetupUnlocked(board,queue,d.accountId);
  const current=car(verifiedCars,d.accountId,d.plate);
  if(current.safetyLocked)throw new RangeError('Safety DQ car requires repair and recheck');
  if(room.requiresScrutineering&&current.driverVisitValid!==true)throw new RangeError('Driver must check in before racing');
  return {...d,setupRevision:setupRevision(current)};
 });
 return {...board,challenges:board.challenges.map(x=>x===c?{...c,status:'accepted',acceptedAtMs:nowMs,drivers}:x)};
}
// Unaccepted challenge expiry is not a missed race call; no SC penalty
// and no race outcome. Cash cannot be escrowed until consent is secured.
export function expireRaceChallenges(board,{nowMs}){
 trustedTime(nowMs);
 const due=board.challenges.some(c=>c.status==='offered'&&nowMs>=c.expiresAtMs);
 return due?{...board,challenges:board.challenges.map(c=>c.status==='offered'&&nowMs>=c.expiresAtMs?{...c,status:'expired'}:c)}:board;
}
export function queueAcceptedRaceChallenge(board,room,queue,verifiedCars,{challengeId}){
 const c=board.challenges.find(c=>c.challengeId===challengeId);
 if(!c||c.status!=='accepted')throw new RangeError('Both drivers must agree to the challenge');
 if(!queue.challengeOnly)throw new RangeError('Challenge queue required');
 for(const d of c.drivers){
  member(room,d.accountId);
  const current=car(verifiedCars,d.accountId,d.plate);
  if(current.safetyLocked)throw new RangeError('Safety DQ car requires repair and recheck');
  // Signed visit and selected car's actual condition remain verified by
  // the coordinator. A different owned car need not repeat inspection
  // unless an unresolved safety-DQ lock exists.
  if(room.requiresScrutineering&&current.driverVisitValid!==true)throw new RangeError('Driver must check in before racing');
  if(setupRevision(current)!==d.setupRevision)throw new RangeError('Accepted car setup has changed; challenge must be cancelled');
 }
 const nextQueue=enqueueAcceptedChallenge(queue,c);
 return {board:{...board,challenges:board.challenges.map(x=>x===c?{...c,status:'queued'}:x)},queue:nextQueue};
}
// The aggregate coordinator uses this before removing room presence. Any
// pre-start challenge is cancelled for BOTH drivers, including lane choice
// or spawning; an actual begun race instead takes the disconnect DQ path.
// Refund candidates are only quotes: refund held escrow exactly once.
export function cancelChallengesOnLobbyExit(board,queue,accountId){
 const active=queue.active;
 const activeEntry=active?.entries.find(e=>e.accountId===accountId);
 if(active?.status==='racing'&&activeEntry)return {
  board,queue,cancelled:[],disconnectRequired:{matchId:active.matchId,laneId:active.assignments[accountId]}
 };
 const affected=board.challenges.filter(c=>c.drivers.some(d=>d.accountId===accountId)&&(
  ['offered','accepted'].includes(c.status)||c.status==='queued'&&[...queue.waiting,...(active?.entries??[])].some(e=>e.challengeId===c.challengeId)
 ));
 if(!affected.length)return {board,queue,cancelled:[],disconnectRequired:null};
 const ids=new Set(affected.map(c=>c.challengeId));
 const nextQueue={...queue,waiting:queue.waiting.filter(e=>!ids.has(e.challengeId)),active:active?.entries.some(e=>ids.has(e.challengeId))?null:active};
 const cancelled=affected.map(c=>({challengeId:c.challengeId,reason:'left-lobby',refundCandidates:c.status==='offered'?[]:c.drivers.map(d=>({accountId:d.accountId,refundCash:c.stakeCash})),scPenalty:false}));
 return {board:{...board,challenges:board.challenges.map(c=>ids.has(c.challengeId)?{...c,status:'cancelled',cancelReason:'left-lobby'}:c)},queue:nextQueue,cancelled,disconnectRequired:null};
}
// Capture only a real completed and settled accepted challenge. The server
// must supply proof of an exactly-once financial/result commit; a client
// time slip or a local claim of completion must never unlock a rematch.
export function completeSettledRaceChallenge(board,queue,{matchId,result,settlementCommitted}){
 const a=queue.active;
 if(!queue.challengeOnly||a?.status!=='racing'||a.matchId!==matchId||result?.finalSlipReady!==true||settlementCommitted!==true)throw new RangeError('Final settled challenge required');
 const c=board.challenges.find(c=>c.challengeId===a.entries[0]?.challengeId&&c.status==='queued');
 if(!c||a.entries.length!==2||c.drivers.length!==2||a.entries.some(e=>e.challengeId!==c.challengeId||e.stakeCash!==c.stakeCash||e.format!==c.format||!c.drivers.some(d=>d.accountId===e.accountId&&d.plate===e.plate&&d.setupRevision===e.setupRevision)))throw new RangeError('Completed challenge identity mismatch');
 const completion=result.cancelled===true?{status:'cancelled',cancelReason:result.cancellationReason??'staging-cancelled'}:{status:'completed',completedMatchId:matchId};
 return {board:{...board,challenges:board.challenges.map(x=>x===c?{...c,...completion}:x)},queue:finishQueuedRace(queue,matchId,result)};
}
export function offerRaceRematch(board,room,verifiedCars,{completedChallengeId,challengeId,accountId,nowMs,queue}){
 const previous=board.challenges.find(c=>c.challengeId===completedChallengeId&&c.status==='completed');
 if(!previous||!previous.drivers.some(d=>d.accountId===accountId))throw new RangeError('Completed challenge participant required');
 const own=previous.drivers.find(d=>d.accountId===accountId),opponent=previous.drivers.find(d=>d.accountId!==accountId);
 // No old queue position, escrow or setup snapshot is reused. Normal
 // offer/accept performs fresh membership, lock, ownership and tech checks,
 // and the existing queue increments its sequence after waiting pairs.
 const next=offerRaceChallenge(board,room,verifiedCars,{challengeId,challengerId:own.accountId,opponentId:opponent.accountId,challengerPlate:own.plate,opponentPlate:opponent.plate,format:previous.format,stakeCash:previous.stakeCash,nowMs,queue});
 return {...next,challenges:next.challenges.map(c=>c.challengeId===challengeId?{...c,rematchOf:completedChallengeId}:c)};
}
export function challengeRematchView(board,room,queue,verifiedCars,{completedChallengeId,accountId}){
 const c=board.challenges.find(c=>c.challengeId===completedChallengeId&&c.status==='completed'&&c.drivers.some(d=>d.accountId===accountId));
 if(!c)return null;
 const own=c.drivers.find(d=>d.accountId===accountId),opponent=c.drivers.find(d=>d.accountId!==accountId);
 let unavailableReason=null;
 try{
  for(const d of [own,opponent]){
   member(room,d.accountId);assertChallengeSetupUnlocked(board,queue,d.accountId);
   const current=car(verifiedCars,d.accountId,d.plate);
   if(current.safetyLocked)throw new RangeError('Safety DQ car requires repair and recheck');
   if(room.requiresScrutineering&&current.driverVisitValid!==true)throw new RangeError('Driver must check in before racing');
  }
  if(board.challenges.some(x=>['offered','accepted'].includes(x.status)&&x.drivers.some(d=>d.accountId===accountId||d.accountId===opponent.accountId)))throw new RangeError('Challenge already pending');
 }catch(e){unavailableReason=e.message;}
 return {completedChallengeId:c.challengeId,opponentName:opponent.driverName,format:c.format,stakeCash:c.stakeCash,canRematch:unavailableReason===null,unavailableReason};
}
export function challengeView(board,accountId,{nowMs}={}){
 return board.challenges.filter(c=>['offered','accepted'].includes(c.status)&&c.drivers.some(d=>d.accountId===accountId)).map(c=>({
  challengeId:c.challengeId,status:c.status,secondsRemaining:c.status==='offered'?Math.max(0,Math.ceil((c.expiresAtMs-trustedTime(nowMs))/1000)):null,incoming:c.drivers[1].accountId===accountId,format:c.format,stakeCash:c.stakeCash,
  cars:c.drivers.map(d=>({driverName:d.driverName,plate:d.plate,modelName:d.modelName,own:d.accountId===accountId}))
 }));
}
