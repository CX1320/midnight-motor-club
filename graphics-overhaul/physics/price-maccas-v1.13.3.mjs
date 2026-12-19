// Run after re-qualifying the NPC builds. Keep the server payout table in sync.
import {readFile,writeFile} from 'node:fs/promises';
import {drivers} from './maccas-v1.13.3.mjs';
const path=new URL('../../firestore.rules',import.meta.url);
const source=await readFile(path,'utf8');
const table=drivers.map(d=>"          '"+d.id+"': "+d.prize).join(',\n');
const re=/function maccasPrize\(id\) \{[\s\S]*?\n      \}/;
if(!re.test(source))throw Error('Missing Macca’s prize table');
await writeFile(path,source.replace(re,"function maccasPrize(id) {\n        return {\n"+table+"\n        }[id];\n      }"));
