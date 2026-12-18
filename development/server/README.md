# MMC authoritative race server (development reference)

Node.js-only modules, not imported by the PWA. No hosting service, Firebase credentials, billing, deployed endpoint, or live writes. The reference implementation uses trusted in-memory account and race data. It is designed for an eventual Firebase-authenticated transport and durable backend.

## Trusted host boundary

- Use the authenticated UID from a verified connection, not a UID supplied in a client message. The host must verify identity, membership, unique session, and current visit/rules acceptance; the test adapter supplies these as fixtures.
- On accepted challenge, reserve both cash stakes through the ledger (require sufficient funds and immutable full-setup revision). The future host must commit the accepted challenge, queue, accounts, and escrow in a single durable transaction. Pre-start departure refunds both, while confirmed missed call deducts normal SC from only the absent driver.
- The host loads an eligible, owned, locked fitted build and service/condition state from trusted storage; startRace checks identity, active visit, known lockouts, matching plate/lane/setup, approved venue/timing/model catalog, and escrow. The random tree delay, QTE seed and unique race ID originate in Node. Use the globally unique race ID on every wire input.
- Authenticated racer packets only: `{matchId,sequence,controls:{throttle,clutchPedal,footBrake,handbrake,...buttons,heldDirections}}`. All analog values are finite 0–1 numbers, buttons/directions boolean. Unknown fields, malformed packets, nonparticipants, mismatched races, stale sequences, and above-limit input rates are rejected. There is no input for elapsed time, torque, position, RT/ET/MPH, QTE grade, SC or cash. Starter button uses fitted server-side torque or is disabled until calibrated. Unimplemented controls such as nitrous are not allowed yet.
- The host drives tick() from a monotonic clock; admitted commands take effect only after previous controls have been advanced to receipt time. Input expiry uses brake/throttle-cut/clutch-in after 350 ms (provisional tuning); no disconnect penalty for mere input staleness. Actual confirmed disconnect follows the existing DQ and braking path. Provisional 120 packets/sec per connection input window; host must bound frame byte size and throttle invalid packets at transport level.
- Spectator and racer snapshots project the same simulation; the racer receives only their own pedal/gear/beam/QTE data and personal settlement, never the opponent's balance or setup. The snapshot accessor checks authenticated identity/membership. The real client/spectator integration is still pending.
- Result adjudicated only after physical shutdown, including both-idle cancellation. Local settlement reserves/refunds stakes, awards valid $200 prize, deducts relative SC/driver penalties, and writes a verified timing journal using the existing core modules. No EXP. One local receipt per challenge/race; return same receipt on duplicate settlement. No public client settlement endpoint. Final vehicle report is host-only, but damage persistence isn't connected yet.

## Outstanding release requirements
Durable cross-process transactions, globally consistent account locks, persistence of damage/tech revocation and records, safe recovery/refund after server process loss, actual verified login/socket transport, queue/room coordinator, and private results/leaderboard APIs. 1-second server-backlog guard pauses rather than faking results; automatic fault recovery is not implemented. Crash/retirement/stalled shutdown still require completion. Complete calibrated starter/upgrade builds and benchmark real-time throughput under realistic multiplayer load. Client bots/automated input, latency, reconnect, transport denial of service and other abuse require separate testing and defenses. In-memory ledger is deliberately not production-ready.

## Tests
```sh
node development/server/authoritative-server.test.mjs
node graphics-overhaul/physics/race-simulation.test.mjs
```
The second runs actual two-car synthetic physics, holds both cars through the official initial-movement deadline, verifies cancellation/refund/SC and confirms no timing record. Synthetic calibration is not a verified factory car, and the tests do not exercise a live network or hosted authentication.
