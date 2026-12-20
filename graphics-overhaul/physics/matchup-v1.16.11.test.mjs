import assert from 'node:assert/strict';
import {drivers} from './maccas-v1.16.11.mjs';
import {offer} from './offline-rep-v1.16.11.mjs';
import {sprint,difficulty} from './matchup-v1.16.7.mjs';
for(const [time,expected] of [[9.49,'Easy'],[9.5,'Close'],[10,'Close'],[10.5,'Close'],[10.51,'Hard'],[11.99,'Hard'],[12,'Impossible'],[13,'Impossible'],[null,'Unrated']]){
 assert.equal(difficulty(time,10),expected);
}
const car={modelId:'01',transmission:'automatic'},base=sprint(car);
const rivalTimes=drivers.map(n=>sprint(n.build));
assert(rivalTimes.every(t=>Number.isFinite(t)&&t>0));
assert.deepEqual(new Set(rivalTimes.map(t=>difficulty(base,t))),new Set(['Easy','Close','Hard','Impossible']));
const swapped=drivers.find(n=>n.modelId==='01'&&n.build.engineId==='hemi'&&n.build.transmission==='automatic').build;
const tuned=sprint(swapped);
assert(tuned<base);
assert(rivalTimes.some(t=>difficulty(base,t)!==difficulty(tuned,t)));
assert.notEqual(sprint({...car,work:{diffRatio:[411]}}),base);
assert.notEqual(sprint({...car,work:{tubs:1},upgrades:[{catalogId:'cs161-01-mt-260-95-15',condition:100}]}),base);
for(const [i,n] of drivers.entries()){
 const before=JSON.stringify(n.build),prize=offer(n);
 assert.equal(sprint(n.build),rivalTimes[i]);assert.equal(JSON.stringify(n.build),before);
 assert.equal(offer(n),prize);
}
console.log('Four difficulty bands, upgrade changes, repeatability, no wear or prize changes across '+drivers.length+' drivers.');
