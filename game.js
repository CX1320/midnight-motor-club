'use strict';
const screens={garage:[['Outside sky',0,15,13,20,'unavailable'],['Newspaper',6,77,11,10,'newspaper'],['Clipboard',31,34,6,9,'clipboard'],['Clock',49,24,9,12,'settings'],['Book on bench',80,45,9,4,'unavailable'],['Calendar',92,20,7,24,'unavailable']],newspaper:[['Used cars',6,22,43,14,'usedcars'],['Used parts',51,22,43,14,'unavailable'],['Close',87,2,8,11,'garage'],['Back left',6,85,13,9,'garage'],['Back right',81,85,13,9,'garage']],clipboard:[],settings:[['Close',84,4,8,12,'garage'],['Sound FX',42,31,47,8,'unavailable'],['Music',42,41,47,8,'unavailable'],['Display',39,51,51,8,'unavailable'],['Controls',54,61,32,9,'unavailable'],['Save game',54,72,32,9,'unavailable'],['Exit to menu',12,84,34,11,'unavailable'],['Quit game',53,84,34,11,'unavailable']]};
const scene=document.querySelector('#scene'),hits=document.querySelector('#hits'),modal=document.querySelector('#modal');
function close(){modal.hidden=true;hits.inert=false;}
function show(name){if(name==='usedcars'){show('newspaper');return;}if(name==='unavailable'){modal.hidden=false;hits.inert=true;document.querySelector('#ok').focus();return;}close();scene.src=`assets/ui/${name}.png`;scene.alt=name;hits.replaceChildren();for(const [label,x,y,w,h,target] of screens[name]){const b=document.createElement('button');b.setAttribute('aria-label',label);Object.assign(b.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});b.onclick=()=>show(target);hits.append(b);}if(name==='newspaper')renderCars();if(name==='clipboard'){const b=document.createElement('button');b.textContent='BACK';b.style.cssText='left:2%;top:90%;color:white;font:bold 14px monospace';b.onclick=()=>show('garage');hits.append(b);}}
document.querySelector('#ok').onclick=close;document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!modal.hidden)close();else show('garage');}});show('garage');

function renderCars(){
 const cars=[['Ford AU Falcon','assets/cars/au-falcon/side.png',false],['Holden VN Commodore','assets/cars/vn-commodore/spritesheet.png',true]];
 cars.forEach(([name,src,sheet],i)=>{
 const b=document.createElement('button');b.setAttribute('aria-label',name);
 Object.assign(b.style,{left:'7%',top:(37.5+i*12)+'%',width:'41%',height:'9.5%',display:'flex',alignItems:'center',gap:'3%',color:'#351b0b',font:'bold clamp(9px,1.8vw,20px) monospace',textAlign:'left'});
 const thumb=document.createElement('span');Object.assign(thumb.style,{width:'43%',height:'90%',flexShrink:'0',backgroundImage:'url("'+src+'")',backgroundRepeat:'no-repeat',backgroundSize:sheet?'200% 200%':'contain',backgroundPosition:sheet?'left top':'center',imageRendering:'pixelated'});
 const label=document.createElement('span');label.textContent=name;b.append(thumb,label);b.onclick=()=>show('unavailable');hits.append(b);
 });
}
