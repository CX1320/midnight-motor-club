import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {driver as create,replay} from '../pwa/cockpit-v1.18.0.mjs';
import {allCars} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
function check(ok,reason='Invalid request'){if(!ok)throw Error(reason)}
const names=new Map(allCars.map(c=>[c.id,c.name]));
export function league(path){
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS drivers(id INTEGER PRIMARY KEY,uid TEXT UNIQUE,credits INTEGER CHECK(credits>=0),crew TEXT,shop TEXT,seen INTEGER);
 CREATE TABLE IF NOT EXISTS goods(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER REFERENCES drivers(id),model TEXT,price INTEGER);
 CREATE TABLE IF NOT EXISTS crews(name TEXT PRIMARY KEY COLLATE NOCASE,owner INTEGER UNIQUE REFERENCES drivers(id));
 CREATE TABLE IF NOT EXISTS scores(driver INTEGER,season TEXT,ticks INTEGER,replay TEXT,PRIMARY KEY(driver,season));
 CREATE TABLE IF NOT EXISTS entries(driver INTEGER PRIMARY KEY,ticket TEXT,started INTEGER,season TEXT);
 CREATE TABLE IF NOT EXISTS requests(driver INTEGER,ref TEXT,PRIMARY KEY(driver,ref));`);
 const run=(q,...v)=>db.prepare(q).run(...v),one=(q,...v)=>db.prepare(q).get(...v),list=(q,...v)=>db.prepare(q).all(...v);
 return function handle(uid,p,now=Date.now()){
  const season=new Date(now).toISOString().slice(0,7);
  const {action,id,price,name,ref}=p;
  db.exec('BEGIN IMMEDIATE');
  try{
   let me=one('SELECT * FROM drivers WHERE uid=?',uid);
   if(!me){
    run('INSERT INTO drivers(uid,credits) VALUES (?,1000)',uid);
    me=one('SELECT * FROM drivers WHERE uid=?',uid);
    run('INSERT INTO goods(owner,model) VALUES (?,?)',me.id,'01');
   }
   const d=me.id;
   run('UPDATE drivers SET seen=? WHERE id=?',now,d);
   const cars=()=>one('SELECT count(*) n FROM goods WHERE owner=? AND model IS NOT NULL',d).n;
   const spend=n=>check(run('UPDATE drivers SET credits=credits-? WHERE id=? AND credits>=?',n,d,n).changes,'Insufficient league credits');
   const item=()=>one('SELECT * FROM goods WHERE id=?',id);
   const owned=()=>{const g=item();check(g?.owner===d,'Item unavailable');return g};
   let ticket,ghost;
   if(action!=='view'){
    check(typeof ref==='string'&&/^[a-z0-9-]{16,50}$/i.test(ref));
    check(run('INSERT OR IGNORE INTO requests VALUES (?,?)',d,ref).changes,'Already processed');
   }
   if(['crew','business','join'].includes(action))check(typeof name==='string'&&/^[A-Za-z0-9][A-Za-z0-9 _-]{2,23}$/.test(name));
   switch(action){
    case 'view':break;
    case 'crew':
     check(!me.crew&&!one('SELECT name FROM crews WHERE name=?',name),'Leave your crew or choose another name');
     run('INSERT INTO crews VALUES (?,?)',name,d);
     run('UPDATE drivers SET crew=? WHERE id=?',name,d);break;
    case 'join':{
     const team=one('SELECT name FROM crews WHERE name=?',name);
     check(!me.crew&&team,'Crew unavailable');
     run('UPDATE drivers SET crew=? WHERE id=?',team.name,d);break;
    }
    case 'leave':
     if(one('SELECT name FROM crews WHERE owner=?',d)){
      run('UPDATE drivers SET crew=NULL WHERE crew=?',me.crew);
      run('DELETE FROM crews WHERE owner=?',d);
     }else run('UPDATE drivers SET crew=NULL WHERE id=?',d);
     break;
    case 'business':
     check(!me.shop,'Already trading');spend(300);
     run('UPDATE drivers SET shop=? WHERE id=?',name,d);break;
    case 'produce':
     check(me.shop&&one('SELECT count(*) n FROM goods WHERE owner=?',d).n<12,'Open a workshop or clear stock');
     spend(40);run('INSERT INTO goods(owner) VALUES (?)',d);break;
    case 'build':{
     const part=owned();
     check(!part.model&&!part.price&&names.has(p.model)&&cars()<2,'Free a bay and select an unlisted kit');
     spend(250);run('UPDATE goods SET model=? WHERE id=?',p.model,id);break;
    }
    case 'sell':{
     const g=owned();
     check(Number.isInteger(price)&&price>=0&&price<=10000);
     if(price&&g.model)check(one('SELECT count(*) n FROM goods WHERE owner=? AND model IS NOT NULL AND price IS NULL',d).n>1,'Keep one car');
     run('UPDATE goods SET price=? WHERE id=?',price||null,id);break;
    }
    case 'buy':{
     const g=item();
     check(g&&g.owner!==d&&g.price&&g.price===price,'Listing changed');
     check(!g.model||cars()<2,'Garage full');
     check(one('SELECT count(*) n FROM goods WHERE owner=?',d).n<12,'Inventory full');
     spend(price);run('UPDATE drivers SET credits=credits+? WHERE id=?',price,g.owner);
     run('UPDATE goods SET owner=?,price=NULL WHERE id=?',d,id);break;
    }
    case 'enter':{
     ticket=randomUUID();
     run('INSERT OR REPLACE INTO entries VALUES (?,?,?,?)',d,ticket,now,season);
     const old=one('SELECT ticks FROM scores WHERE driver=? AND season=?',d,season);
     const opponent=one('SELECT driver,ticks,replay FROM scores WHERE driver!=? AND season=? ORDER BY abs(ticks-?),driver LIMIT 1',d,season,old?.ticks||2400);
     if(opponent)ghost={driver:opponent.driver,ticks:opponent.ticks,inputs:JSON.parse(opponent.replay)};
     break;
    }
    case 'finish':{
     const entry=one('SELECT * FROM entries WHERE driver=?',d);
     check(entry&&entry.season===season&&entry.ticket===p.ticket,'Entry expired');
     const a=p.inputs;
     check(Array.isArray(a)&&a.length<=5500&&a.length>90&&now-entry.started>=a.length*1000/30-100&&now-entry.started<600000,'Invalid time');
     const s=create('Touge','01');
     for(const v of a){
      check(!s.done&&Number.isInteger(v)&&v>=0&&v<=211&&(v&127)<=83);
      replay(s,v);
     }
     check(s.won,'Incomplete run');
     run('DELETE FROM entries WHERE driver=?',d);
     if(run('INSERT INTO scores VALUES (?,?,?,?) ON CONFLICT(driver,season) DO UPDATE SET ticks=excluded.ticks,replay=excluded.replay WHERE excluded.ticks<scores.ticks',d,season,a.length,JSON.stringify(a)).changes)
      run('UPDATE drivers SET credits=credits+100 WHERE id=?',d);
     break;
    }
    default:throw Error('Unknown action');
   }
   const result={season,ticket,ghost,me:one('SELECT id,credits,crew,shop FROM drivers WHERE id=?',d),
    drivers:list('SELECT id,crew,shop FROM drivers WHERE seen>? ORDER BY seen DESC LIMIT 40',now-30000),
    crews:list('SELECT name,owner FROM crews ORDER BY name LIMIT 60'),
    goods:list('SELECT g.*,d.shop FROM goods g JOIN drivers d ON g.owner=d.id WHERE g.owner=? OR g.price IS NOT NULL ORDER BY (g.owner=?) DESC,g.id DESC LIMIT 80',d,d).map(g=>({...g,title:names.get(g.model)||'Assembly kit'})),
    leaders:list('SELECT driver,ticks,crew FROM scores JOIN drivers ON driver=id WHERE season=? ORDER BY ticks,driver LIMIT 20',season)};
   db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');throw e}
 };
}
