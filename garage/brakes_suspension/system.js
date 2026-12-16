const layouts=['macpherson','double_wishbone','irs','live_leaf','live_coil','four_link'];
const brakes={disc:['caliper','pads','rotor'],drum:['drum','shoes','wheel_cylinder']};
const suspension={macpherson:['strut'],double_wishbone:['shock','spring'],irs:['shock','spring'],live_leaf:['shock','leaf_pack','shackles'],live_coil:['shock','spring'],four_link:['coilover','links']};
class Corner {
 constructor(config,inventory=[]){if(!layouts.includes(config.layout)||!brakes[config.brake])throw Error('Invalid configuration');this.config=config;this.inventory=inventory;this.order=['wheel',...brakes[config.brake],...suspension[config.layout]];this.fitted=config.fitted||Object.fromEntries(this.order.map(slot=>[slot,{slot,compatibility:config.compatibility,condition:100,durability:100}]));this.done=new Set();this.pending=null;}
 get slot(){return this.order.find(k=>this.fitted[k]);}
 get missing(){return [...this.order].reverse().find(k=>!this.fitted[k]);}
 get compatible(){return this.inventory.filter(p=>p.slot===this.missing&&p.compatibility===this.config.compatibility);}
 get runnable(){return this.order.every(k=>this.fitted[k])&&!this.pending;}
 get bolts(){return ({wheel:5,caliper:2,pads:2,rotor:1,drum:1,shoes:2,wheel_cylinder:2,strut:3,shock:2,spring:2,leaf_pack:3,shackles:2,coilover:2,links:4})[this.pending?.slot||this.slot]||0;}
 select(p){if(!this.compatible.includes(p))return false;this.pending=p;this.done.clear();return true;}
 click(i){if(!Number.isInteger(i)||i<0||i>=this.bolts)return false;this.done.add(i);if(this.done.size!==this.bolts)return false;if(this.pending){this.fitted[this.pending.slot]=this.pending;this.inventory.splice(this.inventory.indexOf(this.pending),1);this.pending=null;}else{const k=this.slot;this.inventory.push(this.fitted[k]);this.fitted[k]=null;}this.done.clear();return true;}
}
function convert(config,job,shop){if(shop!=='pro_parts')throw Error('Shop only');if(job==='four_link'&&config.end==='rear'&&['live_leaf','live_coil'].includes(config.layout))return {...config,layout:'four_link',fitted:undefined};if(job==='disc'&&config.brake==='drum')return {...config,brake:'disc',fitted:undefined};throw Error('Unsupported conversion');}
const api={Corner,convert,layouts,brakes,suspension};if(typeof module!=='undefined')module.exports=api;else window.BrakesSuspension=api;
