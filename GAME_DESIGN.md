# Midnight Motor Club — Master game design
Version 1.1 — Status: confirmed core design; implementation pending.

## Architecture
Retro Street Rod-inspired browser game. Modular per-car ZIP packages and universal_assets.zip; game_core.zip for shared systems. Extract packages into repository, register cars in cars/car_list.json. Each car has stats, body, rear, rear-angle, cockpit, wheel anchors and compatibility. Shared rims, tyres, engines, transmissions, performance parts and gauges. First integration vehicle: 1999 AU Falcon Forte. Side sprites face right; modular wheels and tyres; cockpit windows and mirrors keyed for compositing. Starter roster: AU Falcon Forte, BA Falcon XT, VS Commodore Executive, VX Commodore Executive, EG Civic VTi, Swift GTi. Basic Australian P-plate compliant used cars.

## 1. Universal parts
Condition 0–100%; real-world compatibility with fabrication, except universal wheel fitment. Fictional brands; individual part statistics. Expandable paid storage. Used part condition hidden until installed. Removed parts enter inventory; if full, choose sell or discard. Tyre wear from distance, burnouts and abuse. All parts repairable with appropriate equipment; repair quality depends on tools and replacement parts.

## 2. Mechanical systems
Any engine swap with sufficient fabrication. Full engine building: bore, stroke, compression, individual internals; clearances calculated automatically. Basic and advanced DIY tuning plus paid professional tuning. Individual failures can damage other components. Swappable gearboxes and aftermarket gearsets; adjustable ratios require adjustable racing gearsets. Full differential building including axle strength; automatic assembly. Fuels: 91, 95, 98, E85, methanol, race fuel, diesel. Paid dyno at performance shop, variable price by complexity. FWD/RWD/AWD conversions with fabrication. No XP or skill levels: specialist tools unlock jobs. DIY labour free; professional labour paid.

## 3. Economy
Start with $1,000, no car, one garage bay and ten parts slots. Upgrade existing garage. Racing and trading only for income. Real-world clock, instant installation. Fuel and repairs only as vehicle expenses. Cash only, no loans. Running, non-running and damaged cars. Dynamic resale values and negotiable offers.

## 4. Newspaper
Refresh every 24 real-world hours; 3–5 cars, 5–10 parts. Fixed basic used-car pool; legendary car or part chance 0.01% per daily refresh. Purchase offer accepted or rejected. Instant wholesale or private advertisements. NPC personalities and ongoing relationships. All used vehicle faults disclosed; separately purchased used parts have hidden condition until installed. Free delivery of non-running cars. Future player marketplace.

## 5. Racing
Throttle, clutch, brake, gear changes. 1/8 and 1/4 mile drag racing; stage and race. All setup in garage or speed shops only. Straight-line street racing. Fixed opponents with individual builds. Fixed prize money and reputation-gated pink slips. Mechanical damage, collisions, total destruction. Police pursuits, fines and impoundment. Simple arcade driving physics; mechanical stats influence performance. Cockpit camera. Separate street and organised racing reputation. Zeer Drag Strip for organised racing.

## 6. Businesses and multiplayer
Cheap dealership: basic and mid-range cars. Premium dealership: all vehicles including rare classics. Stock refresh every seven days. Discount Parts: new budget parts. Pro Parts: performance parts, tools, fabrication and mechanical services. Permanent shop catalogues with occasional specials. Fixed prices and fixed labour price per job (dyno pricing separately variable). Open 24/7. No reputation restrictions on purchases. Gus Gas: fuel and basic consumables. Macca's: single-player NPC lobby inspired by Street Rod. Kebab Shop: multiplayer lobby, live chat, roadside spectating, 50 players per lobby, one active race per lobby, FIFO queue, public/private lobbies. Friendly races, cash and pink slips; shared single-player/multiplayer garage; street and drag strip; disconnect automatic forfeit. Virtual currency spectator side betting confirmed. No real-money redemption proposed; premium currency must be kept separate from betting pending final rules.

## 7. Garage
Clickable individual car areas and fully modular clickable engine. Unlimited paid garage and storage expansions. Permanent specialist tools with maintenance costs. Full exterior/interior customisation and weight reduction. DIY paint/bodywork with suitable tools or professional shop. Essential parts required to drive. Remove old part before installing replacement. Tyre pressure, suspension and alignment setup. Full workshop expansion including machining equipment.

## 8. Saves and progression
Username/password, one character per account, automatic and manual saves. Bankruptcy: sell remaining assets or restart. One standard difficulty. Offline single-player. Main campaign with final boss. Leaderboards separated by vehicle, engine and racing class. Basic ownership history. No achievements. Retain destroyed vehicles as wrecks for rebuilding or parts. Free-to-play with optional monthly premium subscription providing a monthly points allowance. Points can be purchased or earned through gameplay. Legendary cars and parts are available through a permanent Pro shop catalogue. The daily newspaper legendary chance remains 0.01%.

## Open decisions and technical constraints
Subscription price, monthly points allowance, points purchase prices and gameplay earning rates remain undecided. Campaign opponents and boss not defined. Starting affordable running car guarantee proposed, not explicitly approved. Specialist tool prices and balancing provisional. Backend required for accounts, authoritative shared garage, multiplayer, chat, spectating, betting and leaderboards; GitHub Pages alone is insufficient. Offline save reconciliation and anti-cheat design unresolved. No real-money betting or cash-out proposed. Existing game integration and asset packages still need verification and implementation.

## First implementation milestone
Build shared data model and save/inventory core, integrate AU Falcon and newspaper, buy a car and parts, remove/install components, save/reload, sell vehicle. Test before publishing. Preserve existing newspaper and town artwork. Add subsequent cars through modular packages rather than per-car code rewrites.
