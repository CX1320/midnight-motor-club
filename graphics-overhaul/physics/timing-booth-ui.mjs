// Original MMC timing booth content; mount inside shared non-racing shell.
// Data comes from the board view, not from local race/guest results.
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function formatTime(ms){return (ms/1000).toFixed(3);}
function boardTable(title){
 const section=node('section','mmc-timing-panel'),heading=node('h2','mmc-timing-heading',title),table=node('table','mmc-timing-table');
 const head=node('thead'),header=node('tr');
 for(const label of ['#','Driver / car','ET (s)','MPH']){const th=node('th','',label);th.scope='col';header.append(th);}
 head.append(header);const body=node('tbody');table.append(head,body);
 const empty=node('p','mmc-timing-empty','No verified multiplayer times yet.');
 section.append(heading,table,empty);
 return {section,heading,update(rows){
  table.hidden=rows.length===0;empty.hidden=rows.length>0;
  body.replaceChildren(...rows.map(r=>{
   const tr=node('tr',r.rank===1?'mmc-record-first':''),driver=node('td','mmc-timing-driver');
   driver.append(node('strong','',r.driverName),node('span','mmc-timing-model',r.modelName));
   const rank=node('td','mmc-timing-rank',String(r.rank)),et=node('td','mmc-timing-et',formatTime(r.etMs)),mph=node('td','mmc-timing-mph',r.trapMph.toFixed(2));
   tr.append(rank,driver,et,mph);return tr;
  }));
 }};
}
export function mountTimingBooth(parent,{onSelectModel}={}){
 const root=node('section','mmc-timing-booth'),head=node('div','mmc-timing-top'),title=node('h2','mmc-timing-title','Timing Booth'),distance=node('span','mmc-timing-distance');
 const nav=node('nav','mmc-timing-tabs'),overview=node('button','mmc-timing-tab','World leaderboard'),models=node('button','mmc-timing-tab','Car model records');
 overview.type=models.type='button';nav.append(overview,models);head.append(title,distance);root.append(head,nav);
 const main=node('div','mmc-timing-overview'),daily=boardTable('Fastest · Last 24 hours'),allTime=boardTable('Fastest · All time');
 main.append(daily.section,allTime.section);
 const modelPage=node('div','mmc-timing-model-page'),modelList=node('div','mmc-timing-model-list'),selected=boardTable('Model standings');
 modelList.setAttribute('aria-label','Car model world records');modelPage.append(modelList,selected.section);root.append(main,modelPage);parent.append(root);
 let view=null,tab='overview';
 function setTab(next){
  tab=next;main.hidden=tab!=='overview';modelPage.hidden=tab!=='models';
  overview.setAttribute('aria-pressed',String(tab==='overview'));models.setAttribute('aria-pressed',String(tab==='models'));
 }
 overview.onclick=()=>setTab('overview');models.onclick=()=>setTab('models');setTab('overview');
 function update(next){
  view=next;distance.textContent=view.distanceMm===402336?'1/4 MILE':view.distanceMm===201168?'1/8 MILE':(view.distanceMm/1000).toFixed(0)+' m';
  daily.update(view.fastest24h);allTime.update(view.fastestAllTime);
  modelList.replaceChildren(...view.models.map(m=>{
   const b=node('button','mmc-timing-model-button'),name=node('strong','',m.name),record=m.worldRecord;
   const driver=node('span','mmc-timing-model-holder',record?record.driverName:'No record yet'),et=node('span','mmc-timing-model-et',record?formatTime(record.etMs)+' s':'—');
   b.type='button';b.setAttribute('aria-pressed',String(view.selectedModel?.id===m.id));b.disabled=typeof onSelectModel!=='function';
   b.append(name,driver,et);b.onclick=()=>onSelectModel?.(m.id);return b;
  }));
  selected.section.hidden=!view.selectedModel;
  if(view.selectedModel){selected.heading.textContent=view.selectedModel.name+' · World standings';selected.update(view.modelStandings);}
 }
 return {update,destroy(){root.remove();}};
}
