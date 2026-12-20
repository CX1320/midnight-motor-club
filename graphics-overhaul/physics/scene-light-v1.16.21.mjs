// Lens centres and half-widths in quarter-size left and right reference frames.
// Registered separately to retain asymmetric lights, badges and registration.
const lamps=[
 [[18,56,5,111,50,16],[86,52,16,174,57,5]],
 [[20,63,10,100,56,12],[96,62,13,164,63,10]],
 [[13,59,5,102,53,15],[84,55,15,180,60,5]],
 [[23,62,11,115,62,15],[92,62,14,171,62,9]],
 [[44,45,16,107,41,20],[89,43,16,169,49,6]],
 [[15,55,4,108,47,13],[100,53,13,179,58,4]],
 [[16,56,5,108,51,17],[88,55,13,177,59,5]],
 [[28,59,10,96,54,12],[106,57,10,174,59,7]],
 [[11,62,4,99,56,9],[100,61,8,180,63,4]],
 [[14,61,4,108,44,10],[85,50,10,179,57,4]],
 [[16,63,5,123,53,9],[95,56,7,179,62,4]],
 [[20,62,9,111,57,14],[98,62,14,171,63,10]],
 [[26,61,14,84,62,18],[120,59,15,175,61,9]],
 [[18,62,3,108,55,10],[90,58,9,175,61,4]],
 [[14,58,4,107,43,13],[105,49,13,178,59,4]],
 [[27,61,9,102,56,15],[83,52,11,174,56,5]],
 [[16,58,5,97,54,13],[98,54,12,178,60,5]]
];
export function tailLights(ctx,state,right,ox){
 const pressure=Math.min(1,Math.max(0,state.brakePedal||0));
 if(!pressure&&!state.street)return;
 const pair=lamps[Number(state.modelId)-1]?.[Number(right)];
 if(!pair)return;
 ctx.save();ctx.translate(ox,512);ctx.scale(4,4);
 for(const i of [0,3]){
  const [x,y,r]=pair.slice(i,i+3);
  ctx.save();ctx.translate(x,y);ctx.scale(r,Math.min(6,r*.78));
  const g=ctx.createRadialGradient(0,0,0,0,0,2.4);
  g.addColorStop(0,'#ff4a23');g.addColorStop(.30,'#ff0b05be');g.addColorStop(.42,'#ff10054b');g.addColorStop(.47,'#f9160635');g.addColorStop(.5,'#ef090033');g.addColorStop(.69,'#ff120813');g.addColorStop(1,'#ff150600');
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.17+.65*pressure;
  ctx.fillStyle=g;ctx.fillRect(-2.4,-2.4,4.8,4.8);ctx.restore();
 }
 ctx.restore();
}
// Bake fixed sky and overhead illumination onto the opaque shell only.
export function finishLight(ctx,place){
 const lot=place==='lot',road=place==='road';
 ctx.save();ctx.globalCompositeOperation='source-atop';
 const g=ctx.createLinearGradient(0,lot?40:65,0,lot?490:road?420:350);
 const colours=lot?['#051c3c63','#2d44605c','#221a216e','#090e19a3']:
  road?['#13244569','#19294349','#1d1b2444','#080c1c80']:
  ['#ffdda108','#fff5d82e','#eeb27704','#25151b31'];
 colours.forEach((c,i)=>g.addColorStop([0,.31,.53,1][i],c));
 ctx.fillStyle=g;ctx.fillRect(0,0,1024,512);
 if(lot){
  const pool=ctx.createLinearGradient(0,0,1000,0);
  for(const [t,c] of [[0,'#ffad4f45'],[.26,'#ffb24705'],[.7,'#ffb05b14'],[1,'#ffc6764e']])pool.addColorStop(t,c);
  ctx.fillStyle=pool;ctx.fillRect(0,0,1024,512);
 }
 ctx.restore();
}
