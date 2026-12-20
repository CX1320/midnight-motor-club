import assert from 'node:assert/strict';
import {lot,bayPosition,boundaryX} from './parking-scale-v1.16.6.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {parking} from './vehicle-mounts-v1.16.6.mjs';

for(const id of modelIds){
 for(let bay=0;bay<5;bay++){
  const {x,y,width,contact,label}=bayPosition(id,bay),scale=width/1024;
  const top=y-contact*608*scale;
  assert(Math.abs(top+label*608*scale-lot.tagY)<1e-6);
  const centre=lot.first+lot.pitch*bay;
  assert(Math.abs(x-centre)+width/2<lot.pitch/2,id+' canvas stays inside its column');
  assert(top>0&&top+608*scale<lot.tagY,id+' clears the driver label');
  for(const [cx,cy,rx,ry] of parking[id].slice(2,5)){
   const tyreX=x+(cx-512)*scale,tyreY=top+(cy+ry)*scale;
   assert(tyreX-rx*scale>boundaryX(bay,tyreY)+6,id+' inside left line');
   assert(tyreX+rx*scale<boundaryX(bay+1,tyreY)-6,id+' inside right line');
  }
 }
}
// Compare the actual painted body widths, excluding the source frame padding.
const ratio=bayPosition('15',1).width*951/(bayPosition('03',2).width*959);
assert(ratio>1.18&&ratio<1.20);
assert(bayPosition('12',0).width<bayPosition('03',0).width);
console.log(modelIds.length*5+' bay positions checked. FG / Excel projected width ratio '+ratio.toFixed(3));
