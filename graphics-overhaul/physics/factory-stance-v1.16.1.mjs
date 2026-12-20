import {byId} from './showroom-v1.16.1.mjs';
// Axle trim estimates from the wheel-free body references. Dimensions
// are in mm. The last ten numbers are measured lip offsets in percent
// of the local projected radius, rear/front for each independent view.
// Occluded far arches use the nearest unobstructed edge.
const trim={
 '01':[48,54, 19,23, 5,-2, 4,-4, -6,4, 8,8],
 '02':[45,55, 13,20, 4,-16, 2,-28, 2,5, 6,9],
 '03':[40,52, 15,20, 9,0, 5,3, 7,7, 9,17],
 '04':[40,55, 11,20, 2,8, 6,13, -2,8, 1,2],
 '05':[32,39, 14,25, 10,-8, 12,12, -4,11, 9,11],
 '06':[56,65, 18,23, 8,-2, 9,9, 7,7, 3,5],
 '07':[49,57, 12,18, 4,-3, 5,4, 2,7, 20,-3],
 '08':[39,45, 14,16, 5,-18, 4,-16, 8,4, -7,8],
 '09':[45,47, 18,14, 1,-12, 7,4, -14,7, 6,2],
 '10':[44,47, 16,18, 6,-10, -1,-3, 8,6, -25,-10],
 '11':[47,55, 17,20, -1,-21, 6,-29, -3,1, 20,3],
 '12':[43,49, 17,17, 7,-26, 0,-3, 2,5, 4,7],
 '13':[43,45, 19,15, 5,4, 7,4, -2,7, -2,-3],
 '14':[30,37, 19,32, 5,6, 3,8, 6,6, 0,-9],
 '15':[46,43, 5,14, 6,5, 7,11, 10,24, 1,5],
 '16':[44,50, 9,16, 7,-7, 4,-5, 7,7, 28,31]
};
const base={'01':[205,.65,15],'02':[155,.8,13],'03':[175,.7,13]};
export function stockFit(id){
 const e=byId[id]?.estimate;
 const [width,aspect,rim]=base[id]??[e.tyreWidth*1000,e.aspect,e.rimIn];
 const radius=width*aspect+rim*12.7;
 return {radius,width,rim:rim*12.7/radius,rearGap:trim[id][0],frontGap:trim[id][1]};
}
export function trimAt(id,view,axle){
 const f=stockFit(id),front=Number(axle==='front');
 const observed=trim[id][2+2*view+front]/100;
 const target=(front?f.frontGap:f.rearGap)/f.radius;
 // Foreshortened arches hide the outer shoulder. Do not lift the
 // whole shell to compensate for an obscured far edge.
 return Math.max(-.096,Math.min(.12,observed-target*(view===0?1:.68)));
}
