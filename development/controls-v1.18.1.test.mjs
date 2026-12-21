import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {readDriver} from '../pwa/driving-v1.18.1.mjs';
import {driver,drive} from '../pwa/cockpit-v1.18.1.mjs';
import {licenceCoach} from '../graphics-overhaul/physics/licence-lesson-v1.18.1.mjs';

const get=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=get('pwa/input-v1.18.1.js');
// Execute the actual persisted binding migration without installing the browser listeners.
function config(previous,current){
 const storage={'mmc-controller-bindings-v1':previous,'mmc-controller-bindings-v2':current};
 const context={document:{getElementById:()=>null},localStorage:{getItem:k=>JSON.stringify(storage[k])??null}};
 runInNewContext(source.slice(0,source.indexOf('  const keybindDialog'))+'globalThis.out=JSON.stringify(bindings);})();',context);
 return JSON.parse(context.out);
}
const defaults={throttle:7,clutch:4,nitrous:5,handbrake:0,upshift:1,downshift:2,bump:8,pause:9,launch:3,manualBrake:6};
const legacy={...defaults,clutch:6,manualBrake:10,handbrake:4,launch:0,bump:3};
assert.deepEqual(config().race,defaults);
assert.deepEqual(config({race:legacy}).race,defaults);
assert.deepEqual(config({race:{...legacy,upshift:2,downshift:1}}).race,{...defaults,upshift:2,downshift:1});
const custom={...legacy,clutch:4,handbrake:6};
assert.deepEqual(config({race:custom}).race,custom);
assert.deepEqual(config(null,{race:legacy}).race,legacy);
assert.deepEqual(config(null,{race:{...legacy,upshift:2}}).race,defaults);
const read=(keys,race={},touch=[])=>readDriver(new Set(keys),new Map(touch.entries()),{race});
for(const [keys,expected] of [
 [['KeyW','KeyA'],{gas:1,steer:-1}],
 [['KeyS','KeyD'],{brake:1,steer:1}],
 [['ShiftLeft','KeyE'],{clutch:1,shift:1}],
 [['ShiftRight','KeyQ'],{clutch:1,shift:-1}],
 [['Space'],{hand:1,clutch:0}],
 [['ArrowUp','ArrowRight'],{gas:1,steer:1}]
])for(const [key,value] of Object.entries(expected))assert.equal(read(keys)[key],value);
assert.deepEqual(read([],{steer:-.38,manualBrake:.42,throttle:.63,handbrake:true,clutch:1,downshift:true,pause:true}),
 {gas:.63,brake:.42,hand:1,clutch:1,shift:-1,steer:-.38,menu:true});
assert.equal(read([],{},['Clutch','KeyE']).clutch,1);
const s=driver('Burnout','01');s.time=1;
const x=read(['KeyW','KeyD','KeyE']);
drive(s,1/60,x.gas,x.brake,x.steer,x.hand,x.clutch,x.shift);
assert.equal(s.gear,2);assert(s.steer>0);
assert.match(licenceCoach({myLane:'left',lanes:[{laneId:'left',engineRunning:false}]},'manual')[1],/Shift \/ LB/);
console.log('Input migration, shared keyboard, touch, controller, manual shifts and licence prompts passed');
