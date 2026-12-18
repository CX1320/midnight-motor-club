# Racetrack major-release gate

Owner decision: finish every racetrack area before the next live major update. No standalone scrutineering patch or partial track launch. The V1.3.29 build on the development branch is internal only; final major version follows the owner-approved numbering convention (next V1.4.0). Publish only after Nick says SHIP. Nick performs actual in-game visual/gameplay tests; development must complete applicable automated checks and be honest about limitations. Public V1.3.28 stays untouched until then.

## Track destinations and visit
- [x] Live town-to-track map and four location buttons, existing MMC artwork and chrome.
- [x] Development NPC loading-style inspection, one Check In button; permanent named driver or guest, current safety records, sequential cage/chute/tyre checks, pass/fail/exempt.
- [x] Development staging gate: unchecked staging opens existing small MMC "Not checked in" dialog. Pits and timing are ungated. Successful visit shows green scrutineering surround; leaving/rechecking clears the pass.
- [ ] Keep the visit alive while moving between actual track scenes, including pits, timing, lobby and race. End/close multiplayer session on track exit, account change or check-in mode change.
- [ ] Real authenticated multiplayer session preparation while inspection runs, activated only after successful inspection. Revalidate eligibility when the car/fitment changes. Guest goes directly to solo staging, no real multiplayer room.

## Pits
- [ ] Connect the existing service, inventory and diagnosis menu to pits; correct return destination and track-visit lifetime.
- [ ] Persist damage, repairs, usable stock, component replacement and write-off paid rebuild using trusted transactions. No free repair or damage repair in guest practice.
- [ ] Wire fitted upgrades and available tuning (tyre pressures, ratios, ignition and other hardware-supported adjustments) to actual race build; no invented or universal adjustments for unfitted parts.
- [ ] Define in-track servicing/recheck workflow with owner if safety-related changes invalidate inspection; preserve known safety restriction. A DQ car cannot resume official racing before meeting requirements.

## Multiplayer lobby and race coordinator
- [x] Development lobby/queue/roster/chat prototype; ready-pair FIFO, lane selection/coin rule, original race-call sound, spectator projection, private dial-in.
- [ ] Authenticated room presence, transport, trusted matchmaking/coordinator, global match IDs, one race per strip, authoritative lane toss, queue cancellation and choice timeout.
- [ ] Live chat/presence, moderation (mute/report, rate limits), disconnect cleanup, reconnect/rejoin and browser-background edge cases.
- [ ] Mount real lobby using shared MMC menu, actual spectator race view, player list, queue and chat. Race call interrupts spectating.
- [ ] Decide entry selection and public race modes (heads-up/bracket), dial-in workflow, payout/EXP and SC rules with owner before enabling official progression.

## Race and presentation
- [x] Development physics/beam timing foundation, common clock, manual staging, 7-second double-bulb deadline, pro/sportsman tree, QTE, drivetrain/brakes/tyres, basic first impact, sand trap and timed slip projection.
- [ ] Complete measured/calibrated race-ready builds for all three starter models and both factory transmissions; actual fitment, tyres, brakes, fuel/boost/nitrous and upgrades. No guessed factory performance presented as verified.
- [ ] Original MMC quarter-mile artwork/track scenery, shutdown zone and sand trap, race-ready left/right car sprites and separate rotating wheels, real physical movement (lift, pitch, yaw, wheelspin, shuffle), low fixed-offset chase camera and handover after stop. No burnout box or return road.
- [ ] Connect race HUD (tachometer/speed/gear, pedals, supported clutch-slip slider, handbrake, nitrous, chute lever, stage wheel/beam popup, tree, arrow QTE). Real keyboard/touch/controller inputs, including supported analog controls.
- [ ] Complete reverse corrections at staging, stalled/retired car, crash continuation, DNF, disconnect, safe abort, braking/chute/sand shutdown and both cars stopped before final slip; never release final result early.
- [ ] In finish overlay show correct lane RT/ET/MPH and confirmed winner lights; original MMC time slip with splits, DQ/breakout, damage and race/return navigation. Guest no reward, credit or persistent damage.

## Timing booth
- [x] Development top 5 rolling 24h, top 3 all-time, per-car-model world records, verified paired multiplayer results only, exclude DQs/safety breaches and guest; one best pass per driver, variant grouping, exact race distance and test fixtures.
- [ ] Authoritative global journal, indexed read-only public boards, model catalog mapping and final UI mounted. Record only completed valid multiplayer times; no client writes, spoofed time slip or duplicate race. Decide bracket-breakout leaderboard eligibility with owner if needed.

## Persistence, security and acceptance
- [ ] Server-authoritative results, prize/EXP/SC, safety lockout, parts and repair transaction storage; generic revisioned upgrade catalog/rules enabling future compatible content without new per-part rules. Validate revised rules and all access paths, deploy only when approved.
- [ ] Complete actual local and multiplayer runs for guest, valid player, red light, timeouts, DQ, boundary/crash, breakage, recovery, shutdown, recheck/exit, legal losing record, leaderboard expiry and race queue. Verify no reward/record for invalid or guest runs.
- [ ] Automated regression pass, browser/device runtime and network performance (Steam Deck desktop/controller, keyboard/touch, landscape/portrait). Owner playtests visual and gameplay behavior. Ensure no stale PWA assets, versioned entry scripts, candidate major update/relogin behavior and no save/account corruption.
- [ ] Only after the whole list is resolved, owner approval and explicit SHIP: publish the major release, not partial development modules.
