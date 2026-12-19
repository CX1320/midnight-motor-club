// Keep the item explanation short enough for the phone footer.
const notes={
 block:'Houses the cylinders. A sound block tolerates more cylinder pressure.',
 crankshaft:'Turns piston force into rotation. A fresh crank reduces friction.',
 bearings:'Support the crank. Fresh bearings reduce drag and restore wear life.',
 rods:'Connect the pistons to the crank. Fresh rods restore fatigue life.',
 pistons:'Seal the cylinders. Fresh pistons restore lost torque.',
 'cylinder-head':'Feeds air to the cylinders. A sound head restores high-RPM flow.',
 cams:'Time the valves. Fresh cams restore high-RPM breathing.',
 'valve-springs':'Close the valves. Fresh springs help maintain flow at high RPM.',
 valvetrain:'Opens and closes the valves. Replacing worn gear restores torque.',
 radiator:'Sheds coolant heat. A fresh core improves cooling on a long pull.',
 'engine-cooling':'Circulates coolant. A healthy system helps prevent overheating.',
 headgasket:'Seals the head to the block so cylinder pressure stays in and coolant stays out.',
 plug:'Ignites the mixture. Clean plugs help prevent misfires.',
 filter:'Traps dirt in the intake. A clean filter restores airflow.',
 oil:'Lubricates the engine. Fresh oil helps protect the bearings.',
 coolant:'Carries heat to the radiator. Refill to control engine temperature.',
 intake:'Feeds air to the cylinders.',exhaust:'Routes exhaust gas out of the engine.',
 cam:'Sets valve timing.',clutch:'Connects the engine to the manual gearbox.',
 converter:'Multiplies engine torque at launch.',diff:'Sets wheel torque and road speed per gear.',
 tyres:'Transfer power to the road.',pads:'Slow the car after the finish.'
};
const performance={
 intake:'Feeds air into the engine. A freer passage can help it breathe at high revs.',
 exhaust:'Headers guide exhaust pulses out of the cylinders to help the next charge in.',
 cam:'Changes when the valves open. A race grind can trade low-end pull for top-end power.',
 clutch:'Clamps the engine to the gearbox. More holding force helps stop slip under load.',
 converter:'Lets an auto build revs against the brakes and multiplies torque on launch.',
 diff:'Changes how far the car travels per engine revolution. Short gearing favours launch.',
 tyres:'Drag tyres use a softer compound to help the driven wheels hook up on launch.',
 pads:'Clamp the discs to slow the car. Performance pads can resist fade when hot.'
};
export function partNote(p){
 if(!p)return '';
 if(p.source==='raceworks')return p.description;
 if(p.contents)return p.description+' Restores lubrication, cooling and spark.';
 const key=p.part?.split('/')[1]??p.componentType??p.kind??p.family??(p.volumeLitres?'oil':null);
 if(p.source==='original')return (notes[key]??'Factory part.')+' Restores the factory setup.';
 if(p.source==='takeoff'&&p.billet)return key==='block'?'A stronger billet block copes with higher cylinder pressure than stock.':'Larger ports help this billet head breathe more freely at high revs.';
 if(p.family&&performance[p.family])return performance[p.family]+(p.description?.includes('surcharge')?' Pits +10%.':'');
 if(p.unlimited)return 'Old oil lubricates the bearings but offers less protection than fresh oil.';
 return notes[key]??p.description??'';
}
