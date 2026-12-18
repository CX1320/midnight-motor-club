// Trusted transaction contract, not a deployed authority. One private
// account ledger persists independently of room membership; idempotent
// attempt IDs and current rating must be supplied by the coordinator.
// No raw rejected message appears in chat, public projections, or ledger.
import {normalizeLobbyChat,postRaceLobbyChat,canUseLobbyChat} from './race-lobby-room.mjs';
import {LobbyChatPolicyError} from './chat-moderation.mjs';
export const CHAT_VIOLATION_SC_PERCENT=5;
export const CHAT_WARNING_RESET_MS=24*60*60*1000;
export function initialAccountChatConduct(accountId){
 if(typeof accountId!=='string'||!accountId.trim())throw new RangeError('Verified account required');
 return {accountId,lastViolationMs:null,attempts:[]};
}
export function adjudicateLobbyChatAttempt(room,conduct,{accountId,attemptId,text,nowMs,rating,warningResetMs=CHAT_WARNING_RESET_MS}){
 if(conduct?.accountId!==accountId||!room.members.some(m=>m.accountId===accountId))throw new RangeError('Verified lobby membership required');
 if(typeof attemptId!=='string'||!attemptId.trim()||!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(rating)||rating<0)throw new RangeError('Verified attempt ID, time and current SC required');
 if(warningResetMs!==null&&(!Number.isSafeInteger(warningResetMs)||warningResetMs<=0))throw new RangeError('Invalid warning reset period');
 const previous=conduct.attempts.find(e=>e.attemptId===attemptId);
 if(previous)return {room,conduct,outcome:{...previous,duplicate:true},scDebit:null};
 if(!canUseLobbyChat(rating))throw new RangeError('Earn 10 SC to chat.');
 if(nowMs<Math.max(room.lastChatMs,conduct.lastViolationMs??0))throw new RangeError('Invalid coordinator time');
 try{
  const normalized=normalizeLobbyChat(text);
  const nextRoom=postRaceLobbyChat(room,{accountId,text:normalized,nowMs,rating});
  const outcome={attemptId,accepted:true,reason:null,deductedSC:0,warning:false};
  return {room:nextRoom,conduct:{...conduct,attempts:[...conduct.attempts,outcome]},outcome,scDebit:null};
 }catch(error){
  if(!(error instanceof LobbyChatPolicyError))throw error;
  const warning=conduct.lastViolationMs===null||(warningResetMs!==null&&nowMs-conduct.lastViolationMs>=warningResetMs);
  const deductedSC=warning||rating===0?0:Math.min(rating,Math.max(1,Math.round(rating*CHAT_VIOLATION_SC_PERCENT/100)));
  const outcome={attemptId,accepted:false,reason:error.kind,message:error.message,warning,deductedSC};
  return {room,conduct:{...conduct,lastViolationMs:nowMs,attempts:[...conduct.attempts,outcome]},outcome,
   scDebit:deductedSC?{accountId,attemptId,before:rating,change:-deductedSC,after:rating-deductedSC}:null};
 }
}
