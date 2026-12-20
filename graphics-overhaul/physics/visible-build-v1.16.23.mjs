import {MOTORS} from './engine-projects-v1.16.3.mjs';
import {wheelSet,runnerWidthM} from './wheel-set-v1.16.3.mjs';
import {stockFit} from './factory-stance-v1.16.21.mjs';
import {CATALOG_BY_ID} from './workshop-catalog-v1.16.23.mjs';
import {drivetrain} from './cs-hardware-v1.16.3.mjs';

// Shared by the garage, parked opponents and both racing lanes. Never pass
// a full engine/gearbox build to the car renderer.
export function visibleBuild(model,build={}){
 const items=(build.upgrades??build.fitted??[]).map(p=>CATALOG_BY_ID.get(p.catalogId??p.id)??p);
 const get=slot=>items.find(p=>p.slot===slot||p.fittedSlot===slot);
 const work=build.work??{},drive=drivetrain(model,work),tyre=get('tyres');
 const motor=MOTORS[build.engineId]??MOTORS['oem'+model];
 const layout=motor?.layout;
 const ports=({V8:8,V6:6,'Straight six':6,'Twin rotor':2})[layout]??4;
 // A turbo conversion takes precedence over the donor's factory plumbing.
 const kit=get('induction'),engine=MOTORS[build.engineId]?build.engineId:'oem'+model;
 const turbos=kit?.adderKind==='turbo'?(kit.turboCount??(/\btwins?\b/i.test(kit.name)?2:1)):
  kit?0:['jz','rb','rew'].includes(engine)?2:['oem04','oem15','oem17','evo'].includes(engine)?1:0;
 const banks=turbos||(['V8','V6'].includes(layout)?2:1);
 const result={exit:get('exhaust')?.exit??'standard',ports,banks,turbos,bars:!!work.bars},stock=stockFit(model);
 const set=wheelSet(tyre,drive);
 for(const axle of ['front','rear']){
  const spring=get(axle+'-springs'),damper=get(axle+'-shocks');
  const drop=(work.frame===4?.075:0)+(spring?.dropM??0);
  const wheel={drop,radius:stock.radius/1000,depth:stock.width/205,travel:!!(spring||damper)};
  if(set.upgraded){
   const skinny=set.runner===axle,track=tyre.dragUse==='Track',drag=tyre.treadPattern!=='street';
   // Same rollout as the vehicle builder. Ease very large diameters into
   // the available arch space without making every big tyre look identical.
   const ratio=tyre.diameterIn?tyre.diameterIn*12.7/stock.radius:1;
   const scale=ratio>1.09?1.09+.12*Math.tanh((ratio-1.09)/.12):ratio;
   const runner=Math.min(1,ratio*.94);
   const mark=track?'HOOSIER':tyre.dragUse?'M/T':(tyre.brand??'DRAG').toUpperCase();
   // The face design and lettering follow the purchased set. Only the
   // powered axle gets the full tread depth and slick/radial profile.
   Object.assign(wheel,{skinny,drag,mark,
    treadPattern:skinny?'runner':track?'slick':drag?'drag-radial':'street',
    depth:skinny?runnerWidthM/.205:tyre.widthMm?tyre.widthMm/205:wheel.depth,
    scale:!drag?1:skinny?runner:scale,
    rim:!drag?stock.rim:Math.min(.80,(skinny?15:tyre.rimIn??15)*12.7/(stock.radius*(skinny?runner:scale)))});
  }
  result[axle]=wheel;
 }
 return result;
}

// Pure visual motion. Use simulation time so pauses, replays and the two
// viewpoints cannot change the timing beams, controls or vehicle position.
export function stageStrength(build={}){
 const engine=new Set(['block','crankshaft','pistons','rods','cylinder-head','cam','induction','intake','exhaust','valvetrain']);
 const count=(build.upgrades??[]).filter(u=>{
  const p=CATALOG_BY_ID.get(u.catalogId);
  return p&&!p.factory&&engine.has(p.slot);
 }).length;
 const w=build.work??{},id=build.engineId??'stock';
 return Math.min(1,.14*count+(id!=='stock'?.23:0)+.19*Number(!!w[id+'-head'])+.19*Number(!!w[id+'-block'])+.12*(w[id]??0));
}
export function stance(state,axle){
 const a=state.appearance?.[axle],spring=a?.drop??0;
 const limit=a?.travel ? .042:.032;
 const travel=Math.max(-limit,Math.min(limit,(state.heaveM??0)+(axle==='rear'?-1.25:1.25)*(state.pitchRad??0)));
 return Math.min(.25,Math.max(-.16,(spring-travel)/(a?.radius??.315)+1-(a?.scale??1)));
}
export function tyreMotion(lane,key){
 const contact=lane.wheelContacts?.[key],gear=lane.appearance?.[key.startsWith('front')?'front':'rear'];
 const drag=gear?.drag&&!gear.skinny;
 // A parked car rests on all four tyres. An airborne wheel has zero load.
 const load=contact?.liftM>0?0:Math.max(0,Math.min(2,(contact?.loadN??contact?.staticN??3600)/(contact?.staticN||3600)));
 const twist=Math.min(.14,Math.abs(contact?.twist??0)),speed=Math.abs(lane.wheelAngularSpeed?.[key]??0);
 const squirm=Math.min(1,load)*Math.min(1,twist*7+Math.abs(contact?.slipSpeedMps??0)*.036);
 const phase=lane.wheelRotation?.[key]??0;
 const ripple=Math.sin(phase*3)*squirm/(1+(speed/60)**2);
 const growth=Math.min(1,(speed/240)**2)*(gear?.treadPattern==='slick'?.045:.009);
 const flex=contact?.deflectionM!=null?contact.deflectionM/(gear?.radius??.315)/(gear?.scale??1):load*(drag?.067:.045);
 const compression=load?Math.min(drag?.14:.094,Math.max(.016*load,flex)+(drag?.026:.006)*squirm):0;
 return {compression,growth,bulge:compression*(drag?1.22:.93)+.013*ripple,
  wrinkle:drag?squirm/(1+(speed/70)**2):0,depth:gear?.depth??1};
}
