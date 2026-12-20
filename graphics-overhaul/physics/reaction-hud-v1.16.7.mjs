// Original MMC neon reaction cue. The player's own simulation clock is
// authoritative: target, coloured hit window and motion all share its times.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function reactionHudLayout(cue,nowS,laneId,w,h){
 if(!cue||cue.status!=='pending'||!['left','right'].includes(laneId)||!['up','down','left','right'].includes(cue.direction))return null;
 const travel=cue.targetS-cue.spawnS;
 if(!(travel>0)||nowS>cue.expiresS)return null;
 const laneOffset=laneId==='left'?0:w*.5,margin=w*.055,left=laneOffset+margin,right=laneOffset+w*.5-margin;
 const size=Math.min(104,w*.08,h*.22,(right-left)*.26),radius=size*.56;
 const start=left+radius,end=right-radius,hitWindow=cue.hitWindowS??.18;
 const distance=(end-start)/(1+hitWindow/travel),target=start+distance;
 const progress=clamp((nowS-cue.spawnS)/travel,0,1+hitWindow/travel);
 const intoWindow=Math.abs(nowS-cue.targetS)<=hitWindow+1e-9,perfect=Math.abs(nowS-cue.targetS)<=(cue.perfectWindowS??.05)+1e-9;
 const x=start+distance*progress,y=h*.39;
 return {laneId,left,right,start,end,target,hitStart:target-distance*hitWindow/travel,hitEnd:end,perfectStart:target-distance*(cue.perfectWindowS??.05)/travel,perfectEnd:target+distance*(cue.perfectWindowS??.05)/travel,x,y,size,progress,intoWindow,perfect,direction:cue.direction};
}
function roundedRail(ctx,l,t,w,h,r){
 const c=Math.min(r,h/2,w/2);ctx.beginPath();ctx.moveTo(l+c,t);ctx.lineTo(l+w-c,t);ctx.quadraticCurveTo(l+w,t,l+w,t+c);ctx.lineTo(l+w,t+h-c);ctx.quadraticCurveTo(l+w,t+h,l+w-c,t+h);ctx.lineTo(l+c,t+h);ctx.quadraticCurveTo(l,t+h,l,t+h-c);ctx.lineTo(l,t+c);ctx.quadraticCurveTo(l,t,l+c,t);ctx.closePath();
}
function neonArrow(ctx,x,y,size,direction,hit,perfect){
 ctx.save();ctx.translate(x,y);ctx.rotate({up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2}[direction]);ctx.scale(size,size);
 // One filled arrow, no second ghost arrow and no four-column clutter.
 ctx.beginPath();ctx.moveTo(0,-.48);ctx.lineTo(.46,-.035);ctx.lineTo(.26,.155);ctx.lineTo(.13,.02);ctx.lineTo(.13,.43);ctx.lineTo(-.13,.43);ctx.lineTo(-.13,.02);ctx.lineTo(-.26,.155);ctx.lineTo(-.46,-.035);ctx.closePath();
 ctx.lineJoin='round';ctx.lineCap='round';ctx.shadowColor=hit?'#52ff98':'#00c8ff';ctx.shadowBlur=perfect?36:26;
 ctx.strokeStyle=hit?'#6affac':'#13dbff';ctx.lineWidth=.105;ctx.stroke();
 const g=ctx.createLinearGradient(0,-.48,0,.43);g.addColorStop(0,perfect?'#ffffff':hit?'#c4ffdf':'#e2fbff');g.addColorStop(.5,hit?'#5eff9d':'#39d9ff');g.addColorStop(1,hit?'#0caa53':'#1768e9');
 ctx.fillStyle=g;ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle=perfect?'#ffffff':hit?'#e0ffe8':'#b5f5ff';ctx.lineWidth=.028;ctx.stroke();ctx.restore();
}
export function drawReactionHud(ctx,cue,nowS,laneId,w,h){
 const l=reactionHudLayout(cue,nowS,laneId,w,h);if(!l)return null;
 const {left,right,start,end,target,hitStart,hitEnd,perfectStart,perfectEnd,x,y,size,intoWindow,perfect,direction}=l;
 ctx.save();
 // Dark local contrast behind the luminous arrow. The track itself remains
 // visible; this is not a full-screen overlay.
 const panelH=size*1.38,railY=y+size*.65,railH=Math.max(5,size*.105);
 ctx.fillStyle='rgba(4,10,21,.78)';roundedRail(ctx,left,y-size*.68,right-left,panelH,size*.16);ctx.fill();
 const edge=ctx.createLinearGradient(left,y,right,y);edge.addColorStop(0,'rgba(19,169,228,.30)');edge.addColorStop(.6,'rgba(95,221,255,.72)');edge.addColorStop(1,'rgba(56,222,150,.40)');
 ctx.strokeStyle=edge;ctx.lineWidth=Math.max(1.5,size*.024);ctx.stroke();
 // Real measured hit / perfect windows, not guessed visual progress.
 ctx.fillStyle='rgba(44,230,130,.20)';ctx.fillRect(hitStart,y-size*.64,hitEnd-hitStart,size*1.22);
 ctx.fillStyle='rgba(94,255,173,.18)';ctx.fillRect(perfectStart,y-size*.64,perfectEnd-perfectStart,size*1.22);
 const br=size*.19,top=y-size*.55,bottom=y+size*.55;
 ctx.strokeStyle=intoWindow?'#8dffbc':'#48e99a';ctx.lineWidth=Math.max(2,size*.035);ctx.shadowColor='#36ff87';ctx.shadowBlur=intoWindow?18:9;
 ctx.beginPath();ctx.moveTo(hitStart+br,top);ctx.lineTo(hitStart,top);ctx.lineTo(hitStart,bottom);ctx.lineTo(hitStart+br,bottom);
 ctx.moveTo(hitEnd-br,top);ctx.lineTo(hitEnd,top);ctx.lineTo(hitEnd,bottom);ctx.lineTo(hitEnd-br,bottom);ctx.stroke();
 ctx.shadowBlur=0;
 ctx.fillStyle='#122d46';roundedRail(ctx,start,railY,end-start,railH,railH/2);ctx.fill();
 ctx.fillStyle='#23adf4';roundedRail(ctx,start,railY,Math.max(.01,Math.min(x,end)-start),railH,railH/2);ctx.fill();
 ctx.fillStyle=intoWindow?'#9affc0':'#3cde8a';ctx.fillRect(hitStart,railY,hitEnd-hitStart,railH);
 ctx.fillStyle='#edfff6';ctx.fillRect(target-1.2,railY-3,2.4,railH+6);
 neonArrow(ctx,x,y,size,direction,intoWindow,perfect);
 ctx.restore();return l;
}

const grades={perfect:'#68ffac',great:'#62dcff',normal:'#ffd26b',miss:'#ff666c'};
export function drawReactionGrade(ctx,event,nowS,laneId,w,h){
 if(!event||!Object.hasOwn(grades,event.grade)||!['left','right'].includes(laneId))return;
 const age=nowS-event.atS;
 if(!(age>=0&&age<.94))return;
 // Stay above the next rail and on the player's side. Simulation time
 // freezes the label on pause. A new result replaces the previous one.
 const x=w*(laneId==='left'?.25:.75),y=h*.17;
 const size=Math.min(w*.065,h*.079,56)*(1+.09*Math.max(0,1-age/.12));
 const label=event.grade.toUpperCase(),colour=grades[event.grade];
 ctx.save();ctx.globalAlpha*=Math.min(1,(.94-age)/.24);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 ctx.font='italic 900 '+size+'px Arial, sans-serif';
 ctx.strokeStyle='#050912';ctx.lineWidth=size*.16;
 ctx.strokeText(label,x,y,w*.38);
 ctx.fillStyle=colour;ctx.fillText(label,x,y,w*.38);ctx.restore();
}
