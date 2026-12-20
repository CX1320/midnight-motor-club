// Per-shell measurements. Side cowl and nose x, lot cowl and nose centres,
// projected transverse vector. Do not derive these from tyre diameter.
const planes={
 '01':[442,568,557,207,810,315,359,-15],
 '02':[436,595,554,194,781,282,364,-15],
 '03':[451,578,572,210,799,334,353,-15],
 '04':[432,587,564,233,784,336,348,-15],
 '05':[443,580,577,202,812,287,346,-8],
 '06':[445,582,580,181,817,295,366,-15],
 '07':[435,582,552,186,797,295,374,-31],
 '08':[423,598,552,181,789,277,372,-10],
 '09':[420,587,528,153,789,228,379,-13],
 '10':[426,592,539,202,789,282,369,-21],
 '11':[417,583,533,174,784,254,379,-28],
 '12':[430,593,552,166,807,256,361,-26],
 '13':[423,579,559,202,776,282,335,-8],
 '14':[440,582,580,217,794,308,335,-10],
 '15':[443,583,588,181,804,279,341,-13],
 '16':[448,580,590,189,802,295,328,-10],
 '17':[446,584,572,168,794,285,356,-15],
};
// In each low lane, projected centre of the engine bay in the source atlas.
const low={
 '01':[705,761,834,763],
 '02':[688,773,834,764],
 '03':[675,794,848,787],
 '04':[705,745,829,749],
 '05':[705,757,825,759],
 '06':[696,785,822,766],
 '07':[712,775,825,777],
 '08':[702,794,825,787],
 '09':[703,742,829,740],
 '10':[715,775,818,761],
 '11':[696,789,832,792],
 '12':[705,742,827,737],
 '13':[691,685,832,780],
 '14':[675,790,841,770],
 '15':[693,771,834,777],
 '16':[696,780,839,785],
 '17':[665,782,860,785],
};
export function hoodPlane(id,view,right,top){
 const [rear,front,x,y,u,v,w,h]=planes[id];
 if(view==='side'){
  // Sample clear sheet metal either side of any original shaker or mirror.
  const a=top(rear+7),b=top(front-9),len=front-rear;
  return {unit:Math.min(47,len*.30),at:(depth,lateral=0)=>{
   const px=rear+len*depth,py=a+(b-a)*(px-rear-7)/(len-16);
   const edge=top(px);
   return [px,Math.max(edge,py-6)+1-lateral*2];
  }};
 }
 if(view==='lot')return {unit:w*.269,at:(depth,lateral=0)=>[
  x+(u-x)*depth+w*lateral,y+(v-y)*depth+h*lateral-9*Math.sin(depth*Math.PI)+Math.abs(lateral)*9]};
 const [px,py]=low[id].slice(right?2:0);
 const sign=right?-1:1;
 // In the low camera, the far bank projects towards the cabin.
 // Keep the outer foot inside the guard and sink the base behind its lip.
 return {unit:48,at:(depth,lateral=0,radius=7)=>{
  let tx=px+sign*((depth-.48)*48-lateral*54-12);
  const level=py+(depth-.48)*29-lateral*19;
  for(let i=0;i<60&&top(tx+sign*radius)>level+14;i++)tx-=sign;
  return [tx,Math.max(level,top(tx+sign*radius)+2)];
 }};
}
