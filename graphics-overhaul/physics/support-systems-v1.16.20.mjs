// Game estimates. Serviceable systems are separate from the long block.
export const support={
 rings:['Piston rings',165],valves:['Valves',275],oilPump:['Oil pump',320],waterPump:['Water pump',210],thermostat:['Thermostat',65],
 fuelPump:['Fuel pump',390],battery:['Battery',180],alternator:['Alternator',420],
 boostHose:['Boost hose',85],blowerBelt:['Blower belt',120],tailshaft:['Tailshaft',850]
};
export function supportSlots(kind,front){
 return Object.keys(support).filter(k=>k==='tailshaft'?!front:k==='blowerBelt'?kind==='supercharger':k==='boostHose'?kind==='turbo'||kind==='supercharger':true);
}
export function deficit(health,key){
 return Math.max(0,1-(health?.[key]??1)/.65);
}
export function supply(env,health,throttle){
 const oil=deficit(health,'oilPump'),electric=deficit(health,'alternator');
 const voltage=1-electric*(.25+.75*deficit(health,'battery'));
 const lean=deficit(health,'fuelPump')*throttle**2;
 env.oilFilm*=1-oil;
 env.combustionEfficiency*=voltage*(1-lean*.83);
 env.knock=Math.min(1,env.knock+lean*.55);
 return env;
}
export function ancillaryStress(set,slots,health,{speed,pressure,heat,boost,torque,oil,low}){
 for(const key of slots){
  const loss=deficit(health,key);
  let load;
  switch(key){
   case 'rings':case 'valves':continue;
   case 'oilPump':load=speed*(.55+.55*oil);break;
   case 'waterPump':load=speed*(.33+.4*low)+.28*heat;break;
   case 'thermostat':load=heat*.65;break;
   case 'fuelPump':load=.22*speed+.39*Math.min(1.35,pressure);break;
   case 'battery':load=speed*(.16+.73*deficit(health,'alternator'));break;
   case 'alternator':load=speed*(.39+.38*deficit(health,'battery'));break;
   case 'boostHose':load=.76*boost;break;
   case 'blowerBelt':load=.39*speed+.37*boost;break;
   case 'tailshaft':load=torque;break;
  }
  set(key,load+loss*.96*Math.min(1,speed*1.5));
 }
}

// Resolve each impact once. A damaged neighbour can absorb the shock,
// take permanent damage, or reach its own limit and pass the shock on.
const impacts={
 oilPump:{bearings:.46,rings:.28,cams:.25},rings:{block:.36,pistons:.41,rods:.25},
 bearings:{crankshaft:.44},rods:{crankshaft:.36,block:.49},
 pistons:{rings:.53,valves:.52,block:.28},valves:{pistons:.32,'cylinder-head':.57},
 'valve-springs':{valves:.49,cams:.2},valvetrain:{valves:.48},
 'cylinder-head':{headGasket:.45,valves:.23},headGasket:{'cylinder-head':.26},
 waterPump:{'engine-cooling':.25},thermostat:{radiator:.18},
 tailshaft:{diff:.36,gearbox:.28,chassis:.18},diff:{tailshaft:.37},
 gearbox:{coupler:.27,tailshaft:.22},coupler:{gearbox:.25},
 blowerBelt:{induction:.2},induction:{boostHose:.21}
};
export function propagate(levels,health,rpmLoad,slots){
 const queue=Object.keys(levels).filter(key=>levels[key]>=1),hits={};
 const speed=Math.max(0,Math.min(1.2,rpmLoad));
 for(const source of queue){
  for(const [key,force] of Object.entries(impacts[source]??{})){
   if(levels[key]==null||levels[key]>=1||(support[key]&&!slots.includes(key)))continue;
   const impulse=force*speed*(2-(health[key]??1));
   hits[key]=(hits[key]??0)+impulse*.28;
   levels[key]=Math.min(1,levels[key]+impulse);
   if(levels[key]>=1)queue.push(key);
  }
 }
 return hits;
}
