# Hijinx · Universal CityWalk · game room simulator

Playable wireframe test rooms for the Hijinx section of the Universal CityWalk Hollywood venue: 10 quickplay rooms over two levels, plus the mock-lift elevator. The simulator is for testing gameplay and for demoing it to others (you drive it, or screen-record it).

Spec, room allocation and decisions live in the **Game Room Spec** doc. This repo is the code.

## Open it

- **Venue page:** `index.html`, which lists every room and links to the playable ones.
- **Player mode:** add `?mode=player` to any URL. This hides the Admin button. It's for sharing, not security, so anyone who removes the parameter gets admin back.

It's a static site, so GitHub Pages serves it as-is. To run it locally, use any static server from the repo root, for example `python -m http.server`, then open `http://localhost:8000`. Opening the file directly won't work, because browsers block ES modules on `file://`.

## Layout

```
index.html              venue page (rooms by level, from core/venue.js)
core/
  venue.js              room sizes, doors, cabinets (plan SK21) + draft allocation
  room.js               wireframe 3D room: walls, door, cabinet, screens, props, picking
  shell.js              shared game shell: outside screen, RFID/queue, clock, inputs,
                        score screen, settings + easy/hard presets, admin drawer
  draw.js               canvas helpers for in-room screens
  core.css              shared look
  vendor/               three.js r170 + OrbitControls (MIT, vendored so nothing loads from a CDN)
games/
  piano/                R4 music quiz (game 1)
  lightfloor/           R8 light-up tile room: Planet Defence + Colour Call (game 2)
  clawquiz/             R9 search-the-collage quiz that earns claw machine credits (game 3)
  elevator/             mock lift by reception: standalone demo ported from the Elevator Experience artifact
```

## What every game gets from the core

- **A room at its real size.** Door, game cabinet, a 12" outside screen and a score screen above the door are drawn automatically.
- **The outside screen flow:** tap card (team name), then pick a game if the room has more than one, then pick Easy or Hard, then the game runs with the time left shown. Tapping more cards while a game runs queues those teams.
- **Inputs three ways:** click the prop in 3D, click the side-panel buttons, or use keys 1–4.
- **Admin drawer, in four tabs:**
  - **Demo:** live state plus room and game actions.
  - **Settings:** global settings.
  - **Easy / Hard:** the two presets side by side.
  - **Save & share:** export or import the settings JSON.

## Settings

Admin changes save in your browser straight away. To make them the default for everyone, including player mode on other devices, open **Save & share**, download `settings.json`, and commit it into that game's folder, for example `games/piano/settings.json`.

## First-person walk-through (walk.html)

A demo mode: walk the corridors of both levels in first person (W A S D / arrows to move, Q/E or drag to turn, Shift to hurry). Corridor walls are solid, laid out from plan SK21.

1. Walk up to a room and click the screen beside its door: tap card, pick the game (if the room has more than one) and Easy/Hard.
2. Click the door: the room's game opens in first person and starts with the settings worked out for it. No side panels or button panels; you play by clicking things in the room (the escape room phone opens a keypad).
3. Click the door from inside to leave at any time. That resets the room and puts you back in the corridor facing the door, ready to pick again.

The walk-through starts on the ground floor just outside the mock lift (Hijinx Lift), next to the escape room. For the demo the lift is called and entered from this corridor side: pick a ride on the call panel, call it, step in, ride in first person, then step back out. The stairs and the real passenger lift sit where the plan draws them and link the ground floor and level 2: walk up/down the stairs (or click them), or click the lift door. Any game page also opens in first person with `?fp=1&diff=easy|hard&gmode=<game>`.

## Adding a game

Copy `games/piano/` as a template:

1. Define `SCHEMA` (settings, with `preset: true` for per-difficulty ones) and `PRESETS`.
2. Write a game class with these hooks: `setup`, `begin`, `press`, `tick`, `onTimeUp`, `reset`, `draw`, `scoreboard`, and optionally `adminInfo` and `adminActions`.
3. Build props in `setup()` with `room.wireMesh()`, `room.wallPose()` and `room.clickable()`.
4. Set `path` for the room in `core/venue.js`.

## Piano (R4)

- **Room:** four prop instruments (piano, drum, guitar, sax), each with one button, and one large question screen.
- **Start:** players pick a genre by pressing an instrument: Piano = Mixed Bag, Drum = 80s, Guitar = 90s, Sax = 2000s.
- **Rounds:** each song is a 20 s snippet with 4 answers, one per instrument. Points slide from 1,000 down to 100 over the snippet. A wrong answer scores nothing and the game moves on. The game lasts 3 minutes.
- **Hard mode:** every song plays through a different distortion: chipmunk, slow-mo, underwater, warped tape, bit-crushed, old radio or backwards. You choose which ones are used, and how strong, in admin.
- **Audio:** all songs are generated in the browser from made-up titles (`games/piano/songs.js`, `music.js`). There is no real music. To use real clips later, add `file: 'audio/name.mp3'` to a song. The game plays the file when it exists and falls back to the generated tune when it doesn't. Only commit clips you're licensed to use: this repo is public.

## Light Floor (R8)

- **Room:** the Light Floor Room Sim's rules at R8's size (3.9 × 7.0 m). It keeps the 2.07 m carpeted entry zone for the door swing and turning space, 300 mm tiles, cable gaps, power strip, skirting and conduit. That fits a 12 × 15 floor, a 12 × 8 back wall and 16 × 8 on each side wall: 532 tiles.
- **Choosing a game:** players pick Planet Defence or Colour Call, then Easy or Hard, on the outside screen.
- **Planet Defence:** stamp on missiles before they reach the planet. One hit ends the game. Surviving to the time limit (default 3:00) wins. Hard uses the original sim's tuning.
- **Colour Call:** get onto the called colour before the 3-2-1 count ends. Running out of lives ends the game early, and the time limit (default 3:00) is a hard stop. Pick a simulated player in the Players card, then click a tile to put them there.
- **Time limits** are set per game in admin. Any game can set its own limit with a `clockLength(mode, settings)` hook.
- **Clicking tiles when no team is playing** sends ripples across the room.

## Claw Quiz (R9)

- **Room:** a central block runs out from the back wall. The claw machine sits against the wall, then a walk-through tunnel gap, then the console facing the door, which has the question screen and buttons A–D. The credit display sits on the tunnel header. Collage screens: an 85" on each side wall, and two 75" on the back wall either side of the block (1.95 m free each side, so 75" is the biggest that fits).
- **Theme:** players pick one with buttons A–D. The four offered are chosen in admin from Sport, Emoji, Teddies, Space, Food and Animals.
- **Question pack:** each theme has one fixed collage and every question it can answer: how many, which is NOT on the screens, and (hard) which is there the most of. Each pack is short (8 questions on easy, 10 on hard). The collage and questions are the same every game, so teams can learn it. Change the "collage layout number" in admin, or press "New collage layout", to get a new one. Question order is shuffled each game.
- **Timing and scoring:** 20 s per question on easy and 15 s on hard, inside a 3-minute game. A wrong answer just moves on. Every 4 correct answers earns a claw credit, shown as a pop-up and on the credit display. The claw itself isn't simulated.
- **Placeholder pictures** are emoji, defined in `games/clawquiz/themes.js`. Click a collage thumbnail in the side panel to search it full size.

## Elevator (mock lift)

This is a standalone page rather than a shell game. It's the Elevator Experience concept wireframe resized to the mock lift on plan SK21 (2.4 × 2.6 × 2.7 m).

- **Side walls:** one 98" screen each, with panelling around it. There's no LED wall option.
- **Effects:** both the wall crack + cable snap and the rocket out the roof are available.
- **Settings:** everything starts at its default. Voiceover edits save under a CityWalk-only key.
- **Library:** it uses three.js r128 from cdnjs, as the original did.

## Restaurant (R6)

Four half-moon tables butted against the side walls under the portraits (flat edge on the wall), each with a spinning top (lazy Susan) holding 6 food domes. The portrait screen above each table shows an order and an arrow; the team turns the whole tabletop until that dish sits under the arrow. A round clears when every table in play is showing its order at once. Unused screens show animal portraits.

- **Easy:** 2 tables to start (one more every 2 rounds), pictures for the first 2 rounds, then simple words ("The croissant", "Something red").
- **Hard:** 3 tables to start, riddles plus clues about other tables ("The only dish you share with the table opposite", "Whatever the table next door is serving").
- Click a table in 3D to turn it.
- Table food layout is fixed by a seed in admin settings, so teams can learn the room.

## Abandoned Arcade (R2)

Six upright arcade machines, 3 on each side wall, each with a screen and 2 buttons (A red, B blue). Layout dressing from the Canberra install plan: cracked tiles, rafters, boarded windows, graffiti, cash-register counter. Two games, picked on the outside screen:

- **Sound Match** (today's game): each screen shows two pictures (left = button A, right = button B), 12 in the room; a sound plays and the team presses the button under the matching picture. Faster = more points, and the answer window shrinks. Wrong button or too slow = no points, next sound. Hard shuffles the pictures between machines every 4 sounds.
- **Mini Arcade** (future version): staff set the team size in admin; that many machines go live, each running a two-button mini-game (Road Hopper, Egg Catch, Coin Racer, Barrel Run, Brick Break, Snake). Reach the target on a machine and it shows CLEARED, switches off, and another machine lights up with a different game. Each clear speeds games up, and every 3 clears the target drops by 1. With 6 players every machine is in use, so a cleared machine loads a new game instead.
- Controls: click a machine's buttons in the room, the side-panel buttons, or keys 1–6 (machines 1–3) and Q–Y (machines 4–6).

## Submarine (R5)

Throwing room. The back wall is a 9 × 3 grid of X/O lights (three 3 × 3 grids side by side). The ball return is a waist-height structure (0.7 m at the throw line, 0.9 m at the wall) from the wall right out to the throw line about 2.65 m out; its chequer-plate top slopes gently toward the players, with side barriers and a catch lip; the grid sits just above it (about 1.0–2.05 m). Riveted hull-rib arches span the room; 4 round porthole screens (2 per side wall) look out on one shared sea per wall, so fish, a shark and an enemy sub pass the back porthole first, then the front one. Losing a Depth Charge life shakes the portholes with an orange flash. Three games, picked on the outside screen:

- **Noughts & Crosses:** each hit plays a nought; the sub instantly replies with a cross on that grid. Points per nought, bonus for three in a row; a finished grid (win, loss or draw) clears and starts again. Easy: the sub plays randomly. Hard: it takes wins and blocks.
- **Depth Charge:** circles sink down the grid one row at a time; hit one to turn it into an X and it disappears. A charge that sinks off the bottom costs a life (3 lives). Each hit speeds things up. Hard: faster, double points.
- **Lights Out:** all 27 lights start as circles; hit them all to crosses. Each cleared wall scores 1,000 + a speed bonus (up to 2,000, zero at 60 s), then a fresh wall loads until time runs out. Easy: crosses stay. Hard: a cross flips back every 2.5 s.
- Click a light on the target wall (in the room or the side panel) to throw at it. Admin has demo throws.

## Puck Slide (R3)

No render yet, so laid out like Submarine. Players stand at a 1.2 m high slide table (kids' step along the right-hand end of the players' edge) and slide ice-hockey pucks at a target wall with 7 small archways cut out at table level. A puck through an archway scores, drops through a narrow gap between the target wall and the back wall onto a return slide inside the table, which runs the length of the throw area down into a tray sunk into the players' end (bottom about 0.8 m). The tray runs the full width so pucks can be picked up wherever you stand. A light above each archway is green or red.

- **Easy:** all green, every archway scores.
- **Hard:** green = +100, red = −100. Starts with 2 red, building to 4 by the end; the lights reshuffle every 6 s, speeding up to every 2.5 s.
- Click an archway in the room or on the face-on wall view to slide a puck. About 1 in 8 sim pucks clip the wall and miss (admin setting).

## Escape Room · The Lodge (R10)

Based on the old Lodge room: green panelled study, fireplace on the back wall with an instruction screen above it and a fire screen inside, bookcase with 6 carved RFID slots (☾ ☀ ★ ♛ ⚓ ♞), 6 animal-portrait screens, a wall phone, a side table and 4 brass animal buttons. 8 RFID objects and 6 RFID books.

Every game builds a new chain of 3 puzzle steps (admin: 2–4), each using a different input:
- **Phone:** find the named animals in the portraits, read their hidden digits in order, dial the number. The call plays the next clue (spoken + shown on the controls panel). Dial 0 any time for a hint; redial to replay.
- **Mantlepiece:** put exactly the right objects on the 4 readers. The clue is a list, riddles, or the portraits changing to show the objects.
- **Bookcase:** put named books in the slots under named symbols. The clue is text, or a "Lodge library" portrait.
- **Brass buttons:** press the 4 animals in order. The clue is text, or numbered portraits (I–IV).

Step 1's clue is on the instruction screen; later clues come from the phone (if the last step was a call) or the instruction screen and portraits. Finishing the last step makes the fireplace reveal the win. Escape = 1,000 + 10 per second left; time out = 300 per step solved. Easy 3:30, hard 3:00.

No manual reset: props stay where the last team left them (saved in the browser for the demo). Each new chain is built so it can't already be solved: the mantle set always needs at least one new object (and leftovers must come off), and at least 2 books always have to move. Admin has "Mess up the room" and "Tidy the room" to demo this.

## Ball Pit (R7)

Based on the old ball pit room with the slide and steps removed. The back wall is full of round target holes (16, with orange, yellow, white or pink rings) under a cloud trim, with 4 more on each side wall inside the pit (24 in all); bubble features cover the side walls in the play area (none over the pit); a pink barrier runs the full width of the room, and the area between it and the target wall is the ball pit. Players stand in front of the barrier and throw balls at the holes. Two games, picked on the outside screen:

- **Green Light:** each hole is lit green or red, and the lights change every few seconds. Green scores 100. Easy: red just doesn't score. Hard: red loses 100, fewer greens, faster changes.
- **Simon Says:** a voice calls a ring colour. "Simon says pink!" = pink holes score 100. "Pink!" without "Simon says" = hitting pink loses 100. Easy: a call every 6 s, 3 minutes. Hard: a call every 3.5 s, 2½ minutes.
- Click a hole in the room or on the face-on wall view to throw. About 1 in 7 sim throws miss (admin setting).
