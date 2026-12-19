// Project the same body and axle locations into a profile, showroom angle
// and two lane cameras. Cache painted panels independently of spinning tyres.
import {drawStockWheel} from './interceptor-v1.10.6.mjs';
const forms={
 // scuttle, roof start and end, rear glass foot, belt height, rear deck, door count
 vl:[.29,.42,.70,.83,.57,.60,4],vf:[.255,.44,.66,.85,.62,.68,4],
 au:[.27,.45,.67,.86,.58,.65,4],eb:[.285,.425,.69,.835,.575,.62,4],
 lj:[.315,.45,.66,.815,.585,.6,2],hk:[.33,.46,.62,.865,.58,.585,2],
 xy:[.32,.435,.69,.80,.57,.59,4],td:[.31,.43,.68,.83,.59,.64,4],
 b110:[.305,.425,.618,.9,.55,.565,2],rx:[.32,.45,.66,.82,.56,.59,2],
 ek:[.235,.385,.833,.955,.58,.62,2],fg:[.28,.44,.665,.85,.61,.68,4],
 swift:[.25,.39,.71,.845,.54,.605,4]
};
const canvas=(w,h)=>{const v=document.createElement('canvas');v.width=w;v.height=h;return v};
function pigment(hex,mix){
 const v=parseInt(hex.slice(1),16);
 return 'rgb('+[v>>16,v>>8&255,v&255].map(n=>Math.round(mix<0?n*(1+mix):n+(255-n)*mix)).join(',')+')';
}
function project(car,view,right=false){
 const {width,length,height,wheelbase}=car.chassis.dimensionsM;
 const side=view==='profile',front=view==='showroom',near=view==='close',reverse=!side&&!front;
 const depth=side?0:front?.36:near?1.35:.48;
 const dx=side?0:front?306:near?685:835;
 const start=side?12:front?26:near?8:34,end=side?623:front?1014:near?1008:1052;
 const base=side?285:front?449:near?698:670;
 const tall=side?611*height/length:front?Math.min(375,height*202):Math.min(608,height/width*dx);
 function point(u,v,w=0){
  const t=reverse?1-u:u,s=1/(1+t*depth),f=t*(1+depth)*s;
  const x=start+dx+(end-start-dx)*f-w*dx*s;
  return [right?1086-x:x,base-(side?0:front?74:near?135:45)*f-(front?28:0)*w*s-tall*v*s];
 }
 const fraction=wheelbase/length;
 const fwd=(1-fraction)*(car.style==='ek'?.62:.47);
 const e=car.estimate,radius=(e.rimIn*.0127+e.tyreWidth*e.aspect)/height;
 const wheels=[fwd,fwd+fraction].map((u,i)=>{
  const [x,y]=point(u,radius),bottom=point(u,0)[1],ry=bottom-y;
  return {x,y,ry,rx:ry*(side?1:front?.82:near?(i?.32:.205):.145),key:(i?'rear':'front')+(right?'Left':'Right'),u};
 });
 return {point,wheels,radius,base,tall,side,front,reverse,near};
}
function drawPanels(ctx,c,p){
 const {point:P,wheels,radius,base,tall,side,front,reverse}=p;
 const [a,b,d,e,h,k,doors]=forms[c.style],s=c.style;
 const modern=['vf','au','fg','ek'].includes(s),old=['lj','hk','xy','td','b110','rx'].includes(s);
 const color=f=>pigment(c.paint,f);
 const metal=(...values)=>gradient(base-tall,base,values);
 function gradient(y,y2,values){
  const g=ctx.createLinearGradient(0,y,0,y2);
  for(const [at,fill] of values)g.addColorStop(at,typeof fill==='number'?color(fill):fill);
  return g;
 }
 const paint=metal([0,.5],[.13,.06],[.31,-.06],[.39,.32],[.44,.06],[.55,-.12],[.62,-.32],[.69,-.52],[.77,-.19],[.82,.21],[.95,-.64]);
 const dark=metal([0,'#788597'],[.35,'#192635'],[.65,'#0a0f19'],[1,'#11161b']);
 const glass=metal([0,'#263549'],[.13,'#66849a'],[.25,'#2a4054'],[.38,'#101920'],[.60,'#192d3b']);
 const trim=old?'#d1d5d6':'#151c27',edge='#0b1220bb',shine='#fff9';
 function path(points,fill,stroke,line=1.3){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.lineWidth=line;ctx.strokeStyle=stroke;ctx.stroke()}
 }
 const panel=(points,...args)=>path(points.map(q=>P(...q)),...args);
 const stripe=(points,stroke,line=1.4)=>panel(points,null,stroke,line);
 const rect=(x,y,x2,y2,fill)=>panel([[x,y],[x2,y],[x2,y2],[x,y2]],fill);
 const light=(x,y,rx,ry,fill,stroke,l=1)=>{
  ctx.beginPath();ctx.ellipse(x,y,Math.abs(rx),Math.abs(ry),0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.lineWidth=l;ctx.strokeStyle=stroke;ctx.stroke()}
 };
 ctx.lineJoin='round';
 const nose=modern?.47:.54,roof=s==='ek'?.96:.935;
 const finish=gradient(base-tall*.34,base-tall*.16,[[0,'#243344'],[.19,'#111821'],[.22,'#758190'],[.28,'#2f3945'],[.64,'#19232e'],[1,'#0f1820']]);
 // Distant tyre and undertray.
 if(!side){
  for(const w of wheels){
   const [x,y]=P(w.u,radius,.92);
   light(x,y,w.ry*.48,w.ry,'#070a11');
  }
  panel([[.035,.13],[.035,.13,1],[.97,.13,1],[.97,.13]],'#070a10');
 }
 const v=front?0:1;
 const face=(u,y)=>[v,y,u];
 const band=(l,r,lo,hi,fill,border)=>panel([face(l,lo),face(r,lo),face(r,hi),face(l,hi)],fill,border);
 const windowEdge=front?a:e,roofEdge=front?b:d;
 if(!side){
  panel([[b,.975],[b,.975,1],[d,.975,1],[d,.975]],color(.28),color(.72));
  panel([[windowEdge,h],[windowEdge,h,1],[roofEdge,.975,1],[roofEdge,.975]],color(-.12),edge);
  panel([[windowEdge,h+.03,.055],[windowEdge,h+.03,.945],[roofEdge,.94,.92],[roofEdge,.94,.08]],glass,trim,3);
  for(let i=0;i<(front?1:7);i++)stripe([[windowEdge,h+.047+i*.014,.08],[windowEdge,h+.047+i*.014,.92]],'#cce4ff30',1.1);
  panel([[v,front?nose:k],[windowEdge,h],[windowEdge,h,1],[v,front?nose:k,1]],color(.19),shine);
  if(front){
   for(const z of [.17,.83])stripe([[v,nose,z],[a,h,z+(z-.5)*.42]],'#ffffff88',2.5);
   for(const z of [.085,.54])stripe([[a,h+.043,z],[a,h+.05,z+.35]],'#111b24',4);
  }
  const top=front?nose:k;
  panel([face(0,top),face(1,top),face(1,.215),face(.95,.145),face(.04,.145),face(0,.22)],paint,edge);
  band(.01,.99,.16,.256,old?trim:finish);
  band(.02,.98,.248,.263,'#ffffff88');
  if(s==='vl'||s==='swift'||s==='eb'){
   band(.005,.995,.164,.315,s==='vl'?'#9eabb4':finish);
   band(.005,.995,.225,.235,'#172230');
   band(.005,.995,.29,.305,'#ffffff8c');
  }
  band(.03,.97,.29,.307,old?trim:color(-.4));
  if(front){
   band(.17,.83,.325,nose-.016,'#0f1620',trim);
   for(let i=0;i<6;i++)band(.24,.76,.35+i*.018,.354+i*.018,'#404954');
   band(.18,.82,.19,.276,'#0b111a');
   for(const n of [0,1]){
    const x=n?.78:.015;
    if(old){
     band(x,x+.205,.335,.52,'#131923');
     for(let i=0;i<2;i++){
      const [cx,cy]=P(0,.43,x+.055+i*.097);
      light(cx,cy,13.6,16.5,'#c8d7dd','#808b92',4);
      light(cx-2,cy-4,8,8,'#ffffe9');
     }
    }else{
     const r=n?1:-1,outer=n?.982:.018;
     panel([face(outer,nose-.008),face(outer-r*.235,nose-.055),face(outer-r*.19,.353),face(outer,.36)],'#c7e1ed',edge,2);
     for(let j=0;j<2;j++){
      const [x,y]=P(0,(nose+.32)/2,outer-r*(.08+.079*j));
      light(x,y,10,10,'#f4fbff','#9baabc',2);
      light(x-3,y-4,5,4,'#fff');
     }
     band(outer,outer-r*.042,.36,nose-.02,'#ec972a');
    }
   }
   if(s==='xy')panel([[.13,.59,.39],[.13,.59,.61],[.22,.66,.61],[.22,.66,.39]],'#121821');
  }else{
   if(['vl','eb','xy','lj','rx','swift'].includes(s))band(.008,.992,.39,k-.038,'#221f25');
   for(const i of [0,1]){
    const x=i?.708:.015;
    if(s==='rx'||s==='b110'){
     for(let j=0;j<2;j++){
      const [cx,cy]=P(1,.482,x+.08+j*.125);
      light(cx,cy,tall*.064,tall*.065,'#951319','#c2c6cd',5);
      light(cx,cy,tall*.045,tall*.046,'#ed3925','#580d0c',4);
     }
    }else{
     const lo=s==='ek'?.44:.405,hi=s==='ek'?.73:k-.03;
     band(x,x+.277,lo,hi,'#66121a','#15151c');
     band(x+.005,x+.27,lo+.012,hi-.012,'#c51a26');
     band(x+.01,x+.264,hi-.04,hi-.017,old?'#ff932e':'#ff6b5b');
     band(x+.014,x+.26,lo+.034,lo+.058,'#e0c9bb');
     for(let j=1;j<6;j++)band(x+j*.045,x+j*.045+.002,lo,hi,'#28051488');
    }
   }
   band(.11,.89,.315,.324,shine);
   const [tx,ty]=P(1,k-.092,.5);
   ctx.fillStyle='#dde4e8';ctx.font='bold '+Math.round(tall*.04)+'px Arial';ctx.textAlign='center';
   ctx.fillText(({vl:'TURBO',vf:'SS',lj:'GTR',xy:'GT',hk:'GTS',ek:'TYPE R',fg:'XR6',rx:'RX-3',swift:'4WD'})[s]||'M M C',tx,ty);
   if(['xy','fg','vf','ek'].includes(s)){
    const top=s==='ek'?.935:k+.067;
    for(const z of [.15,.82])band(z,z+.035,top-.07,top,'#132131');
    band(.012,.988,top-.011,top+.01,color(-.3));
    band(.012,.988,top+.01,top+.016,shine);
   }
   const [x,y]=P(1,.17,.81);
   light(x,y,tall*.044,tall*.035,'#080a0c','#929396',5);
  }
  const [px,py]=P(v,front?.286:.365,.5),w=front?74:tall*.33;
  ctx.fillStyle='#090d13';ctx.fillRect(px-w*.55,py-w*.18,w*1.1,w*.36);
  ctx.fillStyle='#eee9d9';ctx.fillRect(px-w/2,py-w*.15,w,w*.30);
  ctx.font='bold '+Math.round(w*.21)+'px monospace';ctx.textAlign='center';ctx.fillStyle='#162139';
  ctx.fillText(c.plate??'MMC-'+c.id.padStart(3,'0'),px,py+w*.075);
 }
 panel([[0,.215],[0,nose-.052],[.025,nose],[a,h],[b-.025,roof-.05],[b+.015,.977],[b+.066,1],[d-.045,1],[d+.012,.965],[e,k],[.97,k],[1,k-.032],[1,.2],[.96,.15],[.065,.145]],paint,edge,1.7);
 stripe([[.02,nose-.012],[a,h-.012],[e,k-.01],[.97,k-.01]],shine,1.6);
 stripe([[.02,.34],[.5,.336],[.98,.36]],edge,2);
 stripe([[.02,.33],[.5,.326],[.98,.35]],shine,1);
 rect(.08,.145,.92,.174,old?trim:color(-.52));
 if(['vl','eb','swift'].includes(s))rect(.02,.16,.98,.325,s==='vl'?'#a5a6aa':color(-.28));
 if(!old){
  panel([[.06,.312],[.85,.31],[.96,.34],[.39,.3]],'#eff7ff40');
  stripe([[.036,.36],[.55,.378],[.96,.397]],'#e6f7ff40',1.5);
 }
 if(['lj','hk','xy','rx'].includes(s)){
  rect(.04,.225,.975,.29,'#171b20');rect(.04,.306,.975,.312,'#171b20');
 }
 const post=doors===4?.535:.62;
 const edgeY=x=>h+.022+(k-h)*(x-a)/(e-a);
 const windows=[[a+.018,edgeY(a)],[b,.895],[b+.038,.95],[d-.036,.95],[d,.916],[e-.032,k+.025]];
 panel(windows,glass,trim,3);
 stripe([[b,.9],[b+.042,.96],[d-.035,.96],[d,.93]],'#dbeaffaa',1.3);
 panel([[b+.065,.945],[b+.112,.945],[b+.065,edgeY(b+.07)],[b+.03,edgeY(b+.03)]],'#dae8ff24');
 for(const x of [post,...(doors===4?[e-.089]:[])]){
  const top=x<=d?.95:.6+.32*Math.max(0,(e-x-.03)/(e-d));
  panel([[x,edgeY(x)],[x+.013,edgeY(x)],[x+.018,top],[x+.004,top]],old?trim:'#151c24');
 }
 for(const x of [a+.012,post,...(doors===4?[e-.055]:[])]){
  stripe([[x,edgeY(x)-.026],[x-.008,.35],[x-.001,.18]],edge,1.4);
  if(x!==a+.012)rect(x-.052,edgeY(x)-.096,x-.014,edgeY(x)-.074,old?trim:color(-.6));
 }
 const [mx,my]=P(a+.046,h+.07);
 light(mx,my,tall*.068,tall*.034,color(-.23),edge);
 if(old||s==='vl'){
  rect(.002,.237,.077,.295,old?trim:'#b8c7d2');
  rect(.935,.237,.997,.295,old?trim:'#b8c7d2');
  rect(.012,.273,.08,.284,'#435263');
 }
 rect(.003,.369,.041,nose-.047,'#f4a033');
 rect(.006,.379,.036,.396,'#ffdc8a');
 rect(.974,.427,.997,k-.059,'#ff5936');
 if(side){
  // Stamped fuel door and a marker at the front guard.
  panel([[.855,.48],[.89,.48],[.89,.556],[.855,.556]],'#ffffff0f',edge,.85);
  rect(.25,.435,.271,.45,'#ffb142');
 }
 rect(.954,.413,.999,k-.055,'#ae1324');
 if(!reverse&&(s==='ek'||s==='fg'||s==='vf'||s==='xy')){
  const y=s==='ek'?.96:k+.054;
  rect(s==='ek'?.82:.90,y-.014,.994,y+.014,s==='xy'?dark:color(.13));
  rect(s==='ek'?.85:.944,y-.07,s==='ek'?.87:.955,y,color(-.34));
 }
 for(const {x,y,rx,ry} of wheels){
  light(x,y,rx*1.09,ry*1.085,'#05080d','#161b22',2);
  ctx.beginPath();ctx.ellipse(x,y,rx*1.1,ry*1.1,0,Math.PI,Math.PI*2);
  ctx.lineWidth=2;ctx.strokeStyle=color(.42);ctx.stroke();
 }
}
function rolling(ctx,p,lane){
 for(const w of p.wheels){
  const {x,y,rx,ry,key}=w;
  const sign=lane?.laneId==='right'?-1:1;
  const angle=(lane?.wheelRotation?.[key]??0)*sign;
  if(p.reverse){
   const width=ry*.54;
   const g=ctx.createLinearGradient(0,y-ry,0,y+ry);
   g.addColorStop(0,'#040509');g.addColorStop(.7,'#181b22');g.addColorStop(1,'#08090c');
   ctx.fillStyle=g;ctx.fillRect(x-(sign>0?width:0),y-ry*.55,width,ry*1.55);
   ctx.fillStyle='#383c43';
   if(lane.wheelContacts?.[key]?.treadPattern!=='slick')
    for(let i=0;i<9;i++)ctx.fillRect(x-(sign>0?width:0),y+ry*(i+((angle%1)+1)%1)/9,width,1.2);
  }
  drawStockWheel(ctx,x,y,rx,ry,angle,lane?.wheelAngularSpeed?.[key]??0,sign);
 }
}
export function garageCar(c){
 const body=canvas(635,310),p=project(c,'profile');
 drawPanels(body.getContext('2d'),c,p);
 return {...c,body,axles:p.wheels.map(w=>[w.x,w.y]),diameter:2*p.wheels[0].ry,scale:c.chassis.dimensionsM.length/4.96};
}
export function preview(cv,c,lot=false){
 const ctx=cv.getContext('2d'),p=project(c,'showroom');
 const scale=Math.min(cv.width/1040,cv.height/500);
 ctx.clearRect(0,0,cv.width,cv.height);ctx.save();
 ctx.translate((cv.width-1040*scale)/2,(cv.height-500*scale)/2);ctx.scale(scale,scale);
 if(lot){
  ctx.save();ctx.translate(509,416);ctx.scale(1,.113);
  const g=ctx.createRadialGradient(0,0,10,0,0,493);g.addColorStop(0,'#000c');g.addColorStop(1,'#0000');
  ctx.fillStyle=g;ctx.fillRect(-500,-500,1000,1000);ctx.restore();
 }
 drawPanels(ctx,c,p);rolling(ctx,p);ctx.restore();
}
export function racePose(c,view,lane){
 const right=lane==='right',p=project(c,view,right),[f,r]=p.wheels,sign=right?-1:1;
 const [ax,ay]=p.point(r.u,0,.92);
 const t=[[ax,ay,r.ry*.32,right?'rearRight':'rearLeft'],[r.x-sign*r.ry*.25,r.y+r.ry,r.ry*.45,r.key],[f.x-sign*f.ry*.22,f.y+f.ry,f.ry*.39,f.key]];
 const geometry={width:1010,height:p.tall,anchorX:(t[0][0]+t[1][0])/2,anchorY:ay,t};
 const pose={geometry};
 let body,lastPlate;
 pose.render=(ctx,state)=>{
  if(!body||lastPlate!==state.plate){
   body=canvas(1086,724);lastPlate=state.plate;
   const b=body.getContext('2d');drawPanels(b,{...c,plate:lastPlate},p);
   b.globalCompositeOperation='source-atop';b.fillStyle='#0b1c363a';b.fillRect(0,0,1086,724);
  }
  ctx.drawImage(body,0,0);
  // The outside rear tyre is visible under the bumper at the low camera.
  const w=r.ry*.72;
  const tread=ctx.createLinearGradient(ax-w/2,0,ax+w/2,0);
  tread.addColorStop(0,'#10141a');tread.addColorStop(.33,'#292d32');tread.addColorStop(1,'#07090d');
  ctx.fillStyle=tread;ctx.beginPath();ctx.roundRect(ax-w/2,ay-r.ry*.45,w,r.ry*.45,8);ctx.fill();
  rolling(ctx,p,state);
 };
 return pose;
}
