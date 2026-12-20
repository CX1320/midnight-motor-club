import {supplier} from './progression-v1.16.20.mjs';
import {limits,score} from './raceworks-access-v1.16.15.mjs';
import {CATALOG_BY_ID} from './workshop-catalog-v1.16.23.mjs';
import {candidates,cashCandidates} from './npc-builds-v1.16.23.mjs';
import {measured} from './cash-qualifying-v1.16.25.mjs';
import {form} from './cash-builds-v1.16.11.mjs';
export {form};
export function required(build){
 if(build.engineId!=='stock'||Object.keys(build.work).length||Object.keys(build.controllers??{}).length)return limits.raceworks;
 return Math.max(0,...build.upgrades.map(p=>limits[supplier(CATALOG_BY_ID.get(p.catalogId)??{})]??100));
}
export const rivalScore=(n,rep,ratings={})=>score(ratings[n.id]??rep,ratings.scRivals?.[n.id]??n.sc);
export const eligible=(n,rep,ratings)=>required(n.build)<=rivalScore(n,rep,ratings);
const fleet=candidates(),street=cashCandidates();
export function qualified(t,records=measured,pool=street){
 return pool.map(build=>({build,et:records[JSON.stringify(build)]})).filter(x=>Number.isFinite(x.et)&&x.et>0&&x.et>=t.floor&&x.et<t.peak).sort((a,b)=>a.et-b.et);
}
export function localRival(n,venue,random=Math.random,rep=0,ratings={}){
 const model=n.modelId??n.id;
 const level=rivalScore(n,rep,ratings);
 const cars=fleet.filter(b=>b.modelId===model&&required(b)<=level&&measured[JSON.stringify(b)]>0);
 if(!cars.length)throw Error('No qualified opponent for '+model);
 const top=Math.max(...cars.map(required));
 const pool=random()<.22?cars:cars.filter(b=>required(b)===top);
 const build=pool[Math.floor(random()*pool.length)];
 const work={...build.work};
 if(venue==='strip'&&build.engineId!=='stock'){
  work.cage=work.cage??3;work.chutes=work.chutes??2;
 }
 return form({...build,work},random,rep);
}

export const namedQualifiers=(t,records)=>qualified(t,records,fleet);
