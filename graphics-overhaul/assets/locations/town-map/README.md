# Midnight Motor Club — Town Map

Approved background for the separate V1.0 graphics overhaul. Extract from the repository root to preserve the folder structure.

- `town-map.png`: original approved artwork, unchanged.
- `manifest.json`: dimensions and suggested normalized overlay placement.

Render the map at its native aspect ratio; position overlays relative to the rendered image, not the viewport. Populate money and reputation from game state in the top-left area. Place the options button as a separate transparent sprite in the empty top-right recess. Render version text dynamically if needed; no version number is baked into the image. Add location icons and hit areas as independent layers as features are introduced. No icons, buttons, or navigation logic are implemented in this art package.

Do not modify the V240 game.
