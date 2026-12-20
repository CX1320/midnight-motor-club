import assert from 'node:assert/strict';
import {powerAdders} from './power-adder-catalog-v1.16.0.mjs';
import {shopPieces} from './kit-shelves-v1.16.1.mjs';
import {allKits,piecesFor,allPieces} from './kit-pieces-v1.16.1.mjs';
import {classifyInventoryPart} from './part-catalog.mjs';

const usage=new Map();
for(const kit of allKits){
 const pieces=piecesFor(kit);
 assert.equal(pieces.length,6,kit.id);
 assert.equal(new Set(pieces.map(p=>p.key)).size,pieces.length);
 assert.equal(pieces.reduce((sum,p)=>sum+p.price,0),kit.price,kit.id);
 assert.equal(piecesFor({catalogId:kit.id,id:'instance'}),pieces);
 for(const p of pieces){
  assert.match(p.key,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.equal(p,allPieces.get(p.key));
  assert.equal(p.fitmentModelId,kit.fitmentModelIds[0]);
  for(const key of ['shopId','adderKind','type','category'])assert.equal(p[key],kit[key]);
  assert.equal(classifyInventoryPart(p).toteId,'induction-fuel-exhaust');
  assert(p.name.length>2&&p.name.length<=(kit.requiredMotor?48:32),p.name);
  assert(Number.isSafeInteger(p.price)&&p.price>0);
  usage.set(p.key,(usage.get(p.key)??0)+1);
 }
 const [unit]=pieces;
 assert.equal(pieces.filter(p=>p.bottle).length,kit.adderKind==='nitrous'?1:0);
 const shelf=shopPieces(kit.shopId,kit.fitmentModelIds[0],[],kit.requiredMotor);
 assert(shelf.some(p=>p.kitId===kit.id&&p.kitLead));
 for(const part of pieces){
  const entry=shelf.find(p=>p.pieceKey===part.key);
  assert(entry?.type&&entry.group&&entry.category,kit.id+' / '+part.name);
  const order=allKits.find(k=>k.id===entry.kitId);
  assert.equal(order.requiredMotor,kit.requiredMotor);
  assert(piecesFor(order).includes(part));
 }
 if(kit.requiredMotor){
  assert(kit.pieceSpecs.every((r,i)=>r[2]===pieces[i].price));
  assert(!shopPieces(kit.shopId,kit.fitmentModelIds[0],[]).some(p=>p.kitId===kit.id));
 }else if(kit.adderKind==='turbo'){
  const [,frame,size]=kit.name.split(' · ');
  assert(unit.name.includes(frame)&&unit.name.includes(size));
 }else if(kit.adderKind==='supercharger'){
  assert(unit.name.includes(kit.name.split(' · ')[1].split(' ')[0]+' cc/rev'));
 }else{
  assert(unit.name.includes(kit.physics.shotHp+' hp'));
  assert(pieces.find(p=>p.bottle).name.includes(kit.physics.bottleLb+' lb'));
 }
}
assert.equal(usage.size,allPieces.size);
for(const kit of allKits){
 const pieces=piecesFor(kit);
 assert.equal(usage.get(pieces[0].key),1,kit.id);
 assert(pieces.some(p=>usage.get(p.key)>1),kit.id);
}
const find=(model,line)=>piecesFor(powerAdders.find(k=>k.line===line&&k.fitmentModelIds[0]===model));
for(const model of ['01','02','03']){
 const shots=['Flicker','Flashpoint','Bluebell','Bushfire'].map(line=>find(model,line));
 assert.equal(new Set(shots.map(ps=>ps.find(p=>p.bottle).key)).size,1);
 assert.equal(new Set(shots.map(ps=>ps[0].key)).size,4);
 assert.equal(shots[0][4].name.includes('plate'),model==='02');
 assert(shots[3][4].name.startsWith(model==='01'?'6 foggers':'4 foggers'));
 const drive=['Wallaby','Brolga','Wombat','Brumby'].map(line=>find(model,line));
 for(const i of [1,2,3,5])assert.equal(new Set(drive.map(ps=>ps[i].key)).size,4);
}
// The two G30 kits share the exhaust interface but require different
// compressor wheels and boost controls. An identical frame on a different
// chassis must not satisfy the fitment check.
const a=find('01','Tempest'),b=find('01','Monarch'),c=find('03','Tempest');
assert.equal(a[1],b[1]);assert.equal(a[2],b[2]);
assert.notEqual(a[0],b[0]);assert.notEqual(a[5],b[5]);
assert(!a.some(p=>c.includes(p)));
assert.deepEqual(piecesFor({id:'unknown'}),[]);
console.log(allKits.length+' kits, '+usage.size+' distinct components. Prices, fitment and bottle sharing passed.');
