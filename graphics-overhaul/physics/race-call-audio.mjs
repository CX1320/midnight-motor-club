// Original MMC race-call notification. Short rising digital-metal chime,
// synthesized from scratch; no Tony Hawk sample, recording, or copied melody.
export const RACE_CALL_DURATION_S=.68;
export function buildRaceCallPCM(sampleRate=44100){
 if(!Number.isFinite(sampleRate)||sampleRate<8000||sampleRate>192000)throw new RangeError('Invalid sample rate');
 const samples=new Float32Array(Math.ceil(sampleRate*RACE_CALL_DURATION_S));
 // Three original, offset attacks with swept bell-like partials and a short
 // bright tail. Deterministic waveform, no downloaded asset or random noise.
 const voices=[
  {start:0,frequency:535,length:.16,level:.36,sweep:160},
  {start:.105,frequency:795,length:.19,level:.38,sweep:125},
  {start:.225,frequency:1130,length:.42,level:.46,sweep:55}
 ];
 for(let i=0;i<samples.length;i++){
  const t=i/sampleRate;let value=0;
  for(const v of voices){
   const u=t-v.start;if(u<0||u>v.length)continue;
   const phase=2*Math.PI*(v.frequency*u+.5*v.sweep*u*u);
   const envelope=Math.min(1,u/.009)*Math.exp(-8*u)*(1-Math.pow(u/v.length,4));
   const signal=.62*Math.sin(phase)+.22*Math.sin(phase*2.013)+.11*Math.sin(phase*3.071)+.05*Math.sin(phase*4.12);
   value+=v.level*envelope*signal;
  }
  samples[i]=value;
 }
 return samples;
}
const clamp=v=>Math.min(1,Math.max(0,v));
export function createRaceCallAudio({AudioContextClass=globalThis.AudioContext??globalThis.webkitAudioContext,getVolume=()=>globalThis.MMCAudioSettings?.getVolume?.()??1,
 enabled=()=>{try{return globalThis.localStorage?.getItem('mmc-menu-sound')!=='off';}catch{return true;}}}={}){
 let ctx=null,buffer=null,pending=null,played=new Set(),disposed=false;
 function playPending(){
  if(disposed||!pending||!ctx||ctx.state!=='running')return false;
  const id=pending;
  const volume=clamp(Number(getVolume())||0);
  if(!enabled()||volume===0){played.add(id);pending=null;return false;}
  if(!buffer){const pcm=buildRaceCallPCM(ctx.sampleRate);buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);buffer.copyToChannel(pcm,0);}
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=buffer;gain.gain.value=volume;source.connect(gain);gain.connect(ctx.destination);
  source.onended=()=>{source.disconnect();gain.disconnect();};
  source.start();played.add(id);pending=null;return true;
 }
 // Call from a real join-queue click/tap/keyboard interaction to unlock
 // browser audio; if autoplay is blocked, the visual call still works.
 async function unlock(){
  if(disposed||!AudioContextClass)return false;
  try{
   if(!ctx||ctx.state==='closed'){ctx=new AudioContextClass();buffer=null;}
   if(ctx.state!=='running')await ctx.resume();
   playPending();return ctx.state==='running';
  }catch{return false;}
 }
 function observe(view){
  if(disposed)return false;
  if(!view?.chooseLane||!view.matchId){pending=null;return false;}
  if(played.has(view.matchId))return false;
  pending=view.matchId;
  if(!enabled()||clamp(Number(getVolume())||0)===0){played.add(pending);pending=null;return false;}
  try{return playPending();}catch{return false;}
 }
 function dispose(){disposed=true;pending=null;played.clear();if(ctx&&ctx.state!=='closed')try{const p=ctx.close();p?.catch?.(()=>{});}catch{}}
 return {unlock,observe,dispose};
}
