# Changelog

## v1.32.0 (2026-12-03)
- Nose cam (GDD 11x): a new TV onboard camera on the bike's nose, after Rider in the C order. The picture tilts with the lean and a round gauge shows speed (km/h and mph), lean (it takes over the big number past 50°), a lean arc, rpm, throttle and gear. About 17 % cheaper per frame than the old Chase camera.
- Track heights (GDD 12a): Silverstone's real rise and fall (11.3 m), measured from Environment Agency 1 m LIDAR. Gravity acts along the slope, so the speed guide, braking advice and AI follow the hills (downhill into Stowe and Vale is a little faster). In Rider and Nose cam the ground, walls, bikes and camera follow the hills; Behind and CLOSE stay flat.
- Kerbs (GDD 11z): raised 5 cm 3D kerbs with a rounded top and 1 m red and white blocks, placed like real kerbs: on the inside at the apex and on the outside where the racing line runs out. Rider and Nose cam feel a small jolt over each block.
- Go to track at the top of the menu (GDD 11): a second start button at the right end of the facts row, so a race starts without scrolling; smaller on phones so it stays on that line.
- Cameras removed (GDD 11w, 11y): Chase and Top-down are no longer offered. C now goes Behind, CLOSE, Rider, Nose cam, then added and own cameras. A saved Chase choice moves to Rider and a saved Top-down choice to Behind.
- Fix: speed vision (GDD 11s) fades the edges towards each part's own grey instead of one fixed grey, so dark edges (such as the kerbs) get darker, not lighter.
- Tests: new browser tests nose_camera and hills; unit tests for every new function. menu_version checks the oldest of the 10 releases shown; the Chase frame cost limit is 1.7 times CLOSE.

## v1.31.0 (2026-12-02)
- Rider camera (GDD 11u): the rider's own view over the cockpit (top yoke, fork caps, bars, switches, a working dash with gear, speed and rpm lights, clear screen), from a cockpit view set up in Blender; the tank in the team's colours. After Chase in the C order; its own tuning panel and Camera edit keys. The page grows to about 5.6 MB.
- Rider camera motion (GDD 11u-b), measured from a real onboard video: the eye moves into corners and nearer the dash, tucks behind the screen on full-throttle straights above 200 km/h, sways and vibrates with speed; the horizon tilts a little (15 %). Sliders Body motion and Tuck.
- Steering (GDD 5c): new Set lean steering, A and D lean the bike more and the lean stays, Space stands it up, with smooth lean changes when tapping (Steering speed and Steering smoothing sliders). Steering Auto (default): Set lean in the Rider camera, Hold (as before) in the others.
- Compact top HUD (GDD 11v): one line at the top with the lap time and the gap in seconds and metres to the rider ahead (red while you lose ground, green while you gain). Top HUD Auto (default): Compact in the Rider camera, Full in the others.
- Speed vision (GDD 11s) replaces the speed blur: at speed the view narrows to where the rider looks, far ahead on the track; the edges go soft, greyer and darker. Behind, CLOSE, Chase and Rider. The option is now called Speed vision; saved blur slider values reset to the new defaults.
- The bike sits on the road (GDD 11r): its own shadow along the sun, tyre contact spots and a soft patch under it.
- Wheels (GDD 11t): the rims turn, blur at speed, and the tyres have a sheen.
- Workflow: changes stop on their branch for Petr to try before they are merged into dev.
- Tests: new browser tests speed_vision (replaces speed_blur), rider_camera; unit tests for every new function.

## v1.30.0 (2026-12-02)
- Zoom out at speed for each camera (GDD 11q-f): two settings in every camera's tuning panel, Zoom out at speed (how many times more the camera shows at 300 km/h, x1 to x4) and Zoom out from (the speed where it starts, 0 to 250 km/h).
- Behind and CLOSE: they replace Zoom base and Zoom speed factor; the defaults keep the zoom within 3 % of before (Behind x1.40 from 160 km/h, CLOSE x1.07 from 250 km/h). Saved own values are converted once. The zoom out is now the same ratio on every screen, so phones zoom out less at speed than before.
- Chase: the view widens with speed (default x1, no change). Top-down: a small tuning panel with these two settings and Zoom (defaults as before, x2.6 from 35 km/h).
- Camera edit: U / J set less / more zoom out at speed, showing the view as at 300 km/h for a second.
- Tests: new browser test speed_zoom; camera_tuning and speed_feel updated for the new settings.

## v1.29.0 (2026-12-01)
- Camera edit (GDD 11q): press V (or Adjust camera in the pause menu) to move the camera with the keys while the game is frozen; Space plays on autopilot to judge it at speed, Esc leaves. W/S distance, R/F tilt or height, A/D bike height or side offset, T/G zoom, Z/X ground width or field of view, Q/E view distance, I/K haze; Shift for fine steps.
- Own cameras (GDD 11q): save the camera in use under a name (up to 6), pick them with C, on the start screen and in the replay; rename, delete, reset to saved.
- View distance and haze (GDD 11q-b): every camera has a haze setting, and Chase a View distance; the edit panel shows how much road is clear ahead.
- Far view (GDD 11q-c): Chase sees up to 4000 m with coarse far ground; Behind and CLOSE can draw the ground to the top of the screen, with a soft distant band.
- Zoom 0.1x to 10x (GDD 11q-d) for every camera, on T/G (x1.1 a step, 0 resets) and a Zoom slider. Chase's Look down moved to Y/H.
- Copy camera and Paste camera (GDD 11q-e): a camera as one line of text, to move it between browsers or send it to be added to the game. Cameras added to the game come after Chase in the C order, can be tuned, and Reset brings back the values as added.
- Fix: the fuel laps-left estimate follows the real use from the start, with no jump at the end of lap 1.
- Fix: the fuel marker on the grid counts the whole race, not one lap short.
- Tests: new browser tests camera_edit, far_view and camera_code; unit tests for own cameras, Camera edit, haze, far view, zoom and camera codes.

## v1.28.1 (2026-11-22)
- Fix: the 3D bikes now fade into the haze with the track. In the tilted cameras, opponents far ahead were drawn sharp where the track under them had already faded into the haze.
- Bug workflow: writing "bug: <description>" reproduces the bug with a failing test first, then plans and fixes it (.claude/skills/bug).
- Tests: unit tests for the bikes' haze (gl3DHaze, gl3DMaterial and a reproduction of the bug).

## v1.28.0 (2026-11-20)
- New camera Chase (GDD 11o phase 6): a low follow shot about 4.5 m behind the bike and 1.6 m up, drawn in real 3D. The horizon stays level and the bike leans in the view; the camera follows the bike's heading with a short delay, so corners show a little of the bike's side. Above 200 km/h it drops back and the view widens.
- Walls, boards, trees, stands, the Wing and the paddock stand up at eye height, lit by the same sun, with a blue sky in Chase and a soft shadow under each bike.
- C now goes Behind -> CLOSE -> Chase -> Top-down; Chase is also on the start screen and has its own sliders in the pause menu (Distance, Height, Look down, Field of view, Follow lag, Widen at speed). Not offered with Classic graphics or on phones.
- Tests: new Chase camera test (tests/chase_camera.test.js); camera tuning updated for the new camera order.

## v1.27.0 (2026-11-20)
- 3D track (GDD 11o): the ground is drawn by the GPU in 3D, with the road, kerbs, run-off and gravel, and the speed blur runs on the GPU too.
- Walls and fences stand up in 3D (GDD 11o phase 2): concrete walls, Armco, tyre walls and see-through debris fences.
- Trackside in 3D (GDD 11o phase 4): braking boards, marker posts, marshal posts, advert boards, camera towers, the start gantry with its lights and the bridges, in fictional brands.
- Trees, grandstands with their crowds, the Wing with the team garage doors and the paddock buildings stand up in 3D (GDD 11o phase 3).
- One sun fixed in the world (GDD 11o phase 5): the light on the scenery no longer turns with the camera, and stands, buildings, gantries, posts and trees cast shadows on the ground. The bikes keep their own light.
- No sky for now: the top of the screen is plain haze that the ground and scenery fade into, without a line where the ground ends. The sky will be designed again later.
- Test switch 7 (with the P overlay) turns all 3D scenery off.
- Drive at lean (GDD 5b): the rear tyre's drive falls with lean, from full drive up to 25 degrees down to 0.2 g at the grip limit, so you can no longer accelerate fully at maximum lean.
- Tests: new 3D track test (tests/track3d.test.js); the speed blur may cost up to 20 % of the frame (was 15 %) now that the 3D scenery is blurred with the ground.

## v1.26.1 (2026-11-19)
- Frame rate (GDD 11n): Chrome and Brave run at 60 fps again (were about 30). On a slow machine the road is now drawn in 2-row strips first, half the draw calls, before the pixel and resolution steps. Safari keeps the sharper 1-row road.
- The 3D bikes are on their own page layer instead of being copied into the game canvas every frame.
- Frame-time overlay (GDD 11n): press P during a session to see the frame rate and the time each part of the frame takes. While it is shown, 8 changes the road strip height and 9 switches the 3D bikes off, for testing.

## v1.26.0 (2026-11-18)
- Bike graphics (GDD 11l): the bikes and riders are drawn in real 3D (three.js), from models of the bike and a rider in team colours. New setting Bike graphics 3D / Classic in the menu; 3D is the default. Classic keeps the 2D drawing.
- Rider (GDD 11l): the rider leans with the bike, shifts weight to the inside of the turn and holds the handlebar and the pegs, with a team suit, stripes and a helmet. Only your own bike has a rider.
- Lean (GDD 11m): the bike can only lean as far as its speed allows, and not at all when stopped. The lean builds up at a rate set by the rider's mass and the spinning wheels, so a full swing from one side to the other takes time at low speed.
- Brake light: the bike's tail light glows while braking.
- Autopilot: looks further ahead, so it rolls into corners in time and no longer runs wide at speed.
- Code quality (GDD 13a, 13b): new 3D bike test (tests/bike3d.test.js) and unit tests for the lean and the 3D layer. The 2D bike-view test is removed with the Classic drawing's checks.

## v1.25.0 (2026-11-02)
- Release note beside the menu title (GDD 11): the newest release's summary shows next to the title. Click it to open the full changelog for the last 10 releases.
- Fix: a trip through the Long Lap loop is no longer a track limits infraction (GDD 6a). The loop and the 40 m after its exit are not judged, and a trip that reaches the loop is not counted when it ends.
- Code quality (GDD 13a, 13b): code scan cleanup (355 issues down to 43, complexity only), unit tests for every function, full test suite before main.

## v1.24.0 (2026-10-30)
- Sense of speed (GDD 11h). Closer zoom at speed: zoom speed factor Behind 1.0 -> 0.5, CLOSE 0.4 -> 0.3, so the ground moves up to 60 % faster on screen at top speed. Behind ground depth 2.6 -> 2.9 (road visible ahead at 300 km/h about 148 m, was about 208 m; a deeper ground costs too much frame time, GDD 11h). Saved camera values equal to the old defaults move to the new ones.
- Wider view above 200 km/h in Behind and CLOSE (camera distance up to 15 % shorter, tilt lowered with it so the horizon stays put). New Camera tuning sliders: Widen at speed, Vibration.
- Speed lines at the screen edges above 280 km/h, in all cameras. Camera vibration at speed (up to 1.5 px), more on kerbs and under hard braking (at most 3 px). HUD stays still.
- New start-screen option Speed effects On / Off (wider view, speed lines, vibration).
- Trackside details: mowing stripes on the grass, distance posts every 25 m along the straights, faint asphalt joints every 40 m.
- Tests: new tests/speed_feel.test.js, in npm test; camera_tuning and speed_blur updated for the new defaults (speed_blur: speed effects Off while comparing frames, and the streak check starts at row 1).

## v1.23.0 (2026-10-30)
- Gravel traps (GDD 5): drag now grows with speed (0.12 g + 0.0053 g per (m/s)², at most 0.80 g; was 0.55 g at every speed), so a fast bike stops harder and a slow one can ride out. The rear tyre pushes at most 0.30 g in gravel, which balances the drag at about 20 km/h.
- Fix: a stopped bike in the gravel could only creep at about 1 km/h, because the drag was as big as the most push the tyre could give. A stopped bike with no throttle now stays still.
- Feathering: with rider aids on, traction control feathers for you and holding W rides out at about 20 km/h. With aids off, holding W more than half open for over 0.3 s digs the rear wheel in (rpm flare, more stones fly, the bike barely moves); tapping W rides out at about 18 km/h. The first spin of over 1 s per session shows FEATHER THE THROTTLE.
- Tests: new tests/gravel_exit.test.js, in npm test.

## v1.22.0 (2026-10-29)
- No refuelling (GDD 7). Fuel use is about 1.0 L per lap (was 2.6), so a full 22 L tank covers the 20 lap Grand Prix. The starting fuel hint shows the least fuel that finishes the race (10 lap race 50 %, Grand Prix 95 %).
- Pit stop kept: stopping in your box holds the bike until you press W. A stop neither refuels nor repairs; the stop timer and BOX message stay. AI riders never pit.
- Tests: no new test; npm test passes.

## v1.21.0 (2026-10-29)
- Track limits, Phase 2 (GDD 6a). In races each trip beyond the kerb that lost less than 0.5 s is one infraction: TRACK LIMITS 1/5 on the HUD, a warning at the 3rd, a Long Lap at the 5th (10 lap race: 2nd and 3rd, the real Sprint numbers). Time gained by a cut is given back at once as a time penalty, and a gain of 1 s or more gives a Long Lap at once. This replaces the fixed 2 s penalty from 1.20.0.
- Long Lap loop on the outside of Stowe: a 6 m lane in the tarmac run-off, 140 m long and about 22 m out at the apex, with dashed lines and LONG LAP painted on it. Yellow lines, a blinking minimap ring and a board above the dashboard while one is pending. Serve it within 3 laps; it always costs at least 2.5 s (top-up), not serving it costs 5 s, and with fewer than 3 laps left it is 3 s at once.
- Last lap: an infraction with a rival less than 0.5 s behind drops the player one position.
- Results: the Pen column shows the time penalty, Long Laps and a position drop.
- Tests: tests/track_limits.test.js covers Phase 2.

## v1.20.0 (2026-10-29)
- Track limits, Phase 1 (GDD 6a), based on the real MotoGP rules. Run-off, gravel and grass beyond the kerb are over the limit. Kerbs, the pit lane and the strip beside it are legal. Only the player is judged.
- Practice, Curve training and qualifying: a trip beyond the kerb makes the lap invalid (red LAP INVALID message, red stopwatch). The lap is still listed, marked INV, but never becomes a session best, best per mode, PB, all-time trace, best sector or ghost lap. In qualifying it uses up a flying lap.
- Races: when the rider rejoins, the trip is compared with the best lap trace (or the speed guide pace). Losing less than 0.5 s is a cut: time penalty 2 s + the time gained. Penalties show as PEN on the HUD and the timing tower, are added to the race time, and count in the result order (new Pen column).
- Tests: new tests/track_limits.test.js, in npm test.

## v1.19.8 (2026-10-29)
- Tests: new tests/phone_emulation.test.js (in npm test, GDD 13). It runs the phone checks in an emulated iPhone (WebKit) and Pixel (Chromium): viewport and touch rules, the phone layout and touch halves, tilt, zoom (two-finger pinch and double tap, Chromium only), and the portrait prompt (Chromium only). Real phones are not covered.
- Test-only change: no game code changed.

## v1.19.7 (2026-10-29)
- Fix: on iPhone browsers, including Brave, holding or double-tapping the brake and throttle halves no longer selects text, shows the magnifier or zooms the page, during play or in replay. The touch layer now cancels the touch events themselves; iPhone WebKit ignored the cancelled pointer press. Text selection and the long-press menu are blocked while playing (GDD 3a).
- Tests: tests/mobile_controls.test.js checks that the touch events are cancelled and the brake still works. The iPhone behaviour itself still needs a check on a phone.

## v1.19.6 (2026-10-29)
- The version number shows next to the menu title (GDD 11). It is read from the newest heading in this file when `tools/build.py` writes `index.html`, so it always matches the changelog. Not shown during play, pause or results.
- Tests: tests/menu_version.test.js checks the menu label against this file; it is in `npm test`.

## v1.19.5 (2026-10-29)
- Fix: on iPhone browsers, including Brave, a double tap on a menu, the pause screen or the results screen no longer zooms the page, and text on the page can no longer be selected by a press or long press. Form fields keep their selection (GDD 3a, §16).
- Tests: tests/mobile_controls.test.js checks the menu overlay and the page body for these rules.

## v1.19.4 (2026-10-29)
- Fix: the race result table lists riders a lap down below every rider on the lead lap. Before, a lapped rider who crossed the line after the chequered flag could be listed above a lead-lap rider still on the last lap, so a "+1 lap" row came before a "+NN.MMM" row (GDD 11, §16). Finishers are now ranked by laps completed first, then by the order they crossed the line.
- Tests: tests/race_result_order.test.js checks the ranking with a lapped rider crossing first; it is in `npm test`.

## v1.19.3 (2026-10-29)
- Phones: the browser no longer zooms the page when you press the throttle or brake halves. Pinch zoom and double-tap zoom are off (viewport setting in the build, touch rules on the game and the menus, and a block on the iPhone pinch gesture). Menus still scroll with a finger.
- Tests: tests/mobile_controls.test.js checks the viewport setting and the touch rule on the game.

## v1.19.2 (2026-10-28)
- Tilt lean on phones (GDD 3a): the dead zone is 12 degrees (was 8).
- Tilt sensitivity: Very low (full lean at 75 degrees), Low (60 degrees, default), High (35 degrees). The Normal option is removed.
- Tests: the tilt check in tests/mobile_controls.test.js uses 45 degrees with the Low setting.

## v1.19.1 (2026-10-28)
- Tilt lean on phones (GDD 3a): the dead zone is 8 degrees (was 3), so the bike stays straight until the phone is turned past 8 degrees, and then leans smoothly.
- Tilt sensitivity has a new Very low option (full lean at 60 degrees). The default is Low (45 degrees) instead of Normal (35 degrees). Settings saved before this version keep their saved choice.
- Tests: the tilt check in tests/mobile_controls.test.js uses the Low setting.

## v1.19.0 (2026-10-28)
- Phone HUD (GDD 11g): on phones (touch controls on) the HUD is compacted. The fuel, engine, aero and chassis panel at the bottom right is removed; the status tags (pit limiter, slipstream, cold tyres, no fuel, over-rev) move to the right above it.
- Speedometer at the bottom left is smaller: speed, gear, rpm bar, and a lean bar with the angle. The brake and gas bars are removed.
- Lap stopwatch moved to the top left and made compact: position and lap, the lap time with the delta to the best lap, last and best lap. Sectors are not shown on phones.
- Next corner countdown moved to the top centre, with the corner name and the race gaps under it.
- Speed guide panel removed on phones. The coloured line on the track stays.
- The "Your laps" list is removed from the HUD in practice on phones. Qualifying keeps its timing list.
- Race timing tower sits under the stopwatch with shorter rows; the minimap is about 140 px on phones.
- Fuel warning on phones: centre message "3 LAPS LEFT" and "1 LAP LEFT".
- Desktop HUD is unchanged.
- Tests: `npm test` passes. The phone layout was checked on screenshots, not on a real phone.

## v1.18.0 (2026-10-28)
- Mobile controls (GDD 3a): on a phone or tablet with a touch screen, the left half of the screen brakes and the right half throttles. If both are pressed, brake wins. Lean follows the phone's roll angle in landscape: turning the phone like a steering wheel leans the bike the same way. A 3 degree dead zone, and the zero point is set at each start.
- Phones always use the automatic gearbox; the Transmission option is hidden there.
- Options on the start screen: Controls (Auto / Touch / Keyboard), Left side of the screen (Brake / Throttle), Tilt sensitivity (Low 45 / Normal 35 / High 25 degrees). Re-centre tilt in the pause menu.
- Pause button at the bottom centre during play; in replay the left and right thirds seek 5 s and the middle third plays or pauses.
- Portrait: the game shows "Turn your phone sideways" and pauses until the phone is turned.
- Keyboard play is unchanged. Motion access on iPhone is asked for at the Go tap.
- Tests: new `tests/mobile_controls.test.js` (in `npm test`) checks the phone menu, automatic gearbox, both halves, brake wins, swapped sides, tilt dead zone and lean, re-centre, portrait prompt, and the desktop menu.
- Not yet checked on a real phone: the tilt direction and the landscape angle mapping, iPhone motion permission, and HTTPS access. The test fakes motion events.

## v1.17.0 (2026-10-28)
- Speed blur: close to top speed the surroundings (grass, gravel, run-off, pit lane, walls, boards, trees, grandstands, buildings, smoke and dust) smear into zoom streaks running outward from the horizon point straight ahead, in the Behind and CLOSE cameras only. Strength fades in from 260 km/h and is full from 330 km/h, so braking zones and corners stay sharp. The road stays sharp with its borders (asphalt, white lines, kerbs, grid boxes, painted names, tyre marks, up to 0.3 m beyond the kerb), and so do the bike, ghosts and other riders, also off the road. Top-down is never blurred.
- In replay the blur follows the followed bike's recorded speed, also paused and in slow motion.
- Built cheaply on a 1/4 resolution copy of the screen (three zoomed copies, road and bikes cut out, drawn back with the strength as alpha); no `ctx.filter`. Switched off for the session when the slow-machine quality drop lowers the tilted image quality.
- Speed blur On / Off on the start screen (default On, saved in `sgp_opts`). Camera tuning has three more sliders per camera: Blur start speed (260), Blur full speed (330, kept at least 10 km/h above the start) and Blur strength (Behind 20 px, CLOSE 24 px; 0 turns it off for that camera). Older saved camera values get these defaults.
- Tests: new `tests/speed_blur.test.js` (in `npm test`); `tilt_seam` and `camera_shake` run with Speed blur Off; `camera_tuning` expects 15 sliders and checks the blur sliders per camera, their 10 km/h link and Reset.

## v1.16.0 (2026-10-28)
- Practice starts on the grid: with Curve training Off the bike stands on the slot chosen with Starting position (Pole / Front row / Mid-pack / Back, one setting shared with the 10 lap race, shown for Practice only with Curve training Off), exactly where it stands in the race. No start lights; the bike is held until the first W, S, A or D press, and lap 1 is a timed standing-start lap from that moment (saved like any lap). The pit box still works for refuelling. Qualifying still starts from the box.
- R works in all practice: back to the grid slot, or to the training spot with Curve training On; Restart session does the same.
- Ghosts start with the player. A standing-start recording (a race, or a 1.16.0 practice grid start) stands on its own grid slot and launches at the first input, with the lights and reaction time cut, then plays the whole recording (its laps shown in the timing tower) and disappears at its end. Other recordings wait for the first line crossing on a grid start.
- Curve training: the reference ghost stands on the spot with the player and both start at the first input; other ghosts are placed by lap time relative to it. The start message names the reference ghost's speed at the spot. This replaces the 1.15.0 rule (no ghost before the line).
- Choosing the reference: Sync button on Ghost rows in Recordings (saved in `sgp_ghost_sync`) and a Sync ghosts to list in the practice pause menu with 2 or more ghosts. R, Restart and Go to spot re-sync all ghosts.
- Recordings have an optional `start` field (`grid` / `spot` / `box`, start moment, slot or spot); files without it still load (a race with lights out reads as a grid start, anything else as a box start).
- Tests: new `tests/practice_start.test.js` (25 checks, in `npm test`); `practice_ghosts` now checks a ghost without a standing start from the first line crossing on a grid start; tests that recorded a lap from the pit box now use qualifying (still box start).

## v1.15.0 (2026-10-28)
- Ghosts in curve training: selected ghosts now ride with you once you cross the line and start a normal timed lap, starting with that lap as in practice. They are not shown while riding from the training spot to the line, and R hides them again until the next timed lap. The Recordings panel hint says so.
- GDD: the minimap ring that marks your own pit box (team colour, blinks every 0.3 s) is now documented.
- New test `tests/practice_ghosts.test.js` (in `npm test`): with Curve training On no ghost before the line and a ghost on the first timed lap; with Curve training Off as before. v1.14.0 fails it.

## v1.14.0 (2026-10-28)
- CLOSE is its own camera: the start screen Camera option has Behind / CLOSE / Top-down, and the choice is remembered after a reload for all three (before, only Top-down was kept). C switches Behind → CLOSE → Top-down → Behind in a session and in replay (also the replay Camera button) and updates the start-screen option. A replay opened from the start screen starts with the start-screen camera; from the pause menu or results it keeps the camera in use.
- Camera tuning per camera: the pause-menu panel is titled "Camera tuning (Behind)" or "Camera tuning (CLOSE)" and edits only that camera; C in the pause menu switches the panel (hidden for Top-down). Behind is saved in `sgp_cam`, CLOSE in `sgp_cam_close`; Reset to defaults resets only the current camera. CLOSE starts with the 1.13.1 Close values.
- The Profile list (Standard / Close / Custom) is gone. An old `sgp_cam` saved with the Close profile unchanged gives Behind its defaults; other saved values stay with Behind. The slow-machine quality drop applies to both tilted cameras.
- Tests: `camera_shake` also runs with CLOSE (12 cases), `tilt_seam` uses the CLOSE camera at 1470×830 @2x, `camera_tuning` checks CLOSE instead of the profiles.

## v1.13.1 (2026-10-28)
- Close camera sees further with much less sky: tilt 55° (was 60°), distance 1.8 × screen height (was 1.6), ground depth 6 × screen (was 5.5), far image 0.7 (was 0.6, keeps the near-to-far hand-over smooth at the lower tilt). Sky goes from about 31 % to about 8 % of the screen at 1470×830, the ground reaches about 10 % further ahead and the bike is about 20 % longer on screen (same zoom). `tests/camera_tuning.test.js` also checks that the Close sky is at most 12 % of the screen on a straight (16 checks).

## v1.13.0 (2026-10-28)
- Camera profiles: the Camera tuning panel (pause menu, Behind camera) has a Profile list, Standard (the 1.12.0 defaults) and Close. A profile sets all sliders; moving a slider afterwards shows Custom. The profile is saved with the other settings, and settings saved by 1.12.0 still load. Reset to defaults = Standard.
- Close camera, closer to what a rider sees: tilt 60°, distance 1.6 × screen height, bike 8 % above the bottom edge, zoom 30 px/m max / 12 m base / 0.4 speed factor, ground 3.5 × 5.5 screens, near image 1.5 and far image 0.6. On Retina screens, near quality above 1.0 now really draws the tilted view with more pixels. The horizon sits about a third of the way down the screen.
- Wider slider ranges: tilt up to 70°, distance from 0.5, bike height from 5 %, near quality up to 2.0, ground depth up to 6, zoom base from 10 m, zoom speed factor from 0.3.
- Tests: `tests/camera_tuning.test.js` also checks the profiles (15 checks). `tests/tilt_seam.test.js` also runs with the Close profile at 1470×830 @2x.
## v1.12.0 (2026-10-28)
- Behind camera tuning: with the Behind camera, the pause menu has a Camera tuning panel with a slider and number for every setting in GDD 11a (tilt, distance, bike height, zoom, ground area, image quality, minimum bike length), Reset to defaults, saved in the browser.

## v1.11.6 (2026-10-28)
- Behind camera: the upper part of the picture is no longer suddenly blurrier than the lower part. The sharper near image fades into the far image over a band instead of switching on one row, and the far image has a little more resolution (0.45 instead of 0.4).
- `tests/tilt_seam.test.js` also checks for a step in sharpness (live and replay, three screen sizes). v1.11.5 fails it with a 25 % step; v1.11.6 passes (5–6 %).

## v1.11.5 (2026-10-28)
- Behind camera: the tilted view is drawn one screen row at a time instead of in 3 px strips. Track edges and kerbs no longer show small steps and a kink across the screen (live and replay).
- New automated test `tests/tilt_seam.test.js`: straight lines through the Behind camera projection must stay straight (live and replay, three screen sizes). v1.11.4 fails it; v1.11.5 passes.

## v1.11.4 (2026-10-28)
- No more horizontal cut at the pit exit before Abbey (live and replay): the pit lane entry and exit merge into the track edge over 20 m, run-off areas narrow gradually at their ends, and walls no longer step by up to 4 m at the pit zone.
- `tests/kerb_ends.test.js` became `tests/track_edges.test.js`: it now also checks run-off, walls and the pit lane ends. v1.11.3 fails it; v1.11.4 passes.

## v1.11.3 (2026-10-28)
- Kerbs narrow to nothing over their first and last 8 m instead of ending square, so kerb ends (and the gravel and run-off edges next to them) no longer look like a horizontal cut across the screen.
- New automated test `tests/kerb_ends.test.js`: fails if any kerb ends square (v1.11.2 had 68 such ends).

## v1.11.2 (2026-10-28)
- Replay no longer shakes: the replayed path is a smooth curve through the recorded samples, and new recordings take their samples exactly every 0.1 s.
- Live riding: riders are drawn between physics steps, which removes a small stutter of the Behind camera when the frame rate and the 120 Hz physics drift apart.
- New automated test `tests/camera_shake.test.js` for camera shake in live riding and replay (0.25×, 1×, 4×), Behind and Top-down cameras. v1.11.1 failed 4 of 8 cases; v1.11.2 passes all 8.

## v1.11.1 (2026-10-28)
- Replay: the Play/Pause button works reliably (the labels are no longer rewritten every frame, which could swallow clicks in Safari).
- Replay: new **1×** button, and clicking the speed readout, return to normal speed.
- Replay: after using the Align list, Space and the arrow keys control the replay again.

## v1.11.0 (2026-10-28)
- **Session replay**: a Replay button on every recording, plus Watch replay on the results screen and in the pause menu.
- Timeline along the bottom: drag to jump, lap marks (best lap in purple), play/pause, rewind 1–8×, slow motion 0.25× / 0.5×, fast forward 2–8×, previous / next lap, camera switch.
- **Compare**: tick up to 6 recordings and replay them together. Align them by best lap (default), lap N or session start. A gap panel shows each bike's live gap to the reference; Tab switches the followed bike.
- Keys in the replay: Space, arrows, [ ], Tab, C, Esc.

## v1.10.0 (2026-10-28)
- Curve training is On by default (older saved options switch to On once).
- In Practice the pause menu (Esc) shows the Curve training toggle, map, corner list and speed. **Go to spot** puts you on the new spot at once; Resume keeps riding and the change applies from the next restart or R.

## v1.9.1 (2026-10-28)
- Recordings are kept in `localStorage` (key `sgp_sessions`): the last 10 sessions, the oldest dropped automatically. A compact encoding makes a 20-lap race about 0.4 MB.
- Sessions from the old IndexedDB library are moved over once (newest 10).
- Imported and `saved_tracks/` files are loaded for the current visit only. Every row in the list keeps its own Export button.

## v1.9.0 (2026-10-28)
- **Curve training** (Practice only): pick a start spot on a clickable track map or from the corner list (350 m before the braking zone), and a start speed of 0–300 km/h (or the guide speed).
- The bike starts in the centre of the road at that speed in the right gear, with warm tyres, and waits until you press W, S, A or D.
- Restart session and the new **R** key put you back on the same spot at the same speed at once.

## v1.8.0 (2026-10-28)
- Every session is recorded (10 Hz positions plus laps, race start and finish) and kept when it has a timed lap or a race start.
- New menu panel **Recordings & ghosts**: list, export to JSON, import JSON files, delete, and pick up to 4 recordings as ghost opponents.
- `saved_tracks/` folder: Chrome/Edge link it once with **Open saved_tracks folder…**, then **Reload saved_tracks** re-reads it and new sessions are saved into it automatically. Safari/Firefox read it with a folder picker. Over http(s), `saved_tracks/index.json` (made by `tools/index_saved_tracks.py`) loads automatically.
- **Export session** in the pause menu and on the results screen.
- Ghosts: translucent bikes with a GHOST tag and hollow minimap dots, no collisions. In Practice they replay their best lap from the start of each of your timed laps. In races each ghost takes the place of one of the slowest AI riders and counts in positions, gaps, the timing tower and results.

## v1.7.2 (2026-10-28)
- The start-light countdown begins immediately when a race starts or restarts, with no 2.5 s grid wait. The first light is on at once.

## v1.7.1 (2026-10-28)
- Behind camera sits closer at high speed (about 1.3× closer at 300 km/h) for a stronger feel of speed. It still shows about 200 m of road ahead.
- The built game file is now `index.html` (was `motogp.html`).

## v1.7.0 (2026-10-28)
- New default **Behind** camera: a chase view from behind the bike with the track tilted back 40° in perspective, a sky and horizon haze. Corners show up much further down the road while the near track keeps the feel of speed.
- C switches between Behind and Top-down, and the menu has a Camera option again.
- The HUD is drawn on its own layer, and rider name tags follow the perspective.
- Bikes are drawn larger when zoomed out in Behind view. Resolution drops automatically on slow machines.

## v1.6.1 (2026-10-28)
- Corner countdown made compact: the panel is about 250 × 44 px instead of 380 × 74 px, with smaller boards and pictogram.

## v1.6.0 (2026-10-28)
- Corner countdown on the HUD: 300 / 200 / 100 / 50 m marks before every braking corner, with a pictogram of the corner shape, your position, the corner name and the distance.
- Removed the Look-ahead and North-up cameras (the Look-ahead camera lost the feel of speed). Rotating is the only camera; the camera option and the C key are gone.

## v1.5.0 (2026-10-28)
- New default **Look-ahead camera**: the bike sits low on screen, the zoom is based on stopping distance (up to 220 m ahead at top speed), and the view turns towards the track ahead so corners show up early.
- C now cycles through Look-ahead, Rotating and North up. Saved options switch once to the new camera.
- Rotating camera: the bike no longer drops off the bottom of the screen at top speed.
- Bikes are drawn larger when zoomed out. Coarser world tiles keep the zoomed-out view at 60 fps.

## v1.4.0 (2026-10-28)
- Game design document (`docs/GDD.md`), source split into `src/`, `tools/build.py`.
- Speed guide panel moved directly under the lap stopwatch.

## v1.3.0 (2026-10-26)
- Player laps saved between sessions ("Your laps" panel, best per mode, all-time row in practice).
- Practice speed guide option: recommended speed, next braking point, coloured line ahead.

## v1.2.0 (2026-10-25)
- Performance: static world baked into tiles, capped and adaptive pixel ratio, no backdrop blur.

## v1.1.0 (2026-10-25)
- Fixed garbled text when opening the file from disk (ASCII-only build with charset).

## v1.0.0 (2026-10-25)
- First version: Silverstone, 22 riders, practice / 10 laps / GP with qualifying, physics, collisions, damage, fuel and pit stops, automatic transmission.
