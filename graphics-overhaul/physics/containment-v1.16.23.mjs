// A restraint limits secondary damage. The failed part still needs replacing.
export const devices={
 diaper:['Engine diaper',380,'all','Catches oil and fragments under the block.','blanket'],
 loop:['Tailshaft loop',165,'shaft','Keeps a broken shaft clear of the road.','shield'],
 straps:['Blower restraints',290,'blower','Tethers a loose blower to the engine.','blanket'],
 scatter:['Scatter shield',475,'all','Contains bellhousing fragments.','shield'],
 suppression:['Fire suppression',980,'all','Discharges on an engine bay fire.','extinguisher']
};
export function installedGuards(record){
 const result={},u=record?.upgrades??{};
 for(const [id,[,,,,part]] of Object.entries(devices)){
  const bundled=id==='diaper'&&u.safety>=1||id==='suppression'&&u.safety===2;
  result[id]=!!(u[id]||bundled)&&(record?.health?.[part]??1)>0;
 }
 return result;
}
export const protection={
 rodExit:'diaper',rods:'diaper',block:'diaper',fracture:'diaper',pan:'diaper',
 uni:'loop',centre:'loop',tailshaft:'loop',pulley:'straps',rotors:'straps',induction:'straps',
 gearbox:'scatter',coupler:'scatter',plate:'scatter',flywheel:'scatter',balloon:'scatter',planetary:'scatter',
 fireFuel:'suppression',fireOil:'suppression',fireEngine:'suppression'
};
export function faultCorner(car){
 const wheels=Object.entries(car.tyreStates??{});
 const failed=wheels.find(([,w])=>w.failed||w.condition===0);
 if(failed)return failed[0];
 return wheels.sort((a,b)=>a[1].condition-b[1].condition||b[1].treadTempC-a[1].treadTempC)[0]?.[0]??'rearRight';
}
