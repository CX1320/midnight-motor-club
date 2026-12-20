export function lesson({board,note,desc,meter,done,part,title}){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 400 210');svg.setAttribute('role','img');
 board.classList.add('work-bench');board.append(svg);
 const bar=document.createElement('div');bar.className='bench-control';board.append(bar);
 const label=document.createElement('span'),slider=document.createElement('input'),out=document.createElement('output');
 slider.type='range';slider.min=0;slider.max=100;slider.step=5;const rail=document.createElement('div');rail.className='bench-rail';rail.append(slider);bar.append(label,rail,out);
 desc.textContent='Drag the tool or the slider. Release at the mark.';
 const steel='url(#steel)',dark='#0b1724',gold='#ffcb75',mint='#71efbd',light='#c2d5e4';
 const rect=(x,y,w,h,c=steel,r=4)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="#07121c" stroke-width="1.5"/>`;
 const disc=(x,y,r,c=steel)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#091420" stroke-width="2"/>`;
 const line=(x,y,u,v,c=light,w=3)=>`<path d="M${x} ${y}L${u} ${v}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
 const txt=(x,y,t,c=light)=>`<text x="${x}" y="${y}" fill="${c}" text-anchor="middle">${t}</text>`;
 const target=(x,y,w,h)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" class="target"/>`;
 const grip=(x,y,arrow)=>`<circle class="grip" cx="${x}" cy="${y}" r="18"/>`+txt(x,y+5,arrow,dark);
 const group=(x,y,a,s)=>`<g transform="translate(${x} ${y}) rotate(${a})">${s}</g>`;
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const gear=(x,y,r,a)=>group(x,y,a,repeat(18,i=>group(0,0,i*20,rect(-5,-r-5,10,13)))+disc(0,0,r)+disc(0,0,r-8,dark)+repeat(6,i=>group(0,0,i*60,rect(-5,-r+9,10,r-7)))+disc(0,0,12)+disc(0,-r+4,5,gold));
 const bolt=(x,y,c)=>group(x,y,0,disc(0,0,15,c)+`<path fill="#112536" d="M-9 0l5-8h8l5 8-5 8h-8z"/>`);
 const wrench=(x,y,a)=>group(x,y,a,rect(-6,-72,12,72)+rect(-10,-89,20,48,gold)+disc(0,0,16)+bolt(0,0,light)+grip(0,-76,'↻'));
 const stage=(name,hint,axis,start,end,paint,tolerance=4)=>({name,hint,axis,start,end,paint,tolerance});
 const moves=[],add=(...args)=>moves.push(stage(...args));
 const vertical=(name,hint,n,fn)=>{for(let i=0;i<n;i++)add(name,hint,'y',i%2?100:0,i%2?0:100,v=>fn(v,i))};
 const partId=part.slot;
 let reason='';
 const guides=(x,y,vertical)=>vertical?target(x-30,y-6,60,12):target(x-6,y-28,12,56);
 const pump=leak=>vertical('Pump',leak?'Stroke the pump down and back up twice. Watch for coolant on the cold test rig.':'Seam repaired. Pump twice to test that it holds pressure.',4,(v,i)=>{
  const pressure=(i+(i%2?1-v/100:v/100))/4;
  return radiator()+rect(296,83,28,105)+rect(303,25+v*.51,14,85)+grip(310,25+v*.51,'↕')+
   disc(242,54,37)+disc(242,54,31,dark)+group(242,54,-65+130*pressure,line(0,0,0,-25,mint,4))+txt(242,74,'TEST')+
   (leak&&pressure>.55?disc(181,122,6,'#50c8ff')+disc(181,140,4,'#50c8ff'):'');
 });
 const radiator=()=>rect(46,35,138,137)+rect(57,46,116,115,dark)+repeat(19,i=>line(62+i*5.8,49,62+i*5.8,157,'#788ea1',2))+repeat(8,i=>line(59,53+i*14,170,53+i*14,'#4c687c',3));
 switch(partId){
 case 'consumables':{
  title.textContent='Change the oil filter';
  const filter=(y,sealed)=>rect(122,12,156,31)+rect(189,41,22,33)+rect(142,y,116,80,'#246184',14)+repeat(6,i=>rect(155+i*15,y+14,7,52,'#163952'))+rect(148,y-6,104,8,sealed?mint:dark)+txt(200,y+48,'OIL',light);
  add('Remove','The oil is drained. Lower the old filter and check for a stuck seal.','y',0,100,v=>filter(50+.66*v,false)+grip(200,84+.66*v,'↓'));
  add('Seal','Wipe a film of fresh oil across the new gasket.','x',0,100,v=>filter(110,false)+line(150,108,150+v,108,mint,6)+grip(150+v,89,'→'));
  add('Fit','Raise the new filter square to the threaded mount.','y',100,0,v=>filter(50+.66*v,true)+grip(200,84+.66*v,'↑'));
  reason='A single lubricated gasket seats evenly. A second seal can leak.';break;
 }
 case 'engine':{
  title.textContent='Seat the cylinder head';
  const order=[[200,70],[200,140],[130,140],[270,70],[130,70],[270,140]];
  order.forEach(([x,y],i)=>add('Bolt '+(i+1),'Sweep the wrench right. Follow this practice engine’s centre-out sequence.','x',0,100,v=>
   rect(85,38,230,134)+repeat(3,j=>disc(130+70*j,105,27,dark))+order.map(([a,b],j)=>bolt(a,b,j<i?mint:j===i?gold:steel)).join('')+group(x,y,0,'<g transform="scale(.68)">'+wrench(0,0,-65+v*1.3)+'</g>')));
  reason='Even clamping protects the gasket. Torque stages and order vary by engine.';break;
 }
 case 'induction-fuel-exhaust':{
  title.textContent='Seal an intake leak';
  const hose=(x,c)=>rect(35,77,132,58)+rect(254,70,105,72,dark)+line(260,106,350,106,steel,45)+rect(x,71,110,70,'#364451')+repeat(8,i=>rect(x+16+i*10,72,5,68,'#1a2a36'))+rect(c,65,14,82)+bolt(c+7,74,gold);
  add('Seat hose','Slide the hose left over the intake bead.','x',100,0,v=>hose(142+v*.64,214+v*.64)+grip(200+v*.64,107,'←'));
  add('Clamp','Move the clamp behind the bead to the green mark.','x',100,25,v=>hose(142,134+.8*v)+target(151,60,21,94)+grip(141+.8*v,108,'←'));
  add('Tighten','Sweep right to snug the clamp on the hose.','x',0,100,v=>hose(142,154)+wrench(161,74,60+v*.85));
  reason='A tight joint keeps unmetered air out of the intake.';break;
 }
 case 'transmission':{
  title.textContent='Fit a synchroniser sleeve';
  const shaft=(a,x)=>rect(44,96,312,20)+gear(122,106,66,0)+gear(278,106,66,a)+rect(x,71,62,70,'#475d6b')+repeat(5,i=>rect(x+6+i*11,73,5,66));
  add('Index','Slide right to align the gold index dots at twelve o’clock.','x',0,70,v=>shaft(v-70,166)+target(268,30,20,24)+grip(212+v,175,'→'));
  add('Engage','Slide the sleeve right onto the aligned engagement teeth.','x',0,100,v=>shaft(0,166+v*.66)+grip(197+v*.66,106,'→'));
  reason='The synchroniser matches speeds before the sleeve engages the gear.';break;
 }
 case 'driveline':{
  title.textContent='Refit the driveshaft flange';
  const flange=a=>disc(200,106,84)+disc(200,106,72,dark)+disc(200,26,6,mint)+group(200,106,a,disc(0,0,65)+disc(0,0,31,dark)+repeat(4,i=>group(0,0,i*90,bolt(0,-46,steel)))+disc(0,-61,6,gold));
  add('Index','Rotate right until the two paint marks line up.','x',0,65,v=>flange(v*1.6-104)+grip(128+v*1.4,185,'→'));
  for(const [x,y] of [[200,60],[200,152],[154,106],[246,106]])add('Secure','Sweep right to tighten opposite bolts in pairs.','x',0,100,v=>flange(0)+group(x,y,0,'<g transform="scale(.55)">'+wrench(0,0,-60+v*1.2)+'</g>'));
  reason='The marks preserve the original flange orientation and help avoid vibration.';break;
 }
 case 'suspension-steering':{
  title.textContent='Adjust front toe';
  const tyre=(x,a)=>group(x,103,a,rect(-25,-68,50,136,'#26313a')+repeat(9,i=>line(-21,-57+14*i,21,-57+14*i,'#526570',5))+line(0,-77,0,77,gold,3))+target(x-6,18,12,170);
  const rack=(l,r)=>rect(96,102,208,12)+rect(151,94,98,27)+tyre(96,l)+tyre(304,r);
  add('Left tie rod','Move right until the left wheel follows the green line.','x',0,60,v=>rack((v-60)*.4,22)+grip(137+v*.5,107,'→'));
  add('Right tie rod','Move left to centre the right wheel on the practice rig.','x',100,35,v=>rack(0,(v-35)*.34)+grip(213+v*.5,107,'←'));
  reason='Toe affects steering and tyre wear. The target depends on the vehicle.';break;
 }
 case 'wheels-tyres':{
  title.textContent='Seat a five-stud wheel';
  const rim=()=>disc(200,105,98,dark)+disc(200,105,80)+disc(200,105,69,'#334354')+disc(200,105,24);
  for(let i=0;i<5;i++)add('Stud '+(i+1),'Sweep right to snug the highlighted nut in a star pattern.','x',0,100,v=>rim()+repeat(5,j=>group(200,105,j*144,bolt(0,-48,j<i?mint:steel)))+
   group(200+48*Math.sin(i*Math.PI*.8),105-48*Math.cos(i*Math.PI*.8),0,'<g transform="scale(.55)">'+wrench(0,0,-65+1.3*v)+'</g>'));
  reason='The star pattern seats the rim evenly. Final torque depends on the wheel.';break;
 }
 case 'brakes':{
  title.textContent='Seat the disc brake pads';
  const brake=(l,r)=>rect(190,22,20,164)+rect(68,28,264,22)+rect(66,43,26,104)+rect(308,43,26,104)+rect(l,61,32,82,dark)+rect(l+25,61,9,82,gold)+rect(r,61,32,82,dark)+rect(r,61,9,82,gold)+txt(200,201,'ROTOR');
  add('Inner pad','Move the inner pad right with its gold friction face towards the rotor.','x',0,100,v=>brake(99+.56*v,269)+grip(111+.56*v,104,'→'));
  add('Outer pad','Seat the opposite pad with its friction face inwards.','x',100,0,v=>brake(155,211+.58*v)+grip(233+.58*v,104,'←'));
  reason='Both friction surfaces face the disc. The steel backing faces the caliper.';break;
 }
 case 'body-safety':{
  title.textContent='Refit the belt and buckle';
  const belt=(y,x)=>rect(118,12,164,184,'#344558',28)+rect(141,32,118,139,dark,22)+line(100,25,x,y,'#bb4740',21)+rect(x-11,y-8,36,16)+rect(272,145,60,30,dark)+rect(307,150,21,20,'#df4940');
  add('Route','Pull the belt down flat. Line the tongue up with the buckle.','y',0,100,v=>belt(48+v*1.12,197)+grip(197,48+v*1.12,'↓'));
  add('Buckle','Push right to latch the tongue into the buckle.','x',0,100,v=>belt(160,197+v*.68)+grip(191+v*.68,160,'→'));
  add('Check','Pull back to check that the latch holds.','x',100,0,v=>belt(160,265)+grip(151+v*.64,109,'←'));
  reason='Flat webbing spreads the load. A latched buckle holds during the pull check.';break;
 }

 case 'block':
  title.textContent='Hone the cylinder';
  vertical('Hone','Drag the rotating hone up and down the bore. Cover the full stroke to lay a crosshatch.',4,(v,i)=>{
   const y=40+v*1.27;
   return rect(102,19,196,174)+rect(128,22,144,167,dark)+`<clipPath id="bore"><rect x="129" y="23" width="142" height="165"/></clipPath><g clip-path="url(#bore)">`+
    repeat(2,j=>i>=j?repeat(14,n=>line(130,n*14-24,270,n*14+(j?26:-74),'#7796a9',1.5)):'')+`</g>`+
    rect(194,-10,12,y+10)+rect(136,y-6,128,12)+[130,256].map(x=>rect(x,y-18,14,36,'#c97a48')).join('')+grip(200,y,'↕')+guides(200,i%2?39:168,true);
  });reason='The fine crossed grooves retain oil for the rings. A badly tapered bore needs machining.';break;
 case 'crankshaft':
  title.textContent='Polish the journal';
  for(let i=0;i<4;i++)add('Polish','Work the buffing strip across the journal, then reverse. Leave the shoulders clear.','x',i%2?100:0,i%2?0:100,v=>{
   const x=127+v*1.46;
   return rect(17,86,366,40)+[63,307].map(x=>rect(x,23,30,166)+disc(x+15,63,9,dark)).join('')+rect(93,65,214,81)+
    repeat(8,j=>line(118+22*j,74,114+22*j,132,i<2?'#604c42':'#dbe9f1',1.5))+rect(x-21,47,42,116,'#bd784b')+grip(x,106,'↔')+guides(i%2?127:273,106,false);
  });reason='Polishing smooths light marks. An out-of-round journal needs a machine shop.';break;
 case 'pistons':{
  title.textContent='Fit the piston';
  const piston=(gap,y)=>rect(112,106,176,98)+rect(137,105,126,106,dark)+rect(190,69+y,20,84)+disc(200,151+y,16)+rect(144,28+y,112,67)+
   repeat(3,i=>rect(144-gap,36+y+i*10,112+gap*2,6,'#3c5265'))+rect(123-gap,31,14,69,gold)+rect(263+gap,31,14,69,gold);
  add('Compress','Slide the gold clamp left to compress the rings flush with the piston.','x',100,0,v=>piston(v*.4,0)+grip(270+v*.4,67,'←'));
  add('Seat piston','Keep the sleeve against the deck. Push the piston down into the bore.','y',0,100,v=>piston(0,v*.94)+grip(200,28+v*.94,'↓'));
  reason='The compressor keeps the rings from catching on the cylinder edge.';break;
 }
 case 'rods':
  title.textContent='Match the rod caps';
  for(const [i,k] of [1,0,2].entries()){
   const x=78+122*k;
   const scene=(cx,cy)=>repeat(3,j=>{
    const u=78+122*j;
    return rect(u-11,31,22,68)+disc(u,27,19)+disc(u,27,9,dark)+disc(u,100,33)+disc(u,100,20,dark)+rect(u-36,100,72,38,dark)+txt(u,70,j+1,dark)+(i>[1,0,2].indexOf(j)?cap(u,101):'');
   })+target(x-36,101,72,36)+cap(cx,cy)+txt(cx,cy+24,k+1,gold);
   const cap=(x,y)=>`<path d="M${x-28} ${y}a28 28 0 0 0 56 0" stroke="#9baec0" stroke-width="11" fill="none"/>`+rect(x-37,y,14,12)+rect(x+23,y,14,12);
   add('Match cap','Slide the numbered cap under the rod with the same stamp.','x',k===0?100:0,k*50,v=>scene(78+2.44*v,160),6);
   add('Seat cap','Lift the matched cap into the big end.','y',100,0,v=>scene(x,101+v*.59));
  }reason='A rod and its cap are machined together. Keep each numbered pair together.';break;
 case 'bearings':{
  title.textContent='Seat the bearing shell';
  const saddle=(x,y)=>`<path d="M120 99a80 80 0 0 0 160 0" stroke="#758da3" stroke-width="32" fill="none"/>`+rect(266,92,18,18,dark)+target(265,91,20,21)+
   `<path d="M${x-59} ${y}a59 59 0 0 0 118 0" stroke="#d9b679" stroke-width="10" fill="none"/>`+rect(x+54,y-5,25,11,gold)+grip(x,y+59,'↔');
  add('Locate tang','Slide the brass shell until the locating tab lines up with the notch.','x',0,70,v=>saddle(130+v,27));
  add('Seat shell','Lower the shell evenly until its tab seats in the notch.','y',0,100,v=>saddle(200,27+v*.72));
  reason='The tab locates the shell. Clearance still needs checking before assembly.';break;
 }
 case 'cylinder-head':{
  title.textContent='Tighten the head';
  const order=[198,122,274,46,350];
  for(let i=0;i<order.length;i++)add('Wrench','Sweep the wrench to the right until it clicks. Follow this practice head’s centre-out sequence.','x',0,100,v=>
   rect(14,81,372,110)+repeat(4,j=>disc(82+78*j,151,28,dark))+order.map((x,j)=>bolt(x,103,j<i?mint:light)+txt(x,183,j+1,dark)).join('')+
   wrench(order[i],103,(v/100-.5)*42)+txt(200,205,'PASS 1   /   BOLT '+(i+1),gold));
  reason='The tightening sequence spreads clamping load. Real engines use their own sequence and torque stages.';break;
 }
 case 'cams':{
  title.textContent='Align timing marks';
  const drive=(a,b)=>gear(125,104,62,a)+gear(275,104,62,b)+target(178,94,44,20)+txt(200,195,'MATCH THE DOTS',mint);
  add('Intake cam','Drag the left sprocket clockwise until its gold dot faces the centre.','x',0,75,v=>drive(v*1.2,22));
  add('Exhaust cam','Drag the right sprocket left until the two marks face each other.','x',100,20,v=>drive(90,(v-20)*1.4-90));
  reason='Timing marks set the relationship between shafts. This training pair uses facing marks.';break;
 }
 case 'valve-springs':{
  title.textContent='Fit the valve keepers';
  const spring=(h,g)=>rect(116,179,168,16)+rect(194,23,12,158)+repeat(8,i=>line(155,h+i*(168-h)/8,245,h+9+i*(168-h)/8,light,7))+
   rect(140,h-15,120,13)+rect(178-g,40,15,21,gold)+rect(207+g,40,15,21,gold);
  add('Compress','Press the retainer down with the compressor to expose the keeper groove.','y',0,100,v=>spring(46+v*.65,66)+grip(147,35+v*.65,'↓'));
  add('Fit keepers','Slide the two keepers inward to the groove on the valve stem.','x',0,100,v=>spring(111,66-v*.66)+grip(119+v*.66,50,'→'));
  add('Release','Ease the compressor up to seat the retainer against both keepers.','y',100,0,v=>spring(76+v*.35,0)+grip(147,66+v*.35,'↑'));
  reason='The retainer captures both keepers to secure the spring on the stem.';break;
 }
 case 'valvetrain':{
  title.textContent='Set valve lash';
  const gap=51+Math.floor(Math.random()*20);
  const rocker=(v,x)=>rect(112,157,104,22)+rect(154,114,20,51)+rect(128,108,72,10)+rect(136,28,148,24)+disc(258,40,24)+rect(151,42,26,52+(v-gap)*.6)+rect(x,96,128,10,gold)+
   rect(321,27,16,151,dark)+target(317,35+gap*1.34-7,24,14)+line(313,35+v*1.34,345,35+v*1.34,gold,5);
  add('Insert blade','Slide the feeler blade between the adjuster and the valve on its base circle.','x',0,100,v=>rocker(0,12+v*1.1));
  add('Adjust lash','Move the adjuster down until the gauge is in the green band. Release there for light drag.','y',0,gap,v=>rocker(v,122)+grip(164,36+v*.5,'↓'),5);
  add('Withdraw','Slide the blade back out with the clearance set.','x',100,0,v=>rocker(gap,12+v*1.1));
  reason='Too little lash can hold a hot valve open. Recheck clearance after locking the adjuster.';break;
 }
 case 'radiator':
  title.textContent='Pressure test the radiator';
  pump(true);
  add('Trace leak','Drag the probe down the right seam to the blue leak. Release there for a workshop repair.','y',0,70,v=>radiator()+disc(181,122,8,'#5be2ff')+disc(181,143,4,'#5be2ff')+line(185,38+1.2*v,281,38+1.2*v,gold,8)+grip(281,38+1.2*v,'↕'),6);
  pump(false);reason='The repaired seam held pressure on the cold test rig. A pressure drop can reveal a leak.';break;
 case 'engine-cooling':{
  title.textContent='Reconnect the fan';
  const fan=(x,y,run)=>rect(53,16,235,189)+disc(171,111,89,dark)+`<g class="${run?'spin':''}">`+repeat(7,i=>group(171,111,i*360/7,'<path d="M-7 0Q-53-80 4-78L28-59Q3-52 8 0Z" fill="#8da9c1"/>'))+disc(171,111,20)+'</g>'+rect(272,92,34,36)+target(302,96,23,28)+rect(x,y,44,26,gold)+line(x+44,y+12,391,127,'#de7259',7);
  add('Align plug','Power is isolated. Move the gold fan plug down level with its socket.','y',0,60,v=>fan(335,25+v*1.2,false));
  add('Connect','Push the connector left into the socket until the latch engages.','x',100,0,v=>fan(304+v*.31,97,false));
  add('Fan test','Slide the test switch to RUN and watch for airflow.','x',0,100,v=>fan(304,97,v>80)+rect(291,168,98,20,dark)+grip(307+v*.62,178,'→')+txt(341,149,'RUN',mint));
  reason='The fan now spins under command. Airflow through the radiator matters most at low road speed.';break;
 }
 }
 let index=0,value=0,drag=null,complete=false;
 const view=()=>moves[index];
 const defs='<defs><linearGradient id="steel" x2="0" y2="1"><stop stop-color="#e3edf3"/><stop offset=".22" stop-color="#7a94a9"/><stop offset=".6" stop-color="#465d74"/><stop offset="1" stop-color="#a8bdcd"/></linearGradient></defs>';
 function draw(v){
  const m=view();value=Math.max(0,Math.min(100,Math.round(v)));slider.value=value;
  svg.innerHTML=defs+m.paint(value);
  const aligned=Math.abs(value-m.end)<=m.tolerance;
  out.textContent=aligned?'Release':(m.axis==='x'?(value<m.end?'→':'←'):(value<m.end?'↓':'↑'))+' '+Math.round(Math.max(0,1-Math.abs(value-m.end)/Math.abs(m.end-m.start))*100)+'%';
 }
 function start(){
  const m=view();note.textContent=m.hint;meter.textContent=(index+1)+' / '+moves.length;
  label.textContent=m.name;slider.setAttribute('aria-label',m.name);svg.setAttribute('aria-label',m.hint);
  draw(m.start);
 }
 function release(){
  if(complete)return;
  const m=view();if(Math.abs(value-m.end)>m.tolerance){note.textContent=(value-m.end)*(m.end-m.start)>0?'Too far. Back up to the mark.':m.hint;return}
  draw(m.end);
  if(++index<moves.length){start();return}
  complete=true;meter.textContent='Passed';note.textContent=reason;bar.replaceChildren();
  bar.textContent='✓ '+part.name+(part.cost?' · $'+part.cost:' · Practice');
  setTimeout(done,1500);
 }
 // Keep the capture target stable when redrawing the tool. Touchscreens
 // may send the final position only on pointerup. Ignore taps and cancels.
 for(const target of [svg,rail]){
  const range=target===rail;
  target.onpointerdown=e=>{
   if(complete||drag||!e.isPrimary||e.button!==0)return;
   e.preventDefault();
   target.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,v:value,box:target.getBoundingClientRect(),moved:false};
  };
  const move=e=>{
   if(!drag||e.pointerId!==drag.id||complete)return;
   const box=drag.box;
   const delta=range||view().axis==='x'?e.clientX-drag.x:e.clientY-drag.y;
   if(!drag.moved&&Math.abs(delta)<3)return;
   drag.moved=true;
   if(range){
    const inset=8;
    draw(100*(e.clientX-box.left-inset)/Math.max(1,box.width-2*inset));
   }else{
    const scale=Math.min(box.width/400,box.height/210);
    draw(drag.v+delta/(scale*1.35));
   }
  };
  target.onpointermove=move;
  target.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   // Honour the visible Release cue despite a small finger shift on lift.
   if(!drag.moved||Math.abs(value-view().end)>view().tolerance)move(e);
   const moved=drag.moved;drag=null;
   if(moved)release();
  };
  target.onlostpointercapture=target.onpointercancel=e=>{
   if(drag?.id===e.pointerId){const startValue=drag.v;drag=null;draw(startValue)}
  };
 }
 slider.oninput=()=>{if(!complete&&!drag)draw(+slider.value)};slider.onchange=()=>{if(!drag)release()};
 slider.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();release()}};
 start();
}
