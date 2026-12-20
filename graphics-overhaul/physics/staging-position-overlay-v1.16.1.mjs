// Shared racing HUD. Displays the actual measured simulated tyre footprint
// and optical staging shadows; no change to the beam or timekeeping rules.
const FRONT=['frontLeft','frontRight'];
const finite=Number.isFinite;
const validPatch=g=>g&&finite(g.centerM)&&finite(g.footprint?.meanLengthM)&&finite(g.footprint?.effectiveWidthM)&&g.footprint.meanLengthM>0&&g.footprint.effectiveWidthM>0;
const validShadow=s=>s&&finite(s.leadingM)&&finite(s.trailingM)&&s.leadingM>s.trailingM;
const mod=(x,n)=>((x%n)+n)%n;
const line=(ctx,x1,y1,x2,y2)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
function text(ctx,value,x,y,size=11,color='#cfdfeb',align='left'){
 ctx.font='700 '+size+'px Arial,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(value,x,y);
}
// Both tyre channels share the same longitudinal scale and fixed track
// beam locations. Their transverse spacing is schematic to keep this HUD
// compact; each footprint's width AND length have the same metric scale.
export function stagingOverlayLayout(lane,w,h){
 if(!lane?.stagingPopup||!finite(lane.preStageM)||!finite(lane.stageM)||lane.stageM<=lane.preStageM)return null;
 const panelW=186,panelH=226,x=9,y=h-198-(lane.engineRunning===false?27:9)-panelH;
 const top=y+29,bottom=y+panelH-20,plotHeight=bottom-top;
 const channelX=[x+47,x+100],plotRight=x+127;
 let min=lane.preStageM-.45,max=lane.stageM+.22,maxAcross=0;
 const records=FRONT.map(key=>{
  const g=lane.geometry?.[key];if(!g||!finite(g.centerM))return null;
  const angle=finite(g.headingRad)?g.headingRad:0,patch=validPatch(g)?g.footprint:null,shadow=validShadow(g.beamShadow)?g.beamShadow:null;
  if(patch){
   const forward=(Math.abs(Math.cos(angle))*patch.meanLengthM+Math.abs(Math.sin(angle))*patch.effectiveWidthM)/2;
   const across=Math.abs(Math.cos(angle))*patch.effectiveWidthM+Math.abs(Math.sin(angle))*patch.meanLengthM;
   maxAcross=Math.max(maxAcross,across);
   min=Math.min(min,g.centerM-forward-.035);max=Math.max(max,g.centerM+forward+.035);
  }
  if(shadow){min=Math.min(min,shadow.trailingM-.035);max=Math.max(max,shadow.leadingM+.035);}
  return {key,g,angle,patch,shadow};
 });
 const scale=Math.min(plotHeight/(max-min),maxAcross>0?48/maxAcross:Infinity);
 const used=scale*(max-min),extra=(plotHeight-used)/2;
 const at=z=>top+extra+(max-z)*scale;
 return {x,y,w:panelW,h:panelH,top,bottom,plotRight,channelX,scale,stageY:at(lane.stageM),preStageY:at(lane.preStageM),
  wheels:records.map((rec,i)=>rec&&{key:rec.key,x:channelX[i],y:at(rec.g.centerM),angle:rec.angle,
   treadPattern:rec.g.treadPattern,patch:rec.patch?{width:rec.patch.effectiveWidthM*scale,height:rec.patch.meanLengthM*scale}:null,
   shadow:rec.shadow?{top:at(rec.shadow.leadingM),bottom:at(rec.shadow.trailingM)}:null})};
}
// Representative patterns for the tyre classes in the fitted build, rather
// than claiming undocumented brand-specific mould designs. True slicks
// have no grooves. Pattern drawing is clipped to the real footprint.
export function drawContactTread(ctx,pattern,width,height,rotation=0,radiusM=.3,scale=1){
 if(!(width>0&&height>0))return;
 ctx.save();ctx.beginPath();ctx.rect(-width/2,-height/2,width,height);ctx.clip();
 ctx.fillStyle='#e4e8e9';ctx.fillRect(-width/2,-height/2,width,height);
 const style=pattern==='slick'||pattern==='drag-slick'||pattern==='big-slick'?'slick':pattern==='drag-radial'||pattern==='drag'?'drag':'street';
 if(style!=='slick'){
  ctx.strokeStyle='#3c4a56';ctx.lineWidth=Math.max(.65,width*.062);
  const grooves=style==='street'?[-.26,0,.26]:[-.34,.34];
  for(const f of grooves)line(ctx,f*width,-height/2,f*width,height/2);
  const pitch=Math.max(3.5,(style==='street'?.045:.075)*scale);
  // Repeat the tread using actual rotating rim distance at this wheel.
  const phase=mod((finite(rotation)?rotation:0)*(finite(radiusM)?radiusM:.3)*scale,pitch);
  for(let p=-height/2-pitch+phase;p<height/2+pitch;p+=pitch){
   if(style==='street'){
    line(ctx,-width/2,p,-.26*width,p+.29*pitch);
    line(ctx,-.26*width,p+.29*pitch,-.03*width,p+.08*pitch);
    line(ctx,width/2,p,.26*width,p+.29*pitch);
    line(ctx,.26*width,p+.29*pitch,.03*width,p+.08*pitch);
   }else{
    line(ctx,-width/2,p,-.20*width,p+.45*pitch);
    line(ctx,width/2,p,.20*width,p+.45*pitch);
   }
  }
 }
 ctx.restore();
}
export function drawStagingPositionOverlay(ctx,lane,w,h){
 const l=stagingOverlayLayout(lane,w,h);if(!l)return;
 const {x,y,top,bottom,plotRight}=l;
 ctx.save();
 ctx.fillStyle='rgba(12,23,36,.9)';ctx.fillRect(x,y,l.w,l.h);ctx.strokeStyle='#8099ac';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,l.w-1,l.h-1);
 text(ctx,lane.needsClutch?'PRESS CLUTCH':'STAGING BEAMS',x+9,y+17,11);
 const seconds=lane.tree?.startStagingSeconds??lane.tree?.stagingSeconds;
 if(finite(seconds))text(ctx,Math.ceil(seconds)+'s',x+l.w-8,y+17,14,'#f9ce7a','right');
 for(const px of l.channelX){ctx.strokeStyle='#364d60';ctx.lineWidth=.7;line(ctx,px,top,px,bottom);}
 // The pale outline uses the exact leading/trailing edges passed to the
 // timing state machine; it can be wider longitudinally than road contact.
 for(const wheel of l.wheels){
  if(!wheel)continue;
  const g=lane.geometry[wheel.key],shadow=wheel.shadow;
  if(shadow){
   const width=Math.max(1,(wheel.patch?.width??.15*l.scale)+5);
   ctx.fillStyle='rgba(173,190,202,.16)';ctx.fillRect(wheel.x-width/2,shadow.top,width,shadow.bottom-shadow.top);
   ctx.strokeStyle='#c6d1d8';ctx.lineWidth=1.1;ctx.strokeRect(wheel.x-width/2,shadow.top,width,shadow.bottom-shadow.top);
  }
  if(wheel.patch){
   ctx.save();ctx.translate(wheel.x,wheel.y);ctx.rotate(wheel.angle);
   drawContactTread(ctx,wheel.treadPattern,wheel.patch.width,wheel.patch.height,lane.wheelRotation?.[wheel.key],g.radiusM,l.scale);
   ctx.restore();
  }
 }
 // Horizontal beams are painted above the footprint so the exact crossing
 // is always visible. Forward movement is from bottom towards the top.
 for(const [z,label,lit] of [[l.stageY,'STAGE',lane.tree?.stage],[l.preStageY,'PRE',lane.tree?.preStage]]){
  ctx.strokeStyle=lit?'#ffdc71':'#b38c45';ctx.lineWidth=lit?2.1:1.2;line(ctx,x+10,z,plotRight,z);
  text(ctx,label,plotRight+5,z+3,10,lit?'#ffe8a0':'#adbfc9');
 }
 text(ctx,'L',l.channelX[0],bottom+13,10,'#b7c9d7','center');text(ctx,'R',l.channelX[1],bottom+13,10,'#b7c9d7','center');
 ctx.restore();
}
