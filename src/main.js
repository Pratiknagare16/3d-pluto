// ─────────────────────────────────────────────────────────────
//  NASA-Grade Interactive 3D Pluto Visualization — ULTRA
//  Three.js r0.161 · ES Modules · PBR + Custom Shaders
//  Icy Surface · Charon Moon · Thin Blue Atmosphere
// ─────────────────────────────────────────────────────────────

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// ── Constants ──────────────────────────────────────────────
const PLUTO_RADIUS = 2.2;
const PLUTO_TILT = THREE.MathUtils.degToRad(122.5);
const CHARON_RADIUS = 0.9;
const CHARON_ORBIT_RADIUS = 6;
const CHARON_ORBIT_SPEED = 0.04;

// ── Renderer ───────────────────────────────────────────────
const container = document.getElementById("app");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.physicallyCorrectLights = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// ── Scene ──────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x010105);
scene.fog = new THREE.FogExp2(0x020208, 0.0012);

// ── Camera ─────────────────────────────────────────────────
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 4, 14);

// ── Controls ───────────────────────────────────────────────
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.04;
controls.minDistance = 5;
controls.maxDistance = 50;
controls.enablePan = false;
controls.rotateSpeed = 0.5;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.3;

// ── Texture Loader ─────────────────────────────────────────
const loader = new THREE.TextureLoader();

// ══════════════════════════════════════════════════════════
//  PROCEDURAL TEXTURE GENERATION (In-Browser Canvas)
// ══════════════════════════════════════════════════════════

// Simple 2D value noise utilities
function _hash(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function _smoothNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = _hash(ix, iy), b = _hash(ix + 1, iy);
  const c = _hash(ix, iy + 1), d = _hash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function _fbm(x, y, octaves = 6) {
  let val = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * _smoothNoise(x * freq, y * freq);
    amp *= 0.5; freq *= 2;
  }
  return val;
}

function _lerp(a, b, t) { return a + (b - a) * t; }
function _clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function _lerpColor(c1, c2, t) {
  return [_lerp(c1[0], c2[0], t), _lerp(c1[1], c2[1], t), _lerp(c1[2], c2[2], t)];
}

function generatePlutoTexture() {
  const w = 2048, h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  const imgData = ctx.createImageData(w, h);
  const d = imgData.data;

  const iceWhite = [235, 225, 210];
  const icePink = [220, 190, 175];
  const heartBeige = [240, 230, 215];
  const darkBrown = [85, 60, 45];
  const craterGray = [155, 140, 130];
  const reddishBrown = [145, 95, 65];
  const paleTan = [200, 185, 165];

  for (let py = 0; py < h; py++) {
    const latNorm = py / h;
    for (let px = 0; px < w; px++) {
      const lonNorm = px / w;

      const baseNoise = _fbm(lonNorm * 8, latNorm * 4, 6);
      const detailNoise = _fbm(lonNorm * 20 + 100, latNorm * 10 + 100, 4);

      // Tombaugh Regio (heart-shaped bright region)
      const heartCx = 0.45, heartCy = 0.48;
      const hdx = lonNorm - heartCx;
      const hdy = (latNorm - heartCy) * 1.6;
      const heartR = Math.sqrt(hdx * hdx + hdy * hdy);
      const heartShape = 0.12 * (1 + 0.1 * Math.sin(Math.atan2(hdy, hdx) * 2));
      const lobe1x = heartCx - 0.04, lobe1y = heartCy - 0.03;
      const lobe2x = heartCx + 0.04, lobe2y = heartCy - 0.03;
      const d1 = Math.sqrt((lonNorm - lobe1x) ** 2 + ((latNorm - lobe1y) * 1.6) ** 2);
      const d2 = Math.sqrt((lonNorm - lobe2x) ** 2 + ((latNorm - lobe2y) * 1.6) ** 2);
      const heartDist = Math.min(heartR / heartShape, d1 / 0.08, d2 / 0.08);
      let heartMask = 1 - _clamp((heartDist - 0.6) / 0.4, 0, 1);
      heartMask = heartMask * heartMask;

      // Sputnik Planitia (left lobe — brighter, smoother)
      const sputnikDist = Math.sqrt((lonNorm - 0.41) ** 2 + ((latNorm - 0.50) * 1.8) ** 2);
      const sputnikMask = 1 - _clamp((sputnikDist - 0.04) / 0.06, 0, 1);

      // Cthulhu Macula (dark equatorial region)
      const cthulhuDist = Math.sqrt(((lonNorm - 0.75) * 1.2) ** 2 + ((latNorm - 0.55) * 2) ** 2);
      let cthulhuMask = 1 - _clamp((cthulhuDist - 0.05) / 0.12, 0, 1);
      cthulhuMask *= (0.7 + 0.3 * _fbm(lonNorm * 12, latNorm * 6, 3));

      // Polar ice caps
      const northPoleMask = _clamp(1 - latNorm * 5.5, 0, 1);
      const southPoleMask = _clamp((latNorm - 0.85) * 7, 0, 1);
      const polarMask = Math.max(northPoleMask, southPoleMask);

      // Base color
      let color = _lerpColor(paleTan, craterGray, baseNoise);

      // Reddish-brown tholins areas
      const tholinNoise = _fbm(lonNorm * 6 + 50, latNorm * 3 + 50, 3);
      if (tholinNoise > 0.55) {
        const t = _clamp((tholinNoise - 0.55) / 0.2, 0, 1);
        color = _lerpColor(color, reddishBrown, t * 0.6);
      }

      // Cthulhu Macula (dark)
      color = _lerpColor(color, darkBrown, cthulhuMask * 0.85);

      // Heart (Tombaugh Regio)
      const heartColor = _lerpColor(heartBeige, iceWhite, detailNoise * 0.3);
      color = _lerpColor(color, heartColor, heartMask * 0.9);

      // Sputnik Planitia extra bright
      color = _lerpColor(color, iceWhite, sputnikMask * 0.7);

      // Pinkish regions
      const pinkNoise = _fbm(lonNorm * 10 + 200, latNorm * 5 + 200, 3);
      if (pinkNoise > 0.6) {
        const pt = _clamp((pinkNoise - 0.6) / 0.15, 0, 1);
        color = _lerpColor(color, icePink, pt * 0.35);
      }

      // Polar ice
      const poleColor = _lerpColor(iceWhite, [245, 240, 235], detailNoise);
      color = _lerpColor(color, poleColor, polarMask * 0.6);

      // Craters
      const craterNoise = _fbm(lonNorm * 30 + 300, latNorm * 15 + 300, 3);
      if (craterNoise > 0.72 && heartMask < 0.3) {
        color[0] *= 0.85; color[1] *= 0.83; color[2] *= 0.82;
      }

      // Micro detail
      const microDetail = _fbm(lonNorm * 50, latNorm * 25, 2) * 15 - 7;
      color[0] = _clamp(color[0] + microDetail, 0, 255);
      color[1] = _clamp(color[1] + microDetail, 0, 255);
      color[2] = _clamp(color[2] + microDetail, 0, 255);

      const idx = (py * w + px) * 4;
      d[idx] = Math.round(color[0]);
      d[idx + 1] = Math.round(color[1]);
      d[idx + 2] = Math.round(color[2]);
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function generateCharonTexture() {
  const w = 1024, h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  const imgData = ctx.createImageData(w, h);
  const dd = imgData.data;

  const baseGray = [138, 132, 128];
  const darkGray = [95, 90, 85];
  const lightGray = [165, 158, 152];
  const mordorBrown = [110, 85, 72];

  for (let py = 0; py < h; py++) {
    const latNorm = py / h;
    for (let px = 0; px < w; px++) {
      const lonNorm = px / w;

      const baseNoise = _fbm(lonNorm * 8, latNorm * 4, 5);
      const detail = _fbm(lonNorm * 20 + 500, latNorm * 10 + 500, 3);

      let color = _lerpColor(baseGray, lightGray, baseNoise * 0.5);
      color = _lerpColor(color, darkGray, detail * 0.3);

      // Mordor Macula (dark reddish-brown north pole)
      const mordorMask = _clamp(1 - latNorm * 4.5, 0, 1);
      color = _lerpColor(color, mordorBrown, mordorMask * 0.7);

      // Craters
      const craterNoise = _fbm(lonNorm * 25 + 700, latNorm * 12 + 700, 3);
      if (craterNoise > 0.68) {
        color[0] *= 0.82; color[1] *= 0.80; color[2] *= 0.79;
      }
      if (craterNoise > 0.65 && craterNoise < 0.68) {
        color[0] = _clamp(color[0] * 1.15, 0, 255);
        color[1] = _clamp(color[1] * 1.12, 0, 255);
        color[2] = _clamp(color[2] * 1.10, 0, 255);
      }

      // Canyon system
      const canyonY = 0.55 + 0.03 * Math.sin(lonNorm * 12);
      const canyonDist = Math.abs(latNorm - canyonY);
      if (canyonDist < 0.015) {
        const t = 1 - canyonDist / 0.015;
        color = _lerpColor(color, darkGray, t * 0.5);
      }

      // Micro detail
      const micro = _fbm(lonNorm * 40, latNorm * 20, 2) * 12 - 6;
      color[0] = _clamp(color[0] + micro, 0, 255);
      color[1] = _clamp(color[1] + micro, 0, 255);
      color[2] = _clamp(color[2] + micro, 0, 255);

      const idx = (py * w + px) * 4;
      dd[idx] = Math.round(color[0]);
      dd[idx + 1] = Math.round(color[1]);
      dd[idx + 2] = Math.round(color[2]);
      dd[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// ── Pluto Group (tilted) ────────────────────────────────────
const plutoGroup = new THREE.Group();
plutoGroup.rotation.z = PLUTO_TILT;
scene.add(plutoGroup);

// ── Global State ───────────────────────────────────────────
const state = {
  showCharon: true,
  showAtmosphere: true,
  rotationSpeed: 1.0,
};

// ═════════════════════════════════════════════════════════
//  1. PLUTO SURFACE — Icy PBR + Subtle Shimmer
// ═════════════════════════════════════════════════════════
function createPluto() {
  const geometry = new THREE.SphereGeometry(PLUTO_RADIUS, 128, 128);

  const albedoMap = generatePlutoTexture();

  const material = new THREE.MeshPhysicalMaterial({
    map: albedoMap,
    roughness: 0.7,
    metalness: 0.0,
    clearcoat: 0.1,
    clearcoatRoughness: 0.6,
    emissive: new THREE.Color(0x040608),
    emissiveIntensity: 0.08,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // ── Subtle icy shimmer shader ──────────────────────────────
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = { value: 0 };

    shader.fragmentShader =
      `
      uniform float time;

      // Simple hash noise
      vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec2 mod289v2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

      float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                           -0.577350269189626, 0.024390243902439);
        vec2 i = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod289v2(i);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m * m;
        m = m * m;
        vec3 x_ = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x_) - 0.5;
        vec3 ox = floor(x_ + 0.5);
        vec3 a0 = x_ - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
        vec3 g;
        g.x = a0.x * x0.x + h.x * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }
      ` + shader.fragmentShader;

    // Replace map sampling with icy shimmer effect
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #ifdef USE_MAP
        vec2 mapUv = vMapUv;

        // Seam protection
        float seam = smoothstep(0.0, 0.02, mapUv.x) *
                     smoothstep(1.0, 0.98, mapUv.x);
        float seamMask = min(seam, 1.0);

        vec4 sampledDiffuseColor = texture2D(map, mapUv);

        // Subtle icy shimmer — faint specular sparkle on nitrogen plains
        float shimmer = snoise(vec2(mapUv.x * 40.0 + time * 0.02, mapUv.y * 20.0 + time * 0.01));
        shimmer = max(shimmer, 0.0);
        float shimmerIntensity = shimmer * 0.025 * seamMask;

        // Cool blue-white shimmer tint
        vec3 shimmerColor = vec3(0.7, 0.8, 1.0);
        sampledDiffuseColor.rgb += shimmerColor * shimmerIntensity;

        // Safety clamp
        sampledDiffuseColor.rgb = clamp(sampledDiffuseColor.rgb, vec3(0.02), vec3(1.0));

        #ifdef DECODE_VIDEO_TEXTURE
          sampledDiffuseColor = vec4(mix(pow(sampledDiffuseColor.rgb * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), sampledDiffuseColor.rgb * 0.0773993808, vec3(lessThanEqual(sampledDiffuseColor.rgb, vec3(0.04045)))), sampledDiffuseColor.w);
        #endif
        diffuseColor *= sampledDiffuseColor;
      #endif
      `
    );

    mesh.userData.shader = shader;
  };

  return mesh;
}

// ═════════════════════════════════════════════════════════
//  2. ATMOSPHERE — Very thin, pale blue Pluto atmosphere
// ═════════════════════════════════════════════════════════
function createAtmosphere() {
  // --- Inner glow (faint blue limb haze) ---
  const innerGeo = new THREE.SphereGeometry(PLUTO_RADIUS + 0.06, 128, 128);
  const innerMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float fresnel = 1.0 - dot(vNormal, vViewDir);
        // Tight falloff — very thin atmosphere
        float glow = pow(fresnel, 5.0);

        vec3 atmColor = vec3(0.4, 0.6, 1.0);
        float alpha = glow * 0.04;
        gl_FragColor = vec4(atmColor, alpha);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });

  const innerMesh = new THREE.Mesh(innerGeo, innerMat);

  // --- Outer haze (barely perceptible edge glow) ---
  const outerGeo = new THREE.SphereGeometry(PLUTO_RADIUS + 0.25, 64, 64);
  const outerMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = 1.0 - dot(vNormal, vViewDir);
        float haze = pow(fresnel, 7.0);
        vec3 hazeColor = vec3(0.5, 0.7, 1.0);
        gl_FragColor = vec4(hazeColor, haze * 0.05);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });

  const outerMesh = new THREE.Mesh(outerGeo, outerMat);

  const group = new THREE.Group();
  group.add(innerMesh, outerMesh);
  return group;
}

// ═════════════════════════════════════════════════════════
//  3. CHARON — Large spherical moon with gray surface
// ═════════════════════════════════════════════════════════
function createCharon() {
  const group = new THREE.Group();

  const geometry = new THREE.SphereGeometry(CHARON_RADIUS, 64, 64);
  const charonMap = generateCharonTexture();

  const material = new THREE.MeshPhysicalMaterial({
    map: charonMap,
    roughness: 0.85,
    metalness: 0.0,
    emissive: new THREE.Color(0x030303),
    emissiveIntensity: 0.05,
  });

  const moonMesh = new THREE.Mesh(geometry, material);
  moonMesh.castShadow = true;
  moonMesh.receiveShadow = true;
  group.add(moonMesh);

  // Orbit path indicator
  const orbitCurve = new THREE.EllipseCurve(
    0, 0, CHARON_ORBIT_RADIUS, CHARON_ORBIT_RADIUS * 0.98, 0, Math.PI * 2, false, 0
  );
  const orbitPoints = orbitCurve.getPoints(128);
  const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPoints);
  const orbitMat = new THREE.LineBasicMaterial({
    color: 0x334466,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const orbitLine = new THREE.Line(orbitGeo, orbitMat);
  orbitLine.rotation.x = -Math.PI / 2;

  return { charonGroup: group, charonOrbitLine: orbitLine };
}

// ═════════════════════════════════════════════════════════
//  4. STARFIELD — Multi-layer parallax + twinkling
// ═════════════════════════════════════════════════════════
function createStarfield() {
  const layers = [];
  const configs = [
    { count: 3000, minR: 150, maxR: 200, size: 0.6, speed: 0.0005, opacity: 0.7 },
    { count: 4000, minR: 200, maxR: 300, size: 0.4, speed: 0.0003, opacity: 0.5 },
    { count: 5000, minR: 300, maxR: 450, size: 0.25, speed: 0.0001, opacity: 0.35 },
  ];

  for (const cfg of configs) {
    const positions = new Float32Array(cfg.count * 3);
    const colors = new Float32Array(cfg.count * 3);
    const sizes = new Float32Array(cfg.count);

    for (let i = 0; i < cfg.count; i++) {
      const r = cfg.minR + Math.random() * (cfg.maxR - cfg.minR);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      sizes[i] = cfg.size * (0.5 + Math.random());

      // Color temperature variation
      const temp = Math.random();
      if (temp < 0.1) {
        colors[i * 3] = 0.7; colors[i * 3 + 1] = 0.85; colors[i * 3 + 2] = 1.0;
      } else if (temp < 0.2) {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.92; colors[i * 3 + 2] = 0.7;
      } else if (temp < 0.25) {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.7; colors[i * 3 + 2] = 0.5;
      } else {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 1.0; colors[i * 3 + 2] = 1.0;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    // Twinkling shader
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        baseOpacity: { value: cfg.opacity },
        pointSize: { value: cfg.size },
      },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float time;
        uniform float pointSize;

        float hash(float n) { return fract(sin(n) * 43758.5453123); }

        void main() {
          vColor = color;
          float starId = position.x * 73.0 + position.y * 127.0 + position.z * 311.0;
          vTwinkle = 0.7 + 0.3 * sin(time * (1.0 + hash(starId) * 3.0) + hash(starId * 2.0) * 6.28);

          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = pointSize * size * (300.0 / -mvPos.z);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float baseOpacity;

        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          float softness = 1.0 - smoothstep(0.2, 0.5, dist);

          gl_FragColor = vec4(vColor, softness * baseOpacity * vTwinkle);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.userData.rotSpeed = cfg.speed;
    points.userData.material = material;
    layers.push(points);
  }

  return layers;
}

// ═════════════════════════════════════════════════════════
//  5. SPACE DUST — Cold blues/purples cosmic dust
// ═════════════════════════════════════════════════════════
function createNebulaDust() {
  const count = 800;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const palette = [
    [0.10, 0.15, 0.30],  // Deep cold blue
    [0.08, 0.10, 0.25],  // Dark navy
    [0.15, 0.12, 0.28],  // Purple-blue
    [0.12, 0.18, 0.35],  // Icy blue
  ];

  for (let i = 0; i < count; i++) {
    const r = 80 + Math.random() * 120;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);

    const c = palette[Math.floor(Math.random() * palette.length)];
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.06,
    vertexColors: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  return new THREE.Points(geometry, material);
}

// ═════════════════════════════════════════════════════════
//  6. LIGHTING — Dim, cool-white (Pluto is far from Sun)
// ═════════════════════════════════════════════════════════
function createLighting() {
  // Cool white distant sunlight — Pluto is 40 AU from the Sun
  const sunLight = new THREE.DirectionalLight(0xf0f0ff, 0.8);
  sunLight.position.set(25, 5, 20);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 60;
  sunLight.shadow.camera.left = -10;
  sunLight.shadow.camera.right = 10;
  sunLight.shadow.camera.top = 10;
  sunLight.shadow.camera.bottom = -10;
  sunLight.shadow.bias = -0.0005;

  // Dim cool ambient
  const ambientLight = new THREE.AmbientLight(0x1a2030, 0.1);

  // Cold blue rim light
  const rimLight = new THREE.DirectionalLight(0x223355, 0.2);
  rimLight.position.set(-15, 5, -15);

  // Subtle cool fill from below
  const fillLight = new THREE.DirectionalLight(0x0a0a15, 0.08);
  fillLight.position.set(0, -10, 5);

  return { sunLight, ambientLight, rimLight, fillLight };
}

// ═════════════════════════════════════════════════════════
//  7. SUN LENS FLARE (cool white/blue sprite)
// ═════════════════════════════════════════════════════════
function createSunSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(240,245,255,1)");
  grad.addColorStop(0.1, "rgba(220,230,255,0.8)");
  grad.addColorStop(0.3, "rgba(160,190,240,0.3)");
  grad.addColorStop(1, "rgba(80,120,200,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(25, 5, 20);
  sprite.scale.set(3, 3, 1);
  return sprite;
}

// ═════════════════════════════════════════════════════════
//  ASSEMBLE SCENE
// ═════════════════════════════════════════════════════════

// Pluto surface
const pluto = createPluto();
plutoGroup.add(pluto);

// Atmosphere glow
const atmosphere = createAtmosphere();
plutoGroup.add(atmosphere);

// Charon
const { charonGroup, charonOrbitLine } = createCharon();
let charonAngle = 0;
charonGroup.position.set(CHARON_ORBIT_RADIUS, 0, 0);
plutoGroup.add(charonGroup);
plutoGroup.add(charonOrbitLine);

// Starfield layers
const starLayers = createStarfield();
starLayers.forEach((l) => scene.add(l));

// Nebula dust
const nebula = createNebulaDust();
scene.add(nebula);

// Lighting
const { sunLight, ambientLight, rimLight, fillLight } = createLighting();
scene.add(sunLight, ambientLight, rimLight, fillLight);

// Sun sprite
const sunSprite = createSunSprite();
scene.add(sunSprite);

// ═════════════════════════════════════════════════════════
//  ANIMATION LOOP
// ═════════════════════════════════════════════════════════

const clockEl = document.getElementById("utc-clock");
let previousTime = performance.now() / 1000;
let elapsedTime = 0;

function animate() {
  requestAnimationFrame(animate);

  const currentTime = performance.now() / 1000;
  const delta = Math.min(currentTime - previousTime, 0.1);
  previousTime = currentTime;
  elapsedTime += delta;

  const speed = state.rotationSpeed;

  // ── Pluto rotation (very slow: ~6.4 Earth days) ──
  pluto.rotation.y += delta * 0.015 * speed;

  // ── Icy shimmer shader time ──
  if (pluto.userData.shader) {
    pluto.userData.shader.uniforms.time.value += delta * speed;
  }

  // ── Atmosphere visibility ──
  atmosphere.visible = state.showAtmosphere;

  // ── Charon orbit (slow, close, tidally locked) ──
  charonGroup.visible = state.showCharon;
  charonOrbitLine.visible = state.showCharon;
  if (state.showCharon) {
    charonAngle += delta * CHARON_ORBIT_SPEED * speed;
    charonGroup.position.x = Math.cos(charonAngle) * CHARON_ORBIT_RADIUS;
    charonGroup.position.z = Math.sin(charonAngle) * CHARON_ORBIT_RADIUS * 0.98;
    charonGroup.position.y = Math.sin(charonAngle * 0.3) * 0.08;
    // Tidally locked — always faces Pluto
    charonGroup.children[0].rotation.y = -charonAngle + Math.PI;
  }

  // ── Starfield parallax rotation + twinkling ──
  for (const layer of starLayers) {
    layer.rotation.y += delta * layer.userData.rotSpeed;
    if (layer.userData.material) {
      layer.userData.material.uniforms.time.value = elapsedTime;
    }
  }

  // ── Nebula slow drift ──
  nebula.rotation.y += delta * 0.0002;
  nebula.rotation.x += delta * 0.0001;

  // ── UTC clock ──
  if (clockEl) {
    const now = new Date();
    clockEl.textContent =
      "UTC " +
      String(now.getUTCHours()).padStart(2, "0") +
      ":" +
      String(now.getUTCMinutes()).padStart(2, "0") +
      ":" +
      String(now.getUTCSeconds()).padStart(2, "0");
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();

// ═════════════════════════════════════════════════════════
//  RESIZE HANDLER
// ═════════════════════════════════════════════════════════

function onWindowResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

window.addEventListener("resize", onWindowResize);

// ═════════════════════════════════════════════════════════
//  UI INTERACTIONS
// ═════════════════════════════════════════════════════════

// ── Pluto Info Panel ──
const plutoBtn = document.getElementById("plutoBtn");
const plutoPanel = document.getElementById("plutoPanel");
const closePanel = document.getElementById("closePanel");

plutoBtn.addEventListener("click", () => {
  plutoPanel.classList.add("visible");
});

closePanel.addEventListener("click", () => {
  plutoPanel.classList.remove("visible");
});

plutoPanel.addEventListener("click", (e) => {
  if (e.target === plutoPanel) {
    plutoPanel.classList.remove("visible");
  }
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    plutoPanel.classList.remove("visible");
  }
});

// ── Control Bar Interactions ──
const toggleCharonBtn = document.getElementById("toggleCharon");
const toggleAtmosphereBtn = document.getElementById("toggleAtmosphere");
const speedSlider = document.getElementById("speedSlider");
const speedValue = document.getElementById("speedValue");

if (toggleCharonBtn) {
  toggleCharonBtn.addEventListener("click", () => {
    state.showCharon = !state.showCharon;
    toggleCharonBtn.classList.toggle("active", state.showCharon);
    toggleCharonBtn.textContent = state.showCharon ? "◉ Charon" : "○ Charon";
  });
}

if (toggleAtmosphereBtn) {
  toggleAtmosphereBtn.addEventListener("click", () => {
    state.showAtmosphere = !state.showAtmosphere;
    toggleAtmosphereBtn.classList.toggle("active", state.showAtmosphere);
    toggleAtmosphereBtn.textContent = state.showAtmosphere ? "◉ Atmosphere" : "○ Atmosphere";
  });
}

if (speedSlider) {
  speedSlider.addEventListener("input", () => {
    state.rotationSpeed = parseFloat(speedSlider.value);
    if (speedValue) speedValue.textContent = state.rotationSpeed.toFixed(1) + "×";
  });
}

// ── Camera Presets ──
const presetBtns = document.querySelectorAll("[data-preset]");
presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const preset = btn.dataset.preset;
    let target;
    switch (preset) {
      case "front":
        target = new THREE.Vector3(0, 0, 14);
        break;
      case "top":
        target = new THREE.Vector3(0, 18, 0.1);
        break;
      case "surface":
        target = new THREE.Vector3(2.5, 0.8, 4);
        break;
      case "heart":
        target = new THREE.Vector3(-1.5, 2, 5.5);
        break;
      default:
        target = new THREE.Vector3(0, 4, 14);
    }
    animateCameraTo(target);
  });
});

function animateCameraTo(targetPos) {
  const start = camera.position.clone();
  const dur = 1500;
  const startTime = Date.now();

  function step() {
    const t = Math.min((Date.now() - startTime) / dur, 1);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(start, targetPos, ease);
    controls.update();
    if (t < 1) requestAnimationFrame(step);
  }
  step();
}
