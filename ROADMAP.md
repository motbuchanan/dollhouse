# Dollhouse roadmap

Updated Dec 26 2026. Own repo, own save keys (all start with `dollhouse_`).

## State
- v0.2 (Dec 26 2026): first playable game in index.html. Lift the roof, move, turn, copy, put away and recolor furniture, wallpaper and floors, three house styles, snow, dress the person, grow and pick eight foods, several houses, undo, photo mode, save files, feedback form.
- questions.html v0.1: the ten question picker. Done its job; kept for reference.

## Files
- index.html: screens, touch, saving, panels. life.js: what the person does. world.js: builds the house, yard, people and plants. catalog.js: every item, crop, color and the starter layout. photo.js: sharper pictures.
- furniture.bin: 91 packed CC0 models. three-kit.js: three.js r188 bundled with the few extras we use. sw.js: offline and updates.
- On every upload change the build line in index.html AND VERSION in sw.js.
- To add an item that already has a model: one line in catalog.js.

## Decided
- Name: Dollhouse. Takes over the Game Shelf Dollhouse tile once approved.
- The person never leaves a mess. She washes up after cooking. Plants wait to be picked and never rot.
- iPhone 12 is the baseline. Shadows only redraw when something changes, and quality steps down by itself if frames are slow.

## Queue
1. Feedback from the first play.
2. Move walls, add rooms, give each house style its own shape.
3. More clothes, faces and personality.
4. Budget: sell food, buy furniture.
5. Winter pack.
6. The town.

## Credits
Furniture: KayKit by Kay Lousberg and Tiny Treats by Isa Lousberg, both CC0. three.js (MIT).
