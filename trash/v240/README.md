# Midnight Motor Club

Retro pixel-art drag racing game. Play on [GitHub Pages](https://cx1320.github.io/midnight-motor-club/). The current entry point is `index.html`; it loads `race-v29.js` and `game-v30.js`. The build number in the HTML is authoritative.

## Current game
15-car roster, garage, town map, used cars and parts, dealerships, speed shops, fuel, street and drag racing, tuning, wear, and local save/import/export. Multiplayer is not implemented. Save compatibility is controlled by SAVE_EPOCH; routine maintenance must not change it.

## Development
See DEVELOPMENT.md. Keep approved pixel art and actual driver-seat viewpoints. Do not replace artwork or run extraction workflows during ordinary maintenance. ZIP packs are retained as source archives for extraction workflows; old scripts in trash are historical, not runtime dependencies. Validate scripts and run browser smoke tests before claiming a release is verified.
