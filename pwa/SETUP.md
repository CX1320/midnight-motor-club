# MMC V1.1.0 — installation & Google account setup

Do not merge until the Firebase project is configured and a real Google sign-in is verified.
The public game remains hosted at https://cx1320.github.io/midnight-motor-club/.

1. Create a Firebase project called Midnight Motor Club (Google Analytics optional).
2. Add a Web app (</>), name it MMC Web. Do not enable Firebase Hosting unless planning a migration.
3. Copy the public firebaseConfig object into pwa/firebase-config.js (replace null). Do not commit service-account keys or OAuth secrets.
4. In Authentication > Sign-in method, enable Google, choose a support email and save.
5. In Authentication > Settings > Authorized domains, add cx1320.github.io. Allow localhost only in a separate development project if needed.
6. In Firestore Database, create a database in Production mode. Select a suitable region; review quotas before enabling billing.
7. Under Firestore Database > Rules, replace the default rules with the contents of firestore.rules and publish. Alternatively deploy these rules with Firebase CLI using the correct project ID.
8. In Firebase Console > Authentication > Users see registered accounts and last sign-in. In Firestore Database > Data > players see lastSeen and version; document IDs match Authentication UID. Last seen is an approximate foreground-use indicator; a 5-minute heartbeat is not exact concurrent-player data.
9. Validate Google login in a real browser and an installed Android/iOS app. If popups fail, open the site in the device browser and allow popups. Mobile standalone behavior can differ. Firebase redirect sign-in needs extra hosting configuration, so isn't silently enabled on GitHub Pages.
10. Verify signed-out view, Google account switch, sign-out, account isolation, existing local-save import, install, offline notice, and Firestore permissions. Deploy only after Nick gives SHIP approval.

Only Google sign-in is supported; a verified Google account can have a non-Gmail address. Login requires network, and public GitHub Pages assets are not access-controlled: this gate is gameplay UI, not a security boundary for downloadable source. Firestore rules enforce per-account activity writes, not gameplay integrity. No game progress is synced to Firestore. Existing local profiles can be claimed by a signed-in account with an explicit confirmation; the original backup remains local. Saves are scoped to signed-in account and browser storage; installed iOS apps may have separate storage. Activity writes are one initial write plus one per five minutes of visible use; monitor Firestore quotas. The client-reported version and participation are estimates and must not be used as anti-cheat evidence.


## V1.2.0 upgrade — account profiles
Before deploying V1.2.0, publish the new complete firestore.rules file. This preserves activity tracking and enables each verified Google account to read and create only its own starter profile in profiles/{uid}. Existing device-local saves migrate when that account next signs in on the device that has the save; a device that has never seen the old local save cannot recover it until migration occurs. Do not delete existing profiles. Test same-account sign-in on a second device, starter creation, legacy migration, and denied access to a different account's profile. Current cloud data is not an authoritative multiplayer economy; later gameplay progression requires separately designed server-validated updates.

## Permanent vehicle registrations (V1.3.0)
Before shipping V1.3.0, replace the deployed Firestore Rules tab with the complete repository firestore.rules and publish. Preserve the players and profiles rules. The two additional collections, starterVehicles and vehiclePlates, are created by transactions on demand; do not manually create per-player records. The two writes must occur in one transaction, and existing registrations are immutable. On first login after the update each existing starter receives a plate; new starters receive one after their profile is committed. If registration is temporarily unavailable, the game preserves the existing profile and the collection offers Retry plate. Check that the same car shows the same plate after signing out and back in or on a second device. Multi-car acquisition and resale are not implemented yet.
