// Vanta's naturally aspirated range. AUD per engine set, excluding labour.
// Baselines for the original motors, using the 4K-C family figure for the KE70.
// https://australiancar.reviews/review-holden-vx-calais-2000-02/
// https://xr793.com/wp-content/uploads/2025/06/1982-Toyota-Product-Specifications.pdf
// https://support.haltech.com/portal/en/kb/articles/alpha-engine-g4e-g4f
// Australian price anchors for L36 forgings and cams. Four-cylinder kits use
// comparable 4A-GE prices, adjusted for cylinder count and custom machining.
// Individual throttle prices use six- and four-cylinder EFI Hardware kits.
// Fictional fitments, mass changes and flow and fatigue curves are estimates.
// https://maceengineering.com.au/products/set-of-je-forged-pistons-and-rings-to-suit-holden-one-tonner-vy-ecotec-l36-38l-v6
// https://maceengineering.com.au/products/crow-cams-performance-camshaft-to-suit-holden-commodore-vs-vt-vx-vu-vy-ecotec-38l-v6
// https://www.spoolimports.com/forged-pistons-for-toyota-4age-20v-81-5-12-1-cp-pistons-sc7659
// https://golebysparts.au/products/kelford-cams-4a-ge-16v-camshafts
// https://www.efihardware.com/products/1750/pro-race-kit-6-cylinder-454340mm
// https://www.efihardware.com/products/2253/Zetec-4-cyl-Pro-Race-Kit-504845
const engines=[
 // Model, cylinders, compression, then pairs of kits.
 // Pistons [ratio, AUD, kg], cams [inlet duration at .050 in, lift mm, AUD,
 // kg, low, high], throttles [bore mm, runner mm, AUD, kg, low, high].
 ['01',6,9.4,
  [[10.8,1950,-.15],[11.5,2195,.12]],
  [[218,13.38,770,.08,.977,1.104],[232,14.05,975,.14,.838,1.161]],
  [[43,305,4150,.84,1.012,1.075],[48,220,4774,.48,.955,1.109]]],
 ['02',4,9.0,
  [[10.5,1375,-.09],[11.2,1620,.08]],
  [[215,10.15,495,.04,.971,1.096],[229,10.92,665,.07,.827,1.152]],
  [[35,300,2575,1.72,1.016,1.068],[40,210,3120,1.48,.951,1.098]]],
 ['03',4,10.0,
  [[11.3,1490,-.10],[12.0,1695,.06]],
  [[217,9.45,1080,.09,.985,1.092],[233,10.1,1285,.17,.852,1.154]],
  [[38,295,2640,.63,1.018,1.072],[42,205,3080,.39,.958,1.103]]]
];
const components={
 pistons:['Pistons','pistons','Engine'],
 cam:['Camshafts','cams','Engine'],
 intake:['Throttle bodies','intake','Intake & boost']
};
export const naParts=engines.flatMap(([model,count,stockCompression,pistons,cams,throttles])=>{
 const kit=(key,slot,line,spec,price,massDelta,physics,description)=>{
  const [type,componentType,category]=components[slot],id='mm11_vanta_'+model+'_'+key;
  return {id,partId:id,revision:'mm11',retail:true,factory:false,shopId:'vanta',brand:'Vanta',
   family:slot,slot,type,componentType,category,group:({cam:'Cylinder head',pistons:'Short block',intake:'Intake & exhaust'})[slot],line,name:'Vanta '+line+' · '+spec,
   enabled:true,initialCondition:100,fitmentModelIds:[model],fitmentTransmissions:['automatic','manual'],
   price,massDelta,physics,description};
 };
 return [
  ...pistons.map(([compression,price,kg],i)=>{
   const line=(i?'Crownfire H':'Squish H')+Math.round(compression*10);
   const strength=i?{limit:1.22,ultimate:1.31,fatigue:.73}:{limit:1.16,ultimate:1.22,fatigue:.77};
   return kit(i?'crownfire':'squish','pistons',line,compression.toFixed(1)+':1 pistons',price,kg,
    {...strength,compression,stockCompression},
    count+' forged '+(i?'2618 domed':'4032 relief-cut')+' pistons, rings and pins. Nominal static compression.');
  }),
  ...cams.map(([duration,lift,price,kg,low,high],i)=>
   kit(i?'riot':'lopecat','cam',(i?'Riot N':'Lopecat N')+duration,duration+'° '+(model==='03'?'camshafts':'camshaft'),
    price,kg,{low,high},(model==='03'?'Matched pair. ':'')+duration+'° inlet at 0.050″ · '+lift.toFixed(2)+' mm valve lift.')),
  ...throttles.map(([bore,length,price,kg,low,high],i)=>
   kit(i?'shrike':'chorus','intake',(i?'Shrike T':'Chorus T')+bore,bore+' mm throttle bodies',
    price,kg,{low,high},count+' individual throttles · '+length+' mm runners. Manifold and linkage included.'))
 ];
});
