import {createOfflineRace} from './offline-race-v1.16.12.mjs';
let race=null;
self.onmessage=({data})=>{
 try{
  if(data.type==='start'){race=createOfflineRace(data.config);self.postMessage({type:'frame',frame:race.view()});}
  else if(data.type==='step'&&race)self.postMessage({type:'frame',frame:race.advance(data.controls,Math.min(.1,Math.max(0,data.elapsedS)))});
  else if(data.type==='pause'&&race)self.postMessage({type:'frame',frame:race.pause(data.paused)});
  else if(data.type==='abort'&&race)self.postMessage({type:'frame',frame:race.abort()});
 }catch(e){self.postMessage({type:'error',message:e instanceof Error?e.message:'Race unavailable'});}
};
