// Game state
let scene, camera, renderer;
let playerCar, aiCars = [];
let arena;
let keys = {};
let gigachadMode = false;
let hitCount = 0;

// Physics constants
const ACCELERATION = 0.3;
const MAX_SPEED = 0.5;
const REVERSE_SPEED = 0.3;
const TURN_SPEED = 0.05;
const FRICTION = 0.98;
const BOUNCE_FACTOR = 0.7;
const GIGACHAD_FORCE = 5.0;

// Car class
class BumperCar {
    constructor(x, z, color, isPlayer = false) {
        this.isPlayer = isPlayer;
        this.color = color;

        // Create car body
        const carGroup = new THREE.Group();

        // Main body
        const bodyGeometry = new THREE.BoxGeometry(2, 1, 3);
        const bodyMaterial = new THREE.MeshPhongMaterial({ color: color });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 0.5;
        carGroup.add(body);

        // Top/roof
        const roofGeometry = new THREE.BoxGeometry(1.5, 0.5, 2);
        const roofMaterial = new THREE.MeshPhongMaterial({ color: color });
        const roof = new THREE.Mesh(roofGeometry, roofMaterial);
        roof.position.y = 1.25;
        carGroup.add(roof);

        // Bumper (front)
        const bumperGeometry = new THREE.CylinderGeometry(0.3, 0.3, 2.2, 8);
        const bumperMaterial = new THREE.MeshPhongMaterial({ color: 0x333333 });
        const frontBumper = new THREE.Mesh(bumperGeometry, bumperMaterial);
        frontBumper.rotation.z = Math.PI / 2;
        frontBumper.position.z = 1.6;
        frontBumper.position.y = 0.3;
        carGroup.add(frontBumper);

        // Bumper (back)
        const backBumper = new THREE.Mesh(bumperGeometry, bumperMaterial);
        backBumper.rotation.z = Math.PI / 2;
        backBumper.position.z = -1.6;
        backBumper.position.y = 0.3;
        carGroup.add(backBumper);

        // Wheels
        const wheelGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8);
        const wheelMaterial = new THREE.MeshPhongMaterial({ color: 0x222222 });

        const wheelPositions = [
            { x: 0.8, z: 1 },
            { x: -0.8, z: 1 },
            { x: 0.8, z: -1 },
            { x: -0.8, z: -1 }
        ];

        wheelPositions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(pos.x, 0.3, pos.z);
            carGroup.add(wheel);
        });

        carGroup.position.set(x, 0, z);

        this.mesh = carGroup;
        this.velocity = new THREE.Vector3(0, 0, 0);
        this.speed = 0;
        this.rotation = 0;
        this.radius = 1.5;

        // AI properties
        if (!isPlayer) {
            this.aiDirection = Math.random() * Math.PI * 2;
            this.aiTimer = 0;
            this.aiChangeInterval = Math.random() * 100 + 50;
        }

        // Flying state for GIGACHAD mode
        this.isFlying = false;
        this.flyVelocity = new THREE.Vector3(0, 0, 0);
    }

    update() {
        if (this.isFlying) {
            // Apply gravity
            this.flyVelocity.y -= 0.02;

            // Update position
            this.mesh.position.add(this.flyVelocity);

            // Spin the car dramatically
            this.mesh.rotation.x += 0.1;
            this.mesh.rotation.z += 0.08;

            // Remove if fallen too far
            if (this.mesh.position.y < -50) {
                scene.remove(this.mesh);
                const index = aiCars.indexOf(this);
                if (index > -1) {
                    aiCars.splice(index, 1);
                }
            }
            return;
        }

        if (this.isPlayer) {
            this.handlePlayerControls();
        } else {
            this.handleAI();
        }

        // Apply friction
        this.velocity.multiplyScalar(FRICTION);

        // Update position
        this.mesh.position.add(this.velocity);

        // Keep in arena
        this.constrainToArena();

        // Update rotation
        this.mesh.rotation.y = this.rotation;
    }

    handlePlayerControls() {
        // Forward/Backward
        if (keys['w'] || keys['ArrowUp']) {
            this.speed = Math.min(this.speed + ACCELERATION, MAX_SPEED);
        }
        if (keys['s'] || keys['ArrowDown']) {
            this.speed = Math.max(this.speed - ACCELERATION, -REVERSE_SPEED);
        }

        // Turning
        if (keys['a'] || keys['ArrowLeft']) {
            this.rotation += TURN_SPEED;
        }
        if (keys['d'] || keys['ArrowRight']) {
            this.rotation -= TURN_SPEED;
        }

        // Brake
        if (keys[' ']) {
            this.speed *= 0.9;
        }

        // Update velocity based on rotation and speed
        this.velocity.x = Math.sin(this.rotation) * this.speed;
        this.velocity.z = Math.cos(this.rotation) * this.speed;

        // Update UI
        document.getElementById('speed-value').textContent = Math.abs(this.speed * 100).toFixed(0);
    }

    handleAI() {
        this.aiTimer++;

        if (this.aiTimer >= this.aiChangeInterval) {
            this.aiDirection = Math.random() * Math.PI * 2;
            this.aiTimer = 0;
            this.aiChangeInterval = Math.random() * 100 + 50;
        }

        // Move in current direction
        const aiSpeed = 0.15;
        this.velocity.x = Math.sin(this.aiDirection) * aiSpeed;
        this.velocity.z = Math.cos(this.aiDirection) * aiSpeed;

        // Face direction of movement
        this.rotation = this.aiDirection;
    }

    constrainToArena() {
        const arenaSize = 25;
        const maxPos = arenaSize - this.radius;

        if (Math.abs(this.mesh.position.x) > maxPos) {
            this.mesh.position.x = Math.sign(this.mesh.position.x) * maxPos;
            this.velocity.x *= -BOUNCE_FACTOR;
            if (!this.isPlayer && Math.random() < 0.5) {
                this.aiDirection = Math.random() * Math.PI * 2;
            }
        }

        if (Math.abs(this.mesh.position.z) > maxPos) {
            this.mesh.position.z = Math.sign(this.mesh.position.z) * maxPos;
            this.velocity.z *= -BOUNCE_FACTOR;
            if (!this.isPlayer && Math.random() < 0.5) {
                this.aiDirection = Math.random() * Math.PI * 2;
            }
        }
    }

    checkCollision(otherCar) {
        if (this.isFlying || otherCar.isFlying) return false;

        const dx = this.mesh.position.x - otherCar.mesh.position.x;
        const dz = this.mesh.position.z - otherCar.mesh.position.z;
        const distance = Math.sqrt(dx * dx + dz * dz);

        return distance < (this.radius + otherCar.radius);
    }

    handleCollision(otherCar) {
        // Calculate collision normal
        const dx = otherCar.mesh.position.x - this.mesh.position.x;
        const dz = otherCar.mesh.position.z - this.mesh.position.z;
        const distance = Math.sqrt(dx * dx + dz * dz);

        const nx = dx / distance;
        const nz = dz / distance;

        // Separate cars
        const overlap = (this.radius + otherCar.radius) - distance;
        this.mesh.position.x -= nx * overlap * 0.5;
        this.mesh.position.z -= nz * overlap * 0.5;
        otherCar.mesh.position.x += nx * overlap * 0.5;
        otherCar.mesh.position.z += nz * overlap * 0.5;

        // GIGACHAD MODE - send other car flying!
        if (this.isPlayer && gigachadMode && !otherCar.isPlayer) {
            hitCount++;
            document.getElementById('hits-value').textContent = hitCount;

            otherCar.isFlying = true;
            otherCar.flyVelocity.set(
                nx * GIGACHAD_FORCE,
                GIGACHAD_FORCE * 0.8,
                nz * GIGACHAD_FORCE
            );

            // Spawn new car to replace it
            setTimeout(() => spawnNewAICar(), 2000);
        } else {
            // Normal collision response
            const relativeVelocity = {
                x: this.velocity.x - otherCar.velocity.x,
                z: this.velocity.z - otherCar.velocity.z
            };

            const speed = relativeVelocity.x * nx + relativeVelocity.z * nz;

            if (speed < 0) return;

            const impulse = 2 * speed / 2;

            this.velocity.x -= impulse * nx * BOUNCE_FACTOR;
            this.velocity.z -= impulse * nz * BOUNCE_FACTOR;
            otherCar.velocity.x += impulse * nx * BOUNCE_FACTOR;
            otherCar.velocity.z += impulse * nz * BOUNCE_FACTOR;

            // Change AI direction on collision
            if (!otherCar.isPlayer) {
                otherCar.aiDirection = Math.random() * Math.PI * 2;
            }
        }
    }
}

function init() {
    // Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.Fog(0x87CEEB, 1, 100);

    // Camera setup (POV)
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

    // Renderer setup
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    directionalLight.castShadow = true;
    directionalLight.shadow.camera.left = -30;
    directionalLight.shadow.camera.right = 30;
    directionalLight.shadow.camera.top = 30;
    directionalLight.shadow.camera.bottom = -30;
    scene.add(directionalLight);

    // Arena
    const arenaSize = 50;
    const arenaGeometry = new THREE.PlaneGeometry(arenaSize, arenaSize);
    const arenaMaterial = new THREE.MeshPhongMaterial({
        color: 0x444444,
        side: THREE.DoubleSide
    });
    arena = new THREE.Mesh(arenaGeometry, arenaMaterial);
    arena.rotation.x = -Math.PI / 2;
    arena.receiveShadow = true;
    scene.add(arena);

    // Arena walls
    const wallHeight = 3;
    const wallThickness = 1;
    const wallMaterial = new THREE.MeshPhongMaterial({ color: 0xff0000 });

    // North wall
    const northWall = new THREE.Mesh(
        new THREE.BoxGeometry(arenaSize, wallHeight, wallThickness),
        wallMaterial
    );
    northWall.position.set(0, wallHeight / 2, -arenaSize / 2);
    scene.add(northWall);

    // South wall
    const southWall = new THREE.Mesh(
        new THREE.BoxGeometry(arenaSize, wallHeight, wallThickness),
        wallMaterial
    );
    southWall.position.set(0, wallHeight / 2, arenaSize / 2);
    scene.add(southWall);

    // East wall
    const eastWall = new THREE.Mesh(
        new THREE.BoxGeometry(wallThickness, wallHeight, arenaSize),
        wallMaterial
    );
    eastWall.position.set(arenaSize / 2, wallHeight / 2, 0);
    scene.add(eastWall);

    // West wall
    const westWall = new THREE.Mesh(
        new THREE.BoxGeometry(wallThickness, wallHeight, arenaSize),
        wallMaterial
    );
    westWall.position.set(-arenaSize / 2, wallHeight / 2, 0);
    scene.add(westWall);

    // Create player car
    playerCar = new BumperCar(0, 0, 0x0000ff, true);
    scene.add(playerCar.mesh);

    // Create AI cars
    const aiColors = [0xff0000, 0x00ff00, 0xffff00, 0xff00ff, 0x00ffff, 0xffa500];
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const radius = 15;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const aiCar = new BumperCar(x, z, aiColors[i]);
        aiCars.push(aiCar);
        scene.add(aiCar.mesh);
    }

    // Event listeners
    window.addEventListener('keydown', (e) => {
        keys[e.key] = true;
        if (e.key === ' ') e.preventDefault();
    });

    window.addEventListener('keyup', (e) => {
        keys[e.key] = false;
    });

    window.addEventListener('resize', onWindowResize);

    document.getElementById('gigachad-mode').addEventListener('change', (e) => {
        gigachadMode = e.target.checked;
    });

    animate();
}

function spawnNewAICar() {
    const colors = [0xff0000, 0x00ff00, 0xffff00, 0xff00ff, 0x00ffff, 0xffa500];
    const color = colors[Math.floor(Math.random() * colors.length)];

    // Spawn at random edge
    const edge = Math.floor(Math.random() * 4);
    let x, z;

    switch(edge) {
        case 0: x = (Math.random() - 0.5) * 40; z = -20; break;
        case 1: x = (Math.random() - 0.5) * 40; z = 20; break;
        case 2: x = -20; z = (Math.random() - 0.5) * 40; break;
        case 3: x = 20; z = (Math.random() - 0.5) * 40; break;
    }

    const aiCar = new BumperCar(x, z, color);
    aiCars.push(aiCar);
    scene.add(aiCar.mesh);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function updateCamera() {
    // POV camera - position behind and above the player car
    const cameraOffset = new THREE.Vector3(0, 2, -5);

    // Rotate offset based on car rotation
    const rotatedOffset = cameraOffset.clone();
    rotatedOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), playerCar.rotation);

    // Set camera position
    camera.position.copy(playerCar.mesh.position).add(rotatedOffset);

    // Look ahead of the car
    const lookAtOffset = new THREE.Vector3(0, 1, 5);
    lookAtOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), playerCar.rotation);
    const lookAtPoint = playerCar.mesh.position.clone().add(lookAtOffset);

    camera.lookAt(lookAtPoint);
}

function animate() {
    requestAnimationFrame(animate);

    // Update player
    playerCar.update();

    // Update AI cars
    aiCars.forEach(aiCar => {
        aiCar.update();
    });

    // Check collisions
    // Player vs AI
    aiCars.forEach(aiCar => {
        if (playerCar.checkCollision(aiCar)) {
            playerCar.handleCollision(aiCar);
        }
    });

    // AI vs AI
    for (let i = 0; i < aiCars.length; i++) {
        for (let j = i + 1; j < aiCars.length; j++) {
            if (aiCars[i].checkCollision(aiCars[j])) {
                aiCars[i].handleCollision(aiCars[j]);
            }
        }
    }

    // Update camera
    updateCamera();

    // Render
    renderer.render(scene, camera);
}

// Start the game
init();
