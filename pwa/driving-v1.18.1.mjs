// The drag strip reserves the four arrow keys for timed corrections.
// Free-steering events also accept arrows alongside WASD and touch.
const alias={KeyW:'ArrowUp',KeyS:'ArrowDown',KeyA:'ArrowLeft',KeyD:'ArrowRight',ShiftLeft:'Clutch',ShiftRight:'Clutch'};
export const drivingKey=code=>alias[code]??code;
export function readDriver(held,touch,sample){
 const pressed=new Set([...held].map(drivingKey).concat([...touch.values()]));
 const pad=sample?.race??{};
 const button=(key,name)=>pressed.has(key)?1:Number(pad[name]||0);
 const steer=Number(pressed.has('ArrowRight'))-Number(pressed.has('ArrowLeft'));
 return {gas:button('ArrowUp','throttle'),brake:button('ArrowDown','manualBrake'),
  hand:button('Space','handbrake'),clutch:button('Clutch','clutch'),
  steer:steer||pad.steer||0,shift:button('KeyE','upshift')-button('KeyQ','downshift'),
  menu:!!pad.pause};
}
