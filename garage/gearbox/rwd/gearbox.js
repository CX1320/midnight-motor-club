class RWDGearbox {
 constructor(type,state={}){if(!['automatic','manual'].includes(type))throw Error('Invalid type');this.type=type;this.order=['rear_mount','gearbox',type==='automatic'?'converter':'clutch'];this.state=state;state.stage??=0;state.inventory??=[];state.fitted??=Object.fromEntries(this.order.map(id=>[id,{id,type,condition:100,durability:100}]));this.done=new Set();this.pending=null;}
 get stage(){return this.state.stage} get runnable(){return this.stage===0&&!this.pending} get slot(){return this.order[this.pending?this.stage-1:this.stage]} get bolts(){return ({rear_mount:2,gearbox:6,converter:4,clutch:6})[this.slot]||0}
 get compatible(){return this.state.inventory.filter(p=>p.id===this.order[this.stage-1]&&p.type===this.type)}
 select(p){if(this.pending||!this.compatible.includes(p))return false;this.pending=p;this.done.clear();return true}
 click(i){if(!Number.isInteger(i)||i<0||i>=this.bolts||this.done.has(i))return false;this.done.add(i);if(this.done.size===this.bolts){let k=this.slot;if(this.pending){this.state.inventory.splice(this.state.inventory.indexOf(this.pending),1);this.state.fitted[k]=this.pending;this.state.stage--;this.pending=null}else{this.state.inventory.push(this.state.fitted[k]);this.state.fitted[k]=null;this.state.stage++}this.done.clear()}return true}
}
if(typeof module!=='undefined')module.exports=RWDGearbox;
