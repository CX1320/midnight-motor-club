import assert from 'node:assert/strict';
import {assertAllowedLobbyChat,containsLobbyLink,containsLobbyForbiddenLanguage} from './chat-moderation.mjs';
import {createChatMutes,localChatMuteStore} from './chat-mutes.mjs';
import {initialRaceLobbyRoom,enterRaceLobby,postRaceLobbyChat,raceLobbyRoomView} from './race-lobby-room.mjs';
import {adjudicateLobbyChatAttempt,initialAccountChatConduct,CHAT_WARNING_RESET_MS} from './chat-attempt.mjs';
import {initialRaceQueue} from './race-queue.mjs';

// Common and obfuscated words are blocked at both UI preflight and trusted
// room write. Build test words without printing them in test output.
for(const phrase of ['f'+'uck','SH'+'IT!','sh!t','f.u.c.k','f u c k','f**k','mother'+'fucker','n'+'igger','f'+'aggot','b1tch','sh\u200bit']){
 assert.equal(containsLobbyForbiddenLanguage(phrase),true);
 assert.throws(()=>assertAllowedLobbyChat(phrase),/Swearing and slurs/);
}
for(const phrase of ['Nice pass!','Class A shift points','Cockpit setup','Scunthorpe','Gears 3.73 and 4.11','Trap MPH 101.25','12.345 ET','Cool!','V1.3.29','R/T 0.025']){
 assert.equal(assertAllowedLobbyChat(phrase),phrase);
}
for(const link of ['https://example.com','hxxps://example.com/path','www.example.com','example.com.au','discord.gg/room','example dot com','example . com','user@example.org','127.0.0.1','https:example','ftp://test.net','https://例え.jp']){
 assert.equal(containsLobbyLink(link),true);
 assert.throws(()=>assertAllowedLobbyChat(link),/Links are not allowed/);
}
const initial=initialRaceLobbyRoom('chat',{requiresScrutineering:false}),track={requiresScrutineering:false,lanes:[{id:'left'},{id:'right'}]};
const q=initialRaceQueue(track);
const room=enterRaceLobby(enterRaceLobby(initial,{accountId:'alice',driverName:'Alice'}),{accountId:'bob',driverName:'Bob'});
assert.throws(()=>postRaceLobbyChat(room,{accountId:'alice',rating:10,nowMs:100,text:'check example.com'}),/Links/);
assert.throws(()=>postRaceLobbyChat(room,{accountId:'alice',rating:10,nowMs:100,text:'sh'+'it'}),/Swearing/);
assert.equal(room.messages.length,0);
const posted=postRaceLobbyChat(room,{accountId:'alice',rating:10,nowMs:100,text:'Nice pass'});
assert.equal(raceLobbyRoomView(posted,q,'bob').chat.length,1);

const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const store=localChatMuteStore(storage,'alice'),bStore=localChatMuteStore(storage,'other');
const m=(driverName,nowMs,text)=>({driverName,nowMs,id:nowMs,text});
const history=[m('Bob',1,'old'),m('Alice',2,'mine'),m('Clara',3,'other')];
const state=createChatMutes(store);
state.setMuted('Bob',true,history,'Alice');
assert.deepEqual(state.mutedDrivers(),['Bob']);
assert.deepEqual(state.visible(history).map(m=>m.text),['mine','other']);
const extended=[...history,m('BOB',4,'new hidden')];
assert.deepEqual(state.visible(extended).map(m=>m.text),['mine','other']);
assert.equal(createChatMutes(bStore).visible(extended).length,4,'another account is unaffected');
const resumed=createChatMutes(store);
assert.deepEqual(resumed.mutedDrivers(),['Bob']);
assert.equal(resumed.visible(extended).length,2,'mute survives reopening');
resumed.setMuted('Bob',false,extended,'Alice');
assert.deepEqual(resumed.visible(extended).map(m=>m.text),['mine','other'],'old messages never reappear');
const fresh=[...extended,m('Bob',5,'after unmute')];
assert.equal(resumed.visible(fresh).at(-1).text,'after unmute');
assert.equal(createChatMutes(store).visible(fresh).at(-1).text,'after unmute');
assert.throws(()=>resumed.setMuted('ALICE',true,history,'Alice'),/another driver/);
assert.equal(history.length,3,'shared messages untouched');
console.log('Chat moderation preflight, rejected write, ordinary racing vocabulary, private persistent mute, local history removal and unmute tested.');

// Chat admission and penalties are based on a trusted current rating.
assert.equal(raceLobbyRoomView(room,q,'alice',{driverRatings:{alice:9}}).canChat,false);
assert.equal(raceLobbyRoomView(room,q,'alice',{driverRatings:{alice:10}}).canChat,true);
assert.equal(raceLobbyRoomView(posted,q,'bob',{driverRatings:{bob:0}}).chat.length,1,'reading is always permitted');
assert.equal(raceLobbyRoomView(room,q,'alice').canChat,false,'missing rating fails closed');
assert.throws(()=>postRaceLobbyChat(room,{accountId:'alice',nowMs:100,rating:9,text:'Nice pass'}),/Earn 10 SC/);
const start=initialAccountChatConduct('alice');
const attempt=(conduct,attemptId,nowMs,rating,text='example.com')=>adjudicateLobbyChatAttempt(room,conduct,{accountId:'alice',attemptId,nowMs,rating,text});
const first=attempt(start,'a',100,100);
assert.equal(first.outcome.warning,true);assert.equal(first.outcome.deductedSC,0);assert.equal(first.scDebit,null);assert.equal(first.room,room);
const second=attempt(first.conduct,'b',200,100);
assert.equal(second.outcome.warning,false);assert.equal(second.outcome.deductedSC,5);assert.equal(second.scDebit.after,95);assert.equal(second.room,room);
const duplicate=attempt(second.conduct,'b',201,95);
assert.equal(duplicate.outcome.duplicate,true);assert.equal(duplicate.scDebit,null);assert.equal(duplicate.conduct,second.conduct);
const minimum=attempt(second.conduct,'c',300,10);
assert.equal(minimum.scDebit.change,-1);assert.equal(minimum.scDebit.after,9);
assert.throws(()=>attempt(minimum.conduct,'d',301,9,'Nice pass'),/Earn 10 SC/);
const after24=attempt(minimum.conduct,'e',300+CHAT_WARNING_RESET_MS,10);
assert.equal(after24.outcome.warning,true);assert.equal(after24.scDebit,null);
const next=attempt(after24.conduct,'f',301+CHAT_WARNING_RESET_MS,10,'Nice pass');
assert.equal(next.outcome.accepted,true);assert.equal(next.room.messages.length,1);
assert.equal(attempt(next.conduct,'f',302+CHAT_WARNING_RESET_MS,10,'Nice pass').outcome.duplicate,true);
assert.equal(JSON.stringify(second.conduct).includes('example.com'),false,'blocked text is not persisted in the conduct ledger');
console.log('Verified 10 SC chat gate, 24-hour reset, 5% repeat debit and minimum one, idempotence, read-only access and private penalty ledger.');
