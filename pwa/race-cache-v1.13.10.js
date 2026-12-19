// Static imports, worker modules, track CSS and dynamically selected race art.
// Keep the entry first. Routes are relative to the game's registration scope.
const MMC_RACE_VERSION='1.13.10';
const MMC_RACE_FILES=Object.freeze([
 'offline-racing-v1.13.10.html',
 ...`
  account-v1.7.0.css club-race-v1.10.4.css device-ledger-v1.13.10.mjs input-v1.13.2.js
  local-racing-v1.13.10.mjs offline-racing-v1.13.10.mjs scrutineering-v1.3.29.mjs sound-v1.11.2.js
  top-bar-v1.7.0.js track-rules-v1.3.29.mjs viewport-v1.10.7.css
 `.trim().split(/\s+/).map(name=>'pwa/'+name),
 ...`
  aerodynamics.mjs axle-compliance.mjs axle-layout.mjs brakes-and-controls.mjs
  cash-builds-v1.13.1.mjs cash-days-v1.13.1.mjs cash-qualifying-v1.13.1.mjs chassis-planar.mjs
  coast-recovery.mjs component-damage.mjs coupled-launch.mjs differential.mjs
  drag-meeting-v1.13.8.mjs drag-timing.mjs drivetrain.mjs engine-environment.mjs
  engine-projects-v1.11.0.mjs engine.mjs impact-mechanics.mjs interceptor-v1.10.6.mjs lane-qte.mjs
  licence-lesson-v1.11.4.mjs maccas-v1.13.4.mjs maccas.mjs night-road-v1.10.7.mjs
  offline-race-renderer-v1.12.0.mjs offline-race-v1.13.10.mjs offline-race-worker-v1.13.10.mjs
  offline-rep-v1.13.4.mjs offline-starter-build-v1.13.10.mjs offline-track-ui-v1.13.10.mjs
  offline-track-v1.13.4.css parachute.mjs part-catalog.mjs part-mass-v1.13.7.mjs
  pass-condition-v1.13.0.mjs performance-catalog.mjs powertrain-v1.13.0.mjs powertrain-v1.13.8.mjs
  powertrain.mjs race-boundaries.mjs race-build.mjs race-car-art-v1.10.6.mjs
  race-car-art-v1.11.4.mjs race-controls-v1.7.1.mjs race-geometry-v1.10.7.mjs
  race-geometry-v1.11.4.mjs race-hardware-v1.12.0.mjs race-instruments-v1.11.0.mjs
  race-simulation-v1.13.0.mjs race-simulation-v1.13.8.mjs race-stability.mjs raceworks-v1.13.0.mjs
  raceworks-v1.13.10.mjs reaction-hud.mjs shutdown.mjs staging-position-overlay.mjs
  starter-aero-anchors.mjs starter-axle-anchors.mjs starter-chassis-anchors.mjs starter-specs.mjs
  street-cred.mjs suspension.mjs timing-boards-v1.10.7.mjs track-race-policy-v1.10.2.mjs tyre.mjs
  vehicle-config.mjs workshop-catalog-v1.13.10.mjs
 `.trim().split(/\s+/).map(name=>'graphics-overhaul/physics/'+name),
 ...`
  locations/cash-days/starter.webp locations/maccas/parking-v1.10.7.webp
  locations/racetrack/night-scenery-v1.10.7.webp locations/racetrack/night-sky-v1.10.7.webp
  locations/racetrack/strip-scenery-v1.10.4.webp locations/racetrack/strip-sky-v1.10.4.webp
  locations/town-map/town-map.png starter-cars/03-front-v1.11.5.webp
  starter-cars/car01_vx_commodore_executive.png starter-cars/car02_ke70_corolla.png
  starter-cars/race-v1.5.4/01-close.webp starter-cars/race-v1.5.4/01-far.webp
  starter-cars/race-v1.5.4/02-close.webp starter-cars/race-v1.5.4/02-far.webp
  starter-cars/race-v1.5.4/03-close.webp starter-cars/race-v1.5.4/03-far.webp
  ui/race-hardware-v1.10.1/accelerator.webp ui/race-hardware-v1.10.1/brake.webp
  ui/race-hardware-v1.10.1/clutch.webp ui/race-hardware-v1.10.1/handbrake.webp
 `.trim().split(/\s+/).map(name=>'graphics-overhaul/assets/'+name),
]);
