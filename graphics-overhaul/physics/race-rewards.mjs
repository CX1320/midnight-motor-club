// Quotes only: the coordinator must reserve fictional game cash atomically,
// verify the race and apply exactly-once settlement. No browser awards cash.
import {validRaceStake} from './race-queue.mjs';
export const TRACK_WIN_PRIZE_CASH=200;
export const TRACK_WIN_EXP=0;
function validateDrivers(drivers){
 if(!Array.isArray(drivers)||drivers.length!==2||drivers.some(d=>typeof d.accountId!=='string'||!d.accountId.trim()||!validRaceStake(d.stakeCash))
  ||drivers[0].accountId===drivers[1].accountId||drivers[0].stakeCash!==drivers[1].stakeCash)throw new RangeError('Invalid equal race wager');
}
export function quoteCancelledChallengeRefund(drivers){
 validateDrivers(drivers);
 return drivers.map(d=>({accountId:d.accountId,refundCash:d.stakeCash,trackPrizeCash:0,exp:0}));
}
export function quoteTrackRaceRewards({mode,drivers,result}){
 if(mode==='guest')return [];
 if(mode!=='driver'||result?.finalSlipReady!==true)throw new RangeError('Final official race required');
 validateDrivers(drivers);
 if(new Set(drivers.map(d=>d.laneId)).size!==2||drivers.some(d=>!['left','right'].includes(d.laneId)))throw new RangeError('Valid lane identities required');
 const stake=drivers[0].stakeCash;
 const validWinner=result.winnerLaneId!==null&&result.rewardCandidate===true&&result.slips.some(s=>s.laneId===result.winnerLaneId&&!s.dq&&s.finished);
 const wagerWinner=result.wagerWinnerLaneId;
 if(wagerWinner!==null&&!drivers.some(d=>d.laneId===wagerWinner))throw new RangeError('Invalid wager winner');
 return drivers.map(d=>{
  const trackPrizeCash=validWinner&&d.laneId===result.winnerLaneId?TRACK_WIN_PRIZE_CASH:0;
  const wagerCreditCash=wagerWinner===null?stake:wagerWinner===d.laneId?2*stake:0;
  return {accountId:d.accountId,wagerCreditCash,trackPrizeCash,cashCreditAfterEscrow:wagerCreditCash+trackPrizeCash,netCashChange:wagerCreditCash+trackPrizeCash-stake,exp:TRACK_WIN_EXP};
 });
}
