// A tyre is swept along the axle in the measured camera projection.
// The tread and sidewalls turn with the belt. The highlight stays under
// the arch, and only the loaded, bottom quarter spreads against the road.
const half=Math.PI/2;
function ramp(g,stops){
 for(const [t,c] of stops)g.addColorStop(t,c);
 return g;
}
export function drawRubber(ctx,rx,ry,d,sign,rim,pattern,motion,roll,omega,face,slope=0){
 // Project along each rolling circumference. Keep the transverse tread
 // level across the contact patch, even on very wide drag slicks.
 const rise=sign*slope;
 const {growth,compression,bulge,wrinkle}=motion;
 const h=ry*(1+growth),floor=h-ry*compression;
 const slick=pattern==='slick',street=pattern==='street',runner=pattern==='runner';
 const shoulder=Math.min(d*.19,ry*(slick?.092:.112));
 const flat=Math.min(1,compression/.05);
 const blur=1/(1+(omega/24)**2);
 // Parameter measured up the back of the tread. On the rear view, the
 // rubber nearest the viewer travels upwards during a forward pass.
 const offset=t=>bulge*ry*.78*Math.max(0,1-((t-.816)/.397)**2)**2;
 const path=(p,u,a,move=false)=>{
  // Curved cuts at either shoulder stop at the visible hemisphere.
  a=Math.max(-half,Math.min(half,a));
  const t=Math.sin(a),c=Math.cos(a),b=offset(t);
  const edge=2*u-1;
  const x=-rx*c-d*u+edge*(shoulder*(1-c**.52)-b*.53);
  const y=h*t*(1-.052*edge**6)+rise*(x+d*u);
  if(move)p.moveTo(x,y);else p.lineTo(x,y);
 };
 const line=(p,u,back=false)=>{
  for(let j=0;j<=32;j++)path(p,u,(back?-1:1)*(j/16-1)*half,!back&&j===0);
 };
 ctx.save();ctx.scale(sign,1);
 ctx.beginPath();ctx.rect(-d-rx-ry,-h*1.1,d+2*(rx+ry),floor+h*1.1);ctx.clip();
 const casing=new Path2D(),wall=new Path2D();
 for(let j=0;j<=48;j++){
  const a=(j/24-1)*half,t=Math.sin(a),c=Math.cos(a),b=offset(t);
  const x=rx*c+b*(d>0?.78:.86)+shoulder*.21*c;
  const far=-d-rx*c-b*.78+shoulder*(1-c**.5);
  const y=h*t+rise*(far+d),side=h*t+rise*x;
  if(!j){casing.moveTo(far,y);wall.moveTo(x,side)}
  else{casing.lineTo(far,y);wall.lineTo(x,side)}
 }
 for(let j=48;j>=0;j--){
  const a=(j/24-1)*half,t=Math.sin(a),c=Math.cos(a),b=offset(t);
  const x=rx*c+b*(d>0?.78:.86)+shoulder*.21*c;
  casing.lineTo(x,h*t+rise*x);
  const inside=-rx*c-b*(d>0?.04:.86)+shoulder*.47*c;
  wall.lineTo(inside,h*t+rise*inside);
 }
 casing.closePath();wall.closePath();ctx.clip(casing);
 ctx.fillStyle=ramp(ctx.createLinearGradient(0,-h,0,h),[
  [0,'#0a0b0e'],[.39,'#101114'],[.61,'#23252a'],[.76,slick?'#36383d':'#303237'],[.94,'#17181c'],[1,'#06070a']]);
 ctx.fill(casing);
 if(d>0){
  // Curved ribs, polished shoulders and recessed grooves follow the
  // same projected circumference, even at a standstill.
  function strip(lo,hi,col){
   const p=new Path2D();line(p,lo);line(p,hi,true);p.closePath();
   ctx.fillStyle=col;ctx.fill(p);
  }
  strip(.80,1,'#06070a39');strip(.91,1,'#03030655');
  strip(.09,.17,'#ebf2ff0b');strip(.17,.25,'#eff4ff08');
  // The rounded shoulder picks up light from the sky. Fade the inside
  // edge into the underbody to keep the outer ribs lighter.
  strip(.965,1,'#0203066e');strip(.015,.075,'#04050949');
  strip(.079,.094,'#e6ebfa14');
  if(slick){
   // Fine pickup streaks without discrete tread blocks.
   const tracks=new Path2D();
   for(let i=1;i<21;i++)line(tracks,(i+.32*Math.sin(i*7))/22);
   ctx.lineWidth=ry*.009;ctx.strokeStyle='#10121636';ctx.stroke(tracks);
   // Uneven pale bands left by rubber pickup. Keep slicks ungrooved.
   strip(.22,.38,'#c8c1b909');strip(.34,.67,'#cbcbd006');
   strip(.52,.72,'#ded6c808');strip(.72,.78,'#cec5b808');
  }else{
   const grooves=street?[.22,.415,.585,.78]:runner?[.31,.69]:[.28,.72];
   for(const u of grooves){
    strip(u-.022,u+.022,'#050609bd');strip(u+.022,u+.034,'#bbc4cb36');
   }
   if(blur>.045&&!runner){
    const p=new Path2D(),pitch=2*Math.PI/(street?66:34);
    // Pitch wraps at a full revolution. Sipes stagger across the ribs.
    for(let a=-half+((half-roll)%pitch+pitch)%pitch;a<half;a+=pitch){
     for(const [u,v] of [[.02,.23],[.24,.5],[.5,.76],[.77,.98]]){
      if(!street&&u>.1&&u<.75)continue;
      const k=u<.5?1:-1,b=a+(k<0?.26:0)*pitch+(street&&u>.2&&u<.76?.42*pitch:0);
      if(b>half-.035||b<-half+.035)continue;
      const sweep=k*pitch*(street?.34:.33);
      path(p,u,b,true);
      path(p,u+.42*(v-u),b+sweep*.16);
      path(p,v,b+sweep);
     }
    }
    ctx.save();ctx.globalAlpha*=blur;
    ctx.lineWidth=ry*(street?.012:.023);ctx.strokeStyle='#02030980';ctx.stroke(p);
    ctx.translate(0,ry*.01);ctx.lineWidth=ry*.006;ctx.strokeStyle='#d1d6de21';ctx.stroke(p);
    ctx.restore();
   }
  }
 }
 ctx.save();ctx.clip(wall);ctx.transform(1,rise,0,1,0,0);ctx.scale(rx,h);
 const bead=Math.min(.83,rim);
 const radial=ramp(ctx.createRadialGradient(0,0,0,0,0,1.24),[
  [0,'#08090a'],[bead/1.24,'#0b0c0e'],[(bead+.036)/1.24,'#2b2c30'],
  [(bead+.06)/1.24,'#18191c'],[(.5*bead+.47)/1.24,'#25272b'],
  [.738,'#212226'],[.78,'#121316'],[.89,'#202125'],[1,'#0c0d10']]);
 ctx.fillStyle=radial;ctx.fillRect(-2,-1,4,2);
 for(const r of [bead+.055,.887,.904,.943]){
  ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.lineWidth=.009;
  ctx.strokeStyle=r===.904?'#999fad32':'#06070974';ctx.stroke();
 }
 const shine=ramp(ctx.createLinearGradient(-.45,-1,.45,1),[
  [0,'#000208df'],[.32,'#0c10153a'],[.6,'#9ba4ac27'],[.78,'#17181c15'],[1,'#010205be']]);
 ctx.fillStyle=face?shine:'#07080be8';ctx.fillRect(-2,-1,4,2);
 if(wrinkle>.015){
  for(let i=-5;i<=5;i++){
   const a=i*.185+roll%.185;
   ctx.save();ctx.rotate(a);
   ctx.globalAlpha*=wrinkle*Math.max(0,1-a*a);
   ctx.beginPath();ctx.moveTo(0,.99);ctx.quadraticCurveTo(.12,.82,.035,rim+.01);
   ctx.lineWidth=.044;ctx.strokeStyle='#02030699';ctx.stroke();
   ctx.translate(.031,0);ctx.lineWidth=.017;ctx.strokeStyle='#b6bec735';ctx.stroke();ctx.restore();
  }
 }
 ctx.restore();
 // Blend the shoulder into the casing and shade the inboard wall.
 // The shoulder stays with the tyre when the sidewall flexes.
 if(d>0){
  const ambient=ramp(ctx.createLinearGradient(0,-h,0,h),[
   [0,'#020306cb'],[.30,'#03040760'],[.58,'#0809130d'],[1,'#05060a1a']]);
  ctx.fillStyle=ambient;ctx.fill(casing);
  ctx.beginPath();line(ctx,.09);ctx.lineWidth=ry*.038;
  ctx.strokeStyle='#1a1b233d';ctx.stroke();
 }
 if(flat){
  ctx.fillStyle=ramp(ctx.createLinearGradient(0,floor-.17*h,0,floor),[
   [0,'#02030500'],[.72,'#02030649'],[1,'#010205dc']]);
  ctx.globalAlpha*=flat;ctx.fill(casing);
 }
 ctx.restore();
}
