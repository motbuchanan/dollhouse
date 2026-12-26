# Dollhouse roadmap

Updated Dec 26 2026. Own repo, own save keys (all start with `dollhouse_`).

## State
- v0.6 (Dec 26 2026): controls and camera. Drag any loose piece at once, snapping lines, distances in feet and inches, a turn handle, Fine tune (inch arrows, degrees, percent size), redo, panels that pull up and down, suggestions per room. The page cannot zoom or bounce. The camera goes all the way round, stays put when panels open, and can jump to a person and follow them. Full screen button for camera only.
- v0.5 (Dec 26 2026): walls drawn with a finger. Around a new room, across a room to divide it, or partway for an inside wall (full, archway, half). Any wall can be dragged, and taking a shared wall away joins two rooms.
- v0.4 (Dec 26 2026): House and yard. A floor plan where rooms are dragged, stretched and have corners pushed in; six outside looks with walls, roofs, trim, windows and doors; a lot with ground, fence and path; 45 yard pieces. Feedback is taps only.
- v0.3 (Dec 26 2026): the realistic game. Homes with several rooms, 227 pieces, four styles (cottagecore, mid-century modern, industrial, modern farmhouse), body and face sliders, draped clothes, living with needs and traits, a food garden and pantry, undo, photos, save files, feedback form.
- Homes made in v0.2 stay saved on the phone under `dollhouse_game_v1` but do not open here. v0.3 uses `dollhouse_home_v1`.

## Files
- index.html: the page and its look. app.js: saving, camera, touch, every panel. room.js: walls, floors, openings. homes.js: the four styles and furnished rooms. catalog.js: every piece, crop and swatch. made.js: kitchen units, fireplaces, garden beds and crops built in code. surfaces.js: materials, prints, wallpaper. person.js: body, clothes, poses. life.js: what people do. painter.js: light and picture quality.
- pack-*.glb: furniture models. person.bin: bodies and clothes. surfaces.glb: fabrics, wood, metal, pictures. thumbs.jpg: catalog pictures.
- sw.js is generated. It holds the version and a fingerprint of every file, so any changed file needs a new sw.js from the build script, and the build line in index.html goes up with it.
- To add a piece that is already in a pack: one line in catalog.js, plus its picture.

- plan.js: room shapes and where rooms sit on the lot, no drawing. walls.js: turns a finger drawing into straight walls, moves walls, joins rooms. Both are plain math and can be tested without a screen. contents.js: keeps furniture sensible when a room changes. lot.js: the floor plan and its panels. house.js: the outside. yard.js: plants and garden pieces. ground.js: grass, fence, path. feedback.js: the tap questions. page.js: buttons, swatches, icons.
- A room has `w`, `d`, `at` (its back left corner on the lot), `shape` (the rectangles it is made of, missing when it is a plain rectangle) and `walls` (walls inside it). The old `cut` list from v0.4 is turned into `shape` when a home opens. A home has `yard` and `out` (the outside look). Older homes get these the first time they open.
- `home.room` is -1 while the yard is open.
- tune.js: small steps, hold-to-repeat buttons, feet and inches. guides.js: lining up and measuring. lockscreen.js: stops page zoom and bounce.

## Camera rules
- The view moves by itself only when she asks for it: a view button, a name, another room, the People close-up or the floor plan. Leaving People or the floor plan brings back the view she had.
- Opening a panel crops the picture and never shrinks it: `fitScreen` narrows the lens to match, and `spanNow()` gives the height of the picture.
- `follow` is the number of the person being followed. `track` moves only the middle of the view.
- Walls between the camera and the room are swapped to an invisible material that still casts shadows (`hideNearWalls`). `showAllWalls` must run before a room is thrown away.

## Decided
- Grown-up and realistic, real adult proportions. The elegant look is the cue.
- No messes. People wash up after cooking. Plants wait to be picked and never spoil.
- Swatches first, then the color wheel. New homes start furnished.
- iPhone 12 is the baseline. Picture quality steps down by itself if frames are slow, and watching runs at half rate to keep the phone cool.

## Queue
1. Feedback, and the speed number from the phone (it is in the feedback message).
2. Upstairs. Slanted walls, if wanted: every wall is level or upright today.
3. Budget: sell food, buy furniture.
4. Winter pack.
5. The town.
6. Sound, off until asked for.
7. Old v0.2 files (world.js, furniture.bin, photo.js, fredoka.woff2, nunito.woff2) are no longer used by the game.
