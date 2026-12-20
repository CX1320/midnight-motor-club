// The booth holds a draft. A single write commits all finishes for this plate.
export function openBooth(dialog,{vehicleArt:art,c,plate,appearance,current,reflection}){
 const id=c.id,colours=art.finishes(id),tints=['Factory','Light','Medium','Dark'];
 let hide=!!appearance?.hideInduction;
 const kit=appearance?.kitId;
 let finish=art.savedFinish(id,plate),tint=art.savedTint(id,plate);
 dialog.innerHTML=`
  <header><h2 id="smash-title">Smash Repairs</h2><button aria-label="Close Smash Repairs">×</button></header>
  <div class="spray-bay"><canvas width="1024" height="608"></canvas><strong></strong></div>
  <section>
  ${kit?'<h3>Bonnet hardware</h3><div class="films" data-bonnet role="group" aria-label="Bonnet hardware"><button data-hide="false" style="--chip:#a2b2c2">Show</button><button data-hide="true" style="--chip:#192634">Hide</button></div><small>Appearance only. Boost stays the same.</small>':''}
  <h3>Factory paint</h3><div class="swatches"></div>
  <h3>Window tint</h3><div class="films"></div>
  <h3 class="future">Body kits <small>Coming later</small></h3></section>
  <footer><output></output><button>Apply free</button></footer>`;
 const find=q=>dialog.querySelector(q),note=find('output'),cv=find('canvas');
 find('strong').textContent=c.name+'  ·  '+plate;
 find('header button').onclick=()=>dialog.close();
 function preview(){
  art.preview(cv,{id,plate,appearance:{...appearance,hideInduction:hide},finish,tint,reflection});
  const selected=finish||colours[0].name;
  note.textContent=selected+'  /  '+tints[tint]+' glass';
  for(const b of find('section').querySelectorAll('button'))
   b.setAttribute('aria-pressed',String(b.dataset.hide===String(hide)||b.dataset.name===selected||b.dataset.tint===String(tint)));
 }
 for(const button of dialog.querySelectorAll('[data-hide]')){
  button.onclick=()=>{hide=button.dataset.hide==='true';preview()};
 }
 colours.forEach(({hex,name})=>{
  const b=document.createElement('button');b.dataset.name=name;b.textContent=name;
  b.style.setProperty('--chip',hex);b.onclick=()=>{finish=name;preview()};find('.swatches').append(b);
 });
 tints.forEach((label,i)=>{
  const b=document.createElement('button');b.dataset.tint=i;b.textContent=label;
  b.style.setProperty('--chip',['#b6cdd9','#7191a4','#344a60','#101923'][i]);
  b.onclick=()=>{tint=i;preview()};find('.films:not([data-bonnet])').append(b);
 });
 find('footer button').onclick=()=>{
  if(!current()){dialog.close();return}
  if(!art.saveFinish(id,plate,finish,tint,hide&&kit?kit:'')){note.textContent='Couldn’t save on this device.';return}
  if(kit)appearance.hideInduction=hide;
  dialog.close();
 };
 preview();dialog.showModal();
}
