import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSqliteState} from './sqlite-state.mjs';
import {createRaceEscrow} from './race-escrow.mjs';
import {createLobbyDirectory} from './lobby-directory.mjs';
import {createFirebaseIdentityVerifier} from './firebase-identity.mjs';
import {createLobbyHttpGateway} from './http-gateway.mjs';
import {createMultiplayerClient} from '../../pwa/multiplayer-client-dev.mjs';
const folder=mkdtempSync(join(tmpdir(),'mmc-transaction-')),file=join(folder,'state.db');
let db=openSqliteState(file),wall=100000,clock=0;
const profiles=['Alice','Bob','Charlie'].map((name,i)=>({accountId:'account-'+i,driverName:name,visitValid:true,checkIn:{mode:'driver',signature:name,plate:'AAA-'+(100+i),declared:null,inspection:'automatic',rulesVersion:'1'},verifiedRulesAcceptance:{version:'1',acceptedAt:1}}));
const accounts=profiles.map(p=>({accountId:p.accountId,cash:500,rating:100}));
const fixtures={track:{id:'track',revision:'r1',requiresScrutineering:true,lanes:[{id:'left',centerM:-2},{id:'right',centerM:2}]},
 loadProfile:id=>profiles.find(p=>p.accountId===id),findDriverByName:name=>profiles.find(p=>p.driverName.toLowerCase()===name.toLowerCase()),
 loadOwnedCars:id=>profiles.filter(p=>p.accountId===id).map(p=>({accountId:id,plate:p.checkIn.plate,modelName:'Fixture',setupRevision:'r1',safetyLocked:false})),now:()=>clock,wallNow:()=>wall};
function create(){
 const ledger=createRaceEscrow(accounts,{storage:db.namespace('economy')});
 const d=createLobbyDirectory({...fixtures,socialStorage:db.namespace('social'),races:{account:ledger.account,chatAttempt:ledger.chatAttempt,reserveAcceptedChallenge:ledger.reserve,cancelBeforeStart:ledger.cancelBeforeStart}});
 return {ledger,d};
}
let {ledger,d}=create();
const [a,b,c]=profiles.map(p=>d.connectAuthenticated(p.accountId));[a,b,c].forEach(h=>d.join(h));
const friend=d.friendRequest(a,'Bob');d.answerFriend(b,friend,true);
assert.equal(d.sendChat(a,{sequence:0,text:'hello racers'}).accepted,true);
wall+=1000;const warn=d.sendChat(a,{sequence:1,text:'https://example.com'});assert.equal(warn.warning,true);assert.equal(ledger.account('account-0').rating,100);
wall+=1000;const debit=d.sendChat(a,{sequence:2,text:'https://example.com'});assert.equal(debit.deductedSC,5);
assert.equal(d.sendChat(a,{sequence:2,text:'https://example.com'}).duplicate,true);
assert.equal(ledger.account('account-0').rating,95);assert.equal(d.view(b).lobby.chat.length,1);assert.ok(!JSON.stringify(d.view(b)).includes('example.com'));
const id=d.challenge(a,{driverName:'Bob',ownPlate:'AAA-100',opponentPlate:'AAA-101',stakeCash:25});d.answerChallenge(b,id,true);
assert.equal(ledger.account('account-0').cash,475);
assert.equal(ledger.pendingRecovery().length,1);
// Simulated host restart: durable wallets/social and private moderation
// survive. No unverified match can settle or create a public record.
db.close();db=openSqliteState(file);({ledger,d}=create());
assert.equal(ledger.account('account-0').cash,475);assert.equal(ledger.account('account-0').rating,95);
ledger.refundInterrupted(id);assert.equal(ledger.account('account-0').cash,500);assert.equal(ledger.account('account-1').cash,500);ledger.refundInterrupted(id);assert.equal(ledger.account('account-0').cash,500);assert.deepEqual(ledger.timingJournal(),[]);
const freshA=d.connectAuthenticated('account-0'),freshB=d.connectAuthenticated('account-1');d.join(freshA);d.join(freshB);
assert.deepEqual(d.view(freshA).social.friends,[{driverName:'Bob',online:true}]);
wall+=1000;assert.equal(d.sendChat(freshA,{sequence:0,text:'https://example.com'}).deductedSC,5);assert.equal(ledger.account('account-0').rating,90);
wall+=86400000;assert.equal(d.sendChat(freshA,{sequence:1,text:'https://example.com'}).warning,true);
const stale=db.namespace('race-test');const rev=stale.replace(0,{a:1});assert.throws(()=>stale.replace(0,{a:2}),/conflict/);assert.deepEqual(stale.read(),{revision:rev,value:{a:1}});
d.disconnectConfirmed(freshA);d.disconnectConfirmed(freshB);
let checkedRevoked=false;
const project='midnight-motor-club',tokens=new Map([['testFirebaseTokenAlice12345','account-0'],['testFirebaseTokenBob1234567','account-1']]);
const verifyIdentity=createFirebaseIdentityVerifier({projectId:project,now:()=>wall,auth:{async verifyIdToken(token,revoked){checkedRevoked=revoked;const uid=tokens.get(token);if(!uid)throw Error('bad');return {uid,aud:project,iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'google.com'},email_verified:true,exp:Math.floor(wall/1000)+3600};}}});
assert.equal((await verifyIdentity('testFirebaseTokenAlice12345')).uid,'account-0');assert.equal(checkedRevoked,true);
const rejected=createFirebaseIdentityVerifier({projectId:project,now:()=>wall,auth:{async verifyIdToken(){return {uid:'x',aud:'wrong',iss:'https://securetoken.google.com/wrong',firebase:{sign_in_provider:'google.com'},email_verified:true,exp:Math.floor(wall/1000)+3600};}}});await assert.rejects(rejected('testFirebaseTokenAlice12345'),/Google/);
const gateway=createLobbyHttpGateway({directory:d,verifyIdentity,allowedOrigins:['https://mmc.example'],now:()=>wall,autoTick:false});
await new Promise(resolve=>gateway.server.listen(0,'127.0.0.1',resolve));
const endpoint='http://127.0.0.1:'+gateway.server.address().port;
const clientA=createMultiplayerClient({endpoint,getIdToken:async()=> 'testFirebaseTokenAlice12345',now:()=>wall});
const clientB=createMultiplayerClient({endpoint,getIdToken:async()=> 'testFirebaseTokenBob1234567',now:()=>wall});
try{
 await clientA.connect();await clientB.connect();
 await clientA.action('join');await clientB.action('join');
 const av=await clientA.action('view');assert.equal(av.state.lobby.playerCount,2);assert.equal(av.state.social.friends[0].driverName,'Bob');assert.ok(!JSON.stringify(av).includes('account-1'));
 await assert.rejects(clientA.action('assertSetupUnlocked',{uid:'account-1'}),/Unknown multiplayer action/);
 await assert.rejects(clientA.action('chat',{sequence:0,text:'hi',rating:10000}),/Unknown/);
 wall+=1000;assert.equal((await clientA.action('chat',{sequence:0,text:'nice run'})).accepted,true);
 assert.equal((await clientB.action('view')).state.lobby.chat.at(-1).text,'nice run');
 const response=await fetch(endpoint+'/v1/action',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json',Authorization:'Bearer invalid'},body:'{}'});assert.equal(response.status,403);
 const bad=await fetch(endpoint+'/v1/connect',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer invalid'},body:'{}'});assert.equal(bad.status,401);
 await clientB.disconnect();assert.equal((await clientA.action('view')).state.social.friends[0].online,false);
 wall+=16000;gateway.tick();await assert.rejects(clientA.action('view'),/expired/);
}finally{await gateway.close();db.close();rmSync(folder,{recursive:true,force:true});}
console.log('Durable SQLite escrow/social/chat recovery, CAS, Firebase verifier contract, real loopback HTTP identity/isolation, chat and disconnect passed.');
