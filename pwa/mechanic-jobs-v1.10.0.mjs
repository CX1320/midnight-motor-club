// Original MMC short workshop puzzles. All figures are fictional job-card targets.
export const MIN_JOB_MS=12000;
export const JOBS=Object.freeze({
 torque:{name:'Wheel refit',pay:20,bay:'Bay 01',duration:'20–35 sec',description:'Set the tool to the job-card torque, then tighten the five fasteners in a star pattern.'},
 oil:{name:'Oil & filter',pay:25,bay:'Bay 02',duration:'20–40 sec',description:'Match a replacement filter and fill to the service-card level.'},
 tyres:{name:'Tyre pressure',pay:15,bay:'Bay 03',duration:'20–35 sec',description:'Adjust each tyre to the specified pressure and verify all four.'},
 electrical:{name:'Fuse diagnosis',pay:20,bay:'Bay 04',duration:'15–30 sec',description:'Test the circuits, locate the failed fuse and fit the matching rating.'}
});
export const validJobId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{16,80}$/.test(id);
function seeded(id){let n=2166136261;for(const c of id)n=Math.imul(n^c.charCodeAt(0),16777619);return max=>{n^=n<<13;n^=n>>>17;n^=n<<5;return(n>>>0)%max;};}
export function jobSetup(id,kind){
 if(!validJobId(id)||!Object.hasOwn(JOBS,kind))throw Error('Invalid work order');
 const next=seeded(id);
 if(kind==='torque'){const start=next(5),target=90+next(4)*10;return {target,order:Array.from({length:5},(_,i)=>(start+i*2)%5)};}
 if(kind==='oil'){return {filter:['AF-17','AF-24','AF-31'][next(3)],target:14+next(5)};}
 if(kind==='tyres'){const target=30+next(5);return {target,initial:Array.from({length:4},()=>target-3+next(7))};}
 const circuits=['Headlamps','Cabin fan','Rear demister'];return {circuits,fault:next(3),ratings:[10,15,20]};
}
export function createJob(id,kind){
 const spec=jobSetup(id,kind);const state={id,kind,spec,done:false,step:0,value:0,checked:[],feedback:''};
 if(kind==='torque')state.value=spec.target-20;
 if(kind==='tyres')state.value=spec.initial[0];
 return state;
}
export function performJobAction(previous,action){
 const s={...previous,checked:[...previous.checked],feedback:''};
 if(s.done||typeof action!=='string')return previous;
 const err=message=>{s.feedback=message;return s;};
 const success=()=>{s.done=true;s.feedback='Quality check passed. Ready to clock out.';return s;};
 const adjust=(min,max,step=1)=>{if(action==='plus'||action==='minus'){s.value=Math.min(max,Math.max(min,s.value+(action==='plus'?step:-step)));return true;}return false;};
 switch(s.kind){
 case 'torque':
  if(s.step===0){if(adjust(60,140,10))return s;if(action==='verify'){if(s.value!==s.spec.target)return err('Match the target torque first.');s.step=1;return s;}break;}
  if(/^bolt-[0-4]$/.test(action)){
   const n=Number(action.slice(-1));if(s.checked.includes(n))return err('That fastener is already checked.');
   if(n!==s.spec.order[s.checked.length])return err('Follow the indicated star sequence.');
   s.checked.push(n);if(s.checked.length===5)return success();return s;
  }break;
 case 'oil':
  if(s.step===0&&action.startsWith('filter-')){if(action.slice(7)!==s.spec.filter)return err('That filter does not match the service card.');s.step=1;s.value=0;return s;}
  if(s.step===1){if(adjust(0,24))return s;if(action==='verify'){if(s.value!==s.spec.target)return err(s.value<s.spec.target?'Level below target. Add oil.':'Level above target. Remove a little.');s.step=2;return s;}}
  if(s.step===2&&action==='verify')return success();
  break;
 case 'tyres':
  if(adjust(20,45))return s;
  if(action==='verify'){
   if(s.value!==s.spec.target)return err('Pressure must match the job card.');
   s.checked.push(s.step);s.step++;
   if(s.step===4)return success();s.value=s.spec.initial[s.step];return s;
  }break;
 case 'electrical':
  if(s.step===0&&/^test-[0-2]$/.test(action)){const n=Number(action.slice(-1));if(!s.checked.includes(n))s.checked.push(n);return s;}
  if(s.step===0&&/^circuit-[0-2]$/.test(action)){if(s.checked.length<3)return err('Test all three circuits first.');if(Number(action.slice(-1))!==s.spec.fault)return err('Select the circuit with no continuity.');s.step=1;return s;}
  if(s.step===1&&/^fuse-(10|15|20)$/.test(action)){if(Number(action.slice(5))!==s.spec.ratings[s.spec.fault])return err('Match the work-order fuse rating.');s.step=2;return s;}
  if(s.step===2&&action==='verify')return success();
 }
 return previous;
}
export function replayJob(id,kind,actions=[]){
 let state=createJob(id,kind);if(!Array.isArray(actions)||actions.length>300)throw Error('Invalid workshop progress');
 for(const action of actions){state=performJobAction(state,action);}
 return state;
}
export function requiredSteps(s){
 if(s.done)return [1,1];
 if(s.kind==='torque')return [s.step===0?0:1+s.checked.length,6];
 if(s.kind==='oil')return [s.step,3];
 if(s.kind==='tyres')return [s.step,4];
 return [s.step===0?s.checked.length:3+s.step,6];
}
