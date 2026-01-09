// Game Configuration
const GAME_DURATION = 30;
const BALL_SPAWN_RATE = 4000;
const BALL_SPAWN_MAX = 2;  // Maximum balls to spawn at once
const CHIP_SPAWN_RATE = 3500;
const BALL_SPEED_MIN = 5;
const BALL_SPEED_MAX = 8;
const CHIP_SPEED = 5;
const NET_WIDTH = 120;
const NET_HEIGHT = 100;
const MOUTH_OPEN_THRESHOLD = 0.04;

// Game State
let gameState = 'loading';
let score = 0;
let timeLeft = GAME_DURATION;
let balls = [];
let chips = [];
let facePosition = null;
let mouthPosition = null;
let chinPosition = null;  // For more accurate chin tracking
let isMouthOpen = false;
let lastBallSpawn = 0;
let lastChipSpawn = 0;
let gameTimer = null;
let animationId = null;

// DOM Elements
const video = document.getElementById('video');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const loading = document.getElementById('loading');
const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const timerDisplay = document.getElementById('timer');
const scoreDisplay = document.getElementById('score');
const finalScoreDisplay = document.getElementById('finalScore');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');

// Mobile detection - use 2D basketballs on mobile devices
function isMobileDevice() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
           (window.innerWidth <= 768 && window.innerHeight <= 1024) ||
           ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

// Three.js Setup for 3D Basketball
let threeScene, threeCamera, threeRenderer;
let threeCanvas;
let basketballModel = null;
let basketballModelLoaded = false;

function setupThreeJS() {
    // Skip 3D setup on mobile devices - use 2D basketballs instead
    if (isMobileDevice()) {
        console.log('Mobile device detected - using 2D basketballs');
        basketballModelLoaded = false;
        return;
    }
    
    threeCanvas = document.getElementById('threeCanvas');
    
    // Ensure canvas has proper dimensions (critical for mobile)
    const container = document.querySelector('.game-container');
    if (!threeCanvas || !container) {
        console.error('Canvas or container not found');
        basketballModelLoaded = false;
        return;
    }
    
    // Set canvas dimensions explicitly
    threeCanvas.width = container.clientWidth || window.innerWidth;
    threeCanvas.height = container.clientHeight || window.innerHeight;
    
    // Create scene
    threeScene = new THREE.Scene();
    
    // Create camera (orthographic for 2D-like rendering)
    // Use actual canvas dimensions, fallback to container if needed
    const width = threeCanvas.width || container.clientWidth || 450;
    const height = threeCanvas.height || container.clientHeight || 800;
    
    threeCamera = new THREE.OrthographicCamera(
        -width / 2, width / 2,
        height / 2, -height / 2,
        0.1, 1000
    );
    threeCamera.position.z = 100;
    
    // Create renderer with mobile-friendly settings
    const rendererOptions = {
        canvas: threeCanvas,
        alpha: true,
        antialias: false,  // Disable antialiasing on mobile for better performance
        powerPreference: "high-performance",
        preserveDrawingBuffer: false
    };
    
    threeRenderer = new THREE.WebGLRenderer(rendererOptions);
    
    // Cap pixel ratio on mobile to improve performance
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    threeRenderer.setPixelRatio(pixelRatio);
    threeRenderer.setSize(width, height);
    threeRenderer.setClearColor(0x000000, 0);
    
    // Verify WebGL context was created
    if (!threeRenderer.getContext()) {
        console.error('WebGL context creation failed, falling back to 2D');
        basketballModelLoaded = false;
        return;
    }
    
    // Add lighting for realistic 3D look
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    threeScene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(5, 10, 7);
    threeScene.add(directionalLight);
    
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.5);
    fillLight.position.set(-5, 0, 5);
    threeScene.add(fillLight);
    
    // Add a rim light for better 3D definition
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.3);
    rimLight.position.set(0, -5, -5);
    threeScene.add(rimLight);
    
    // Load the 3D basketball model
    const loader = new THREE.GLTFLoader();
    loader.load(
        'assets/basketball.gltf',
        function(gltf) {
            basketballModel = gltf.scene;
            basketballModelLoaded = true;
            console.log('3D Basketball model loaded successfully!');
        },
        function(xhr) {
            if (xhr.total > 0) {
                console.log('Loading basketball model: ' + Math.round(xhr.loaded / xhr.total * 100) + '%');
            }
        },
        function(error) {
            console.error('Error loading basketball model:', error);
            // Fallback to 2D if model fails to load
            basketballModelLoaded = false;
        }
    );
}

function resizeThreeJS() {
    if (threeCamera && threeRenderer && threeCanvas) {
        const container = document.querySelector('.game-container');
        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;
        
        // Ensure minimum dimensions
        if (width > 0 && height > 0) {
            threeCanvas.width = width;
            threeCanvas.height = height;
            
            threeCamera.left = -width / 2;
            threeCamera.right = width / 2;
            threeCamera.top = height / 2;
            threeCamera.bottom = -height / 2;
            threeCamera.updateProjectionMatrix();
            
            // Cap pixel ratio for mobile performance
            const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
            threeRenderer.setPixelRatio(pixelRatio);
            threeRenderer.setSize(width, height);
        }
    }
}

// Fallback 2D basketball image
const basketballImg = new Image();
basketballImg.src = 'data:image/svg+xml,' + encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="48" fill="#FF6B35" stroke="#000" stroke-width="2"/>
        <path d="M50 2 Q50 50 50 98" stroke="#000" stroke-width="2" fill="none"/>
        <path d="M2 50 Q50 50 98 50" stroke="#000" stroke-width="2" fill="none"/>
        <path d="M15 15 Q50 30 85 15" stroke="#000" stroke-width="2" fill="none"/>
        <path d="M15 85 Q50 70 85 85" stroke="#000" stroke-width="2" fill="none"/>
    </svg>
`);

// Chip image
const chipImg = new Image();
chipImg.src = 'data:image/svg+xml,' + encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80">
        <ellipse cx="50" cy="40" rx="45" ry="35" fill="#F4D03F" stroke="#D4AC0D" stroke-width="3"/>
        <ellipse cx="50" cy="40" rx="38" ry="28" fill="#F7DC6F" stroke="none"/>
        <ellipse cx="35" cy="35" rx="8" ry="6" fill="#E59866" opacity="0.7"/>
        <ellipse cx="60" cy="30" rx="6" ry="5" fill="#E59866" opacity="0.6"/>
        <ellipse cx="55" cy="50" rx="7" ry="5" fill="#E59866" opacity="0.5"/>
        <ellipse cx="40" cy="48" rx="5" ry="4" fill="#E59866" opacity="0.6"/>
        <ellipse cx="65" cy="42" rx="4" ry="3" fill="#D4AC0D" opacity="0.4"/>
        <path d="M20 35 Q50 25 80 35" stroke="#F9E79F" stroke-width="3" fill="none" opacity="0.6"/>
    </svg>
`);

// Initialize Face Detection (for bounding box)
const faceDetection = new FaceDetection({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_detection/${file}`
});

// More sensitive detection on mobile
faceDetection.setOptions({
    model: 'short',
    minDetectionConfidence: isMobileDevice() ? 0.3 : 0.5  // Lower threshold for mobile
});

faceDetection.onResults(onFaceResults);

// Initialize Face Mesh (for mouth detection)
const faceMesh = new FaceMesh({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});

// More sensitive tracking on mobile
faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: isMobileDevice() ? 0.3 : 0.5,  // Lower threshold for mobile
    minTrackingConfidence: isMobileDevice() ? 0.3 : 0.5   // Lower threshold for mobile
});

faceMesh.onResults(onFaceMeshResults);

// Camera Setup
async function setupCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { 
                facingMode: 'user',
                width: { ideal: 450 },
                height: { ideal: 800 }
            }
        });
        video.srcObject = stream;
        
        return new Promise((resolve) => {
            video.onloadedmetadata = () => {
                video.play();
                resolve();
            };
        });
    } catch (err) {
        console.error('Camera error:', err);
        loading.innerHTML = '<div style="color: #ff6b6b;">Camera access denied!<br>Please allow camera access and refresh.</div>';
    }
}

// Resize canvas to match video
function resizeCanvas() {
    const container = document.querySelector('.game-container');
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    
    // Also resize threeCanvas if it exists
    const tc = document.getElementById('threeCanvas');
    if (tc) {
        tc.width = container.clientWidth;
        tc.height = container.clientHeight;
    }
    
    resizeThreeJS();
}

// Face Detection Results
function onFaceResults(results) {
    if (results.detections && results.detections.length > 0) {
        const detection = results.detections[0];
        const bbox = detection.boundingBox;
        
        // Convert normalized coordinates to canvas coordinates
        facePosition = {
            x: bbox.xCenter * canvas.width,
            y: bbox.yCenter * canvas.height,
            width: bbox.width * canvas.width,
            height: bbox.height * canvas.height
        };
    } else {
        // Keep last known position if face temporarily lost
        // facePosition = null;
    }
}

// Face Mesh Results (for mouth detection and chin tracking)
function onFaceMeshResults(results) {
    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];
        
        // Mouth landmarks: 
        // Upper lip top: 13, Lower lip bottom: 14
        // Upper lip bottom: 78, Lower lip top: 308 (inner lips)
        const upperLip = landmarks[13];
        const lowerLip = landmarks[14];
        const upperInner = landmarks[82];
        const lowerInner = landmarks[87];
        
        // Calculate mouth opening (vertical distance)
        const mouthOpenDistance = Math.abs(lowerLip.y - upperLip.y);
        const innerMouthDistance = Math.abs(lowerInner.y - upperInner.y);
        
        // Determine if mouth is open
        isMouthOpen = innerMouthDistance > MOUTH_OPEN_THRESHOLD;
        
        // Store mouth position (center of mouth)
        mouthPosition = {
            x: ((upperLip.x + lowerLip.x) / 2) * canvas.width,
            y: ((upperLip.y + lowerLip.y) / 2) * canvas.height,
            isOpen: isMouthOpen
        };
        
        // Chin tracking for more accurate net positioning (especially on mobile)
        // Landmark 18 is the chin tip, 175 and 199 are chin corners
        const chinTip = landmarks[18];
        const chinLeft = landmarks[175];
        const chinRight = landmarks[199];
        
        // Use chin tip for vertical position, average of corners for horizontal
        const newChinPosition = {
            x: ((chinLeft.x + chinRight.x) / 2) * canvas.width,
            y: chinTip.y * canvas.height
        };
        
        // Smooth chin position for better tracking (especially on mobile)
        if (chinPosition) {
            // Use exponential smoothing for smoother movement
            const smoothingFactor = isMobileDevice() ? 0.3 : 0.5;  // More responsive on mobile
            chinPosition.x = chinPosition.x * (1 - smoothingFactor) + newChinPosition.x * smoothingFactor;
            chinPosition.y = chinPosition.y * (1 - smoothingFactor) + newChinPosition.y * smoothingFactor;
        } else {
            chinPosition = newChinPosition;
        }
    }
}

// Ball class with 3D model support
class Ball {
    constructor() {
        this.size = 50 + Math.random() * 20;
        this.x = Math.random() * (canvas.width - this.size);
        this.y = -this.size;
        this.speed = BALL_SPEED_MIN + Math.random() * (BALL_SPEED_MAX - BALL_SPEED_MIN);
        this.rotation = 0;
        this.rotationSpeed = (Math.random() - 0.5) * 0.2;
        this.rotationX = Math.random() * Math.PI * 2;
        this.rotationY = Math.random() * Math.PI * 2;
        this.rotationSpeedX = (Math.random() - 0.5) * 0.08;
        this.rotationSpeedY = (Math.random() - 0.5) * 0.08;
        this.caught = false;
        this.catchAnimation = 0;
        
        // Create 3D mesh if model is loaded (skip on mobile)
        this.mesh = null;
        if (!isMobileDevice() && basketballModelLoaded && basketballModel && threeScene) {
            try {
                this.mesh = basketballModel.clone();
                // Scale the model based on ball size
                const scale = this.size * 0.5;
                this.mesh.scale.set(scale, scale, scale);
                threeScene.add(this.mesh);
            } catch (error) {
                console.warn('Failed to create 3D mesh, using 2D fallback:', error);
                this.mesh = null;
            }
        }
    }
    
    update() {
        if (this.caught) {
            this.catchAnimation += 0.1;
            this.size *= 0.95;
            
            // Update 3D mesh during catch animation
            if (this.mesh) {
                const scale = this.size * 0.5;
                this.mesh.scale.set(scale, scale, scale);
                // Fade out by moving mesh far away when animation nearly done
                if (this.catchAnimation > 0.8) {
                    this.mesh.visible = false;
                }
            }
            
            // Remove mesh when animation complete
            if (this.catchAnimation >= 1 && this.mesh) {
                threeScene.remove(this.mesh);
                this.mesh = null;
            }
            
            return this.catchAnimation < 1;
        }
        
        this.y += this.speed;
        this.rotation += this.rotationSpeed;
        this.rotationX += this.rotationSpeedX;
        this.rotationY += this.rotationSpeedY;
        
        // Update 3D mesh position and rotation
        if (this.mesh && threeCanvas && threeCanvas.width > 0 && threeCanvas.height > 0) {
            // Convert screen coordinates to Three.js coordinates
            // Note: Canvas is mirrored, so we account for that
            const threeX = (this.x + this.size/2) - threeCanvas.width / 2;
            const threeY = -(this.y + this.size/2) + threeCanvas.height / 2;
            
            this.mesh.position.set(threeX, threeY, 0);
            this.mesh.rotation.set(this.rotationX, this.rotationY, this.rotation);
        }
        
        const alive = this.y < canvas.height + this.size;
        
        // Clean up mesh if ball goes off screen
        if (!alive && this.mesh) {
            threeScene.remove(this.mesh);
            this.mesh = null;
        }
        
        return alive;
    }
    
    draw() {
        // If 3D model is being used, no need to draw 2D version
        if (this.mesh) {
            return;
        }
        
        // Fallback 2D drawing
        ctx.save();
        ctx.translate(this.x + this.size/2, this.y + this.size/2);
        ctx.rotate(this.rotation);
        
        if (this.caught) {
            ctx.globalAlpha = 1 - this.catchAnimation;
        }
        
        // Draw basketball
        ctx.drawImage(basketballImg, -this.size/2, -this.size/2, this.size, this.size);
        
        ctx.restore();
    }
    
    // Clean up method
    destroy() {
        if (this.mesh) {
            threeScene.remove(this.mesh);
            this.mesh = null;
        }
    }
}

// Chip class
class Chip {
    constructor() {
        this.width = 55;
        this.height = 44;
        this.x = Math.random() * (canvas.width - this.width);
        this.y = -this.height;
        this.speed = CHIP_SPEED;
        this.rotation = (Math.random() - 0.5) * 0.5;
        this.wobble = 0;
        this.wobbleSpeed = 0.05 + Math.random() * 0.03;
        this.eaten = false;
        this.eatAnimation = 0;
    }
    
    update() {
        if (this.eaten) {
            this.eatAnimation += 0.15;
            this.width *= 0.9;
            this.height *= 0.9;
            return this.eatAnimation < 1;
        }
        
        this.y += this.speed;
        this.wobble += this.wobbleSpeed;
        // Gentle side-to-side wobble
        this.x += Math.sin(this.wobble) * 0.8;
        return this.y < canvas.height + this.height;
    }
    
    draw() {
        ctx.save();
        ctx.translate(this.x + this.width/2, this.y + this.height/2);
        ctx.rotate(this.rotation + Math.sin(this.wobble) * 0.1);
        
        if (this.eaten) {
            ctx.globalAlpha = 1 - this.eatAnimation;
        }
        
        // Draw chip
        ctx.drawImage(chipImg, -this.width/2, -this.height/2, this.width, this.height);
        
        ctx.restore();
    }
}

// Draw the basketball net
function drawNet(x, y, width, height) {
    ctx.save();
    
    // Net rim (hoop)
    const rimY = y;
    const rimWidth = width;
    const rimHeight = 15;
    
    // Draw rim shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, rimY + 5, rimWidth/2 + 5, rimHeight/2 + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw rim
    ctx.strokeStyle = '#00CED1';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(x, rimY, rimWidth/2, rimHeight/2, 0, 0, Math.PI * 2);
    ctx.stroke();
    
    // Inner rim highlight
    ctx.strokeStyle = '#40E0D0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, rimY, rimWidth/2 - 3, rimHeight/2 - 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    
    // Draw net strings
    const netDepth = height * 0.8;
    const segments = 8;
    const rows = 5;
    
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    
    // Vertical strings
    for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI;
        const startX = x + Math.cos(angle) * (rimWidth/2);
        const startY = rimY + Math.sin(angle) * (rimHeight/2);
        
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        
        // Create curved net shape
        const endX = x + Math.cos(angle) * (rimWidth/4);
        const endY = rimY + netDepth;
        const ctrlY = rimY + netDepth * 0.6;
        
        ctx.quadraticCurveTo(
            startX + (endX - startX) * 0.3, ctrlY,
            endX, endY
        );
        ctx.stroke();
    }
    
    // Horizontal rings
    for (let row = 1; row <= rows; row++) {
        const progress = row / (rows + 1);
        const ringY = rimY + netDepth * progress;
        const ringWidth = rimWidth/2 * (1 - progress * 0.6);
        const ringHeight = rimHeight/2 * (1 - progress * 0.5);
        
        ctx.beginPath();
        ctx.ellipse(x, ringY, ringWidth, ringHeight, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
    }
    
    ctx.restore();
}

// Draw 3D headband wrapping around head
function drawHeadband(x, y, width, height) {
    ctx.save();
    
    // Position headband higher on forehead
    const bandY = y - height * 0.45;
    const bandWidth = width * 1.3;
    const bandHeight = height * 0.14;
    const sideWidth = width * 0.25;
    const sideDepth = bandHeight * 1.8;
    
    // === LEFT SIDE WRAP (appears on right due to mirror) ===
    // Back shadow for left side
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.moveTo(x - bandWidth/2 + 5, bandY - bandHeight/2 + 3);
    ctx.quadraticCurveTo(x - bandWidth/2 - sideWidth + 5, bandY, x - bandWidth/2 - sideWidth * 0.7 + 5, bandY + sideDepth + 3);
    ctx.lineTo(x - bandWidth/2 - sideWidth * 0.7 + 5, bandY + sideDepth + bandHeight + 3);
    ctx.quadraticCurveTo(x - bandWidth/2 - sideWidth + 5, bandY + bandHeight, x - bandWidth/2 + 5, bandY + bandHeight/2 + 3);
    ctx.closePath();
    ctx.fill();
    
    // Left side wrap - darker shade for depth
    const leftGradient = ctx.createLinearGradient(x - bandWidth/2, bandY, x - bandWidth/2 - sideWidth, bandY);
    leftGradient.addColorStop(0, '#C94445');
    leftGradient.addColorStop(0.5, '#A83A3B');
    leftGradient.addColorStop(1, '#8B2E2F');
    
    ctx.fillStyle = leftGradient;
    ctx.beginPath();
    ctx.moveTo(x - bandWidth/2, bandY - bandHeight/2);
    ctx.quadraticCurveTo(x - bandWidth/2 - sideWidth, bandY, x - bandWidth/2 - sideWidth * 0.7, bandY + sideDepth);
    ctx.lineTo(x - bandWidth/2 - sideWidth * 0.7, bandY + sideDepth + bandHeight);
    ctx.quadraticCurveTo(x - bandWidth/2 - sideWidth, bandY + bandHeight, x - bandWidth/2, bandY + bandHeight/2);
    ctx.closePath();
    ctx.fill();
    
    // Left side border
    ctx.strokeStyle = '#6B2223';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // === RIGHT SIDE WRAP (appears on left due to mirror) ===
    // Back shadow for right side
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.moveTo(x + bandWidth/2 + 5, bandY - bandHeight/2 + 3);
    ctx.quadraticCurveTo(x + bandWidth/2 + sideWidth + 5, bandY, x + bandWidth/2 + sideWidth * 0.7 + 5, bandY + sideDepth + 3);
    ctx.lineTo(x + bandWidth/2 + sideWidth * 0.7 + 5, bandY + sideDepth + bandHeight + 3);
    ctx.quadraticCurveTo(x + bandWidth/2 + sideWidth + 5, bandY + bandHeight, x + bandWidth/2 + 5, bandY + bandHeight/2 + 3);
    ctx.closePath();
    ctx.fill();
    
    // Right side wrap - darker shade for depth
    const rightGradient = ctx.createLinearGradient(x + bandWidth/2, bandY, x + bandWidth/2 + sideWidth, bandY);
    rightGradient.addColorStop(0, '#C94445');
    rightGradient.addColorStop(0.5, '#A83A3B');
    rightGradient.addColorStop(1, '#8B2E2F');
    
    ctx.fillStyle = rightGradient;
    ctx.beginPath();
    ctx.moveTo(x + bandWidth/2, bandY - bandHeight/2);
    ctx.quadraticCurveTo(x + bandWidth/2 + sideWidth, bandY, x + bandWidth/2 + sideWidth * 0.7, bandY + sideDepth);
    ctx.lineTo(x + bandWidth/2 + sideWidth * 0.7, bandY + sideDepth + bandHeight);
    ctx.quadraticCurveTo(x + bandWidth/2 + sideWidth, bandY + bandHeight, x + bandWidth/2, bandY + bandHeight/2);
    ctx.closePath();
    ctx.fill();
    
    // Right side border
    ctx.strokeStyle = '#6B2223';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // === MAIN FRONT BAND ===
    // Main band shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(x - bandWidth/2 + 4, bandY - bandHeight/2 + 4, bandWidth, bandHeight, 6);
    ctx.fill();
    
    // Main headband body - dark red with gradient for 3D effect
    const mainGradient = ctx.createLinearGradient(x, bandY - bandHeight/2, x, bandY + bandHeight/2);
    mainGradient.addColorStop(0, '#EF7577');
    mainGradient.addColorStop(0.15, '#E86365');
    mainGradient.addColorStop(0.4, '#DB5051');
    mainGradient.addColorStop(0.7, '#C94445');
    mainGradient.addColorStop(1, '#B33D3E');
    
    ctx.fillStyle = mainGradient;
    ctx.beginPath();
    ctx.roundRect(x - bandWidth/2, bandY - bandHeight/2, bandWidth, bandHeight, 6);
    ctx.fill();
    
    // Main band border
    ctx.strokeStyle = '#8B2E2F';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - bandWidth/2, bandY - bandHeight/2, bandWidth, bandHeight, 6);
    ctx.stroke();
    
    // Top highlight for 3D roundness
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.roundRect(x - bandWidth/2 + 8, bandY - bandHeight/2 + 2, bandWidth - 16, bandHeight * 0.3, 3);
    ctx.fill();
    
    // Bottom subtle shadow line
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.roundRect(x - bandWidth/2 + 8, bandY + bandHeight/2 - bandHeight * 0.25, bandWidth - 16, bandHeight * 0.2, 3);
    ctx.fill();
    
    // Stitching details on edges
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x - bandWidth/2 + 5, bandY - bandHeight/2 + 4);
    ctx.lineTo(x + bandWidth/2 - 5, bandY - bandHeight/2 + 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - bandWidth/2 + 5, bandY + bandHeight/2 - 4);
    ctx.lineTo(x + bandWidth/2 - 5, bandY + bandHeight/2 - 4);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // "GAMETIZE" text (flip to counter canvas mirror)
    ctx.save();
    ctx.translate(x, bandY);
    ctx.scale(-1, 1); // Counter the canvas mirror
    
    // Text shadow for depth
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.font = `bold ${bandHeight * 0.6}px 'Arial Black', Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GAMETIZE', 2, 2);
    
    // Main text - white with slight emboss
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('GAMETIZE', 0, 0);
    
    // Text highlight
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillText('GAMETIZE', -0.5, -0.5);
    
    ctx.restore();
    ctx.restore();
}


// Check collision between ball and net
function checkCollision(ball) {
    if (!facePosition || ball.caught) return false;
    
    let netX, netY;
    
    // On mobile, use chin position for more accurate collision detection
    if (isMobileDevice() && chinPosition) {
        netX = chinPosition.x;
        netY = chinPosition.y + 20;  // Position net slightly below chin
    } else {
        // Desktop: use face bounding box
        netX = facePosition.x;
        netY = facePosition.y + facePosition.height * 0.55;
    }
    
    const netWidth = NET_WIDTH;
    
    const ballCenterX = ball.x + ball.size/2;
    const ballCenterY = ball.y + ball.size/2;
    
    // Check if ball is within net area
    // More lenient collision detection on mobile for better gameplay
    const collisionMargin = isMobileDevice() ? 35 : 30;
    const dx = Math.abs(ballCenterX - netX);
    const dy = ballCenterY - netY;
    
    if (dx < netWidth/2 && dy > -20 && dy < collisionMargin) {
        return true;
    }
    
    return false;
}

// Check collision between chip and open mouth
function checkChipCollision(chip) {
    if (!mouthPosition || chip.eaten || !isMouthOpen) return false;
    
    const chipCenterX = chip.x + chip.width/2;
    const chipCenterY = chip.y + chip.height/2;
    
    // Check if chip is near mouth when mouth is open
    const dx = Math.abs(chipCenterX - mouthPosition.x);
    const dy = Math.abs(chipCenterY - mouthPosition.y);
    
    // Mouth eating radius
    const eatRadius = 50;
    
    if (dx < eatRadius && dy < eatRadius && isMouthOpen) {
        return true;
    }
    
    return false;
}

// Spawn new ball
function spawnBall() {
    if (gameState !== 'playing') return;
    
    const now = Date.now();
    if (now - lastBallSpawn > BALL_SPAWN_RATE) {
        // Spawn 1 to BALL_SPAWN_MAX balls at once
        const numBalls = 1 + Math.floor(Math.random() * BALL_SPAWN_MAX);
        for (let i = 0; i < numBalls; i++) {
            balls.push(new Ball());
        }
        lastBallSpawn = now;
    }
}

// Spawn new chip
function spawnChip() {
    if (gameState !== 'playing') return;
    
    const now = Date.now();
    if (now - lastChipSpawn > CHIP_SPAWN_RATE) {
        chips.push(new Chip());
        lastChipSpawn = now;
    }
}

// Update game state
function update() {
    if (gameState !== 'playing') return;
    
    spawnBall();
    spawnChip();
    
    // Update balls
    balls = balls.filter(ball => {
        const alive = ball.update();
        
        if (!ball.caught && checkCollision(ball)) {
            ball.caught = true;
            score++;
            scoreDisplay.textContent = score;
            
            // Play catch sound effect (visual feedback)
            createScorePopup(1);
        }
        
        return alive;
    });
    
    // Update chips
    chips = chips.filter(chip => {
        const alive = chip.update();
        
        if (!chip.eaten && checkChipCollision(chip)) {
            chip.eaten = true;
            score += 2;
            scoreDisplay.textContent = score;
            
            // Play eat sound effect (visual feedback)
            createScorePopup(2);
        }
        
        return alive;
    });
}

// Create score popup effect
function createScorePopup(points = 1) {
    const popup = document.createElement('div');
    popup.textContent = `+${points}`;
    
    // Different colors for different point values
    const isChip = points === 2;
    const color = isChip ? '#32CD32' : '#FFD700';
    const shadowColor = isChip ? '#228B22' : '#B8860B';
    const glowColor1 = isChip ? 'rgba(50, 205, 50, 0.8)' : 'rgba(255, 215, 0, 0.8)';
    const glowColor2 = isChip ? 'rgba(34, 139, 34, 0.6)' : 'rgba(255, 165, 0, 0.6)';
    
    popup.style.cssText = `
        position: absolute;
        top: 40%;
        left: 50%;
        transform: translate(-50%, -50%);
        font-family: 'Bangers', cursive;
        font-size: ${isChip ? '140px' : '120px'};
        color: ${color};
        text-shadow: 
            4px 4px 0 ${shadowColor},
            -2px -2px 0 ${color},
            0 0 30px ${glowColor1},
            0 0 60px ${glowColor2};
        z-index: 100;
        pointer-events: none;
        animation: scorePopup 0.8s ease-out forwards;
        letter-spacing: 5px;
    `;
    
    document.querySelector('.game-container').appendChild(popup);
    
    setTimeout(() => popup.remove(), 800);
}

// Render game
function render() {
    // Clear 2D canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    if (gameState === 'playing' || gameState === 'ready') {
        // Render 3D basketballs (skip on mobile - use 2D instead)
        if (!isMobileDevice() && threeRenderer && threeScene && threeCamera && threeCanvas && threeCanvas.width > 0 && threeCanvas.height > 0) {
            try {
                threeRenderer.render(threeScene, threeCamera);
            } catch (error) {
                console.warn('Three.js render error:', error);
                // Fallback to 2D if 3D rendering fails
                basketballModelLoaded = false;
            }
        }
        
        // Draw 2D elements on the overlay canvas
        ctx.save();
        
        // Draw face decorations and net
        if (facePosition) {
            let netX, netY;
            
            // On mobile, use chin position for more accurate tracking
            if (isMobileDevice() && chinPosition) {
                netX = chinPosition.x;
                netY = chinPosition.y + 20;  // Position net slightly below chin
            } else {
                // Desktop: use face bounding box
                netX = facePosition.x;
                netY = facePosition.y + facePosition.height * 0.55;
            }
            
            drawNet(netX, netY, NET_WIDTH, NET_HEIGHT);
        }
        
        // Draw mouth indicator when open
        if (mouthPosition && isMouthOpen) {
            ctx.strokeStyle = '#32CD32';
            ctx.lineWidth = 3;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.arc(mouthPosition.x, mouthPosition.y, 35, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        
        // Draw fallback 2D balls (only if 3D model not loaded)
        balls.forEach(ball => ball.draw());
        
        // Draw chips
        chips.forEach(chip => chip.draw());
        
        ctx.restore();
    }
}

// Game loop
function gameLoop() {
    update();
    render();
    animationId = requestAnimationFrame(gameLoop);
}

// Process video frames for face detection
async function processVideo() {
    if (video.readyState >= 2) {
        await faceDetection.send({ image: video });
        await faceMesh.send({ image: video });
    }
    
    if (gameState !== 'gameover') {
        requestAnimationFrame(processVideo);
    }
}

// Start game
function startGame() {
    gameState = 'playing';
    score = 0;
    timeLeft = GAME_DURATION;
    
    // Clean up existing 3D balls
    balls.forEach(ball => ball.destroy());
    balls = [];
    chips = [];
    lastChipSpawn = Date.now();
    
    scoreDisplay.textContent = '0';
    timerDisplay.textContent = timeLeft;
    
    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    
    // Start timer
    gameTimer = setInterval(() => {
        timeLeft--;
        timerDisplay.textContent = timeLeft;
        
        if (timeLeft <= 0) {
            endGame();
        }
    }, 1000);
}

// End game
function endGame() {
    gameState = 'gameover';
    clearInterval(gameTimer);
    
    hud.classList.add('hidden');
    gameOverScreen.classList.remove('hidden');
    finalScoreDisplay.textContent = score;
}

// Initialize game
async function init() {
    resizeCanvas();
    
    // Small delay to ensure container is fully rendered on mobile
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Setup Three.js for 3D basketball rendering
    setupThreeJS();
    
    // Resize again after Three.js setup to ensure proper dimensions
    resizeCanvas();
    
    window.addEventListener('resize', resizeCanvas);
    
    await setupCamera();
    
    // Wait for face detection to be ready
    loading.classList.add('hidden');
    startScreen.classList.remove('hidden');
    gameState = 'ready';
    
    // Start face detection processing
    processVideo();
    
    // Start game loop
    gameLoop();
}

// Event listeners
startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// Initialize
init();

