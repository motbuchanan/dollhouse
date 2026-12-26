// Everything that can go in a home. To add a library piece, add one line here and its model to a pack.
// name, kind, and extras. Kinds: floor, small (sits on things), rug, wall, ceiling, window, door.
export const CATEGORIES = [['seats', 'Seating'], ['tables', 'Tables'], ['storage', 'Storage'], ['beds', 'Beds'], ['kitchen', 'Kitchen'], ['bath', 'Bath'], ['lights', 'Lights'], ['rugs', 'Rugs and fabric'], ['walls', 'Walls'], ['openings', 'Doors and windows'], ['build', 'Building'], ['trees', 'Trees'], ['shrubs', 'Shrubs and flowers'], ['fences', 'Fences and paths'], ['outside', 'Outside'], ['garden', 'Food garden'], ['little', 'Little things'], ['hobby', 'Hobbies and pets']];
const list = (cat, pack, kind, rows) => rows.trim().split('\n').map(r => { const [id, name, more = ''] = r.split('|').map(s => s.trim()); return { id, name, cat, pack, kind, ...Object.fromEntries(more.split(' ').filter(Boolean).map(p => { const [k, v = '1'] = p.split('='); return [k, isNaN(v) ? v : Number(v)]; })) }; });
export const ITEMS = [
  ...list('seats', 'seats', 'floor', `
    roll-sofa | Slipcovered sofa | sit=.45 seats=3
    low-sofa | Low modern sofa | sit=.42 seats=3
    chesterfield | Chesterfield | sit=.45 seats=3
    fainting | Fainting couch | sit=.45 seats=2
    wing | Wingback chair | sit=.45
    rail | Open arm chair | sit=.43
    swivel | Buttoned swivel chair | sit=.42
    spring | Bentwood chair | sit=.42
    button-seat | Tufted parlor chair | sit=.42
    windsor | Windsor armchair | sit=.44
    bow-back | Spindle chair | sit=.45
    cross-back | Cross back chair | sit=.45
    ladder-back | Slat back chair | sit=.45
    parsons | Upholstered chair | sit=.47
    cantilever | Clear shell chair | sit=.45
    shield-back | Shield back chair | sit=.45
    balloon | Balloon back chair | sit=.46
    gothic-bench | Carved settle | sit=.45 seats=2
    ottoman | Ottoman | sit=.44
    pouf | Leather pouf | sit=.31
    braid | Woven pouf | sit=.21
    puck | Floor cushion | sit=.15
    x-stool | Canvas stool | sit=.43
    milking | Milking stool | sit=.35
    hairpin | Hairpin stool | sit=.65
    saddle-stool | Saddle stool | sit=.72
    counter | Counter chair | sit=.68
    garden-seat | Hourglass stool | sit=.41
    piano-bench | Piano bench | sit=.52
    vanity-stool | Vanity stool | sit=.44`),
  ...list('tables', 'storage', 'floor', `
    trestle | Trestle table
    tulip-table | Pedestal table
    gateleg | Gateleg table
    refectory | Refectory table
    ellipse | Oval coffee table
    kidney | Kidney coffee table
    shelf-table | Square leg coffee table
    offset | Offset side table
    tray | Tray table
    wire | Wire side table
    tripod-tea | Tea table
    console | Console table
    writing | Writing desk
    lowboy | Queen Anne lowboy`),
  ...list('storage', 'storage', 'floor', `
    library | Bookcase | read
    cubes | Cube shelves | read
    etagere | Steel shelves
    hutch | Glass front hutch
    chest | Eight drawer chest
    bedside | Bedside chest
    tv-unit | Media bench
    credenza | Credenza | read
    armoire | Painted armoire | dress
    fluted-wardrobe | Fluted wardrobe | dress
    louver-wardrobe | Louvered wardrobe | dress
    open-closet | Open closet | dress
    highboy | Tall chest
    bureau | Slant front desk
    waterfall | Art Deco dresser
    deco-bar | Cocktail cabinet
    whatnot | Corner shelf
    hall-stand | Hall stand
    locker | Steel locker
    cart | Rolling cart
    ladder-rack | Clothes ladder
    valet | Valet stand
    book-chest | Lidded chest
    medicine-chest | Apothecary chest
    kaidan | Step chest`),
  ...list('beds', 'beds', 'floor', `
    slat-bed | Slatted bed | sleep=.45
    padded-bed | Upholstered bed | sleep=.5
    four-poster | Four poster | sleep=.55
    sleigh | Sleigh bed | sleep=.5
    iron | Iron bed | sleep=.5
    round-bed | Round bed | sleep=.45
    bunk | Bunk beds
    junior | Child's bed
    crib | Crib
    cradle | Cradle`),
  ...list('beds', 'seats', 'floor', `
    daybed | Daybed | sit=.45 seats=2`),
  ...list('kitchen', 'kitchen', 'floor', `
    fridge | Refrigerator | cookbit
    parlor-stove | Iron stove | fire`),
  ...list('kitchen', 'kitchen', 'wall', `
    chimney | Range hood | y=1.6`),
  ...list('kitchen', 'kitchen', 'small', `
    kettle | Kettle
    stock | Stockpot
    cocotte | Dutch oven
    skillet | Frying pan
    toaster | Toaster
    mixer | Stand mixer
    coffee | Moka pot
    french | French press
    kyusu | Teapot
    board | Cutting board
    plate | Plate
    mug | Mug
    pitcher | Pitcher
    stand | Cake stand`),
  ...list('bath', 'kitchen', 'floor', `
    tub | Clawfoot tub
    basin | Pedestal sink | wash
    washstand | Marble washstand | wash
    wc | Toilet`),
  ...list('bath', 'kitchen', 'wall', `
    shower | Rain shower | y=1.05
    rack | Heated towel rail | y=.6
    towel | Towel on a bar | y=.9`),
  ...list('bath', 'kitchen', 'small', `
    roll-towel | Rolled towel
    dish | Soap dish
    vanity | Vanity mirror`),
  ...list('lights', 'lights', 'small', `
    pleated | Pleated lamp
    mushroom | Mushroom lamp
    opal | Globe lamp
    saucer | Flying saucer lamp
    architect | Drafting lamp
    gooseneck | Reading lamp
    kerosene | Oil lamp
    taper | Candlestick
    hurricane | Hurricane candle`),
  ...list('lights', 'lights', 'floor', `
    easel | Tripod lamp
    cluster | Three globe lamp
    torchere | Uplighter`),
  ...list('lights', 'lights', 'ceiling', `
    candelabra | Candle chandelier
    sputnik | Starburst chandelier
    dome | Metal pendant
    paper | Paper lantern
    drum-light | Linen drum light
    ring-light | Ring light
    cage-light | Cage pendant
    schoolhouse | Schoolhouse light
    mosaic-lamp | Mosaic lantern
    ceiling-fan | Ceiling fan`),
  ...list('lights', 'lights', 'wall', `
    globe-sconce | Globe sconce | y=1.5
    swing-lamp | Swing arm lamp | y=1.35
    barn-light | Barn light | y=1.75
    candle-sconce | Candle sconce | y=1.5`),
  ...list('rugs', 'beds', 'rug', `
    carpet | Fringed rug
    round-rug | Round rug
    braided | Braided rug
    hide-rug | Sheepskin
    door-mat | Doormat`),
  ...list('rugs', 'beds', 'small', `
    pillow | Pillow
    bolster | Bolster
    throw | Throw blanket
    quilt | Folded quilt`),
  ...list('rugs', 'beds', 'wall', `
    curtain | Curtains | y=.06
    roman | Roman shade | y=.9`),
  ...list('walls', 'decor', 'wall', `
    gallery | Framed prints | y=1.3
    collage | Photo frames | y=1.3
    atomic | Starburst clock | y=1.35
    sunburst | Sunburst mirror | y=1.35
    arch | Arched mirror | y=.55
    fan-mirror | Fan mirror | y=1.15
    moorish-mirror | Brass mirror | y=1.2
    wall-clock | Wall clock | y=1.6
    wall-weave | Woven hanging | y=1.2
    tapestry | Tapestry | y=.5
    hanging-scroll | Hanging scroll | y=.7
    hooks | Wall hooks | y=1.1`),
  ...list('openings', 'openings', 'window', `
    casement | Casement window | y=.86
    sash | Sash window | y=.7
    picture-window | Picture window | y=.8
    arch-window | Arched window | y=.85
    porthole | Round window | y=1.3`),
  ...list('openings', 'openings', 'door', `
    six-panel | Six panel door
    shaker-door | Five panel door
    dutch-door | Dutch door
    panel-glass | Frosted glass door
    stable | Arched plank door
    french-door | French doors
    barn-door | Barn door | hung`),
  ...list('little', 'decor', 'small', `
    library-books | Books | read
    bookends | Bookends
    mantel | Mantel clock
    hourglass | Hourglass
    ginger | Ginger jar
    ceramic_vase_01 | White vase | scale=.55
    diffuser | Reed diffuser
    jewel-box | Jewelry box
    kiondo | Woven basket
    tote | Canvas bag
    sunhat | Straw hat
    birdcage | Birdcage`),
  ...list('little', 'decor', 'floor', `
    longcase | Grandfather clock
    wellies | Rain boots
    umbrella | Umbrella`),
  ...list('hobby', 'hobby', 'floor', `
    upright-piano | Upright piano | play
    cello | Cello
    dress-form | Dress form
    studio-easel | Easel | paint
    pottery-wheel | Pottery wheel
    television | Flat TV | tv
    tube-tv | Vintage TV | tv
    globe | Globe
    cat-tree | Cat tree
    scratch-post | Scratching post
    dog-bed | Dog bed
    pet-bowls | Pet bowls`),
  ...list('hobby', 'hobby', 'small', `
    classical-guitar | Guitar
    violin | Violin
    gramophone | Gramophone
    record-player | Suitcase record player
    turntable | Turntable
    radio | Radio
    rotary | Rotary phone
    sewing-machine | Sewing machine
    knitting | Yarn and needles
    checkers | Checkers`),
  ...list('garden', 'decor', 'floor', `
    potted_plant_01 | Leafy house plant | water scale=.9
    potted_plant_02 | Trailing house plant | water scale=.8`),
  ...list('garden', 'decor', 'small', `
    potted_plant_04 | Little succulent | scale=.8`),
  // Pieces built by the game itself (see made.js)
  ...list('garden', '', 'floor', `
    bed-long | Raised bed | crops=8
    bed-square | Square raised bed | crops=4
    crop-pot | Big clay pot | crops=1`),
  ...list('garden', '', 'small', `
    herb-pot | Herb pot`),
  ...list('kitchen', '', 'floor', `
    unit | Base cabinet
    unit-drawers | Drawer cabinet
    unit-sink | Farmhouse sink | wash
    unit-range | Range | cook
    unit-corner | Corner cabinet
    island | Kitchen island`),
  ...list('kitchen', '', 'wall', `
    unit-wall | Wall cabinet | y=1.45
    shelf-open | Open shelf | y=1.45`),
  ...list('build', '', 'floor', `
    inner-wall | Inside wall | edge
    inner-half | Half wall | edge
    inner-arch | Archway | edge
    column | Column`),
  ...list('build', '', 'floor', `
    hearth-stone | Stone fireplace | fire back
    hearth-brick | Brick fireplace | fire back
    hearth-white | Classic fireplace | fire back`),
  ...list('trees', '', 'floor', `
    tree-oak | Oak | yard trunk=.3 water
    tree-maple | Autumn maple | yard trunk=.25 water
    tree-birch | Birch | yard trunk=.18 water
    tree-apple | Apple tree | yard trunk=.2 water
    tree-cherry | Cherry blossom | yard trunk=.2 water
    tree-olive | Olive tree | yard trunk=.22 water
    tree-pine | Pine | yard trunk=.5 water
    tree-cypress | Cypress | yard trunk=.35 water`),
  ...list('shrubs', '', 'floor', `
    shrub-round | Round boxwood | yard water
    hedge | Hedge | yard edge
    hydrangea | Hydrangea | yard water
    roses | Rose bush | yard water
    lavender | Lavender | yard water
    sunflowers | Sunflowers | yard water
    daisies | Daisies | yard water
    tulips | Tulips | yard water
    wildflowers | Wildflowers | yard water
    tall-grass | Tall grass | yard
    fern | Fern | yard water`),
  ...list('fences', '', 'floor', `
    fence-picket | Picket fence | yard edge
    fence-rail | Rail fence | yard edge
    fence-panel | Wood fence | yard edge
    fence-iron | Iron fence | yard edge
    stone-wall | Stone wall | yard edge
    gate | Garden gate | yard edge walk`),
  ...list('fences', '', 'rug', `
    step-stones | Stepping stones | yard
    gravel-path | Gravel path | yard
    gravel-patch | Gravel square | yard
    stone-patio | Stone patio | yard
    deck | Wood deck | yard`),
  ...list('outside', '', 'floor', `
    garden-bench | Garden bench | yard sit=.45 seats=2
    rose-arch | Rose arch | yard walk
    arbor | Garden arch | yard walk
    pergola | Pergola | yard walk
    lantern | Garden lantern | yard
    shed | Garden shed | yard
    greenhouse | Greenhouse | yard water
    pond | Pond | yard
    well | Stone well | yard
    birdbath | Bird bath | yard
    firepit | Fire pit | yard
    boulders | Boulders | yard
    beehive | Beehive | yard
    clothesline | Clothesline | yard
    mailbox | Mailbox | yard`),
];
export const CATALOG = new Map(ITEMS.map(i => [i.id, i]));
export const PACKS = ['seats', 'storage', 'beds', 'lights', 'decor', 'kitchen', 'hobby', 'openings'];
export const CROPS = {
  tomato: { name: 'Tomatoes', minutes: 5 }, lettuce: { name: 'Lettuce', minutes: 2 }, carrot: { name: 'Carrots', minutes: 3 }, strawberry: { name: 'Strawberries', minutes: 4 },
  corn: { name: 'Sweet corn', minutes: 6 }, pumpkin: { name: 'Pumpkins', minutes: 8 }, beans: { name: 'Green beans', minutes: 4 }, basil: { name: 'Basil', minutes: 2 },
};
export const SWATCHES = {
  cloth: ['#f0e8da', '#d9c8ab', '#b7a78e', '#8c7b68', '#5b4a3e', '#2f2e30', '#7f99b4', '#4a607a', '#74a7ff', '#8f9473', '#6f7650', '#3f5a4c', '#c8642e', '#a65f43', '#8c4f2b', '#d08a3a', '#c98d8d', '#8d4a52', '#7d6a8c', '#c9c6c0'],
  wood: ['#e2cba6', '#d3b48c', '#b99468', '#a08261', '#8a6a4b', '#7a5238', '#5e4a3a', '#4a3426', '#2c2621', '#f1efe9', '#a3b096', '#5b6f86', '#26282b', '#8d9a86'],
  paint: ['#f5f3ee', '#f4ead9', '#ece2d0', '#ddd2bd', '#cfcac1', '#b8b3a8', '#a3b096', '#8fa08c', '#5f7466', '#3f5a4c', '#a9b9c4', '#7f99b4', '#4a607a', '#34465a', '#e3c9b8', '#c99a80', '#a65f43', '#d9b36a', '#c3a5a5', '#4b4a4d'],
  leaves: ['#7d9a58', '#5d7d47', '#3f5f3a', '#94a95a', '#9aa686', '#b9a24a', '#c8863a', '#b8693a', '#a5443a', '#8d4a52', '#efc9cf', '#f1ece2'],
  petals: ['#f4f1e8', '#efc9cf', '#d9a0a0', '#c76f74', '#a5343a', '#c8553d', '#e2954a', '#e2b84a', '#a9b4d6', '#7f8fc4', '#8d7bb5', '#6d4a78'],
  stone: ['#d8cbb2', '#c2b9aa', '#b5ab9b', '#a39a8b', '#8f887c', '#6f6d68', '#b9ae9c', '#c99a80'],
};
// What the catalog suggests first in each kind of room.
export const FOR_ROOM = {
  living: ['roll-sofa', 'low-sofa', 'chesterfield', 'wing', 'swivel', 'rail', 'shelf-table', 'ellipse', 'trestle', 'windsor', 'bow-back', 'hutch', 'credenza', 'library', 'carpet', 'round-rug', 'pillow', 'easel', 'pleated', 'gallery', 'hearth-stone', 'casement', 'potted_plant_01'], bedroom: ['iron', 'slat-bed', 'padded-bed', 'bedside', 'chest', 'armoire', 'fluted-wardrobe', 'open-closet', 'quilt', 'pillow', 'pleated', 'mushroom', 'carpet', 'moorish-mirror', 'vanity-stool', 'wing', 'casement', 'curtain', 'gallery', 'potted_plant_02'], bath: ['tub', 'basin', 'washstand', 'wc', 'rack', 'roll-towel', 'door-mat', 'milking', 'garden-seat', 'moorish-mirror', 'sunburst', 'casement', 'potted_plant_02'],
  study: ['writing', 'bow-back', 'library', 'cubes', 'etagere', 'library-books', 'globe', 'architect', 'torchere', 'wing', 'chesterfield', 'carpet', 'collage', 'casement', 'potted_plant_01'], garden: ['bed-long', 'bed-square', 'crop-pot', 'herb-pot', 'potted_plant_01', 'potted_plant_02', 'garden-seat', 'wellies', 'kiondo', 'milking', 'casement', 'picture-window'], empty: ['roll-sofa', 'wing', 'writing', 'iron', 'library', 'trestle', 'carpet', 'easel', 'casement', 'gallery', 'potted_plant_01', 'inner-half'],
  yard: ['tree-oak', 'tree-apple', 'tree-cherry', 'hydrangea', 'roses', 'lavender', 'wildflowers', 'shrub-round', 'hedge', 'bed-long', 'bed-square', 'garden-bench', 'rose-arch', 'pergola', 'stone-patio', 'gravel-path', 'fence-picket', 'gate', 'lantern', 'birdbath', 'pond', 'greenhouse'],
};
