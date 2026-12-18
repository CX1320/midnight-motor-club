# Racetrack major-release gate

Owner decision: finish every racetrack area before the next live major update. No standalone scrutineering patch or partial track launch. The V1.3.29 build on the development branch is internal only; final major version follows the owner-approved numbering convention (next V1.4.0). Publish only after Nick says SHIP. Nick performs actual in-game visual/gameplay tests; development must complete applicable automated checks and be honest about limitations. Public V1.3.28 stays untouched until then.

## Track destinations and visit
- [x] Live town-to-track map and four location buttons, existing MMC artwork and chrome.
- [x] Development NPC loading-style inspection, one Check In button; permanent named driver or guest, current safety records, sequential cage/chute/tyre checks, pass/fail/exempt.
- [x] Development staging gate: unchecked staging opens existing small MMC "Not checked in" dialog. Pits and timing are ungated. Successful visit shows green scrutineering surround; leaving/rechecking clears the pass.
- [x] Development visit survives the pits, pit shop and track map. Leaving track or safety DQ closes the local multiplayer-session handle.
- [ ] Complete visit lifetime across actual timing, lobby, race, account changes and the trusted online coordinator.
- [ ] Real authenticated multiplayer session preparation while inspection runs, activated only after successful inspection. Revalidate eligibility when the car/fitment changes. Guest goes directly to solo staging, no real multiplayer room.

## Pits
- [x] Development pits connect the existing service, inventory and diagnosis menu; direct purchases in pits are 10% extra (whole dollars rounded up), same totes, correct return destination and visit lifetime.
- [ ] Persist damage, repairs, usable stock, component replacement and write-off paid rebuild using trusted transactions. No free repair or damage repair in guest practice.
- [ ] Wire fitted upgrades and available tuning (tyre pressures, ratios, ignition and other hardware-supported adjustments) to actual race build; no invented or universal adjustments for unfitted parts.
- [x] Owner-approved pit changes preserve the current inspection. Running beyond actual fitted safety equipment limits is DQ, counts as a loss, no record/reward, requires multiplayer relog and retech. Development meeting result and local visit revocation tested.
- [ ] Persist the actual safety flag, loss and session revocation authoritatively; reject a revoked visit even if the client keeps an old copy.

## Multiplayer lobby and race coordinator
- [x] Development lobby/queue/roster/chat prototype; ready-pair FIFO, lane selection/coin rule, original race-call sound, spectator projection, private dial-in.
- [ ] Authenticated room presence, transport, trusted matchmaking/coordinator, global match IDs, one race per strip, authoritative lane toss, queue cancellation and choice timeout enforcement.
- [ ] Live chat/presence, trusted moderation and rate limits, disconnect cleanup, reconnect/rejoin and browser-background edge cases.
- [x] Owner-approved local Mute hides all current and future messages from one driver; optional Unmute allows only new messages. Per-account device storage adapter, DOM filtering and other-viewer isolation tested. No global deletion or change to the race queue.
- [x] Owner-approved no profanity/slurs/links; block whole messages, private first warning, repeat verified attempts deduct 5% current SC (rounded, minimum one), warning resets after 24 hours violation-free. Chat read-only below 10 SC. Prototype common-language/link checks, private idempotent attempt adjudication, minimum-SC gate and UI outcomes tested.
- [ ] Actual authenticated moderation endpoint, persistent account warning state, exactly-once SC transactions and live rate limiting must enforce every attempt and the 10 SC rule, independent of UI. Expand/review the English-first baseline for false positives, evasions and multilingual abuse. No automatic suspensions or reports added in this step.
- [ ] Mount real lobby using shared MMC menu, actual spectator race view, player list, queue and chat. Race call interrupts spectating.
- [x] Owner-approved personal results replace only the lobby's existing race viewport after both cars stop and settlement completes. Chat/roster/queue stay usable, spectators continue from the shutdown timing overlay to the next race (no separate results), and strip release is independent of results dismissal. Prototype contract and privacy tests pass.
- [x] Owner-approved custom-upload driver pictures and permanent driver names displayed in the active racer identities and roster, initials fallback; all current chat names and messages black on light chat background. Green name reserved for future paid membership. Development avatar adapter, file chooser preflight and roster updates tested.
- [x] Minimal clickable driver profile: picture, permanent driver name, public SC and Challenge; reveal car list only after Challenge. Prototype tests verify name/picture access and SC projection.
- [ ] Implement authenticated profile picture upload, validation/re-encoding and stripping metadata, public avatar delivery, persistent profile linkage, moderation/reporting and safe limits; integrate across real lobby and results renderer. Paid membership deferred.
- [ ] Mount participant result viewport with actual MMC car artwork and authoritative personal settlements; ensure continued chat/queue/roster updates and spectator timing during physical shutdown on live devices. Verify fixed race-view footprint on portrait, desktop and Deck.
- [x] Owner-approved 15-second lane choice deadline: both drivers go back to the lobby unqueued if either misses the call; only non-responders lose SC. Development countdown, cancellation, rejoin and non-responding-driver flag tested. Actual account penalty requires the authoritative coordinator.
- [x] Owner-approved first release: one public heads-up challenge lobby for all checked-in drivers, one active race per strip; expected early concurrency ~20 players, not a hard cap. Development room and queue reject automatic queue entries and other formats for this initial public room. Guest remains separate solo staging.
- [x] Owner-approved match SC: starts at 0, 1% base risk at equal SC, higher-rated favourite risks proportionally more, underdog less, minimum 1 SC for valid win and never negative; independent of cash wager. No-show loses normal opponent-relative SC without awarding opponent. Development quote functions tested; curve multiplier is a tunable development choice.
- [x] Owner-approved driving penalties (pre-race SC): great 0.5%, normal 1%, miss 2%, DQ 5%, crash 10%, perfect free. Development settlement combines match and driving deductions, no negative balance.
- [x] Owner-approved first official track prize $200 per valid win, no Driver EXP at the track. Optional fictional cash wager is agreed with the opponent in a direct challenge, not automatic matchmaking; both DQ means first to foul loses the wager, neither can earn the track prize or leaderboard record. Equal/unresolved DQ time treated as wager tie/refund in candidate.
- [x] Owner-approved rematch after a settled multiplayer race: same two cars, format and wager, fresh mutual consent/15-second offer, fresh verified setup/eligibility and escrow, then append at the bottom of the accepted-pair race queue. Development result action and queue fairness tested.
- [x] Accepted challenge locks exact selected cars and complete setup revisions for both drivers from acceptance through race completion. Leaving lobby before race begins cancels both entries and refunds both held wagers, no SC loss; after start use immediate disconnect DQ. Development aggregate departure, setup mutation guard and spawn identity checks tested. Trusted revision source, mutation enforcement and refunds still require backend integration.
- [x] Challenge-only public lobby: select a driver, their owned car, heads-up type and cash stake; opponent has 15 seconds to accept, then exact pair queues. Unaccepted challenge expiry no SC loss. All owned cars selectable with known safety-DQ lockouts enforced. Bracket deferred. Development challenge board, car list/consent, queue and UI contract tested.
- [x] Separate conduct ledger for verified missed calls and reviewed deliberate disconnect/wreck/chat abuse; reviewed multiplayer suspension eligibility, no automatic conduct strike for a bad race. SC remains zero minimum.
- [ ] Finalize conduct escalation durations and enforcement. Implement trusted offer/accept expiry, car ownership and active visit/lock checks, escrow/refund, result payout, SC and conduct persistence. No real money, account writes or live enforcement from client quotes.
- [x] Venue-specific tech policy is separate from match format. Future street/non-track venues can omit scrutineering; official track leaderboards retain the valid multiplayer track-only rule.
- [ ] Future scope (not a launch dependency): bracket, tournaments and King of the Hill on both street and track. Add competition coordinators over the shared heads-up/bracket match engine; venue-specific entry, records, rewards and event rules will be decided when introduced.

## Race and presentation
- [x] Development physics/beam timing foundation, common clock, manual staging, 7-second double-bulb deadline, pro/sportsman tree, QTE, drivetrain/brakes/tyres, basic first impact, sand trap and timed slip projection.
- [ ] Complete measured/calibrated race-ready builds for all three starter models and both factory transmissions; actual fitment, tyres, brakes, fuel/boost/nitrous and upgrades. No guessed factory performance presented as verified.
- [ ] Original MMC quarter-mile artwork/track scenery, shutdown zone and sand trap, race-ready left/right car sprites and separate rotating wheels, real physical movement (lift, pitch, yaw, wheelspin, shuffle), low fixed-offset chase camera and handover after stop. No burnout box or return road.
- [ ] Connect race HUD (tachometer/speed/gear, pedals, supported clutch-slip slider, handbrake, nitrous, chute lever, stage wheel/beam popup, tree, arrow QTE). Real keyboard/touch/controller inputs, including supported analog controls.
- [x] Owner-approved immediate DQ/forfeit for verified disconnect after race begins. Development shared-clock DQ and brake/throttle-cut behaviour tested; no position teleport, no automatic conduct strike.
- [ ] Complete reverse corrections at staging, stalled/retired car, crash continuation, DNF, disconnect transport and settlement, safe abort, braking/chute/sand shutdown and both cars stopped before final slip; never release final result early.
- [ ] In finish overlay show correct lane RT/ET/MPH and confirmed winner lights; original MMC time slip with splits, DQ/breakout, damage and race/return navigation. Guest no reward, credit or persistent damage.

## Timing booth
- [x] Development top 5 rolling 24h, top 3 all-time, per-car-model world records, verified paired multiplayer results only, exclude DQs/safety breaches and guest; one best pass per driver, variant grouping, exact race distance and test fixtures.
- [ ] Authoritative global journal, indexed read-only public boards, model catalog mapping and final UI mounted. Record only completed valid multiplayer times; no client writes, spoofed time slip or duplicate race. Decide bracket-breakout leaderboard eligibility with owner if needed.

## Persistence, security and acceptance
- [ ] Server-authoritative results, prize/EXP/SC, safety lockout, parts and repair transaction storage; generic revisioned upgrade catalog/rules enabling future compatible content without new per-part rules. Validate revised rules and all access paths, enforce trusted venue pricing (including new catalog parts), deploy only when approved.
- [ ] Complete actual local and multiplayer runs for guest, valid player, red light, timeouts, DQ, boundary/crash, breakage, recovery, shutdown, recheck/exit, legal losing record, leaderboard expiry and race queue. Verify no reward/record for invalid or guest runs.
- [ ] Automated regression pass, browser/device runtime and network performance (Steam Deck desktop/controller, keyboard/touch, landscape/portrait). Owner playtests visual and gameplay behavior. Ensure no stale PWA assets, versioned entry scripts, candidate major update/relogin behavior and no save/account corruption.
- [ ] Only after the whole list is resolved, owner approval and explicit SHIP: publish the major release, not partial development modules.
