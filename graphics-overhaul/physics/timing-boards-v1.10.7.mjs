// The boards face back toward the finish. Set them into the shutdown area
// so the lane numbers are still in front of the low camera at the beam.
import {projectGround,raceCamera} from './race-geometry-v1.10.7.mjs';

export const EIGHTH_M=660*.3048;
export const SETBACK_M=64;
const OFFSET_M=10.6,WIDTH_M=12.4;
export function boardReadout(lane){
 const slip=lane?.slip;
 if(!slip||!(slip.finished??lane.finishOverlay))return null;
 return {
  et:Number.isFinite(slip.etS)?slip.etS.toFixed(3):null,
  mph:Number.isFinite(slip.trapMph)?slip.trapMph.toFixed(2):null,
  win:lane.winLight===true,dq:!!(slip.dq||lane.tree?.red||slip.fouls?.length)
 };
}
export function boardPosition(cam,track,side){
 const p=projectGround(cam,side*OFFSET_M,track.timedLengthM+SETBACK_M);
 if(!p)return null;
 const k=cam.fx/p.depth;
 // Keep the supports until they have actually left the screen. Ease
 // atmospheric contrast with distance, independent of frame rate or speed.
 if(p.x+k*WIDTH_M/2<0||p.x-k*WIDTH_M/2>cam.w)return null;
 const t=Math.max(0,Math.min(1,(p.depth-80)/410));
 return {...p,k,opacity:1-.82*t*t*(3-2*t)};
}
export function canSeeFinishBoards(f){
 if(!f.track||f.lanes?.length!==2||!f.lanes.every(l=>boardReadout(l)?.et))return false;
 const follow=f.lanes.find(l=>l.laneId===f.followLaneId)??f.lanes.find(l=>l.laneId===f.myLane);
 if(!follow)return false;
 const pos=boardPosition(raceCamera(follow,1200,625),f.track,1);
 return pos!==null&&pos.depth>=48&&pos.depth<=74;
}

// Seven-segment faces are drawn in sign-local units, including the decimal
// point. The two rows use the same precision as the printed time slip.
const masks=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f];
const bars=[[2,0,14,3],[15,2,3,12],[15,16,3,12],[2,27,14,3],[0,16,3,12],[0,2,3,12],[2,13.5,14,3]];
function digits(ctx,value,y,color){
 if(!value)return;
 const width=value.length*21-15;
 ctx.save();ctx.translate(15-width/2,y);
 ctx.fillStyle=color;
 for(const c of value){
  if(c==='.'){ctx.fillRect(0,26,4,4);ctx.translate(6,0);continue;}
  const bits=masks[Number(c)];
  for(let i=0;i<bars.length;i++)if(bits&(1<<i))ctx.fillRect(...bars[i]);
  ctx.translate(21,0);
 }
 ctx.restore();
}
function face(ctx,laneId,readout){
 ctx.fillStyle='#0c141c';ctx.fillRect(-72,-48,144,96);
 ctx.strokeStyle='#aab2b5';ctx.lineWidth=1.7;ctx.strokeRect(-71,-47,142,94);
 ctx.fillStyle='#273745';ctx.fillRect(-69,-45,138,16);
 ctx.fillStyle='#dc303a';ctx.fillRect(-69,-29,138,2);
 ctx.textAlign='left';ctx.font='italic 900 12px Arial,sans-serif';ctx.fillStyle='#f2f5fa';
 ctx.fillText(laneId==='left'?'LEFT LANE':'RIGHT LANE',-65,-33);
 if(readout?.dq||readout?.win){
  ctx.textAlign='right';ctx.fillStyle=readout.dq?'#ff6854':'#69ff85';
  ctx.fillText(readout.dq?'DQ':'WIN',63,-33);
 }
 ctx.fillStyle='#030609';ctx.fillRect(-68,-25,136,34);ctx.fillRect(-68,11,136,34);
 ctx.fillStyle='#cad2d9';ctx.textAlign='center';ctx.font='bold 11px Arial,sans-serif';
 ctx.fillText('ET',-54,-4);ctx.fillText('MPH',-54,32);

 digits(ctx,readout?.et,-23,'#ffbc3d');
 digits(ctx,readout?.mph,13,'#ff7041');
}
export function timingBoards(ctx,cam,track,lanes){
 for(const side of [-1,1]){
  const laneId=side<0?'left':'right';
  const p=boardPosition(cam,track,side);if(!p)continue;
  const lane=lanes.find(l=>l.laneId===laneId);
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.k,p.k);
  for(const x of [-3.8,3.8]){
   ctx.fillStyle='#263340';ctx.fillRect(x-.22,-7.5,.44,7.5);
   ctx.fillStyle='#99a4a6';ctx.fillRect(x-.22,-7.5,.11,7.5);
   ctx.fillStyle='#535d61';ctx.fillRect(x-.43,-.55,.86,.55);
  }
  ctx.translate(0,-11.14);ctx.scale(WIDTH_M/144,WIDTH_M/144);
  face(ctx,laneId,boardReadout(lane));
  // Atmospheric haze affects contrast, never the opacity of the board.
  if(p.opacity<1){ctx.globalAlpha=1-p.opacity;ctx.fillStyle='#9caec0';ctx.fillRect(-72,-48,144,96);}
  ctx.restore();
 }
}
