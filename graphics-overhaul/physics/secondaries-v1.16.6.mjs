// Game calibration for progressive linkage. Fully open at full travel.
// Unmodified jets and linkage preserve the existing factory torque curve.
export const stockOpening=65;
export const validOpening=n=>Number.isInteger(n)&&n>=30&&n<=90&&n%5===0;
export const validTrim=n=>Number.isInteger(n)&&Math.abs(n)<=10;
export function secondarySettings(jets){
 return {secondaryJet:validTrim(jets?.secondaryJet)?jets.secondaryJet:0,
  secondaryOpen:validOpening(jets?.secondaryOpen)?jets.secondaryOpen:stockOpening};
}
export function opening(throttle,start=stockOpening){
 const x=Math.min(1,Math.max(0,(100*throttle-start)/(100-start)));
 return x*x*(3-2*x);
}
export function secondaryCharge(engine,throttle,rpm){
 const lift=opening(throttle,engine.secondaryOpen);
 const flow=Math.max(0,Math.min(1,(rpm/engine.designRpm-.18)/.45));
 const trim=engine.secondaryJet??0;
 const mixture=.0007*(4-(trim-2)**2);
 // Earlier opening helps at rpm but can bog a motor under low-speed load.
 const linkage=lift-opening(throttle);
 return 1+lift*flow*mixture+linkage*(.09*flow-.055);
}
