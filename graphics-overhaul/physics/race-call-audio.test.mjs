import assert from 'node:assert/strict';
import {buildRaceCallPCM,RACE_CALL_DURATION_S,createRaceCallAudio} from './race-call-audio.mjs';
const pcm=buildRaceCallPCM(16000);
assert.equal(pcm.length,Math.ceil(16000*RACE_CALL_DURATION_S));assert.equal(pcm[0],0);
assert.ok(pcm.every(Number.isFinite));assert.ok(Math.max(...pcm)<1&&Math.min(...pcm)>-1);
assert.ok(pcm.some(x=>Math.abs(x)>.1));assert.deepEqual(pcm,buildRaceCallPCM(16000));
let starts=0,lastVolume=1,enabled=true,volume=.5;
class MockAudio{
 constructor(){this.state='suspended';this.sampleRate=16000;this.destination={};}
 async resume(){this.state='running';}
 async close(){this.state='closed';}
 createBuffer(channels,length,rate){assert.equal(channels,1);return {copyToChannel(p){assert.equal(p.length,length);assert.equal(rate,16000);}};}
 createGain(){const g={gain:{value:0},connect(){lastVolume=g.gain.value;},disconnect(){}};return g;}
 createBufferSource(){return {connect(){},disconnect(){},start(){starts++;}};}
}
const audio=createRaceCallAudio({AudioContextClass:MockAudio,getVolume:()=>volume,enabled:()=>enabled});
const view=id=>({chooseLane:true,matchId:id});
assert.equal(audio.observe({chooseLane:false,matchId:null}),false);
assert.equal(audio.observe(view('m1')),false);assert.equal(starts,0);
assert.equal(await audio.unlock(),true);assert.equal(starts,1);assert.equal(lastVolume,.5);
assert.equal(audio.observe(view('m1')),false);assert.equal(starts,1);
assert.equal(audio.observe({chooseLane:false,matchId:'m1'}),false);
assert.equal(audio.observe(view('m2')),true);assert.equal(starts,2);
enabled=false;assert.equal(audio.observe(view('m3')),false);enabled=true;assert.equal(audio.observe(view('m3')),false);
volume=0;assert.equal(audio.observe(view('m4')),false);volume=1;assert.equal(audio.observe(view('m5')),true);assert.equal(lastVolume,1);
audio.dispose();assert.equal(audio.observe(view('m6')),false);
console.log('Original race-call waveform and one-time called-match audio with mute/master volume and autoplay gating checked.');
