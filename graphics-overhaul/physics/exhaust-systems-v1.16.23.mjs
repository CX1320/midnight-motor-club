// Routes are intrinsic to the SKU. Keep the same stock, condition and tote
// identity when upgrading a save. These are game tuning values relative
// to the individual header's existing collector and primary calibration.
export const systems={
 standard:{label:'Standard rear',note:'Follows the original rear outlet.',kg:0,low:1,high:1,heat:0},
 hood:{label:'Bonnet exit',note:'Short vertical outlet through the bonnet.',kg:-3,low:.984,high:1.009,heat:-12},
 bumper:{label:'Front bumper',note:'A short dump through the front bumper.',kg:-2.5,low:.991,high:1.006,heat:-9},
 front:{label:'Behind front wheel',note:'A tucked side outlet just behind the front tyre.',kg:-2,low:1.005,high:1.002,heat:-6},
 zoomies:{label:'Zoomies',note:'Individual pipes swept out along the sills.',kg:-3.5,low:.978,high:1.012,heat:-15},
 horns:{label:'Bull horns',note:'Swept upwards just ahead of the rear tyres.',kg:-1,low:1.008,high:1.004,heat:-4}
};
export function exhaustSystem(p){
 if(p.slot!=='exhaust')return p;
 const exit=p.factory?'standard':({overpass:p.brand==='Korrin'?'hood':'bumper',vanta:'front',rookline:'zoomies',raceworks:'horns'})[p.shopId]??'standard';
 const item=systems[exit],physics={...p.physics};
 if(!p.factory){
  physics.low=(physics.low??1)*item.low;
  physics.high=(physics.high??1)*item.high;
 }
 return {...p,exit,physics,massDelta:(p.massDelta??0)+item.kg,
  name:item.label+' · '+p.name.replace(/ · Headers$/,'').replace(/headers/i,'exhaust'),
  description:item.note+' '+(p.description??'')};
}
