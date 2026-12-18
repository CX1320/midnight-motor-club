# V1.0 development
Use atomic commits. Preserve approved Nitto-inspired art, separate wheel layers, paint masks, no cockpit, and standalone town icons. Test each release on desktop and mobile. Never load retired assets from trash. Keep source ZIPs separate from runtime assets. Version, cash and rep are rendered dynamically.

## Shared menu chrome (V1.1.1)
All non-racing screens use the existing town-map status bar. It is rendered by #app-bar inside #mmc-shell; reuse the native map art strip, keep cash/REP/version live, and place options/account controls in the right-hand recess. The map already contains the strip; align the shared bar there without adding another row. For other screens place it above, not over, the artwork. Every new scene must call window.MMCMenu.setScene(name); race/racing hide the bar. Do not add a separate toolbar or replace this approved artwork. Native browser prompts remain temporary placeholders until the owner approves the game dialog style.
