import {allCars} from './showroom-v1.16.2.mjs';
import {parking} from './vehicle-mounts-v1.16.2.mjs';

// The five parking spaces, tyres and painted boundaries live on one 2172 × 724 plane.
export const lot={width:2172,height:724,first:360,pitch:363,frontY:528,tagY:561};
export const boundaryX=(j,y)=>lot.first+(j-.5)*lot.pitch+(y-492)*2.55;
// Horizontal shell bounds in 1024 px source frames, excluding transparent margins.
// New art defaults to a full frame until both edges are measured.
const edges={
 '17':[44,1007],
 '01':[33,989],'02':[30,995],'03':[33,991],'04':[14,1011],
 '05':[31,994],'06':[16,1007],'07':[31,1000],'08':[29,994],
 '09':[17,1006],'10':[21,1007],'11':[22,1002],'12':[26,997],
 '13':[22,1004],'14':[24,993],'15':[36,986],'16':[19,1004]
};
// More precise external dimensions for the X3 hatch and FG XR6 Turbo sedan.
// Keep simulation dimensions and existing race records unchanged.
const measured={'03':{length:4.103,width:1.620},'15':{length:4.970,width:1.868}};
const dimensions=new Map(allCars.map(c=>[c.id,measured[c.id]??c.chassis.dimensionsM]));
// Three-quarter view at ~32 degrees. A full-size sedan fills 90% of the bay pitch.
// Scale both axes together and park every near front tyre on the same stop line.
export function bayPosition(id,index){
 const {length,width}=dimensions.get(id),[left,right]=edges[id]??[0,1023];
 const span=(length*.53+width*.848)*lot.pitch*.90/(4.97*.53+1.868*.848);
 const scale=span/(right-left+1),front=parking[id][2],contact=front[1]+front[3];
 const x=lot.first+index*lot.pitch+(512-(left+right+1)/2)*scale;
 return {x,width:1024*scale,y:lot.frontY,contact:contact/608,
  label:(lot.tagY-lot.frontY+contact*scale)/(608*scale)};
}
