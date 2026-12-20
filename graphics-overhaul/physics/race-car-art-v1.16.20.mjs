import {allCars} from './showroom-v1.16.3.mjs';
import {loadBodies,racePose} from './vehicle-art-v1.16.20.mjs';
export const raceModelDimensions=Object.freeze(Object.fromEntries(allCars.map(c=>[c.id,c.chassis.dimensionsM])));
export function racePoseGeometry(modelId,pose,lane){
 const car=allCars.find(c=>c.id===modelId);
 if(!car)throw Error('Unknown race art pose');
 return racePose(car,pose,lane).geometry;
}
export function tyreGeometry(sprite,lane){return lane&&sprite.contacts?sprite.contacts(lane):sprite.geometry}
export async function loadRaceCars(load){
 await loadBodies(allCars,load);
 return Object.fromEntries(allCars.map(c=>{
  const views={left:racePose(c,'close','left'),right:racePose(c,'close','right')};
  return [c.id,{close:views,far:views}];
 }));
}
export function drawRacePose(ctx,pose,lane){pose.render(ctx,lane)}
