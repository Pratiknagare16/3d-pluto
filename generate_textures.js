// ─────────────────────────────────────────────────────────
//  Procedural Texture Generator for Pluto & Charon
//  Generates equirectangular surface maps using canvas
// ─────────────────────────────────────────────────────────
const { createCanvas } = require("canvas");
const fs = require("fs");
const path = require("path");

// Utility: Simple 2D noise (value noise)
function hash(x, y) {
    let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
}

function smoothNoise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x, y, octaves = 6) {
    let val = 0, amp = 0.5, freq = 1;
    for (let i = 0; i < octaves; i++) {
        val += amp * smoothNoise(x * freq, y * freq);
        amp *= 0.5; freq *= 2;
    }
    return val;
}

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerpColor(c1, c2, t) {
    return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// ═══════════════════════════════════════════════════════
//  PLUTO SURFACE TEXTURE
// ═══════════════════════════════════════════════════════
function generatePlutoTexture(w = 2048, h = 1024) {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    const imgData = ctx.createImageData(w, h);
    const d = imgData.data;

    // Color palette
    const iceWhite = [235, 225, 210];   // Nitrogen ice plains
    const icePink = [220, 190, 175];   // Pinkish ice
    const heartBeige = [240, 230, 215];   // Tombaugh Regio heart
    const darkBrown = [85, 60, 45];      // Cthulhu Macula
    const midBrown = [130, 100, 75];    // Transitional terrain
    const craterGray = [155, 140, 130];   // Cratered highlands
    const reddishBrown = [145, 95, 65];     // Reddish tholins
    const paleTan = [200, 185, 165];   // Light terrain

    for (let py = 0; py < h; py++) {
        const lat = (py / h) * Math.PI;  // 0 = north pole, PI = south pole
        const latNorm = py / h;          // 0..1

        for (let px = 0; px < w; px++) {
            const lon = (px / w) * 2 * Math.PI;
            const lonNorm = px / w; // 0..1

            // ── Base terrain noise ──
            const baseNoise = fbm(lonNorm * 8, latNorm * 4, 6);
            const detailNoise = fbm(lonNorm * 20 + 100, latNorm * 10 + 100, 4);

            // ── Tombaugh Regio (heart-shaped bright region) ──
            // Centered approximately at (0.45, 0.45) in lon/lat normalized space
            const heartCx = 0.45, heartCy = 0.48;
            const hdx = (lonNorm - heartCx);
            const hdy = (latNorm - heartCy) * 1.6;

            // Heart shape using parametric approximation
            const heartAngle = Math.atan2(hdy, hdx);
            const heartR = Math.sqrt(hdx * hdx + hdy * hdy);
            const heartShape = 0.12 * (1 + 0.1 * Math.sin(heartAngle * 2));
            // Add the two lobes
            const lobe1x = heartCx - 0.04, lobe1y = heartCy - 0.03;
            const lobe2x = heartCx + 0.04, lobe2y = heartCy - 0.03;
            const d1 = Math.sqrt((lonNorm - lobe1x) ** 2 + ((latNorm - lobe1y) * 1.6) ** 2);
            const d2 = Math.sqrt((lonNorm - lobe2x) ** 2 + ((latNorm - lobe2y) * 1.6) ** 2);
            const heartDist = Math.min(heartR / heartShape, d1 / 0.08, d2 / 0.08);

            let heartMask = 1 - clamp((heartDist - 0.6) / 0.4, 0, 1);
            heartMask = heartMask * heartMask; // sharpen

            // Sputnik Planitia (left lobe - brighter, smoother)
            const sputnikDist = Math.sqrt((lonNorm - 0.41) ** 2 + ((latNorm - 0.50) * 1.8) ** 2);
            const sputnikMask = 1 - clamp((sputnikDist - 0.04) / 0.06, 0, 1);

            // ── Cthulhu Macula (dark equatorial region) ──
            const cthulhuCx = 0.75, cthulhuCy = 0.55;
            const cthulhuDist = Math.sqrt(((lonNorm - cthulhuCx) * 1.2) ** 2 + ((latNorm - cthulhuCy) * 2) ** 2);
            let cthulhuMask = 1 - clamp((cthulhuDist - 0.05) / 0.12, 0, 1);
            cthulhuMask *= (0.7 + 0.3 * fbm(lonNorm * 12, latNorm * 6, 3));

            // ── Polar ice caps ──
            const northPoleMask = clamp(1 - latNorm * 5.5, 0, 1);
            const southPoleMask = clamp((latNorm - 0.85) * 7, 0, 1);
            const polarMask = Math.max(northPoleMask, southPoleMask);

            // ── Compute base color ──
            let color = lerpColor(paleTan, craterGray, baseNoise);

            // Add reddish-brown areas (tholins deposits)
            const tholinNoise = fbm(lonNorm * 6 + 50, latNorm * 3 + 50, 3);
            if (tholinNoise > 0.55) {
                const t = clamp((tholinNoise - 0.55) / 0.2, 0, 1);
                color = lerpColor(color, reddishBrown, t * 0.6);
            }

            // Apply Cthulhu Macula (dark)
            color = lerpColor(color, darkBrown, cthulhuMask * 0.85);

            // Apply Heart (Tombaugh Regio)
            const heartColor = lerpColor(heartBeige, iceWhite, detailNoise * 0.3);
            color = lerpColor(color, heartColor, heartMask * 0.9);

            // Sputnik Planitia is extra bright/smooth
            color = lerpColor(color, iceWhite, sputnikMask * 0.7);

            // Pinkish regions scattered
            const pinkNoise = fbm(lonNorm * 10 + 200, latNorm * 5 + 200, 3);
            if (pinkNoise > 0.6) {
                const pt = clamp((pinkNoise - 0.6) / 0.15, 0, 1);
                color = lerpColor(color, icePink, pt * 0.35);
            }

            // Polar ice
            const poleColor = lerpColor(iceWhite, [245, 240, 235], detailNoise);
            color = lerpColor(color, poleColor, polarMask * 0.6);

            // ── Craters ──
            const craterNoise = fbm(lonNorm * 30 + 300, latNorm * 15 + 300, 3);
            if (craterNoise > 0.72 && heartMask < 0.3) {
                color[0] *= 0.85; color[1] *= 0.83; color[2] *= 0.82;
            }

            // ── Detail noise for texture ──
            const microDetail = fbm(lonNorm * 50, latNorm * 25, 2) * 15 - 7;
            color[0] = clamp(color[0] + microDetail, 0, 255);
            color[1] = clamp(color[1] + microDetail, 0, 255);
            color[2] = clamp(color[2] + microDetail, 0, 255);

            const idx = (py * w + px) * 4;
            d[idx] = Math.round(color[0]);
            d[idx + 1] = Math.round(color[1]);
            d[idx + 2] = Math.round(color[2]);
            d[idx + 3] = 255;
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
}

// ═══════════════════════════════════════════════════════
//  CHARON SURFACE TEXTURE
// ═══════════════════════════════════════════════════════
function generateCharonTexture(w = 1024, h = 512) {
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext("2d");
    const imgData = ctx.createImageData(w, h);
    const d = imgData.data;

    const baseGray = [138, 132, 128];
    const darkGray = [95, 90, 85];
    const lightGray = [165, 158, 152];
    const mordorBrown = [110, 85, 72];  // Mordor Macula (dark polar cap)

    for (let py = 0; py < h; py++) {
        const latNorm = py / h;
        for (let px = 0; px < w; px++) {
            const lonNorm = px / w;

            const baseNoise = fbm(lonNorm * 8, latNorm * 4, 5);
            const detail = fbm(lonNorm * 20 + 500, latNorm * 10 + 500, 3);

            let color = lerpColor(baseGray, lightGray, baseNoise * 0.5);
            color = lerpColor(color, darkGray, detail * 0.3);

            // Mordor Macula (dark reddish-brown north pole)
            const mordorMask = clamp(1 - latNorm * 4.5, 0, 1);
            color = lerpColor(color, mordorBrown, mordorMask * 0.7);

            // Craters
            const craterNoise = fbm(lonNorm * 25 + 700, latNorm * 12 + 700, 3);
            if (craterNoise > 0.68) {
                color[0] *= 0.82; color[1] *= 0.80; color[2] *= 0.79;
            }
            // Crater rims (bright)
            if (craterNoise > 0.65 && craterNoise < 0.68) {
                color[0] = clamp(color[0] * 1.15, 0, 255);
                color[1] = clamp(color[1] * 1.12, 0, 255);
                color[2] = clamp(color[2] * 1.10, 0, 255);
            }

            // Canyon system (Serenity Chasma analog)
            const canyonY = 0.55 + 0.03 * Math.sin(lonNorm * 12);
            const canyonDist = Math.abs(latNorm - canyonY);
            if (canyonDist < 0.015) {
                const t = 1 - canyonDist / 0.015;
                color = lerpColor(color, darkGray, t * 0.5);
            }

            // Micro detail
            const micro = fbm(lonNorm * 40, latNorm * 20, 2) * 12 - 6;
            color[0] = clamp(color[0] + micro, 0, 255);
            color[1] = clamp(color[1] + micro, 0, 255);
            color[2] = clamp(color[2] + micro, 0, 255);

            const idx = (py * w + px) * 4;
            d[idx] = Math.round(color[0]);
            d[idx + 1] = Math.round(color[1]);
            d[idx + 2] = Math.round(color[2]);
            d[idx + 3] = 255;
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
}

// ═══════════════════════════════════════════════════════
//  Main — Generate and save
// ═══════════════════════════════════════════════════════
const outDir = path.join(__dirname, "textures", "pluto");
fs.mkdirSync(outDir, { recursive: true });

console.log("Generating Pluto surface texture (2048×1024)...");
const plutoCanvas = generatePlutoTexture(2048, 1024);
const plutoOutPath = path.join(outDir, "pluto_surface.jpg");
const plutoBuf = plutoCanvas.toBuffer("image/jpeg", { quality: 0.92 });
fs.writeFileSync(plutoOutPath, plutoBuf);
console.log(`  → Saved: ${plutoOutPath}`);

console.log("Generating Charon surface texture (1024×512)...");
const charonCanvas = generateCharonTexture(1024, 512);
const charonOutPath = path.join(outDir, "charon_surface.jpg");
const charonBuf = charonCanvas.toBuffer("image/jpeg", { quality: 0.92 });
fs.writeFileSync(charonOutPath, charonBuf);
console.log(`  → Saved: ${charonOutPath}`);

console.log("Done!");
