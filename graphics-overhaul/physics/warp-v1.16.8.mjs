// A screen-space pass over the scenery. Never move the camera or stretch
// the cars, instruments or reaction targets. Use the simulation clock so
// pausing, replaying a frame and changing refresh rate don't add motion.
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const states=new WeakMap();
const clamp=v=>Math.min(1,Math.max(0,v));
export function warpSignal(frame,own){
 if(!frame?.underway||frame.phase!=='racing'||own?.phase!=='running'||
    own.slip?.finished||own.finishOverlay||frame.followLaneId!==frame.myLane||
    !(own.speedMps>0)||!own.engineRunning||!(own.gear>0))return null;
 const boost=own.hasBoost&&own.boostPsi>0?clamp(own.boostPsi/16)*clamp(own.throttle*1.6):0;
 const spray=own.hasNitrous&&own.nitrousActive?1:0;
 const motion=.33+.67*clamp(own.speedMps/40);
 return {boost:Math.sqrt(boost)*motion,spray:spray*motion};
}
// Fixed samples in perspective, with different lengths and speeds. Each
// trail fades before wrapping and stays in the outer part of the image.
const trails=Array.from({length:72},(_,i)=>{
 const seed=(i*.61803399)%1;
 const side=i%2?1:-1, top=i%5===0;
 return {x:top?seed*1.88-.94:side,y:top?-1:seed*1.53-.96,
  offset:(i*.38117+i*i*.0741)%1,rate:.64+(i*7%19)/25,width:.55+(i*13%17)/11};
});
export function drawWarp(ctx,frame,own,cam){
 const input=reduced?.matches?null:warpSignal(frame,own);
 if(!input){states.delete(ctx);return;}
 const now=frame.clockS;
 let s=states.get(ctx);
 if(!s||now<s.time||now-s.time>.5){
  if(!input.boost&&!input.spray){states.delete(ctx);return;}
  s={time:now-.016,boost:0,spray:0,hit:0,on:false,travel:0};
  states.set(ctx,s);
 }
 const dt=now-s.time;
 if(dt>0&&!frame.paused){
  s.boost+=(input.boost-s.boost)*(1-Math.exp(-dt*9));
  s.spray+=(input.spray-s.spray)*(1-Math.exp(-dt*17));
  s.hit=input.spray&&!s.on?1:s.hit*Math.exp(-dt*5);
  s.on=!!input.spray;
  s.travel+=dt*(.85+Math.min(2,own.speedMps/42)+s.spray*.5);
 }
 s.time=now;
 const power=clamp(.76*s.boost+s.spray+.38*s.hit);
 if(power<.008){states.delete(ctx);return;}
 const {w,h,x,horizon}=cam,scale=Math.max(.6,Math.min(w/1280,h/720));
 ctx.save();
 ctx.globalCompositeOperation='screen';
 const colour=s.spray>.03||s.hit>.08?'#50eaff':'#79aaff';
 const edge=ctx.createLinearGradient(0,0,w,0);
 edge.addColorStop(0,colour);edge.addColorStop(.18,'transparent');
 edge.addColorStop(.82,'transparent');edge.addColorStop(1,colour);
 ctx.fillStyle=edge;ctx.globalAlpha=.17*power;ctx.fillRect(0,0,w,h);
 for(const t of trails){
  const u=(t.offset+s.travel*t.rate)%1;
  const a=.64+.47*u*u,b=a+(.035+.15*power+.065*s.hit)*t.rate;
  const dx=t.x*x,dy=t.y*horizon;
  const px=x+dx*a,py=horizon+dy*a;
  const width=t.width*scale*power*(.45+u);
  ctx.globalAlpha=power*Math.sin(Math.PI*u)*(.36+t.width*.13);
  ctx.fillStyle=t.rate>1.03?'#e7faff':colour;
  ctx.beginPath();ctx.moveTo(px,py);
  ctx.lineTo(x+dx*b-t.y*width,horizon+dy*b+t.x*width);
  ctx.lineTo(x+dx*b+t.y*width,horizon+dy*b-t.x*width);
  ctx.closePath();ctx.fill();
 }
 ctx.restore();
}
