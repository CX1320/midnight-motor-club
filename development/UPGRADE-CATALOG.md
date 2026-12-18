# Development catalog — not deployed

Owner requirement: adding future upgrade variations must not require a new
Firestore rules edit for each part. Use an administrator-managed revisioned
catalog with the existing nine inventory totes and generic purchase path.

## Authoring a new upgrade

Add a new document in `partsCatalog/{catalogId}`. Only a trusted Firebase
administrator or authorized backend may publish these documents; game
clients cannot create, modify or delete catalog offers. Keep existing revision
documents readable even after sale is disabled. Publish a new ID for changed
price, specifications or compatibility; do not rewrite existing revisions
except the enabled flag. The ID persists in stock and in build definitions.

Required commercial fields: partId, revision, name, componentType, toteId,
price (positive integer game dollars), initialCondition (1–100),
enabled (boolean), minimumRep (temporary legacy gate), fitmentModelIds
(list of supported model IDs). The type determines the approved tote.
Prices, shop access, stock condition and physics values are part-specific,
not generic multipliers. Any new product family still needs its physical
behaviour supported by the simulation; new variants of supported families
need only data. No production upgrade prices are assumed here.

Engineering fields: fitmentCategory (mechanical slot category), fitments
(platformId, slot, optional variantIds), massAtMounts, physics (typed
subsystem data), service (replaceable, replacementFamily or replacementIds,
laborHours, serviceMinimumCondition), optional structural flag. The
catalog adapter resolves these into the vehicle-build definition. A
replacementFamily is an explicit engineering compatibility group, not a
guess based on the title. New compatible revisions can join without edits
to every previous revision. Missing/uncalibrated engineering definitions
are not race-ready. Do not publish an unfit or incomplete part for sale.
Catalog contents may be read by authenticated players; no private information.

## Security and integration

- Candidate rules require a matching profile cash debit and exactly one
  inventory instance per purchase, matching server catalog price, eligibility,
  initial condition, account and request timestamp. Client stock edits/deletes
  are prohibited. Repeated purchase request IDs do not debit twice.
- Keep the existing consumables bundle and current saves unchanged during
  this development phase. The candidate adds rules only; live rules and
  current PWA entry point are unchanged.
- Current purchase adapter uses the existing single starter model and legacy
  REP. Before broad release, integrate owned-car fitment and approved Driver
  EXP/SC progression, and secure existing profile initialization (legacy
  rules currently accept client-supplied starting cash and REP).
- Fitment, removal, trading, paid rebuild execution and real race outcomes
  require authorized transactions and are not implemented by the candidate.
  A client-generated damage/quote result is not financial authority.
- The rule candidate has static isolation checks and mock client transaction
  tests only. Firebase emulator/rule compilation and adversarial transaction
  tests must pass before requesting a one-time rules publication. No console
  changes, production data changes, or live updates performed.


## Pit-shop pricing

The existing universal consumables pack costs 10% extra when purchased in the
pits ($132 versus $120 in town). Future generic catalog purchases must use the
same venue pricing policy, rounding whole-dollar totals up. The trusted
coordinator must determine the player's venue and price; never trust a
client-selected town/pit label as authorization to avoid the surcharge. Keep
base prices in the catalog and derive venue prices without individual rules per
part. The generic upgrade adapter and rules candidate are still town-price-only
until this authoritative integration is complete.
