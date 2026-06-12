// Shopping Cart Simulator — engine
// Levels are data-only files in js/levels/ (see grocery.js for the schema).

/* ================================ Config ================================ */

const CART = {
    mass: 90,              // kg: 15 kg cart + 75 kg rider
    radius: 0.7,           // collision circle
    pushForce: 950,        // peak N during a kick stroke
    pushTime: 0.35,        // s: duration of one kick
    recoverTime: 0.45,     // s: foot swing-back before next kick
    maxPushSpeed: 8.5,     // m/s: beyond this your feet can't keep up
    rollResist: 0.4,       // m/s^2 constant rolling resistance
    dragK: 0.045,          // quadratic air/bearing drag
    latGrip: 7.0,          // 1/s: lateral velocity decay (caster side friction)
    casterK: 1.1,          // casters steer heading toward velocity
    steerAccel: 2.6,       // rad/s^2 from a planted pivot foot
    maxAngVel: 2.2,
    angDamp: 3.0,
    brakeDecel: 3.0,       // m/s^2 per dragged foot
    brakeYaw: 0.55,        // dragging one foot pulls you to that side
    pushYaw: 0.10,         // single-foot kicks veer you off line
    restitution: 0.35,
};

const KNOCKDOWN_SPEED = 2.0;   // m/s needed to floor a pedestrian
const SCORES = { item: 100, senior: 250, child: 150, adult: 25, listBonus: 500, perSecondLeft: 10 };

const PED_KINDS = {
    adult:  { speed: 1.3,  height: 1.75, color: 0x4a6fa5, headColor: 0xd9a066, downTime: 3.5 },
    senior: { speed: 0.55, height: 1.6,  color: 0x8d7b9e, headColor: 0xe8c8a8, downTime: 6.0, hair: 0xdddddd, walker: true },
    child:  { speed: 2.4,  height: 1.05, color: 0xe05c5c, headColor: 0xe8b88a, downTime: 2.5 },
};

const HIT_LINES = {
    senior: ['+250 GERIATRIC BONUS!', '+250 "MY HIP!"', '+250 EARLY BIRD SPECIAL!'],
    child:  ['+150 WHIPPERSNAPPER!', '+150 TIMBER, JUNIOR!', '+150 STRIKE!'],
    adult:  ['+25 pardon me', '+25 coming through!', '+25 oops'],
};

// Visual builders for item types. Add entries here to use new types in levels.
const ITEM_STYLES = {
    'Milk':         { r: 0.35, build: m => box(m, 0.45, 0.7, 0.45, 0xf5f5f5, 0.35) },
    'Eggs':         { r: 0.35, build: m => box(m, 0.6, 0.25, 0.45, 0xfff3d6, 0.125) },
    'Bread':        { r: 0.35, build: m => box(m, 0.7, 0.35, 0.35, 0xd9a35b, 0.175) },
    'Bananas':      { r: 0.35, build: m => box(m, 0.65, 0.3, 0.4, 0xf2d12e, 0.15) },
    'Cereal':       { r: 0.35, build: m => box(m, 0.45, 0.75, 0.2, 0xe06c2e, 0.375) },
    'Toilet Paper': { r: 0.45, build: m => box(m, 0.8, 0.55, 0.45, 0xffffff, 0.275) },
    'Soup Can':     { r: 0.25, build: m => cyl(m, 0.18, 0.4, 0xc0392b, 0.2) },
    'Soda':         { r: 0.25, build: m => cyl(m, 0.16, 0.5, 0x27ae60, 0.25) },
};

function box(group, w, h, d, color, y) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshPhongMaterial({ color }));
    mesh.position.y = y;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
}

function cyl(group, r, h, color, y) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), new THREE.MeshPhongMaterial({ color }));
    mesh.position.y = y;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
}

/* ================================ State ================================ */

let scene, camera, renderer, clock;
let level = null;
let cart, feet, peds = [], items = [], shelfBoxes = [];
let keys = {};
let running = false;
let timeLeft = 0, score = 0;
let stats = { itemsGot: 0, seniors: 0, children: 0, adults: 0, topSpeed: 0 };
let comboTimes = [];
let audioCtx = null;

/* ================================ Audio ================================ */

function initAudio() {
    if (!audioCtx) {
        try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ }
    }
}

function tone(freq, dur, type = 'sine', gain = 0.15, slideTo = null) {
    if (!audioCtx) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
}

const sfx = {
    ding()  { tone(880, 0.12, 'sine', 0.2); setTimeout(() => tone(1320, 0.25, 'sine', 0.2), 90); },
    thud(v) { tone(90, 0.18, 'triangle', Math.min(0.4, 0.1 + v * 0.05)); },
    bonk()  { tone(300, 0.3, 'sawtooth', 0.18, 90); },
    kick()  { tone(140, 0.08, 'triangle', 0.06); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'square', 0.12), i * 120)); },
};

/* =============================== Physics =============================== */

// Circle vs axis-aligned box. Returns {nx, nz, depth} push-out for the circle, or null.
function circleVsBox(px, pz, r, b) {
    const cx = Math.max(b.minX, Math.min(px, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pz, b.maxZ));
    let dx = px - cx, dz = pz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r * r) return null;
    if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        return { nx: dx / d, nz: dz / d, depth: r - d };
    }
    // Center inside the box: push out along the shallowest axis.
    const left = px - (b.minX - r), right = (b.maxX + r) - px;
    const near = pz - (b.minZ - r), far = (b.maxZ + r) - pz;
    const m = Math.min(left, right, near, far);
    if (m === left) return { nx: -1, nz: 0, depth: left };
    if (m === right) return { nx: 1, nz: 0, depth: right };
    if (m === near) return { nx: 0, nz: -1, depth: near };
    return { nx: 0, nz: 1, depth: far };
}

// Resolve a moving circle against walls and shelves. body = {pos:Vector3, vel:Vector3, radius}.
// Returns the strongest impact speed this frame (0 if none).
function collideStatic(body) {
    let impact = 0;
    const hw = level.floor.w / 2 - body.radius, hd = level.floor.d / 2 - body.radius;
    if (Math.abs(body.pos.x) > hw) {
        impact = Math.max(impact, Math.abs(body.vel.x));
        body.pos.x = Math.sign(body.pos.x) * hw;
        body.vel.x *= -CART.restitution;
    }
    if (Math.abs(body.pos.z) > hd) {
        impact = Math.max(impact, Math.abs(body.vel.z));
        body.pos.z = Math.sign(body.pos.z) * hd;
        body.vel.z *= -CART.restitution;
    }
    for (const b of shelfBoxes) {
        const hit = circleVsBox(body.pos.x, body.pos.z, body.radius, b);
        if (!hit) continue;
        body.pos.x += hit.nx * hit.depth;
        body.pos.z += hit.nz * hit.depth;
        const vn = body.vel.x * hit.nx + body.vel.z * hit.nz;
        if (vn < 0) {
            impact = Math.max(impact, -vn);
            body.vel.x -= (1 + CART.restitution) * vn * hit.nx;
            body.vel.z -= (1 + CART.restitution) * vn * hit.nz;
        }
    }
    return impact;
}

/* ================================ Feet ================================= */

class Foot {
    // side: -1 = left foot (offset to cart's left), +1 = right foot
    constructor(side, keymap, shoe) {
        this.side = side;
        this.keys = keymap;        // { push, left, right, brake }
        this.shoe = shoe;          // mesh animated during kicks
        this.state = 'ready';      // ready | pushing | recover
        this.t = 0;
    }

    planted() {
        return keys[this.keys.left] || keys[this.keys.right] || keys[this.keys.brake];
    }

    update(dt) {
        const planted = this.planted();

        // A planted foot can't be mid-kick.
        if (planted && this.state === 'pushing') { this.state = 'recover'; this.t = 0; }

        if (this.state === 'pushing') {
            this.t += dt;
            const f = CART.pushForce * Math.sin(Math.PI * Math.min(this.t / CART.pushTime, 1));
            cart.applyForward(f * dt);
            // Off-center kick torques the cart away from the pushing foot
            cart.angVel += this.side * CART.pushYaw * (f / CART.pushForce) * dt * 6;
            if (this.t >= CART.pushTime) { this.state = 'recover'; this.t = 0; }
        } else if (this.state === 'recover') {
            this.t += dt;
            if (this.t >= CART.recoverTime) this.state = 'ready';
        }

        if (this.state === 'ready' && !planted && keys[this.keys.push] && cart.fwdSpeed() < CART.maxPushSpeed) {
            this.state = 'pushing';
            this.t = 0;
            sfx.kick();
        }

        // Pivot steering: most effective at low speed, still works at a standstill.
        const eff = 1 - 0.65 * Math.min(cart.speed() / CART.maxPushSpeed, 1);
        if (keys[this.keys.left]) cart.angVel += CART.steerAccel * eff * dt;
        if (keys[this.keys.right]) cart.angVel -= CART.steerAccel * eff * dt;

        // Foot drag brake: slows you and pulls toward the dragging side.
        if (keys[this.keys.brake]) {
            cart.brake(CART.brakeDecel * dt);
            cart.angVel -= this.side * CART.brakeYaw * Math.min(cart.speed(), 3) * dt;
        }

        // Shoe animation: swing back through a kick, lift on recovery.
        if (this.shoe) {
            if (this.state === 'pushing') {
                const p = this.t / CART.pushTime;
                this.shoe.position.z = -0.95 - Math.sin(Math.PI * p) * 0.7;
                this.shoe.position.y = 0.12;
            } else if (this.state === 'recover') {
                const p = this.t / CART.recoverTime;
                this.shoe.position.z = -1.65 + p * 0.7;
                this.shoe.position.y = 0.12 + Math.sin(Math.PI * p) * 0.25;
            } else {
                this.shoe.position.z = -0.95;
                this.shoe.position.y = keys[this.keys.brake] ? 0.05 : 0.12;
            }
        }
    }

    readiness() {
        if (this.state === 'ready') return 1;
        if (this.state === 'pushing') return 1 - this.t / CART.pushTime;
        return this.t / CART.recoverTime;
    }
}

/* ================================ Cart ================================= */

class Cart {
    constructor(spawn) {
        this.pos = new THREE.Vector3(spawn.x, 0, spawn.z);
        this.vel = new THREE.Vector3();
        this.heading = spawn.heading;
        this.angVel = 0;
        this.radius = CART.radius;
        this.mesh = this.buildMesh();
        scene.add(this.mesh);
    }

    buildMesh() {
        const g = new THREE.Group();
        const metal = new THREE.MeshPhongMaterial({ color: 0xb8bec4, shininess: 80 });
        const red = new THREE.MeshPhongMaterial({ color: 0xc0392b });

        // Basket: floor + four thin flared walls
        const basketY = 0.62, bw = 0.9, bl = 1.15, wallH = 0.42;
        const floor = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.04, bl), metal);
        floor.position.y = basketY;
        g.add(floor);
        const mkWall = (w, d, x, z, tiltX, tiltZ) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), metal);
            m.position.set(x, basketY + wallH / 2, z);
            m.rotation.x = tiltX; m.rotation.z = tiltZ;
            g.add(m);
        };
        mkWall(bw, 0.04, 0, bl / 2, -0.18, 0);
        mkWall(bw, 0.04, 0, -bl / 2, 0.18, 0);
        mkWall(0.04, bl, bw / 2, 0, 0, 0.18);
        mkWall(0.04, bl, -bw / 2, 0, 0, -0.18);

        // Handle bar (rear of cart; forward is +z)
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), metal);
        post.position.set(-0.42, basketY + wallH + 0.18, -bl / 2 - 0.05);
        post.rotation.x = 0.35;
        g.add(post);
        const post2 = post.clone(); post2.position.x = 0.42; g.add(post2);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 8), red);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, basketY + wallH + 0.38, -bl / 2 - 0.2);
        g.add(bar);

        // Frame legs + casters; front casters swivel visually
        this.casters = [];
        const wheelMat = new THREE.MeshPhongMaterial({ color: 0x222222 });
        [[-0.38, 0.45, true], [0.38, 0.45, true], [-0.38, -0.45, false], [0.38, -0.45, false]].forEach(([x, z, swivel]) => {
            const yoke = new THREE.Group();
            yoke.position.set(x, 0.16, z);
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), metal);
            leg.position.set(x, 0.4, z);
            g.add(leg);
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), wheelMat);
            wheel.rotation.z = Math.PI / 2;
            yoke.add(wheel);
            g.add(yoke);
            this.casters.push({ yoke, wheel, swivel });
        });

        // The rider's shoes (animated by Foot)
        this.shoes = [];
        [-0.55, 0.55].forEach(x => {
            const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.42),
                new THREE.MeshPhongMaterial({ color: 0x2c2c34 }));
            shoe.position.set(x, 0.12, -0.95);
            shoe.castShadow = true;
            g.add(shoe);
            this.shoes.push(shoe);
        });

        // Slots where collected items stack up in the basket
        this.basketSlots = [];
        for (let i = 0; i < 12; i++) {
            this.basketSlots.push(new THREE.Vector3(
                ((i % 2) - 0.5) * 0.42,
                basketY + 0.18 + Math.floor(i / 4) * 0.3,
                ((Math.floor(i / 2) % 2) - 0.5) * 0.5
            ));
        }
        this.loadCount = 0;

        g.traverse(o => { if (o.isMesh) o.castShadow = true; });
        return g;
    }

    forward() { return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)); }
    right()   { return new THREE.Vector3(Math.cos(this.heading), 0, -Math.sin(this.heading)); }
    speed()   { return this.vel.length(); }
    fwdSpeed() { return this.vel.dot(this.forward()); }

    applyForward(impulse) {
        // impulse is N*s; each item in the basket adds real mass
        this.vel.addScaledVector(this.forward(), impulse / (CART.mass + this.loadCount * 2));
    }

    brake(dv) {
        const s = this.speed();
        if (s > 1e-3) this.vel.multiplyScalar(Math.max(0, s - dv) / s);
    }

    update(dt) {
        // Rolling resistance + quadratic drag
        const s = this.speed();
        if (s > 1e-3) {
            const decel = CART.rollResist + CART.dragK * s * s;
            this.vel.multiplyScalar(Math.max(0, s - decel * dt) / s);
        }

        // Anisotropic caster friction: sideways velocity dies fast, and the
        // sliding casters pull the heading around toward the velocity.
        const fwd = this.forward(), rt = this.right();
        let lon = this.vel.dot(fwd), lat = this.vel.dot(rt);
        this.angVel += THREE.MathUtils.clamp(lat * CART.casterK, -2, 2) * dt * 2;
        lat *= Math.exp(-CART.latGrip * dt);
        this.vel.copy(fwd.multiplyScalar(lon)).addScaledVector(rt, lat);

        // Integrate rotation
        this.angVel = THREE.MathUtils.clamp(this.angVel, -CART.maxAngVel, CART.maxAngVel);
        this.angVel *= Math.exp(-CART.angDamp * dt);
        this.heading += this.angVel * dt;

        // Integrate position + static collisions
        this.pos.addScaledVector(this.vel, dt);
        const impact = collideStatic(this);
        if (impact > 1.5) { sfx.thud(impact); this.angVel += (Math.random() - 0.5) * impact * 0.4; }

        // Mesh
        this.mesh.position.copy(this.pos);
        this.mesh.rotation.y = this.heading;

        // Casters: wheels spin with speed, front yokes swivel toward velocity
        const spin = this.fwdSpeed() / 0.09 * dt;
        const velAngle = this.speed() > 0.3 ? Math.atan2(this.vel.x, this.vel.z) - this.heading : 0;
        for (const c of this.casters) {
            c.wheel.rotation.x += spin;
            if (c.swivel) c.yoke.rotation.y += (velAngle - c.yoke.rotation.y) * Math.min(1, dt * 8);
        }
    }

    stash(mesh) {
        const slot = this.basketSlots[Math.min(this.loadCount, this.basketSlots.length - 1)];
        mesh.position.copy(slot);
        mesh.rotation.set(0, Math.random() * Math.PI, 0);
        mesh.scale.setScalar(0.7);
        this.mesh.add(mesh);
        this.loadCount++;
    }
}

/* ============================= Pedestrians ============================= */

class Pedestrian {
    constructor(def) {
        this.kind = def.kind;
        this.cfg = PED_KINDS[def.kind];
        this.path = def.path;
        this.wp = 0;
        this.dir = 1;            // ping-pong along the path
        this.radius = 0.45;
        this.state = 'walking';   // walking | falling | down | rising
        this.t = 0;
        this.slide = new THREE.Vector3();
        this.pos = new THREE.Vector3(def.path[0][0], 0, def.path[0][1]);
        this.mesh = this.buildMesh();
        this.mesh.position.copy(this.pos);
        scene.add(this.mesh);
    }

    buildMesh() {
        const c = this.cfg, g = new THREE.Group(), h = c.height;
        const bodyMat = new THREE.MeshPhongMaterial({ color: c.color });
        const legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, h * 0.45, 0.22),
            new THREE.MeshPhongMaterial({ color: 0x3a3a44 }));
        legs.position.y = h * 0.225;
        g.add(legs);
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, h * 0.38, 0.26), bodyMat);
        torso.position.y = h * 0.64;
        g.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(h * 0.1, 12, 10),
            new THREE.MeshPhongMaterial({ color: c.headColor }));
        head.position.y = h * 0.93;
        g.add(head);
        if (c.hair) {
            const hair = new THREE.Mesh(new THREE.SphereGeometry(h * 0.105, 10, 6, 0, Math.PI * 2, 0, 1.2),
                new THREE.MeshPhongMaterial({ color: c.hair }));
            hair.position.y = h * 0.95;
            g.add(hair);
        }
        if (c.walker) {
            // Seniors hunch over a walker frame out front
            torso.rotation.x = 0.35;
            const frameMat = new THREE.MeshPhongMaterial({ color: 0xcccccc });
            [[-0.22, 0.3], [0.22, 0.3], [-0.22, 0.55], [0.22, 0.55]].forEach(([x, z]) => {
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, h * 0.5, 6), frameMat);
                leg.position.set(x, h * 0.25, z);
                g.add(leg);
            });
            const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 6), frameMat);
            bar.rotation.z = Math.PI / 2;
            bar.position.set(0, h * 0.5, 0.42);
            g.add(bar);
        }
        g.traverse(o => { if (o.isMesh) o.castShadow = true; });
        return g;
    }

    update(dt) {
        if (this.state === 'falling') {
            this.t += dt;
            this.mesh.rotation.x = -Math.PI / 2 * Math.min(this.t / 0.35, 1);
            this.pos.addScaledVector(this.slide, dt);
            this.slide.multiplyScalar(Math.exp(-4 * dt));
            collideStatic({ pos: this.pos, vel: this.slide, radius: this.radius });
            if (this.t >= 0.35) { this.state = 'down'; this.t = 0; }
        } else if (this.state === 'down') {
            this.t += dt;
            if (this.t >= this.cfg.downTime) { this.state = 'rising'; this.t = 0; }
        } else if (this.state === 'rising') {
            this.t += dt;
            this.mesh.rotation.x = -Math.PI / 2 * (1 - Math.min(this.t / 0.6, 1));
            if (this.t >= 0.6) { this.state = 'walking'; this.mesh.rotation.x = 0; }
        } else {
            // Walk the waypoint loop
            const [tx, tz] = this.path[this.wp];
            const dx = tx - this.pos.x, dz = tz - this.pos.z;
            const d = Math.hypot(dx, dz);
            if (d < 0.4) {
                const next = this.wp + this.dir;
                if (next < 0 || next >= this.path.length) this.dir *= -1;
                this.wp += this.dir;
            } else {
                this.pos.x += dx / d * this.cfg.speed * dt;
                this.pos.z += dz / d * this.cfg.speed * dt;
                this.mesh.rotation.y = Math.atan2(dx, dz);
                // Children weave as they run
                if (this.kind === 'child') this.pos.x += Math.sin(performance.now() / 200) * dt * 0.8;
            }
        }
        this.mesh.position.copy(this.pos);
        // Walk bob
        if (this.state === 'walking') {
            this.mesh.position.y = Math.abs(Math.sin(performance.now() / 1000 * this.cfg.speed * 6)) * 0.04;
        }
    }

    knockDown(impactVel) {
        this.state = 'falling';
        this.t = 0;
        // Face away from the hit so the fall reads correctly, then topple
        this.mesh.rotation.y = Math.atan2(impactVel.x, impactVel.z);
        this.mesh.rotation.x = 0;
        this.slide.copy(impactVel).multiplyScalar(0.45);
        this.slide.y = 0;
    }
}

/* ================================ Items ================================ */

class Item {
    constructor(def, isTarget) {
        this.type = def.type;
        this.isTarget = isTarget;            // on the shopping list?
        this.collected = false;
        const style = ITEM_STYLES[def.type] || ITEM_STYLES['Soup Can'];
        this.radius = style.r;
        this.pos = new THREE.Vector3(def.x, 0, def.z);
        this.vel = new THREE.Vector3();
        this.spin = 0;
        this.mesh = new THREE.Group();
        style.build(this.mesh);
        if (isTarget) {
            // Glowing ring so list items are spottable down an aisle
            const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 24),
                new THREE.MeshBasicMaterial({ color: 0xffd54f, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.02;
            this.mesh.add(ring);
            this.ring = ring;
        }
        this.mesh.position.copy(this.pos);
        scene.add(this.mesh);
    }

    update(dt) {
        if (this.collected) return;
        // Loose-prop physics for anything that's been bumped
        if (this.vel.lengthSq() > 1e-4) {
            this.pos.addScaledVector(this.vel, dt);
            this.vel.multiplyScalar(Math.exp(-1.8 * dt));
            this.spin *= Math.exp(-1.8 * dt);
            this.mesh.rotation.y += this.spin * dt;
            collideStatic(this);
        }
        this.mesh.position.copy(this.pos);
        if (this.ring) {
            // Bob + pulse the target marker
            this.ring.material.opacity = 0.5 + 0.35 * Math.sin(performance.now() / 250);
            this.mesh.position.y = 0.08 + 0.06 * Math.sin(performance.now() / 350);
        }
    }
}

/* ============================ Level building =========================== */

function buildLevel(def) {
    level = def;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(def.sky);
    scene.fog = new THREE.Fog(def.sky, 40, 140);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x666677, 0.75);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4e0, 0.7);
    sun.position.set(25, 40, 15);
    sun.castShadow = true;
    sun.shadow.camera.left = -def.floor.w / 2;
    sun.shadow.camera.right = def.floor.w / 2;
    sun.shadow.camera.top = def.floor.d / 2;
    sun.shadow.camera.bottom = -def.floor.d / 2;
    sun.shadow.mapSize.set(2048, 2048);
    scene.add(sun);

    // Floor + accent stripes
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(def.floor.w, def.floor.d),
        new THREE.MeshPhongMaterial({ color: def.floor.color }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    for (let x = -def.floor.w / 2 + 4; x < def.floor.w / 2; x += 8) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.3, def.floor.d),
            new THREE.MeshPhongMaterial({ color: def.floor.accentColor }));
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(x, 0.01, 0);
        scene.add(stripe);
    }

    // Walls
    const wallMat = new THREE.MeshPhongMaterial({ color: def.wall.color });
    const wh = def.wall.height;
    [[0, -def.floor.d / 2, def.floor.w, 1], [0, def.floor.d / 2, def.floor.w, 1],
     [-def.floor.w / 2, 0, 1, def.floor.d], [def.floor.w / 2, 0, 1, def.floor.d]].forEach(([x, z, w, d]) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wh, d), wallMat);
        wall.position.set(x, wh / 2, z);
        scene.add(wall);
    });

    // Shelves (visuals + colliders)
    shelfBoxes = [];
    for (const s of def.shelves) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d),
            new THREE.MeshPhongMaterial({ color: s.color }));
        mesh.position.set(s.x, s.h / 2, s.z);
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
        shelfBoxes.push({ minX: s.x - s.w / 2, maxX: s.x + s.w / 2, minZ: s.z - s.d / 2, maxZ: s.z + s.d / 2 });
    }

    // Entities
    cart = new Cart(def.spawn);
    feet = [
        new Foot(-1, { push: 'w', left: 'a', right: 'd', brake: 's' }, cart.shoes[0]),
        new Foot(1,  { push: 'o', left: 'k', right: ';', brake: 'l' }, cart.shoes[1]),
    ];
    peds = def.pedestrians.map(p => new Pedestrian(p));
    items = [
        ...def.items.map(d => new Item(d, def.shoppingList.includes(d.type))),
        ...(def.decoys || []).map(d => new Item(d, false)),
    ];

    timeLeft = def.duration;
    score = 0;
    stats = { itemsGot: 0, seniors: 0, children: 0, adults: 0, topSpeed: 0 };
    comboTimes = [];

    // HUD shopping list
    const ul = document.getElementById('list-items');
    ul.innerHTML = '';
    for (const name of def.shoppingList) {
        const li = document.createElement('li');
        li.textContent = name;
        li.dataset.type = name;
        ul.appendChild(li);
    }
}

/* ============================== Game rules ============================= */

function worldToScreen(v) {
    const p = v.clone().project(camera);
    return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
}

function popup(text, worldPos, bonus = false) {
    const el = document.createElement('div');
    el.className = 'score-popup' + (bonus ? ' bonus' : '');
    el.textContent = text;
    const s = worldToScreen(worldPos.clone().add(new THREE.Vector3(0, 1.5, 0)));
    el.style.left = s.x + 'px';
    el.style.top = s.y + 'px';
    document.getElementById('ui-container').appendChild(el);
    setTimeout(() => el.remove(), 1500);
}

function addScore(points) {
    score += points;
    document.getElementById('score-value').textContent = score;
}

function handlePickups() {
    // The basket mouth sits ahead of the cart center
    const mouth = cart.pos.clone().addScaledVector(cart.forward(), 0.6);
    for (const item of items) {
        if (item.collected) continue;
        const d = Math.hypot(mouth.x - item.pos.x, mouth.z - item.pos.z);
        if (d > cart.radius + item.radius) continue;

        const li = document.querySelector(`#list-items li[data-type="${item.type}"]:not(.got)`);
        if (item.isTarget && li) {
            // Scooped a list item into the basket
            item.collected = true;
            scene.remove(item.mesh);
            if (item.ring) item.mesh.remove(item.ring);
            cart.stash(item.mesh);
            li.classList.add('got');
            stats.itemsGot++;
            addScore(SCORES.item);
            popup('+' + SCORES.item + ' ' + item.type + '!', item.pos);
            sfx.ding();
            if (stats.itemsGot === level.shoppingList.length) finishRun(true);
        } else if (item.vel.lengthSq() < 0.5) {
            // Decoy (or duplicate): punt it across the floor
            const v = cart.vel.clone();
            v.addScaledVector(cart.forward(), 1.5);
            item.vel.copy(v);
            item.spin = (Math.random() - 0.5) * 10;
            if (cart.speed() > 1.5) sfx.thud(cart.speed() * 0.5);
        }
    }
}

function handlePedCollisions() {
    for (const ped of peds) {
        if (ped.state !== 'walking') continue;
        const d = Math.hypot(cart.pos.x - ped.pos.x, cart.pos.z - ped.pos.z);
        if (d > cart.radius + ped.radius) continue;

        if (cart.speed() >= KNOCKDOWN_SPEED) {
            ped.knockDown(cart.vel);
            // Newton says the cart slows down too
            cart.vel.multiplyScalar(0.7);
            sfx.bonk();
            const lines = HIT_LINES[ped.kind];
            const pts = SCORES[ped.kind];
            addScore(pts);
            popup(lines[Math.floor(Math.random() * lines.length)], ped.pos, ped.kind !== 'adult');
            if (ped.kind === 'senior') stats.seniors++;
            else if (ped.kind === 'child') stats.children++;
            else stats.adults++;

            if (ped.kind !== 'adult') {
                const now = performance.now();
                comboTimes = comboTimes.filter(t => now - t < 3000);
                comboTimes.push(now);
                if (comboTimes.length >= 2) {
                    const mult = comboTimes.length;
                    addScore(50 * mult);
                    const banner = document.getElementById('combo-banner');
                    banner.textContent = `CLEANUP ON AISLE YOU x${mult}!`;
                    banner.classList.remove('hidden');
                    void banner.offsetWidth;   // restart the CSS animation
                    setTimeout(() => banner.classList.add('hidden'), 1400);
                }
            }
        } else {
            // Low-speed nudge: shove apart, no points
            const nx = (ped.pos.x - cart.pos.x) / (d || 1), nz = (ped.pos.z - cart.pos.z) / (d || 1);
            ped.pos.x += nx * 0.1; ped.pos.z += nz * 0.1;
            cart.pos.x -= nx * 0.05; cart.pos.z -= nz * 0.05;
        }
    }
}

function finishRun(completedList) {
    if (!running) return;
    running = false;
    let timeBonus = 0;
    if (completedList) {
        timeBonus = SCORES.listBonus + Math.ceil(timeLeft) * SCORES.perSecondLeft;
        score += timeBonus;
        sfx.fanfare();
    } else {
        sfx.thud(4);
    }
    document.getElementById('end-title').textContent =
        completedList ? '🏁 CHECKOUT COMPLETE!' : "⏱ TIME'S UP!";
    document.getElementById('end-stats').innerHTML = [
        ['Items collected', `${stats.itemsGot} / ${level.shoppingList.length}`],
        ['Seniors flattened', stats.seniors],
        ['Children bowled', stats.children],
        ['Adults inconvenienced', stats.adults],
        ['Top speed', stats.topSpeed.toFixed(1) + ' m/s'],
        completedList ? ['Checkout bonus', '+' + timeBonus] : null,
        ['FINAL SCORE', score],
    ].filter(Boolean).map(([k, v]) => `<div>${k} <span class="stat-value">${v}</span></div>`).join('');
    document.getElementById('end-screen').classList.remove('hidden');
}

/* ============================== Main loop ============================== */

function updateHUD() {
    const t = Math.max(0, timeLeft);
    const timeEl = document.getElementById('time-value');
    timeEl.textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    timeEl.classList.toggle('low', t <= 15);
    document.getElementById('speed-value').textContent = cart.speed().toFixed(1);
    document.getElementById('left-foot-fill').style.width = feet[0].readiness() * 100 + '%';
    document.getElementById('right-foot-fill').style.width = feet[1].readiness() * 100 + '%';
}

function updateCamera(dt) {
    const fwd = cart.forward();
    const target = cart.pos.clone().addScaledVector(fwd, -4.5);
    target.y = 2.6;
    camera.position.lerp(target, Math.min(1, dt * 5));
    const look = cart.pos.clone().addScaledVector(fwd, 4);
    look.y = 1;
    camera.lookAt(look);
}

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (running) {
        timeLeft -= dt;
        if (timeLeft <= 0) { timeLeft = 0; finishRun(false); }

        feet[0].update(dt);
        feet[1].update(dt);
        cart.update(dt);
        stats.topSpeed = Math.max(stats.topSpeed, cart.speed());
        peds.forEach(p => p.update(dt));
        items.forEach(i => i.update(dt));
        handlePickups();
        handlePedCollisions();
        updateHUD();
    }
    if (scene) {
        updateCamera(dt);
        renderer.render(scene, camera);
    }
}

/* ================================ Setup ================================ */

function init() {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);
    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 300);
    clock = new THREE.Clock();

    window.addEventListener('keydown', e => {
        keys[e.key.toLowerCase()] = true;
        if (running) e.preventDefault();
    });
    window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Level picker (pre-select from ?level=<id>)
    const select = document.getElementById('level-select');
    for (const lv of window.GAME_LEVELS) {
        const opt = document.createElement('option');
        opt.value = lv.id;
        opt.textContent = lv.name;
        select.appendChild(opt);
    }
    const param = new URLSearchParams(location.search).get('level');
    if (param && window.GAME_LEVELS.some(l => l.id === param)) select.value = param;

    document.getElementById('start-button').addEventListener('click', () => {
        initAudio();
        const def = window.GAME_LEVELS.find(l => l.id === select.value) || window.GAME_LEVELS[0];
        buildLevel(def);
        document.getElementById('start-screen').classList.add('hidden');
        document.getElementById('hud').classList.remove('hidden');
        document.getElementById('shopping-list').classList.remove('hidden');
        running = true;
    });

    document.getElementById('restart-button').addEventListener('click', () => {
        location.search = '?level=' + (level ? level.id : select.value);
    });

    animate();
}

init();
