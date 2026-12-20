import assert from 'node:assert/strict';
import {range,fits,CATALOG_BY_ID} from './workshop-catalog-v1.16.19.mjs';
import {supplier} from './progression-v1.16.19.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {plugOffer} from '../../pwa/ripco-v1.16.19.mjs';
import {inspectPlug,iridiumReturn} from '../../pwa/service-v1.16.19.mjs';
const sellers=['vanta','rookline','overpass','raceworks'];
let checked=0;
for(const id of modelIds)for(const box of ['automatic','manual']){
 const slots=new Map();
 for(const p of range){
  if(p.factory||!fits(p,id,box)||p.adderKind||p.modular)continue;
  assert.equal(CATALOG_BY_ID.get(p.id),p);
  const key=[p.requiredMotor??'stock',p.slot].join('/');
  if(!slots.has(key))slots.set(key,new Map());
  const stores=slots.get(key),shop=supplier(p);
  if(!stores.has(shop))stores.set(shop,new Set());
  stores.get(shop).add(JSON.stringify(p.physics));
 }
 for(const shop of sellers){
  for(const [key,stores] of slots){
   assert(stores.get(shop)?.size>=2,[id,box,shop,key].join(' '));checked++;
  }
  const a=plugOffer(id,{},shop),b=plugOffer(id,{},shop,true);
  assert.notEqual(a.price,b.price);
  assert(inspectPlug({stockId:iridiumReturn('TST-312',b.id,'test')}).endurance);
 }
}
console.log('Fitment checks across all four shops',checked,'new SKUs',range.filter(p=>p.house).length);
