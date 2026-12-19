// Regenerate both lookup tables after re-qualifying the NPC builds.
import {readFile,writeFile} from 'node:fs/promises';
import {drivers} from './maccas-v1.13.4.mjs';
import {seeds} from './offline-rep-v1.13.4.mjs';
const path=new URL('../../firestore.rules',import.meta.url);
let source=await readFile(path,'utf8');
for(const [name,data,indent] of [['maccasPrize',Object.fromEntries(drivers.map(n=>[n.id,n.prize])),'      '],['repSeed',seeds,'    ']]){
 const start='function '+name+'(id) {',end='\n'+indent+'}';
 const a=source.indexOf(start),b=source.indexOf(end,a);
 if(a===-1||b===-1)throw Error('Missing '+name+' table');
 const rows=Object.entries(data).map(([id,n])=>indent+"    '"+id+"': "+n).join(',\n');
 source=source.slice(0,a)+start+'\n'+indent+'  return {\n'+rows+'\n'+indent+'  }[id];'+source.slice(b);
}
await writeFile(path,source);
