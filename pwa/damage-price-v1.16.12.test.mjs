import assert from 'node:assert/strict';
import {damagePrice,replacementPlan} from './replacements-v1.16.12.mjs';
const FULL=1e8;
for(const [health,garage,mechanic] of [[0,500,600],[1,500,600],[25e6,375,450],[50e6,250,300],[90e6,50,60],[FULL-1,1,2]]){
 const ctx={modelId:'01',engine:'stock',transmission:'automatic',plate:'TST-001',work:{},fitted:[],rows:[{slot:'tyres',key:'tyres',health}]};
 assert.equal(replacementPlan(ctx,[],{},'garage')[0].total,garage);
 assert.equal(replacementPlan(ctx,[],{},true)[0].total,mechanic);
}
assert.equal(damagePrice(500,FULL),0);
for(const health of [-1,Infinity,NaN,FULL+1])assert.throws(()=>damagePrice(500,health));
console.log('Damage pricing, full failure, rounding, labour and invalid health passed.');
