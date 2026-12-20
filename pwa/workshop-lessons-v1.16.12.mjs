import {drawing} from './part-art-v1.16.0.mjs';

// Three virtual inspection points, one fault. Readings are relative to the
// simulated job card. Never present a generic engine's service limits.
const lessons={
 block:['Check bore taper','Bore gauge','Bore','Measure each bore near the top and bottom. Look for a change in diameter.','Equal diameters','Top wider','Machine shop inspection','Fit new rings only','A tapered bore can prevent the rings from sealing. Check bore size before choosing pistons.'],
 crankshaft:['Check journal shape','Micrometer','Journal','Compare two diameters at right angles on each journal.','Diameters match','Out of round','Recondition the crank','Polish only','Polish improves the surface. It cannot restore the shape of an oval journal.'],
 pistons:['Check ring end gaps','Feeler gauge','Ring','Each ring is square in its own bore. Check the gap between its ends.','Gap in range','Gap too wide','Match a new ring','File the ends','Filing makes the gap larger. A replacement ring still needs its gap checked.'],
 rods:['Match the rod caps','Pair marks','Rod','Check the stamped numbers. Each cap belongs to one connecting rod.','Numbers match','Wrong cap','Find the matching cap','Use any matching size','The rod and cap are machined together. Mixing them can distort the big end.'],
 bearings:['Read oil clearance','Clearance strip','Bearing','Compare the flattened strip with the reference band. A narrower strip means more clearance.','Width in range','Strip too narrow','Check journal and shell size','Reuse the loose shell','Excess clearance can reduce oil pressure. Check both surfaces before choosing a replacement.'],
 'cylinder-head':['Check head flatness','Straightedge','Pass','Slide a check blade beneath the straightedge. Find the pass where the gap exceeds the limit.','Within limit','Excess gap','Check for resurfacing','Tighten bolts harder','An uneven face can leak past the gasket. A machine shop checks whether the head can be resurfaced.'],
 cams:['Check cam lobe wear','Micrometer','Lobe','Compare each intake lobe’s nose height with the same profile on the job card.','Height in range','Worn nose','Renew cam and inspect followers','Retiming only','A worn lobe loses valve lift. Changing timing cannot restore the missing metal.'],
 'valve-springs':['Test spring load','Spring tester','Spring','Compare spring force at the same test height. Find the weak spring.','Load in range','Low force','Fit a matched spring','Reuse at the same height','A weak spring can lose control of the valve at high rpm. Check replacement force at the specified height.'],
 valvetrain:['Check valve lash','Feeler gauge','Valve','On this adjustable setup the cam is on its base circle. Check each intake gap.','Lash in range','Too tight','Increase clearance','Reduce clearance','Tight lash can stop a hot valve closing fully. Recheck after locking the adjuster.'],
 radiator:['Find a radiator leak','Cold pressure test','Zone','The cold radiator is under test. Inspect the seams for escaping coolant.','Dry seam','Coolant seep','Repair the leaking seam','Change the thermostat','A thermostat controls flow. It cannot seal a leak. The repaired radiator must hold pressure.'],
 'engine-cooling':['Trace an airflow fault','Fan circuit test','Test','This electric fan is commanded on. Check power, ground and motor response on the test rig.','Pass','Motor stalled','Replace the failed fan motor','Replace the radiator','Power and ground passed but the motor stalled. Restoring airflow helps the car cool at low speed.']
};
export function lesson({board,note,desc,meter,done,part,title}){
 const [name,tool,point,guide,good,bad,fix,wrong,why]=lessons[part.slot];
 const fan=part.slot==='engine-cooling',pair=part.slot==='rods';
 const fault=fan?2:Math.floor(Math.random()*3);
 const seen=new Set(),outputs=[];
 const metric={
  block:['Change in bore diameter',1],crankshaft:['Difference across journal',1],
  pistons:['Ring end gap',1],bearings:['Flattened strip width',-1],
  'cylinder-head':['Gap under straightedge',1],cams:['Lobe height',-1],
  'valve-springs':['Spring force',-1],valvetrain:['Valve clearance',-1]
 }[part.slot];
 const oneSided=['block','crankshaft','cylinder-head'].includes(part.slot);
 const make=(parent,tag,text,cls)=>{
  const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;
 };
 const tap=(parent,text,action)=>{
  const b=make(parent,'button',text);b.type='button';b.onclick=action;return b;
 };
 title.textContent=name;note.textContent=guide;
 board.classList.add('lesson');desc.textContent='Practice only · Specs vary by engine';
 const art=make(board,'div','','lesson-art diagram');
 art.style.setProperty('--diagram',drawing(part.slot));
 make(art,'strong',tool);
 const panel=make(board,'div','','lesson-tools');
 const heading=make(panel,'strong','Inspect all three');
 const rack=make(panel,'div','','lesson-rack');
 meter.textContent='0 / 3';
 const labels=fan?['Power','Ground','Motor']:[1,2,3].map(i=>point+' '+i);
 function readingAt(i){
  if(!metric)return reading(i);
  const rail=make(outputs[i],'i','','reading-rail');
  const location=i===fault?(metric[1]>0?85:15):43+Math.floor(Math.random()*15);
  rail.style.setProperty('--pointer',location+'%');
  rail.style.setProperty('--start',oneSided?'0%':'35%');
  const status=location>65?'High':location<35?'Low':'In range';
  rail.setAttribute('role','img');rail.setAttribute('aria-label',metric[0]+' · '+status);
  outputs[i].parentElement.setAttribute('aria-label',labels[i]+' · '+metric[0]+' · '+status);
  return '';
 }
 const reading=i=>pair?(i+1)+' / '+(i===fault?8:i+1):i===fault?bad:good;
 function hint(text){note.textContent=text;note.classList.add('retry')}
 function diagnose(){
  heading.textContent='Select the fault';
  meter.textContent='Find fault';
  note.textContent=metric?metric[0]+' · Tap the reading outside the green band.':pair?'Which rod has the wrong cap number?':guide;
 }
 function choose(){
  panel.replaceChildren();note.classList.remove('retry');
  note.textContent=labels[fault]+' · '+bad+'. Choose the repair.';
  make(panel,'strong','Workshop decision');
  const choices=make(panel,'div','','lesson-rack');
  for(const text of Math.random()<.5?[fix,wrong]:[wrong,fix]){
   tap(choices,text,()=>{
    if(text!==fix){hint(why);return}
    panel.replaceChildren();note.classList.remove('retry');note.textContent=why;
    meter.textContent='Verify';
    make(panel,'strong',fix);
    const retest=tap(panel,'Recheck · '+labels[fault],()=>{
     retest.remove();
     if(metric){
      const rail=make(panel,'i','','reading-rail');
      rail.style.setProperty('--pointer','50%');rail.style.setProperty('--start',oneSided?'0%':'35%');
     }
     make(panel,'strong','✓ '+(pair?'Cap numbers match':good),'verified');
     meter.textContent='Passed';
     tap(panel,'Finish repair · $'+part.cost,done).focus();
    });retest.focus();
   });
  }
  choices.firstChild.focus();
 }
 for(const [i,label] of labels.entries()){
  const b=tap(rack,'',()=>{
   if(seen.size===3){
    if(i===fault)choose();else hint(label+' passed. Compare the other readings.');
    return;
   }
   if(seen.has(i))return;
   seen.add(i);outputs[i].replaceChildren();const result=readingAt(i);if(result)outputs[i].textContent=result;b.classList.add('measured');
   meter.textContent=seen.size+' / 3';
   if(seen.size===3)diagnose();
  });
  make(b,'span',label);outputs.push(make(b,'b','Check'));
 }
}
