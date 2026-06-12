# 🛒 Shopping Cart Simulator

Crazy Taxi, but you're a maniac with a shopping cart. Grab everything on your
shopping list before the timer runs out. Bonus points for bowling over seniors
(+250) and children (+150). They get back up. Probably.

## Controls — one foot per hand

You ride the cart and kick the ground like a skateboard. Each foot is
independent:

| Action | Left foot | Right foot |
|---|---|---|
| Kick / push | `W` | `O` |
| Plant & pivot left | `A` | `K` |
| Plant & pivot right | `D` | `;` |
| Drag foot (brake) | `S` | `L` |

## Physics notes

- Each kick is a force stroke (~0.35 s) followed by a swing-back recovery
  (~0.45 s) — **alternate feet** for maximum speed. The HUD meters show each
  foot's readiness.
- Kicking with only one foot torques the cart off line, exactly like a real
  cart. Dragging one foot brakes *and* pulls you toward that side, so you can
  carve corners with it.
- Casters have anisotropic grip: sideways velocity scrubs off fast and drags
  the heading around toward your velocity, so hard pivots at speed drift.
  Front casters visually swivel toward the velocity vector.
- Every item in the basket adds real mass, so a full cart accelerates slower.
- Above ~8.5 m/s your feet can't keep up and kicks won't connect.

## Running locally

It's a static site — serve the folder and open it:

```sh
npx serve shopping-cart-simulator
```

## Deploying to surge.sh

```sh
npm install -g surge
surge ./shopping-cart-simulator your-name.surge.sh
```

(First run will prompt you to create a free surge account; in CI set
`SURGE_LOGIN` and `SURGE_TOKEN`.)

## Adding a level

Levels are pure data files — no engine changes needed:

1. Copy `js/levels/grocery.js` to `js/levels/mylevel.js`.
2. Edit the data: floor size, shelf boxes, shopping list, item/decoy
   placements, and pedestrian patrol paths (they ping-pong between waypoints).
   The full schema is documented at the top of `grocery.js`.
3. Add `<script src="js/levels/mylevel.js"></script>` to `index.html` before
   `game.js`.

The level appears in the start-screen picker automatically, and is directly
linkable with `?level=<id>`. New item types can be added to `ITEM_STYLES` in
`js/game.js`.
