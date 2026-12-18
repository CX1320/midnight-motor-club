# MMC V1.0 — Home map button

Extract this ZIP at the repository root. The files go into `graphics-overhaul/assets/locations/town-map/icons/home/`.

- `home-idle.png`, `home-hover.png`, `home-pressed.png`: individual RGBA sprites, same 560×560 canvas, registered to the same center. No captions or map background.
- `home-button.json`: suggested anchor, target and animation settings.
- `preview.jpg`: visual QA only, not a runtime asset.

Use the idle state normally. On pointer down change to pressed and scale the image to 0.92 about its center over 90 ms; keep the button hit area constant. On valid release, hold visible feedback for at least 120 ms total, restore the state and navigate to Mum & Dad's Garage. On cancellation restore without navigating. Use hover on pointer-capable devices only; support keyboard activation. The glow is already in the pressed artwork.

The placement is a suggested anchor, not a committed map position. No existing map files are replaced. No runtime navigation or animation has been implemented or tested in the game. V240 is unchanged.
