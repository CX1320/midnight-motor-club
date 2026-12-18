import assert from 'node:assert/strict';
import {mountTimingBooth} from './timing-booth-ui.mjs';
// UI interaction contract fixture; no browser rendering claimed.
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.hidden=false;this.className='';}
 append(...elements){this.children.push(...elements);for(const el of elements)el.parent=this;}
 replaceChildren(...elements){this.children=[];this.append(...elements);}
 setAttribute(key,value){this[key]=value;}
 remove(){this.parent.children=this.parent.children.filter(el=>el!==this);}
}
const find=(root,cls)=>root.className?.split(' ').includes(cls)?root:root.children?.map(el=>find(el,cls)).find(Boolean);
const getText=root=>String(root.textContent??'')+(root.children??[]).map(getText).join(' ');
globalThis.document={createElement:tag=>new Element(tag)};
const root=new Element('root'),selected=[];
const booth=mountTimingBooth(root,{onSelectModel:id=>selected.push(id)});
const alice={rank:1,driverName:'Alice',modelId:'vx',modelName:'Holden VX Commodore Executive',etMs:9123,trapMph:143.55};
const bob={...alice,rank:2,driverName:'Bob',etMs:9368,trapMph:139.2};
const view={distanceMm:402336,fastest24h:[alice,bob],fastestAllTime:[alice],models:[{id:'vx',name:alice.modelName,worldRecord:alice},{id:'ke70',name:'Toyota KE70 Corolla',worldRecord:null}],selectedModel:null,modelStandings:[]};
booth.update(view);
assert.equal(find(root,'mmc-timing-distance').textContent,'1/4 MILE');
assert.match(getText(find(root,'mmc-timing-overview')),/9\.123/);
assert.equal(find(root,'mmc-timing-model-page').hidden,true);
const tabs=find(root,'mmc-timing-tabs');tabs.children[1].onclick();
assert.equal(find(root,'mmc-timing-overview').hidden,true);
assert.equal(find(root,'mmc-timing-model-page').hidden,false);
const models=find(root,'mmc-timing-model-list');assert.match(getText(models),/No record yet/);
models.children[0].onclick();assert.deepEqual(selected,['vx']);
booth.update({...view,selectedModel:{id:'vx',name:alice.modelName},modelStandings:[alice,bob]});
assert.match(getText(find(root,'mmc-timing-model-page')),/World standings/);
assert.match(getText(find(root,'mmc-timing-model-page')),/9\.368/);
tabs.children[0].onclick();assert.equal(find(root,'mmc-timing-overview').hidden,false);
booth.update({...view,fastest24h:[],fastestAllTime:[]});
assert.match(getText(find(root,'mmc-timing-overview')),/No verified multiplayer times yet/);
booth.destroy();assert.equal(root.children.length,0);
delete globalThis.document;
console.log('Timing booth UI contract: overview, model record selection, ET/MPH formatting, empty state and tabs verified.');
