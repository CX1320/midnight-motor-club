// In-game ignition advance relative to the existing engine map, in degrees.
export const stockLimit=20,raceLimit=40;
export const timingRange=ecu=>ecu?raceLimit:stockLimit;
export const validOffset=v=>Number.isInteger(v)&&Math.abs(v)<=raceLimit;
