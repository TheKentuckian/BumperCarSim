// Level: MegaMart Grocery
//
// Levels are plain data objects pushed onto window.GAME_LEVELS.
// To add a new level: copy this file, change the data, add a <script> tag
// in index.html. The engine (js/game.js) builds everything from this schema:
//
//   id            unique string (also usable as ?level=<id> URL param)
//   name          display name in the level picker
//   duration      run length in seconds
//   floor         { w, d, color, accentColor } — accent draws aisle stripes
//   wall          { height, color }
//   sky           background color
//   spawn         { x, z, heading } heading 0 faces +z, PI faces -z
//   shelves       static box colliders: { x, z, w, d, h, color }
//   shoppingList  item type names the player must collect
//   items         collectible placements: { type, x, z } (types in game.js ITEM_STYLES)
//   decoys        loose knock-around props: { type, x, z }
//   pedestrians   { kind: 'adult'|'senior'|'child', path: [[x,z], ...] } walk loops

window.GAME_LEVELS = window.GAME_LEVELS || [];

window.GAME_LEVELS.push({
    id: 'grocery',
    name: 'MegaMart Grocery',
    duration: 120,
    sky: 0xbfd9e8,
    floor: { w: 76, d: 52, color: 0xd8d4c8, accentColor: 0xc2bdae },
    wall: { height: 5, color: 0x9aa7b0 },
    spawn: { x: 0, z: 21, heading: Math.PI },

    shelves: [
        // Five aisle rows running north-south
        { x: -24, z: 0, w: 3, d: 28, h: 2.2, color: 0x6d8aa0 },
        { x: -12, z: 0, w: 3, d: 28, h: 2.2, color: 0x7d9a78 },
        { x:   0, z: 0, w: 3, d: 28, h: 2.2, color: 0xa08a6d },
        { x:  12, z: 0, w: 3, d: 28, h: 2.2, color: 0x9a7878 },
        { x:  24, z: 0, w: 3, d: 28, h: 2.2, color: 0x8a7da0 },
        // Freezer cases along the north wall
        { x: -18, z: -23.5, w: 14, d: 3, h: 2.0, color: 0xcfe3ec },
        { x:   0, z: -23.5, w: 14, d: 3, h: 2.0, color: 0xcfe3ec },
        { x:  18, z: -23.5, w: 14, d: 3, h: 2.0, color: 0xcfe3ec },
        // Produce tables along the west wall
        { x: -34, z: -10, w: 3, d: 10, h: 1.1, color: 0x5e8c4a },
        { x: -34, z:   4, w: 3, d: 10, h: 1.1, color: 0x5e8c4a },
        // Bakery counter along the east wall
        { x: 34.5, z: -6, w: 2.5, d: 14, h: 1.2, color: 0xb07840 },
        // Checkout lanes near the entrance
        { x: -16, z: 18, w: 1.8, d: 7, h: 1.0, color: 0x444a52 },
        { x:  -8, z: 18, w: 1.8, d: 7, h: 1.0, color: 0x444a52 },
        { x:   8, z: 18, w: 1.8, d: 7, h: 1.0, color: 0x444a52 },
        { x:  16, z: 18, w: 1.8, d: 7, h: 1.0, color: 0x444a52 },
    ],

    shoppingList: ['Milk', 'Eggs', 'Bread', 'Bananas', 'Cereal', 'Toilet Paper'],

    items: [
        { type: 'Milk',         x: -18, z: -20.5 },
        { type: 'Eggs',         x:  10, z: -20.5 },
        { type: 'Bread',        x: 32.5, z: -6 },
        { type: 'Bananas',      x: -31.5, z: -10 },
        { type: 'Cereal',       x:  -6, z: -8 },
        { type: 'Toilet Paper', x:  18, z: 8 },
    ],

    decoys: [
        { type: 'Soup Can', x: -18, z:  4 }, { type: 'Soup Can', x: -18, z: 6 },
        { type: 'Soup Can', x: -18, z:  8 }, { type: 'Soda',     x:   6, z: -2 },
        { type: 'Soda',     x:   6, z:  0 }, { type: 'Soda',     x:   6, z: 2 },
        { type: 'Soup Can', x:  30, z:  10 }, { type: 'Soda',    x: -30, z: 14 },
        { type: 'Soup Can', x:  -6, z:  12 }, { type: 'Soda',    x:  18, z: -8 },
        { type: 'Soup Can', x:  18, z: -6 }, { type: 'Soda',     x: -30, z: -18 },
    ],

    pedestrians: [
        // Seniors shuffle slowly down the aisles (paths ping-pong between waypoints)
        { kind: 'senior', path: [[-18, -12], [-18, 12]] },
        { kind: 'senior', path: [[6, 12], [6, -17], [18, -17], [18, 12]] },
        { kind: 'senior', path: [[30, -17], [-30, -17]] },
        // Kids sprint around like maniacs
        { kind: 'child',  path: [[-6, 12], [-6, -17], [-18, -17], [-18, 12]] },
        { kind: 'child',  path: [[30, 12], [30, -17], [6, -17]] },
        { kind: 'child',  path: [[-30, 8], [-30, -17], [-6, -17]] },
        // Regular shoppers (no bonus, just an obstacle)
        { kind: 'adult',  path: [[18, 12], [18, -17], [30, -17], [30, 12]] },
        { kind: 'adult',  path: [[-6, -12], [-6, 12]] },
        { kind: 'adult',  path: [[6, -17], [-30, -17], [-30, -8]] },
        { kind: 'adult',  path: [[0, 23], [22, 23]] },
    ],
});
