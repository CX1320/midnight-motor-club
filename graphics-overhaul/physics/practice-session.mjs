// Guest practice coordinator. Data travels on the car, not a driver name.
// An ownership-checked garage adapter must persist returned car data. No
// public leaderboard, wallet, condition or inventory write is available here.
import {initialDragMeeting,advanceDragMeeting,dragMeetingResult,meetingLaneView} from './drag-meeting.mjs';
const copy=v=>structuredClone(v);
const has=(o,k)=>Object.hasOwn(o,k);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
export function practiceFitmentKey(build){
 if(!id(build?.vehicleId)||!id(build.variantId)||!id(build.revision)||!plain(build.fitted))throw new RangeError('Invalid fitted build');
 const slots=Object.entries(build.fitted).sort(([a],[b])=>a.localeCompare(b));
 if(slots.some(([k,p])=>!id(k)||!id(p?.id)||!id(p.revision)))throw new RangeError('Invalid fitted revisions');
 return JSON.stringify([build.vehicleId,build.variantId,build.revision,slots.map(([k,p])=>[k,p.id,p.revision])]);
}
export function validatePracticeTune(schema,values){
 if(!plain(schema)||!plain(values)||Object.keys(schema).length!==Object.keys(values).length)throw new RangeError('Invalid complete tune');
 const out={};
 for(const [k,rule] of Object.entries(schema)){
  if(!id(k)||['__proto__','constructor','prototype'].includes(k)||!has(values,k)||!plain(rule))throw new RangeError('Invalid tune field');
  const value=values[k];
  if(rule.kind==='boolean'){
   if(typeof value!=='boolean')throw new RangeError('Invalid tune toggle '+k);
  }else if(rule.kind==='choice'){
   if(!Array.isArray(rule.choices)||!rule.choices.length||!rule.choices.every(id)||!rule.choices.includes(value))throw new RangeError('Invalid tune option '+k);
  }else if(rule.kind==='number'){
   if(!Number.isFinite(rule.min)||!Number.isFinite(rule.max)||rule.max<rule.min||!Number.isFinite(value)||value<rule.min||value>rule.max)throw new RangeError('Out of fitted tuning range '+k);
   if(rule.step!==undefined&&(!Number.isFinite(rule.step)||rule.step<=0||Math.abs((value-rule.min)/rule.step-Math.round((value-rule.min)/rule.step))>1e-7))throw new RangeError('Invalid tune increment '+k);
  }else throw new RangeError('Unknown fitted tune type');
  out[k]=value;
 }
 return out;
}
export function initialPracticeData(plate){
 if(!/^[A-Z]{3}-[0-9]{3}$/.test(plate))throw new RangeError('Invalid car registration');
 return {plate,schemaVersion:1,tunes:[null,null,null],runs:[]};
}
function checkedData(plate,data){
 const fallback=initialPracticeData(plate);
 if(data==null)return fallback;
 if(!plain(data)||data.plate!==plate||data.schemaVersion!==1||!Array.isArray(data.tunes)||data.tunes.length!==3||!Array.isArray(data.runs))throw new RangeError('Invalid car practice data');
 return copy(data);
}
function slotIndex(n){if(!Number.isInteger(n)||n<1||n>3)throw new RangeError('Choose one of three tune slots');return n-1;}
// Private, non-authoritative per-car timing record. A DQ/crash updates
// latest without replacing an existing valid best. This helper cannot
// authorize a public leaderboard or a race settlement.
export function updatePracticeRecord(previous,venue,slip,{finalSlipReady,mode}){
 if(!['guest','driver'].includes(mode)||!plain(slip)||typeof venue!=='string'||!venue)throw new RangeError('Invalid private time slip');
 const valid=finalSlipReady===true&&slip.finished===true&&slip.dq===false&&slip.crashed===false&&Number.isFinite(slip.etS)&&slip.etS>0&&Number.isFinite(slip.trapMph)&&slip.trapMph>0;
 const row={mode,valid,rtS:slip.rtS,etS:slip.etS,trapMph:slip.trapMph,dq:slip.dq,crashed:slip.crashed,intervals:copy(slip.intervals),fouls:copy(slip.fouls)};
 if(previous?.venue!==venue&&previous!=null)throw new RangeError('Wrong practice venue');
 const best=previous?.best??null;
 return {venue,latest:row,best:valid&&(!best||row.etS<best.etS)?row:best};
}
export function createGuestPractice({timing,plate,build,tuneSchema,appliedTune,carData,makeParticipant,persist}){
 if(typeof makeParticipant!=='function'||typeof persist!=='function')throw new TypeError('Garage adapter required');
 const fitment=practiceFitmentKey(build),schema=copy(tuneSchema);
 let data=checkedData(plate,carData),saved=validatePracticeTune(schema,appliedTune),draft=copy(saved);
 let phase='ready',paused=false,meeting=null,lane=null,result=null;
 if(!id(timing?.trackId)||!id(timing.trackRevision)||!Number.isFinite(timing.finishM)||timing.finishM<=0)throw new RangeError('Invalid practice venue');
 const venue=[timing.trackId,timing.trackRevision,timing.finishM].join(':');
 const currentRecord=()=>data.runs.find(x=>x.venue===venue)??{venue,latest:null,best:null};
 function store(next,apply=null){
  // Only this car's isolated data and explicit tune are sent. Callers must
  // reject stale ownership/fitment or failed writes, never patch cash.
  persist({plate,fitment,practice:copy(next),appliedTune:apply===null?null:copy(apply)});
  data=next;
 }
 function start(){
  if(!['ready','results'].includes(phase))throw new RangeError('Practice already running');
  const participant=makeParticipant(copy(draft));
  if(participant?.spec?.plate!==plate||practiceFitmentKey(participant.spec.build)!==fitment||participant.initial?.mode!=='guest'||participant.admission?.mode!=='guest')throw new RangeError('Guest car or fitment changed');
  // Each pass must be rebuilt from the garage's unchanged condition and
  // consumption snapshot plus its temporary tune. Never reuse a simulated
  // race state, nor expose that state to the persistence adapter.
  const initial=copy(participant.initial);
  const next=initialDragMeeting(timing,{mode:'guest',participants:[{...participant,initial}]});
  meeting=next;lane=participant.spec.laneId;result=null;paused=false;phase='running';
 }
 function advance(controls,elapsedS){
  if(phase!=='running'||paused)return view();
  meeting=advanceDragMeeting(meeting,{[lane]:controls},elapsedS);
  const status=dragMeetingResult(meeting),slip=status.slips[0];
  if(status.finalSlipReady||meeting.lanes[lane].car.phase==='impact'){
   // An impact is a terminal guest attempt, not a choreographed stop or
   // valid pass. Expose it explicitly and allow a fresh attempt/exit.
   const rec=updatePracticeRecord(currentRecord(),venue,slip,{finalSlipReady:status.finalSlipReady,mode:'guest'}),row=rec.latest;
   const next={...data,runs:[rec,...data.runs.filter(x=>x.venue!==venue)]};
   store(next);result=row;phase='results';paused=false;
  }
  return view();
 }
 function view(){return {phase,paused,plate,fitment,record:copy(currentRecord()),result:copy(result),draft:copy(draft),dirty:JSON.stringify(draft)!==JSON.stringify(saved),
  slots:data.tunes.map((s,i)=>({name:'Tune '+(i+1),saved:s!==null,compatible:s?.fitment===fitment})),
  lane:meeting?meetingLaneView(meeting,lane):null,clockS:meeting?.clockS??0,rewardsAllowed:false};}
 function tuneReady(){if(!['ready','results'].includes(phase))throw new RangeError('Cannot tune during a practice pass');}
 return {start,advance,view,pause(value){if(typeof value!=='boolean'||phase!=='running')throw new RangeError('Pause available during practice');paused=value;return view();},
  edit(values){tuneReady();draft=validatePracticeTune(schema,values);return view();},
  apply(){tuneReady();store(data,draft);saved=copy(draft);return view();},
  saveSlot(n){tuneReady();const tunes=copy(data.tunes);tunes[slotIndex(n)]={fitment,values:copy(draft)};store({...data,tunes});return view();},
  loadSlot(n){tuneReady();const t=data.tunes[slotIndex(n)];if(t?.fitment!==fitment)throw new RangeError('Saved tune does not match current fitted parts');draft=validatePracticeTune(schema,t.values);return view();},
  exit(destination){if(!['track','garage'].includes(destination))throw new RangeError('Invalid practice exit');phase='exited';meeting=null;paused=false;draft=copy(saved);return {destination,...view()};}};
}
