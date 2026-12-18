// Reduced elastic shaft model. Actual driveshaft/halfshaft strength,
// stiffness and lash require part-specific calibration. The car's tyre
// solver and drivetrain must supply coupled endpoint motion.
function finite(n,label,min=-Infinity,max=Infinity){
 if(!Number.isFinite(n)||n<min||n>max)throw new RangeError('Invalid '+label);
 return n;
}
function elasticTwist(relativeAngle,lash){
 return Math.sign(relativeAngle)*Math.max(0,Math.abs(relativeAngle)-lash);
}
export function axleShaftForces(spec,{relativeAngleRad,relativeOmegaRadS}){
 const k=finite(spec.stiffnessNmPerRad,'shaft stiffness',0);
 const c=finite(spec.dampingNmPerRadS,'shaft damping',0);
 const lash=finite(spec.lashRad,'shaft backlash',0);
 const twist=elasticTwist(finite(relativeAngleRad,'relative shaft angle'),lash);
 const rate=finite(relativeOmegaRadS,'relative shaft speed');
 const elasticNm=k*twist;
 // Teeth are not coupled while in the backlash dead zone.
 const dampingNm=(lash===0||twist!==0)?c*rate:0;
 const torqueNm=elasticNm+dampingNm;
 return {torqueNm,elasticNm,dampingNm,storedEnergyJ:.5*k*twist**2,
  dissipatedPowerW:dampingNm*rate,
  overloaded:Math.abs(torqueNm)>finite(spec.designTorqueNm,'shaft design torque',0)};
}
// Use the two endpoint angles/velocities from the coupled drivetrain solver,
// never add a "preload torque bonus" on launch. Loading against restrained
// tyres stores actual elastic energy in the shaft; release can unload it.
export function stepAxleTwist(spec,state,{inputOmega,outputOmega},dt){
 finite(dt,'axle step',0,.25);
 const rate=finite(inputOmega,'input shaft speed')-finite(outputOmega,'output shaft speed');
 const relativeAngleRad=finite(state.relativeAngleRad,'relative angle')+rate*dt;
 const forces=axleShaftForces(spec,{relativeAngleRad,relativeOmegaRadS:rate});
 return {relativeAngleRad,...forces};
}
