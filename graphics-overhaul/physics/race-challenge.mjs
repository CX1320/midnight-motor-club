// Development-only direct challenges. The coordinator—not client input—
// supplies verified room membership, owned cars, signed visit and lockout
// status. No financial transaction or real transport is performed here.
import {enqueueAcceptedChallenge,validRaceStake} from './race-queue.mjs';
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
export function offerRaceChallenge(board,room,verifiedCars,{challengeId,challengerId,opponentId,challengerPlate,opponentPlate,format,stakeCash,nowMs}){
 trustedTime(nowMs);if(!Number.isSafeInteger(nowMs+CHALLENGE_OFFER_WINDOW_MS))throw new RangeError('Challenge deadline overflow');
 if(typeof challengeId!=='string'||!challengeId.trim()||board.challenges.some(c=>c.challengeId===challengeId))throw new RangeError('Invalid or duplicate challenge ID');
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
export function answerRaceChallenge(board,{challengeId,accountId,accept,nowMs}){
 const c=board.challenges.find(c=>c.challengeId===challengeId);
 if(!c||c.status!=='offered'||c.drivers[1].accountId!==accountId||typeof accept!=='boolean')throw new RangeError('No pending challenge for this driver');
 if(trustedTime(nowMs)<c.offeredAtMs||nowMs>=c.expiresAtMs)throw new RangeError('Challenge offer expired');
 return {...board,challenges:board.challenges.map(x=>x===c?{...c,status:accept?'accepted':'declined'}:x)};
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
 }
 const nextQueue=enqueueAcceptedChallenge(queue,c);
 return {board:{...board,challenges:board.challenges.map(x=>x===c?{...c,status:'queued'}:x)},queue:nextQueue};
}
export function challengeView(board,accountId,{nowMs}={}){
 return board.challenges.filter(c=>['offered','accepted'].includes(c.status)&&c.drivers.some(d=>d.accountId===accountId)).map(c=>({
  challengeId:c.challengeId,status:c.status,secondsRemaining:c.status==='offered'?Math.max(0,Math.ceil((c.expiresAtMs-trustedTime(nowMs))/1000)):null,incoming:c.drivers[1].accountId===accountId,format:c.format,stakeCash:c.stakeCash,
  cars:c.drivers.map(d=>({driverName:d.driverName,plate:d.plate,modelName:d.modelName,own:d.accountId===accountId}))
 }));
}
