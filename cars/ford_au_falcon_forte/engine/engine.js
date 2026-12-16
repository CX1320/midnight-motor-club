(function(root){
'use strict';
const order=['intake','fuel','ignition','head','internals'];
class Engine {
 constructor(data,state={}){this.data=data;this.state=state;state.stage??=0;state.inventory??=[];state.fitted??=data.parts.map(p=>({...p}));this.pending=null;this.done=new Set();}
 get stage(){return this.state.stage} get runnable(){return this.stage===0&&!this.pending} get label(){return this.state.aftermarketECU||this.state.carburettor?'TUNING':'TIMING'}
 get compatible(){return this.stage?this.state.inventory.filter(p=>p.id===order[this.stage-1]&&p.compatibility===this.data.engine):[]}
 select(part){if(this.pending||!this.compatible.includes(part))return false;this.pending=part;this.done.clear();return true}
 get bolts(){return this.data.bolts[this.pending?this.stage-1:this.stage]||[]}
 click(i){if(!Number.isInteger(i)||i<0||i>=this.bolts.length||this.done.has(i))return false;this.done.add(i);if(this.done.size!==this.bolts.length)return false;if(this.pending){this.state.fitted[this.stage-1]=this.pending;this.state.inventory.splice(this.state.inventory.indexOf(this.pending),1);this.state.stage--;this.pending=null}else{this.state.inventory.push(this.state.fitted[this.stage]);this.state.fitted[this.stage]=null;this.state.stage++}this.done.clear();return true}
}
root.AUEngine=Engine;if(typeof module!=='undefined')module.exports=Engine;
})(typeof globalThis!=='undefined'?globalThis:this);
