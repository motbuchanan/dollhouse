# Dollhouse roadmap

Updated Dec 26 2026. Own repo, own save keys (all start with `dollhouse_`).

## State
- v0.3 (Dec 26 2026): the realistic game. Homes with several rooms, 227 pieces, four styles (cottagecore, mid-century modern, industrial, modern farmhouse), body and face sliders, draped clothes, living with needs and traits, a food garden and pantry, undo, photos, save files, feedback form.
- Homes made in v0.2 stay saved on the phone under `dollhouse_game_v1` but do not open here. v0.3 uses `dollhouse_home_v1`.

## Files
- index.html: the page and its look. app.js: saving, camera, touch, every panel. room.js: walls, floors, openings. homes.js: the four styles and furnished rooms. catalog.js: every piece, crop and swatch. made.js: kitchen units, fireplaces, garden beds and crops built in code. surfaces.js: materials, prints, wallpaper. person.js: body, clothes, poses. life.js: what people do. painter.js: light and picture quality.
- pack-*.glb: furniture models. person.bin: bodies and clothes. surfaces.glb: fabrics, wood, metal, pictures. thumbs.jpg: catalog pictures.
- sw.js is generated. It holds the version and a fingerprint of every file, so any changed file needs a new sw.js from the build script, and the build line in index.html goes up with it.
- To add a piece that is already in a pack: one line in catalog.js, plus its picture.

## Decided
- Grown-up and realistic, real adult proportions. The elegant look is the cue.
- No messes. People wash up after cooking. Plants wait to be picked and never spoil.
- Swatches first, then the color wheel. New homes start furnished.
- iPhone 12 is the baseline. Picture quality steps down by itself if frames are slow, and watching runs at half rate to keep the phone cool.

## Queue
1. Feedback from the first play, and the speed number from the phone (it is in the feedback message).
2. House exteriors: stone cottage, white farmhouse, Tudor.
3. Budget: sell food, buy furniture.
4. Winter pack.
5. The town.
6. Sound, off until asked for.
7. Old v0.2 files (world.js, furniture.bin, photo.js, fredoka.woff2, nunito.woff2) are no longer used by the game.
