// Original fictional catalogue. Prices are playable economy values; physical
// parameters are estimated characteristics, not retail specifications.
export const SHOPS=Object.freeze({rookline:'Rookline Performance',vanta:'Vanta Torque Supply',overpass:'Overpass Speedworks'});
export const FAMILIES=Object.freeze({
 intake:{category:'Intake & boost',type:'Intake manifolds',price:85,slot:'intake',trans:['manual','automatic']},
 exhaust:{category:'Exhaust & cooling',type:'Headers',price:110,slot:'exhaust',trans:['manual','automatic']},
 cam:{category:'Engine',type:'Camshafts',price:160,slot:'cam',trans:['manual','automatic']},
 clutch:{category:'Drivetrain',type:'Clutches',price:130,slot:'coupler',trans:['manual']},
 converter:{category:'Drivetrain',type:'Torque converters',price:230,slot:'coupler',trans:['automatic']},
 diff:{category:'Drivetrain',type:'Differentials',price:240,slot:'diff',trans:['manual','automatic']},
 tyres:{category:'Wheels & tyres',type:'Drag tyres',price:145,slot:'tyres',trans:['manual','automatic']},
 pads:{category:'Suspension & brakes',type:'Pads',price:70,slot:'brake-pads',trans:['manual','automatic']}
});
const brands=['Bravex','Veltrix','Korrin','Nexholt','Tavrek','Rivane'];
const shops=Object.keys(SHOPS);
const models=['01','02','03'];
// Intentionally different ranking per component and platform. Neither the
// brand nor the sticker price conveys a universal performance level.
const permutations=[[4,0,5,2,1,3],[1,5,2,0,4,3],[3,1,0,4,5,2],[0,3,4,1,2,5],[5,2,1,4,0,3],[2,4,3,5,1,0],[1,3,5,0,2,4],[4,2,0,3,5,1]];
const scale=(q,a,b)=>a+(b-a)*q/5;
const round=n=>Math.round(n*1000)/1000;
function characteristic(f,q,b,m){
 switch(f){
 case 'intake':return {low:round(scale(q,.94,1.025)),high:round(scale(q,.995,1.075))};
 case 'exhaust':return {low:round(scale(q,.94,1.015)),high:round(scale(q,1.005,1.085))};
 case 'cam':return {low:round(scale(q,.86,.995)),high:round(scale(q,1.015,1.15))};
 case 'clutch':return {clamp:round(scale(q,.92,1.65)),heat:round(scale(q,.95,1.55))};
 case 'converter':return {stall:round(scale(q,.94,1.26)),multiplication:round(scale((q+b)%6,.97,1.12))};
 case 'diff':return {ratio:round([.91,1.04,1.07,1.10,1.13,1.19][q]),efficiency:round(scale((q+m)%6,.95,1.005))};
 case 'tyres':return {grip:round(scale(q,.94,1.32)),wear:round(scale((q+b)%6,.75,1.4))};
 case 'pads':return {braking:round(scale(q,.92,1.22)),fade:Math.round(scale(q,0,100))};
 }
}
export const CATALOG=Object.freeze(Object.entries(FAMILIES).flatMap(([family,f],i)=>models.flatMap((model,m)=>brands.map((brand,b)=>{
 const q=permutations[i][(b+m*2)%6],price=Math.round(f.price*[1.08,.92,1.18,.86,1.02,.97][(b+2*i+m)%6]/5)*5;
 const id=family+'-'+model+'-'+brand.toLowerCase()+'-r1';
 return Object.freeze({id,partId:id,revision:'r1',enabled:true,brand,shopId:shops[b%3],family,slot:f.slot,name:brand+' '+f.type,category:f.category,type:f.type,
 price,initialCondition:100,minimumRep:0,fitmentModelIds:[model],fitmentTransmissions:f.trans,physics:characteristic(family,q,b,m)});
}))));
export const CATALOG_BY_ID=new Map(CATALOG.map(p=>[p.id,p]));
export function fits(part,model,transmission){return !!part&&part.fitmentModelIds.includes(model)&&part.fitmentTransmissions.includes(transmission);}
export function pitPrice(price){return Math.ceil(price*11/10);}
export function trustedPart(id,model,transmission){const p=CATALOG_BY_ID.get(id);return fits(p,model,transmission)?p:null;}
export function resolveFitted(items,model,transmission){
 const out={};for(const item of items||[]){const p=trustedPart(item.catalogId,model,transmission);if(!p||out[p.slot]||!Number.isInteger(item.condition)||item.condition<0||item.condition>100)throw Error('Invalid fitted part');out[p.slot]={...p,condition:item.condition};}return out;
}
