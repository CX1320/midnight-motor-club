// Driver lifts the accelerator: apply a bounded physical front steering
// correction, not a position reset or fake grip. The actual four tyre
// contacts decide how much of the correction is possible.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function coastSteering(pose,lane,control,previousSteerRad=0,dt){
 const speed=pose.forwardSpeedMps,offset=pose.lateralM-lane.centerM,yaw=Math.atan2(Math.sin(pose.yawRad),Math.cos(pose.yawRad));
 const throttle=control.throttle??0,footBrake=control.footBrake??0,handbrake=control.handbrake??0;
 const eligible=throttle<=.08&&speed>2.5&&footBrake<.65&&handbrake<.1&&Math.abs(yaw)<.55&&pose.lateralM>lane.leftM&&pose.lateralM<lane.rightM;
 const disturbed=Math.abs(offset)>.035||Math.abs(yaw)>.006||Math.abs(pose.lateralVelocityMps)>.06||Math.abs(pose.yawRateRadS)>.025;
 let goal=0;
 if(eligible&&disturbed){
  // Desired inward drift is proportional to the distance from the lane
  // centre. Damp present lateral velocity and yaw rate before reapplying
  // power, so the car doesn't zig-zag across the centre line.
  const desiredLateral=clamp(-offset*1.15,-1.65,1.65),heading=Math.atan2(desiredLateral,speed);
  const limit=Math.min(.12,1.15/speed);
  goal=clamp(1.45*(heading-yaw)-.16*pose.yawRateRadS-.32*(pose.lateralVelocityMps-desiredLateral)/speed,-limit,limit);
 }
 // Steering unwinds promptly when the driver gets back into the throttle;
 // neither steering input nor chassis position jumps between frames.
 const rate=eligible?.65:1.35,delta=clamp(goal-previousSteerRad,-rate*dt,rate*dt);
 return {steerRad:previousSteerRad+delta,active:eligible&&disturbed,goalRad:goal};
}
