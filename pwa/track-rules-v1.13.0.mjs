// Keep existing licence records valid. The wear notice is also shown
// directly before practice and on the inspection screen.
export const TRACK_RULES_VERSION='2';
export const LICENCE_RULES_VERSION='2';
export const TRACK_RULES=Object.freeze([
 'Every MMC player must complete the free VicRoads in-game licence lesson, finish a clean solo quarter-mile and stop safely before driving an owned car or accessing the other venues. This is a fictional game licence, not a real driving qualification.',
 'Respect other drivers. No swearing, slurs or links in lobby chat. You need at least 10 SC to send chat messages. First prohibited attempt is a warning; further attempts cost 5% of current SC (minimum 1). The warning resets after 24 hours without a violation. Muting hides messages for you only.',
 'Your driver name is permanent and unique. No cheating, deliberate wrecking or abuse. Race calls and challenge offers each have a 15-second response window; missing a race call costs SC.',
 'Scrutineering: tyres must have no more than 50% wear. A 9.99-second pass or quicker needs a suitable cage (8.50 cage for 9.99–8.50 seconds, 6.00 cage for 8.49–6.00, unlimited for 5.99 or quicker). At 140 mph a chute is required; at 200 mph two are required.',
 'Stage your car yourself and keep it held until the green. Once one driver is double-bulbed, the other has seven seconds to stage. Red light, crossing the centreline and safety breaches disqualify a run. A safety DQ counts as a loss, gives no prize or record and requires repair, recheck and multiplayer reconnection.',
 'Both drivers agree to a challenge and its fictional cash wager before queuing. Leaving before the race starts cancels the challenge and refunds both wagers; disconnecting during the race forfeits. Valid official wins pay $200 plus any wager; no Driver EXP. If both drivers DQ, the first DQ loses the wager and neither gets a track prize or record.',
 'After the finish, stop safely in the shutdown area. Official runs can damage your car and affect SC. Only valid multiplayer passes count towards public timing records. All runs in your own car save damage, including solo practice and abandoned runs. Guest runs pay no rewards. The VicRoads loan car is exempt.'
]);
export function validTrackRulesVersion(value){return typeof value==='string'&&/^[1-9][0-9]{0,8}$/.test(value);}
export function acceptedTrackRules(record,version=TRACK_RULES_VERSION){return validTrackRulesVersion(version)&&record?.version===version&&record.acceptedAt!=null;}
export function requiresTrackRulesAcceptance(mode,record,version=TRACK_RULES_VERSION){
 if(!['driver','guest'].includes(mode))throw new RangeError('Invalid check-in mode');
 return mode==='driver'&&!acceptedTrackRules(record,version);
}
