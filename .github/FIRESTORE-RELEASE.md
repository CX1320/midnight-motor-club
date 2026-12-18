# MMC Firestore SHIP procedure

This workflow is authorized only for this repository, the main branch, and the Firestore workflow. Authentication is via short-lived Google workload identity credentials. No keys are stored.

## Verify only (normal changes)

Any qualifying main push without a fresh receipt and a commit subject beginning with `SHIP:` runs a non-publishing Firebase compiler and current-release check. It prints source hashes and the immutable live ruleset name, not the live source or credentials.

## After Nick explicitly says SHIP

1. Review the current live Firestore rules versus the proposed rules. Resolve any mismatch with GitHub before publishing; the format-insensitive diagnostic is not an authorization check. Record the actual live ruleset name and SHA-256 of its exact UTF-8 source. Ensure relevant authorization and application tests have passed.
2. Compute SHA-256 of the exact proposed root `firestore.rules`. Prepare a new `.github/firestore-ship.json` in the same direct main commit as the approved rules (or a separate rules-only approved SHIP commit). Its four fields are:
   - `approval`: `SHIP`
   - `previous_ruleset`: verified current full ruleset resource name
   - `previous_sha256`: exact verified live source SHA-256
   - `candidate_sha256`: exact proposed source SHA-256
3. Use a commit subject starting with `SHIP:`. The main push must have the checked-out commit's first parent as its previous main tip. Do not force-push. A previous receipt must not be reused: it must change in the SHIP commit. If the content is already live, the workflow does not republish.
4. Confirm the workflow's success and `SHIP VERIFIED` release name. The workflow validates the candidate, creates a new immutable ruleset, checks its source, re-reads the live baseline, publishes the approved ruleset, and verifies the new active source. Previous ruleset ID is retained in the log for rollback through an explicitly approved release. If there is a drift, compiler error, or ambiguous result, stop; do not bypass the guard. Firestore rule propagation can take a few minutes.

The setup commit and test runs do not release new game content or publish rules. These safeguards rely on protecting the authorized main branch/workflow and on the human SHIP approval process; the GitHub receipt is a technical marker of that approval, not independent proof. Keep future game deployment coordinated with a successful rules deployment.
