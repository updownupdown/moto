# Moto

Realistic motorcycle racing in the browser, made for a phone held sideways. **[Play it](https://updownupdown.github.io/moto/)**

![The pack riding into the sunset, with the road ahead drawn at the top left](docs/race.webp)

| Misty morning | Rain | Night |
| --- | --- | --- |
| ![The pack on a misty morning](docs/morning.webp) | ![Rain](docs/rain.webp) | ![The pack under floodlights](docs/night.webp) |

- **Controls:** left thumb slides sideways to lean, right thumb slides up for gas and down for brake. Settings can steer by tilting the phone instead, and work gas and brake by tipping it away and back. Keyboard (arrows) and gamepad work too.
- **Riding model:** lean angle, load transfer, combined-slip tyres, wheelspin, slides, highsides, tyre temperature and wear, wheelies and stoppies are simulated 480 times a second. Brake into a corner and the loaded front turns in quicker, open the gas and it goes light. Each shoulder of a tyre has its own warmth, so the first left after a run of rights asks for care, and a start is won by holding just enough gas. The 1000 reaches 100 km/h in 2.5 seconds, 200 in 5.4 and 300 in 9.6, within about a tenth of published Grand Prix figures. Rivals ride the same model you do.
- **Braking and gas:** the weight moves through the springs, so grip arrives a moment after you ask for it. White marks on the gauges show the most brake the front tyre and the most gas the rear tyre can use right now. Ride to the marks and you beat a thumb that only knows on and off by about a second a lap on Club, and by far more on Elite.
- **Circuits:** twenty-four, from public centreline data with hand-written elevation. Each has invented landmarks, its own light, kerbs and gates over the road. The game puts every landmark where most of the lap sees it.
- **Makes:** five invented factories, each with its own shape, engine note, strength and price. Felsina has power, Hamana turns, Mattig brakes, Veneta is slippery, Akatsuki has no weakness.
- **Bikes:** three classes with their own weight, power, gearing, sound and records: a 250 single (60 hp), a 765 triple (140 hp) and the 1000 prototype (290 hp).
- **Menus:** pick what to ride, then only the choices that matter for it. Ride repeats the last one in a tap. Behind it, one circuit melts into the next.
- **Garage:** gearing, wings, ride height and engine braking for each bike, with top speed, acceleration and braking measured on the spot by the same riding model.
- **Tyres:** soft, medium or hard for dry races. Soft is quickest early and fades, hard comes good late, and rivals make their own choice.
- **Time trial:** ghosts to chase, a coach, and after every corner your time through it against your best.
- **Help:** five separate switches (staying on the road, braking, steering, slides, traction control), all set by level unless you choose. Straight bars, clear of the thumbs, show gas, brake and lean: what you ask for, what the bike gets, and in blue when help steps in.
- **Look:** golden haze, built around what a phone can draw without running hot. A large low sun, streaks of cloud lit from below, gold sweeps in the grass and a rim of light on every bike. Haze and light are worked out per corner of each triangle, not per pixel, and the whole scene goes out in a couple of dozen draw commands.
- **Road map:** the road ahead as a white ribbon, seen from an imagined drone behind the bike. Messages wait for a straight, so the road stays in view.
- **Levels:** Rookie, Club, Pro and Elite, plus race, time trial with medal ghosts and a coach, thirty-four short challenges and a new race every day, and a season of four to twenty-four rounds with qualifying. A records page keeps best laps, medals and milestones, and some milestones earn a special paint scheme. Dry, misty morning, sunset, floodlit night, rain, or weather that changes mid-race, when the racing line dries first and you gamble on slicks or wets before the start.
- **Riding school:** six short lessons, from braking and leaning to trail braking and holding a slide, each scored by the skill it teaches. Show me how rides any lesson or challenge for you with the thumbs on screen. After a race with several falls, the results name what caused most of them and offer the lesson for it.
- **Circuit pages:** tap the chosen circuit for its map, height profile and a little history, and drag along the lap to explore it.
- **Rivals:** eleven regulars with their own habits. One is at home in the rain, one is a rocket off the line, one always covers the inside. They go for gaps on the brakes, want a lost place back, and make mistakes with somebody on their back wheel. The records page keeps your score against each.
- **Lap study:** hold any time trial lap against a medal lap or your best. See where the time goes on the map, compare speeds by dragging along the lap, and get the three corners with the most to gain. Practise rides any of them again and again, from the braking zone to the exit.
- **Pit board:** your crew shows your place, the gap and the laps to go every time you pass.
- **Rewind:** undo a fall in a race. The last seconds run backwards and the race goes on from there, five times on Rookie, three on Club, once on Pro.
- **Replay:** highlights of a race in under a minute, or all of it, from trackside, onboard, front and aerial cameras, plus a free camera that saves photos.
- **Sound:** the engine is a small physical model: every firing sends a pulse through pipes, a collector and an airbox. Tyres chirp near their limit and screech past it, wash instead of screeching in the wet, and grass, gravel and kerbs each have a voice. Collisions are built from what gets struck, and never sound the same twice in a row. Three engine tones, from deep to sharp, can be swapped while riding. Nothing is sampled; the tone, the roughness and how it falls away off the gas were measured against trackside recordings of real race bikes.

Everything on screen is generated by code: bikes, riders, trees, circuits and textures. Makes, riders and sponsors are invented. Circuits follow real layouts, and go by the town, lake or valley they stand in.

## Under the hood

No build step. `src/` holds plain ES modules, `vendor/` a trimmed copy of three.js. Pushing to `main` runs `node tools/check.mjs`, which rides every bike around every circuit, then publishes the site.

| Path | What it does |
| --- | --- |
| `src/bike.js`, `src/classes.js`, `src/garage.js` | Motorcycle dynamics, rider aids, the three machines and their setup |
| `src/race.js`, `src/pilot.js`, `src/field.js` | Sessions, traffic, rival riders and their habits |
| `src/pacing.js` | How riders of different ability get round a lap, so rivals match the player |
| `src/laps.js`, `src/coach.js` | Compare two laps, and point out where time is lost |
| `src/rewind.js` | Keeps the last seconds of a race so a fall can be undone |
| `src/replay.js` | Records and plays back a session |
| `src/main.js`, `src/game.js` | The frame loop, and the state every screen shares |
| `src/menu.js`, `src/session.js`, `src/results.js`, `src/theatre.js` | One file per screen: front page, race, results, replay |
| `src/calendar.js`, `src/dares.js`, `src/school.js` | Seasons, challenges and lessons |
| `src/audio/` | The engine model and the rest of the sound |
| `src/gfx/` | Land, props, sky, bike and rider meshes, posing, effects |
| `tools/` | Track and texture builders, lap and race simulators |

Useful checks: `node tools/sim.mjs all pro` rides every circuit, `node tools/racesim.mjs mugello club` runs a full race, `node tools/human.mjs mugello` rides with clumsy thumbs.

## Credits

Circuit centrelines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT). Rendering: [three.js](https://threejs.org) (MIT). Type: [Archivo](https://github.com/Omnibus-Type/Archivo) (OFL).
