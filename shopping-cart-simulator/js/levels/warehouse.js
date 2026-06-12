// Level: Bulk Barn Warehouse — a second level proving the swap-out system.
// Same schema as grocery.js; see the comment there for field docs.

window.GAME_LEVELS = window.GAME_LEVELS || [];

window.GAME_LEVELS.push({
    id: 'warehouse',
    name: 'Bulk Barn Warehouse',
    duration: 150,
    sky: 0x8d97a3,
    floor: { w: 90, d: 64, color: 0xb5b0a6, accentColor: 0x9d988e },
    wall: { height: 7, color: 0x6e7680 },
    spawn: { x: 0, z: 27, heading: Math.PI },

    shelves: [
        // Towering pallet racks
        { x: -30, z: -8, w: 4, d: 36, h: 4.5, color: 0xc77c2e },
        { x: -15, z: -8, w: 4, d: 36, h: 4.5, color: 0xc77c2e },
        { x:   0, z: -8, w: 4, d: 36, h: 4.5, color: 0xc77c2e },
        { x:  15, z: -8, w: 4, d: 36, h: 4.5, color: 0xc77c2e },
        { x:  30, z: -8, w: 4, d: 36, h: 4.5, color: 0xc77c2e },
        // Pallet islands on the open floor
        { x: -22, z: 20, w: 5, d: 5, h: 1.4, color: 0x8a6a45 },
        { x:  22, z: 20, w: 5, d: 5, h: 1.4, color: 0x8a6a45 },
        { x:   0, z: 16, w: 6, d: 4, h: 1.0, color: 0x8a6a45 },
    ],

    shoppingList: ['Toilet Paper', 'Cereal', 'Soda', 'Milk', 'Bread'],

    items: [
        { type: 'Toilet Paper', x: -37, z: -20 },
        { type: 'Cereal',       x:  -7.5, z: -24 },
        { type: 'Soda',         x:  37, z: -20 },
        { type: 'Milk',         x:   7.5, z: 6 },
        { type: 'Bread',        x: -22, z: 24.5 },
    ],

    decoys: [
        { type: 'Soup Can', x: -7.5, z: 0 }, { type: 'Soup Can', x: -7.5, z: 2 },
        { type: 'Soda',     x:  7.5, z: -10 }, { type: 'Soda',   x:  7.5, z: -12 },
        { type: 'Soup Can', x: 22.5, z: 4 }, { type: 'Soda',     x: -22.5, z: -16 },
        { type: 'Soup Can', x:  0, z: 22 }, { type: 'Soda',      x: 30, z: 24 },
    ],

    pedestrians: [
        { kind: 'senior', path: [[-22.5, -20], [-22.5, 12]] },
        { kind: 'senior', path: [[22.5, 12], [22.5, -20]] },
        { kind: 'child',  path: [[-7.5, 12], [-7.5, -29], [7.5, -29], [7.5, 12]] },
        { kind: 'child',  path: [[-35, 24], [35, 24]] },
        { kind: 'adult',  path: [[37, -8], [37, 25], [10, 25]] },
        { kind: 'adult',  path: [[-37, 16], [-37, -29], [-10, -29]] },
        { kind: 'adult',  path: [[12, 12], [30, 12]] },
    ],
});
