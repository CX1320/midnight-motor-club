// First official MMC quarter-mile venue policy. Runtime coordinator owns
// the random input (never take this from a player). Guest can use local RNG.
import {defineDragTiming,FOOT_M} from './drag-timing.mjs';
export const FIRST_TRACK_TIMED_M=1320*FOOT_M;
export const FIRST_TRACK_SHUTDOWN_M=400;
export const OFFICIAL_STAGE_MOVE_SECONDS=10;
export const CLASSIC_RT_PERFECT_S=.5;
// A shared two-second minimum after staging. Keep the random spread for each starter.
export const MIN_STAGE_HOLD_S=2;
export function defineFirstTrackTiming(track,{stageBeamHeightM,approachGapM,randomUnit}){
 if(track?.requiresScrutineering!==true||Math.abs(track.timedLengthM-FIRST_TRACK_TIMED_M)>1e-7||track.shutdownLengthM!==FIRST_TRACK_SHUTDOWN_M||track.lanes?.length!==2)throw new RangeError('First official quarter-mile venue must have 400 m shutdown and two lanes');
 if(!Number.isFinite(randomUnit)||randomUnit<0||randomUnit>=1)throw new RangeError('Trusted random sample required');
 return defineDragTiming(track,{treeType:'sportsman',stageBeamHeightM,approachGapM,stageHoldS:MIN_STAGE_HOLD_S+randomUnit,
  splitFeet:[60,330,660,1000],speedTrapFeet:66,allowDeepStage:true,allowPreTreeRestage:true,
  reactionOffsetS:CLASSIC_RT_PERFECT_S,initialMovementTimeoutS:OFFICIAL_STAGE_MOVE_SECONDS});
}
