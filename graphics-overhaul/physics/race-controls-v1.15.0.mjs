// Presentation-only control skin. The calling track UI owns all inputs.
export const PEDALS={throttle:'accelerator',footBrake:'brake',clutchPedal:'clutch'};
export function skinDriveButton(doc,button,key){
 button.dataset.control=key;
 const pedal=PEDALS[key];
 if(pedal){
  button.setAttribute('aria-label',button.textContent);
  button.className+=' mmc-pedal mmc-pedal-'+pedal;
  const caption=doc.createElement('span');caption.className='mmc-pedal-caption';caption.textContent=button.textContent;
  const assembly=doc.createElement('span');assembly.className='mmc-pedal-assembly';assembly.setAttribute('aria-hidden','true');
  const arm=doc.createElement('span');arm.className='mmc-pedal-arm';
  const face=doc.createElement('span');face.className='mmc-pedal-face';
  const grip=doc.createElement('span');grip.className='mmc-pedal-grip';
  face.append(grip);assembly.append(arm,face);button.replaceChildren(assembly,caption);
 }else if(key==='handbrake')button.className+=' mmc-handbrake';
 else if(key==='upshift'||key==='downshift')button.className+=' mmc-shift';
 else if(key==='starter')button.className+=' mmc-ignition';
 else if(key==='nitrous')button.className+=' mmc-spray';
 else if(['up','down','left','right'].includes(key))button.className+=' mmc-qte-key';
 else button.className+=' mmc-range';
}
export function reflectDriveControls(buttons,control){
 const values={throttle:control.throttle,footBrake:control.footBrake,clutchPedal:control.clutchPedal,handbrake:control.handbrake,nitrous:control.nitrous,
  upshift:control.upshift,downshift:control.downshift,selectReverse:control.selectReverse,selectNeutral:control.selectNeutral,selectForward:control.selectForward,starter:control.starter,...control.heldDirections};
 for(const [key,button] of buttons){
  const travel=Math.max(0,Math.min(1,Number(values[key])||0));
  button.dataset.held=String(travel>.01);
  if(PEDALS[key])button.style.setProperty('--travel',String(travel));
 }
}
