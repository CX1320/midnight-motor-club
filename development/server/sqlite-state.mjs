// Durable local candidate storage, not Firebase and not a live deployment.
// One writer process owns race sessions; CAS prevents stale-state overwrite.
import {DatabaseSync} from 'node:sqlite';
export function openSqliteState(filename){
 const db=new DatabaseSync(filename);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS mmc_state (name TEXT PRIMARY KEY, revision INTEGER NOT NULL, value TEXT NOT NULL)');
 const get=db.prepare('SELECT revision,value FROM mmc_state WHERE name=?');
 const insert=db.prepare('INSERT INTO mmc_state(name,revision,value) VALUES (?,1,?)');
 const update=db.prepare('UPDATE mmc_state SET revision=revision+1,value=? WHERE name=? AND revision=?');
 return Object.freeze({
  namespace(name){
   if(typeof name!=='string'||!name)throw new RangeError('Missing state namespace');
   return Object.freeze({
    read(){const row=get.get(name);return row?{revision:row.revision,value:JSON.parse(row.value)}:null;},
    replace(expectedRevision,value){
     const encoded=JSON.stringify(value);
     db.exec('BEGIN IMMEDIATE');
     try{
      const row=get.get(name);
      if((row?.revision??0)!==expectedRevision)throw new RangeError('Durable state revision conflict');
      if(row){if(update.run(encoded,name,expectedRevision).changes!==1)throw new RangeError('Durable state revision conflict');}
      else insert.run(name,encoded);
      db.exec('COMMIT');return expectedRevision+1;
     }catch(e){db.exec('ROLLBACK');throw e;}
    }
   });
  },
  close(){db.close();}
 });
}
