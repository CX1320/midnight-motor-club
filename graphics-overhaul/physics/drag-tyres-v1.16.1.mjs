// Nominal inch designations. The class, game prices, mass and grip are MMC tuning.
const radial=[
 [24,9.5,15,7],[26,9.5,15,7],[26,11.5,15,8.5],[27,10.5,15,8],[28,11.5,15,8.5],
 [28,12.5,15,9.5],[30,12.5,15,9.5],[30,13.5,15,9.5]
];
const slick=[
 [24.5,8,13,7],[24.5,8,15,8],[24.5,9,15,9],[26,8,15,8],[26,8.5,15,8],[26,9,15,8],[26,10,15,9],
 [28,9,15,8],[28,10,15,8],[28,10,16,10],[28,10.5,15,10],[28,10,17,8],[28,10,18,10],
 [29,9,15,8],[29,10,15,8],[29,11,15,10],[29,12,15,10],[29.5,10.5,15,10],[30,9,15,8],
 [30,10.5,15,10],[30.5,10.5,15,12],[31,14,15,12],[32,12,15,12],[32,13,15,12],[32,14,15,14]
];
export function dragTyres(template){
 return [radial,slick].flatMap((range,index)=>range.map(([diameterIn,width,rimIn,rimWidthIn])=>{
  const street=index===0,big=width>(street?11.5:10.5),dragUse=street?'Street':'Track';
  const brand=street?'Mickey Thompson':'Hoosier',line=street?(width===13.5?'ET Street R':'ET Street S/S'):'Drag Slick';
  const size=diameterIn+' × '+width+(street?' R':'-')+rimIn;
  const id=['cs161',template.fitmentModelIds[0],street?'mt':'hoo',diameterIn*10,width*10,rimIn].join('-');
  const type=big?'Big Tyre':'Small Tyre',clearance=big?'big':'mini';
  return {...template,id,partId:id,revision:'cs161',brand,line,dragUse,size,type,clearance,csSize:true,componentType:'tyres',
   widthMm:Math.round(width*25.4),diameterIn,rimIn,rimWidthIn,treadPattern:street?'drag-radial':'slick',
   price:Math.round(1750+(diameterIn-24)*85+(width-8)*120+(street?0:260)),
   massDelta:Math.round(((diameterIn-24)*.45+(width-8)*.8)*10)/10,
   name:brand+' · '+size+' · '+dragUse,
   description:line+' · '+(street?'Street grip':'Prepped strip grip')+'. '+rimWidthIn+'″ drag rims + skinnies (AWD matched). '+(big?'Big':'Mini or big')+' tubs.',
   physics:street?{grip:1.21,prep:1.05,wear:1.23}:{grip:1.05,prep:1.42,wear:1.46}};
 }));
}
