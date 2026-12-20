// In-game pressure allowance for each fitted kit. The compressor's
// flow/HP ceiling, wear, load and spool still limit actual manifold pressure.
export function buttonSetup(turbo,nitrous,setting={}){
 const limit=turbo?Math.min(10,Math.max(1,Math.floor(turbo.psi*.5))):0;
 const mode=turbo&&(!nitrous||setting.mode==='boost')?'boost':nitrous?'nitrous':'';
 const psi=Math.min(limit,Number.isInteger(setting.psi)?Math.max(1,setting.psi):3);
 return {mode,psi,limit};
}
export function scrambleSpec(spec,request){
 const motor=spec.powertrain.engine,turbo=motor.adders?.turbo;
 if(!turbo||!request)return spec;
 const extra=buttonSetup(turbo,false,{psi:request}).psi;
 const engine={...motor,adders:{...motor.adders,turbo:{...turbo,psi:turbo.psi+extra}}};
 return {...spec,engine,powertrain:{...spec.powertrain,engine}};
}
