// Pressure-domain engine voice. Two crank rotations per firing cycle.
// Unequal-length headers offset arrival times at the collector, not crank speed.
const tau=Math.PI*2;
const signatures={
 boxer:[1,.69,1,.75],v8:[1,.64,.87,.69,.97,.95,.57,.86],v6:[1,.74,.96,.78,.97,.8],
 i6:[1,.92,.96,.89,.99,.95],i4:[1,.86,.96,.9],rotary:[1,.96,1,.98]
};
// Broadband road bed plus two damped rubber resonances. Independent random
// streams for the road and engine keep throttle and wheel excitation separate.
export class TyreSound{
 constructor(rate,seed){
  this.rate=rate;this.seed=seed;this.chase=1-Math.exp(-1/(rate*.034));
  this.road=0;this.squeal=0;this.low=0;this.high=0;this.body=0;this.phase=0;
  this.a=0;this.b=0;this.c=0;this.d=0;this.jitter=0;
  this.r1=Math.exp(-230/rate);this.r2=Math.exp(-490/rate);
  this.set();
 }
 set({roll=0,skid=0,speed=0,pitch=700,tread=0}={},volume=0){
  this.roll=roll*volume;this.skid=skid*volume;
  this.step=Math.min(1700,speed*27)/this.rate;this.tread=tread;
  this.p=2*this.r1*Math.cos(tau*pitch/this.rate);
  this.q=2*this.r2*Math.cos(tau*pitch*1.63/this.rate);
 }
 next(){
  this.road+=(this.roll-this.road)*this.chase;
  this.squeal+=(this.skid-this.squeal)*this.chase;
  if(this.road+this.squeal<.00001)return 0;
  this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
  const noise=this.seed/2147483648-1;
  this.jitter+=.002*(noise-this.jitter);
  this.phase+=this.step*(1+this.jitter);
  if(this.phase>=1)this.phase--;
  this.high+=.31*(noise-this.high);this.low+=.062*(this.high-this.low);this.body+=.012*(this.low-this.body);
  const tread=1+this.tread*.24*Math.sin(tau*this.phase);
  const rumble=(.34*(this.high-this.low)+.81*(this.low-this.body))*tread;
  const a=.012*noise+this.p*this.a-this.r1*this.r1*this.b;
  const c=.026*noise+this.q*this.c-this.r2*this.r2*this.d;
  this.b=this.a;this.a=a;this.d=this.c;this.c=c;
  return .72*this.road*rumble+this.squeal*.62*Math.tanh(.98*a+.59*c+.27*this.high);
 }
}
export class Exhaust{
 constructor(rate,type='i4',litres=2,turbo=false,seed=53,exit='standard'){
  this.rate=rate;this.type=type;this.turbo=turbo;this.seed=seed;
  // A second intake tract is excited by the same firing pulses. Its
  // short resonance and intake air noise follow the linkage under load.
  this.bore=0;this.throat=0;this.lastThroat=0;
  const damping=Math.exp(-420/rate);
  this.boreA=2*damping*Math.cos(tau*(type==='v8'?245:type==='i4'?345:290)/rate);
  this.boreB=damping*damping;
  this.grinds=0;this.scrape=0;this.tooth=0;this.ring=0;this.lastRing=0;this.damping=Math.exp(-355/rate);
  this.resonance=2*this.damping*Math.cos(tau*1730/rate);
  this.pulses=signatures[type]||signatures.i4;
  this.intake=0;this.pipe=0;this.prev=0;this.fast=0;this.slow=0;this.low=0;
  this.rpm=820;this.load=0;this.phase=0;this.fire=0;this.gain=0;this.boost=0;
  // Separate charge noise from the combustion and tyre random streams.
  this.rotor=0;this.spray=0;this.nozzle=0;this.sibilance=0;this.valve=0;
  this.solenoid=0;this.chargeSeed=seed+7351;this.ventPhase=0;
  this.valveDecay=Math.exp(-1/(rate*.012));
  this.jetAttack=1-Math.exp(-1/(rate*.006));
  this.release=0;this.spool=0;this.hiss=0;this.air=0;this.shift=0;this.tyres=new TyreSound(rate,seed+37);
  const size=Math.max(.7,Math.min(1.45,Math.sqrt(litres/this.pulses.length/.52)));
  const [length,edge]=({hood:[.31,.64],bumper:[.39,.57],front:[.53,.51],zoomies:[.24,.76],horns:[.72,.48]})[exit]??[1,.39];
  this.response=edge;
  this.line=new Float32Array(Math.round(rate*length*(type==='rotary'?.00255:.0041*size)));
  this.port=new Float32Array(Math.round(rate*(type==='boxer'?.00197:.00131)*size));
  this.a=0;this.b=0;
  this.decay=Math.exp(-1/(rate*.00129*size));this.edge=Math.exp(-1/(rate*.00024));
  this.vent=Math.exp(-1/(rate*.104));this.clunk=Math.exp(-1/(rate*.031));
  this.chase=1-Math.exp(-1/(rate*.021));
  this.set({});
 }
 set({faults,rpm=0,throttle=0,secondary=0,gear=0,boostPsi=0,blower=false,centrifugal=false,spraying=false,volume=0,road,grindCount=this.grinds}){
  this.misfire=faults?.spark??0;
  this.tap=Math.max(0,(faults?.knock??0)-.16);
  this.rumble=faults?.bearings??0;
  this.rattle??=0;this.beat??=0;
  this.blower=blower;this.centrifugal=centrifugal;
  if(spraying&&!this.jet)this.valve=1;
  this.jet=spraying?1:0;
  this.boreTarget=secondary;
  const count=grindCount;
  if(count>this.grinds)this.scrape=1;
  this.grinds=count;
  if(gear!==this.gear&&this.gear!==undefined&&this.rpm>1700)this.shift=.6;
  this.gear=gear;
  if(this.turbo&&this.power>.42&&throttle<.19&&this.rpm>2100&&volume&&this.boost>.14){
   this.release=this.boost;this.ventPhase=0;
  }
  this.target=Math.max(300,Math.min(13500,rpm));this.power=throttle;
  this.pressure=this.turbo||blower?Math.min(1,Math.max(0,boostPsi)/20+
   .28*throttle*Math.min(1,rpm/4700)):0;
  this.level=rpm>150?volume:0;this.tyres.set(road,volume);
 }
 next(){
  this.gain+=(this.level-this.gain)*this.chase;
  const contact=this.tyres.next();
  if(this.gain<.00001&&!this.level)return contact;
  const n=this.pulses.length;
  this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
  const random=this.seed/2147483648-1;
  this.load+=(this.power-this.load)*this.chase;
  this.rpm+=(this.target-this.rpm)*this.chase;
  this.boost+=(this.pressure-this.boost)*this.chase*.13;
  this.phase+=this.rpm*n/(120*this.rate);
  if(this.phase>=1){
   this.phase-=1;this.fire=(this.fire+1)%n;
   const variation=this.rpm<1250?.096:.034;
   this.phase+=random*variation*.21;
   this.beat=(this.beat+1)%31;
   const skip=(this.beat*11%31)<Math.floor(19*this.misfire);
   const pulse=skip?.09:this.pulses[this.fire]*(1+random*variation);
   this.rattle=this.tap*.37+(this.fire%2?0:this.rumble*.54);
   this.fast+=pulse;this.slow+=pulse;
   // Staggered collector on the flat four, cross-plane bank on V8s.
   if(this.type==='boxer')this.phase+=this.fire%2?.24:-.24;
   else if(this.type==='v8')this.phase+=[.18,-.16,.09,-.11,.16,.1,-.18,-.08][this.fire];
  }
  this.fast*=this.edge;this.slow*=this.decay;
  const burst=(this.slow-this.fast)*(1+random*(.065+.14*this.load));
  const echo=this.line[this.a],valve=this.port[this.b];
  this.pipe+=this.response*(burst+echo*.57-this.pipe);
  this.intake+=.62*(burst-valve*.55-this.intake);
  this.line[this.a]=this.pipe;this.port[this.b]=this.intake;
  if(++this.a===this.line.length)this.a=0;
  if(++this.b===this.port.length)this.b=0;
  const exhaust=this.pipe+.47*echo+(.15+this.load*.57)*this.intake;
  this.low+=.009*(exhaust-this.low);
  this.air+=.4*(random-this.air);this.hiss+=.13*(this.air-this.hiss);
  this.shift*=this.clunk;this.release*=this.vent;
  const flow=this.air-this.hiss;
  const air=flow*(.055+this.load*.14+this.boost*.19);
  let whine=0;
  if(this.turbo){
   // Rotor inertia follows manifold pressure. A throttle lift releases
   // turbulent air through the bypass and bleeds down with the turbine.
   this.spool=(this.spool+(735+this.boost*2670)*(1+.018*this.hiss)/this.rate)%1;
   this.ventPhase+=(11+this.release*19)/this.rate;
   const shaft=tau*this.spool;
   whine=this.boost*(.065*Math.sin(shaft)+.017*Math.sin(2*shaft)+.18*flow)
    +this.release*(.97+.28*Math.cos(tau*this.ventPhase))*flow;
  }
  if(this.blower){
   // Belt-driven rotor mesh and its harmonics track the crank directly.
   this.rotor=(this.rotor+this.rpm*(this.centrifugal?15:8)/(60*this.rate))%1;
   const mesh=tau*this.rotor+.036*this.hiss;
   whine+=(.015+.037*this.load+.093*this.boost)*(.73*Math.sin(mesh)+
    .31*Math.sin(2*mesh+.65)+.14*Math.sin(3*mesh)+.72*flow);
  }
  this.spray+=(this.jet-this.spray)*this.jetAttack;
  if(this.spray>.00001||this.valve>.00001){
   this.chargeSeed=(Math.imul(1664525,this.chargeSeed)+1013904223)>>>0;
   const gas=this.chargeSeed/2147483648-1;
   this.nozzle+=.74*(gas-this.nozzle);this.sibilance+=.26*(this.nozzle-this.sibilance);
   this.valve*=this.valveDecay;this.solenoid=(this.solenoid+2120/this.rate)%1;
   whine+=.40*this.spray*(this.nozzle-this.sibilance)+this.valve*(.155*gas+.075*Math.sin(tau*this.solenoid));
  }
  const firing=(exhaust-this.low)*(.54+this.load*1.27)*(1-this.shift);
  this.bore+=(this.boreTarget-this.bore)*this.chase*.65;
  let induction=0;
  if(this.bore>.0001){
   const charge=.00042*(burst-this.low+.21*(random-this.hiss));
   const response=this.boreA*this.throat-this.boreB*this.lastThroat+charge;
   this.lastThroat=this.throat;this.throat=response;
   induction=this.bore*this.load*(.42*Math.tanh(response)+.24*(this.intake-valve)+.14*(this.air-this.hiss));
  }else this.throat=this.lastThroat=0;
  const pressure=firing+air+whine+induction+this.shift*(this.pipe-this.low*.63+random*.12);
  this.prev+=(.26+this.load*.38)*(pressure-this.prev);
  let grind=0;
  if(this.scrape>0){
   this.scrape=Math.max(0,this.scrape-1/(this.rate*.22));
   this.tooth+=(92+this.rpm*.046)*(1+random*.16)/this.rate;
   const hit=this.tooth>=1;
   if(hit)this.tooth--;
   const impulse=hit?.26+.08*random:.036*random;
   const ring=impulse+this.resonance*this.ring-this.damping*this.damping*this.lastRing;
   this.lastRing=this.ring;this.ring=ring;
   grind=(.49*Math.tanh(ring)+.27*random)*Math.min(1,this.scrape*3,(1-this.scrape)*39);
  }
  this.rattle*=.987;
  const knock=this.rattle*(Math.sin(94*this.phase)+random*.75)+this.rumble*.07*random;
  return Math.tanh(this.prev*1.65+grind+knock)*this.gain+contact;
 }
}
if(typeof registerProcessor==='function'){
 class MotorMix extends AudioWorkletProcessor{
  constructor(){
   super();this.voices=[];this.ttl=0;
   this.port.onmessage=({data})=>{
    this.ttl=sampleRate*.45;
    for(let i=0;i<Math.max(this.voices.length,data.length);i++){
     const p=data[i],id=p?.identity;
     if(p&&this.voices[i]?.id!==id){
      const motor=new Exhaust(sampleRate,p.type,p.litres,p.turbo,57+19*i,p.exit);
      this.voices[i]={id,motor};
     }
     const v=this.voices[i];
     v.motor.set(p??{});v.pan=p?.pan??0;
    }
   };
  }
  process(_,outputs){
   const [l,r]=outputs[0];
   if((this.ttl-=l.length)<=0)for(const v of this.voices)v.motor.set({});
   for(const v of this.voices){
    for(let i=0;i<l.length;i++){const x=v.motor.next();l[i]+=x*(1-v.pan);r[i]+=x*(1+v.pan)}
   }
   return true;
  }
 }
 registerProcessor('mmc-exhaust',MotorMix);
}
