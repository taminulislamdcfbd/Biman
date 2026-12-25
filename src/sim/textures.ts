import * as THREE from 'three';
import { AIRPORTS } from '../data/airports';
import { latLonToWorld } from './coords';

/** Cached world positions for airports used to flatten terrain around runways */
const AIRPORT_WORLD_CACHE = AIRPORTS.map((a) => {
  const p = latLonToWorld(a.lat, a.lon);
  return {
    icao: a.icao,
    x: p.x,
    z: p.z,
    elevM: a.elevationFt * 0.3048,
    headingRad: (a.runwayHeadingDeg * Math.PI) / 180,
    halfLen: a.runwayLengthM * 0.55 + 420,
    halfWid: 520,
  };
});

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * noise2(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return v;
}

export function getGroundHeight(x: number, z: number): number {
  let h = 4.5 + fbm(x * 0.00018, z * 0.00018) * 10.5;

  // Sylhet rolling emerald tea garden hills (NE)
  if (x > 8000 && z < -6000) {
    const dx = Math.min(1, (x - 8000) / 14000);
    const dz = Math.min(1, (-6000 - z) / 14000);
    const hillFactor = dx * dz;
    h += hillFactor * (90 + fbm(x * 0.00048, z * 0.00048) * 210);
  }

  // Chittagong Hill Tracts (SE)
  if (x > 15000 && z > 8000) {
    const dx = Math.min(1, (x - 15000) / 12000);
    const dz = Math.min(1, (z - 8000) / 16000);
    const hillFactor = dx * dz;
    h += hillFactor * (120 + fbm(x * 0.00044, z * 0.00044) * 360);
  }

  // Northern Saidpur/Rangpur gentle rise
  if (z < -18000) {
    h += Math.min(1, (-18000 - z) / 14000) * 34;
  }

  // Coastal shelf near Cox's Bazar & Bay of Bengal
  if (z > 24000 && x < 17500) {
    const coastFade = Math.min(1, (z - 24000) / 6000);
    h = THREE.MathUtils.lerp(h, -4.5, coastFade);
  }

  // Flatten graded plateaus around all 8 airport runways
  for (let i = 0; i < AIRPORT_WORLD_CACHE.length; i++) {
    const ap = AIRPORT_WORLD_CACHE[i];
    const dx = x - ap.x;
    const dz = z - ap.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < 3600 * 3600) {
      const cosH = Math.cos(ap.headingRad);
      const sinH = Math.sin(ap.headingRad);
      const along = Math.abs(dx * sinH - dz * cosH);
      const cross = Math.abs(dx * cosH + dz * sinH);
      const edgeAlong = Math.max(0, along - ap.halfLen);
      const edgeCross = Math.max(0, cross - ap.halfWid);
      const d = Math.hypot(edgeAlong, edgeCross);
      if (d < 850) {
        const t = d <= 0 ? 1 : 1 - THREE.MathUtils.smoothstep(d, 0, 850);
        h = THREE.MathUtils.lerp(h, ap.elevM, t);
      }
    }
  }

  return Math.max(-5, h);
}

export function getRunwayAt(x: number, z: number): { icao: string; elevM: number; onRunway: boolean; headingDeg: number } | null {
  for (let i = 0; i < AIRPORTS.length; i++) {
    const a = AIRPORTS[i];
    const ap = AIRPORT_WORLD_CACHE[i];
    const dx = x - ap.x;
    const dz = z - ap.z;
    if (dx * dx + dz * dz > 2600 * 2600) continue;
    const cosH = Math.cos(ap.headingRad);
    const sinH = Math.sin(ap.headingRad);
    const along = Math.abs(dx * sinH - dz * cosH);
    const cross = Math.abs(dx * cosH + dz * sinH);
    if (along <= a.runwayLengthM * 0.52 && cross <= a.runwayWidthM * 0.85) {
      return { icao: a.icao, elevM: ap.elevM, onRunway: true, headingDeg: a.runwayHeadingDeg };
    }
    if (along <= a.runwayLengthM * 0.55 + 320 && cross <= 340) {
      return { icao: a.icao, elevM: ap.elevM, onRunway: false, headingDeg: a.runwayHeadingDeg };
    }
  }
  return null;
}

/**
 * High-detail 1024x1024 photographic satellite-style Bangladesh delta texture
 * (natural desaturated greens, silty alluvial plains, tree clusters, roads, ponds, dirt bunds).
 */
export function createTerrainTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Realistic muted satellite base (anti-cartoonish earth tone)
  ctx.fillStyle = '#48593c';
  ctx.fillRect(0, 0, size, size);

  const earthPalette = [
    '#4c5f3f', '#576844', '#405035', '#64724a', '#525f41',
    '#6f744f', '#3c4a31', '#5a6848', '#4e5b3a', '#7c7b59',
  ];
  let seed = 4049;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Large organic agricultural field belts
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 10 + rand() * 58;
    const h = 8 + rand() * 42;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * 0.25);
    ctx.fillStyle = earthPalette[Math.floor(rand() * earthPalette.length)];
    ctx.globalAlpha = 0.5 + rand() * 0.38;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(130, 122, 92, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();

    bCtx.fillStyle = rand() > 0.5 ? '#969696' : '#6c6c6c';
    bCtx.globalAlpha = 0.3;
    bCtx.fillRect(x * 0.5, y * 0.5, w * 0.5, h * 0.5);
  }

  // Rural winding canals & dirt roads
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = '#8b8167';
  for (let i = 0; i < 18; i++) {
    ctx.lineWidth = 1.5 + rand() * 2.2;
    ctx.beginPath();
    let rx = rand() * size;
    let ry = rand() * size;
    ctx.moveTo(rx, ry);
    for (let s = 0; s < 8; s++) {
      rx += (rand() - 0.5) * 140;
      ry += (rand() - 0.5) * 140;
      ctx.lineTo(rx, ry);
    }
    ctx.stroke();
  }

  // Realistic village homestead groves (dark foliage clusters)
  for (let i = 0; i < 420; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 5 + rand() * 14;
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = rand() > 0.4 ? '#2d3f26' : '#35482c';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Tin-roof village speck inside grove
    if (rand() > 0.45) {
      ctx.fillStyle = rand() > 0.5 ? '#9aa3a8' : '#7b8489';
      ctx.fillRect(cx - 1.5, cy - 1, 3, 2);
    }

    bCtx.globalAlpha = 0.45;
    bCtx.fillStyle = '#cfcfcf';
    bCtx.beginPath();
    bCtx.arc(cx * 0.5, cy * 0.5, rad * 0.5, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Natural reflective rural ponds (pukur)
  ctx.globalAlpha = 0.72;
  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? '#314f52' : '#3b5c5b';
    ctx.fillRect(x, y, 5 + rand() * 12, 4 + rand() * 9);
  }

  // Fine high-frequency atmospheric noise so low passes feel photorealistic
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#8d9b77' : '#1f2b19';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(95, 95);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(95, 95);

  return { map, bumpMap };
}

/** Crisp weathered runway asphalt texture with concrete seams, skid marks, grooves & markings */
export function createRunwayTexture(designator: string, maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [numA, numB] = designator.split('/');
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#cfcfcf';
  rCtx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = '#2c3034';
  ctx.fillRect(0, 0, w, h);

  // Asphalt slab longitudinal paving seams & aggregate wear
  let seed = 8219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let x = 0; x < w; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(x, 0, 32, h);
  }
  for (let i = 0; i < 2400; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Heavy rubber tire touchdown deposits at both ends (and smoother roughness for glare!)
  const drawSkids = (yStart: number, yEnd: number) => {
    const grad = ctx.createLinearGradient(0, yStart, 0, yEnd);
    grad.addColorStop(0, 'rgba(10,12,14,0.72)');
    grad.addColorStop(0.55, 'rgba(12,14,16,0.45)');
    grad.addColorStop(1, 'rgba(12,14,16,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(w * 0.24, Math.min(yStart, yEnd), w * 0.52, Math.abs(yEnd - yStart));

    rCtx.fillStyle = 'rgba(140,140,140,0.5)';
    rCtx.fillRect(256 * 0.26, Math.min(yStart, yEnd) * 0.5, 256 * 0.48, Math.abs(yEnd - yStart) * 0.5);
  };
  drawSkids(95, 340);
  drawSkids(h - 95, h - 340);

  // Weathered off-white markings
  ctx.fillStyle = '#dde1e4';
  ctx.fillRect(26, 12, 9, h - 24);
  ctx.fillRect(w - 35, 12, 9, h - 24);

  const drawThreshold = (yPos: number) => {
    const keys = 8;
    const keyW = 24;
    const keyH = 41;
    const totalW = keys * keyW + (keys - 1) * 17;
    let sx = (w - totalW) / 2;
    for (let i = 0; i < keys; i++) {
      if (i === 4) sx += 18;
      ctx.fillRect(sx, yPos, keyW, keyH);
      sx += keyW + 17;
    }
  };
  drawThreshold(24);
  drawThreshold(h - 65);

  // Aiming points
  ctx.fillRect(86, 155, 59, 60);
  ctx.fillRect(w - 145, 155, 59, 60);
  ctx.fillRect(86, h - 215, 59, 60);
  ctx.fillRect(w - 145, h - 215, 59, 60);

  // TDZ bars
  for (let i = 0; i < 3; i++) {
    const y1 = 240 + i * 49;
    ctx.fillRect(108, y1, 18, 26);
    ctx.fillRect(136, y1, 18, 26);
    ctx.fillRect(w - 126, y1, 18, 26);
    ctx.fillRect(w - 154, y1, 18, 26);
    const y2 = h - 266 - i * 49;
    ctx.fillRect(108, y2, 18, 26);
    ctx.fillRect(136, y2, 18, 26);
    ctx.fillRect(w - 126, y2, 18, 26);
    ctx.fillRect(w - 154, y2, 18, 26);
  }

  for (let y = 130; y < h - 130; y += 46) {
    ctx.fillRect(w / 2 - 5.5, y, 11, 27);
  }

  // Runway numbers
  ctx.fillStyle = '#eceff1';
  ctx.font = 'bold 90px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numA ?? '14', w / 2, h - 105);
  ctx.save();
  ctx.translate(w / 2, 105);
  ctx.rotate(Math.PI);
  ctx.fillText(numB ?? '32', 0, 0);
  ctx.restore();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  return { map, roughnessMap };
}

/** Realistic aircraft fuselage skin texture with passenger windows, doors, rivets, and metallic panel seams */
export function createFuselageSkinTexture(
  baseColor: string,
  cheatlineColor: string,
  accentColor: string,
  isMilitary: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // Smooth aerodynamic crown-to-belly ambient lighting gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.16)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(18,24,30,0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Crisp aerospace aluminum/composite panel seams
  ctx.strokeStyle = isMilitary ? 'rgba(0,0,0,0.25)' : 'rgba(55,68,80,0.14)';
  ctx.lineWidth = 1.1;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Subtle rivet rows along longitudinal panel seams
  ctx.fillStyle = isMilitary ? 'rgba(0,0,0,0.18)' : 'rgba(65,78,90,0.14)';
  for (let y = 64; y < h; y += 64) {
    for (let x = 8; x < w; x += 16) {
      ctx.fillRect(x, y - 3, 1.5, 1.5);
      ctx.fillRect(x, y + 2, 1.5, 1.5);
    }
  }

  if (isMilitary) {
    // Subtle weathering & airflow streaks for authentic Air Force finish
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 95; i++) {
      ctx.fillRect((i * 73) % w, (i * 41) % h, 16 + ((i * 19) % 64), 1.8);
    }
    ctx.fillStyle = 'rgba(214, 51, 63, 0.72)';
    ctx.fillRect(w * 0.62, h * 0.45, 28, 28);
    ctx.fillStyle = 'rgba(10, 122, 88, 0.78)';
    ctx.beginPath();
    ctx.arc(w * 0.62 + 14, h * 0.45 + 14, 14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Crisp Bangladesh aviation cheatlines & nose radome rim
    ctx.fillStyle = cheatlineColor;
    ctx.fillRect(0, h * 0.495, w, h * 0.068);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, h * 0.47, w, h * 0.02);

    // Subtle shaded lower belly fairing band
    ctx.fillStyle = 'rgba(18, 28, 36, 0.08)';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    // Passenger entry doors with metallic frames
    [120, 490, 815].forEach((dx) => {
      ctx.strokeStyle = 'rgba(40,52,64,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx, h * 0.36, 22, 54);
      ctx.fillStyle = '#0e1e2c';
      ctx.beginPath();
      ctx.roundRect(dx + 6, h * 0.4, 10, 14, 4);
      ctx.fill();
    });

    // Glossy reflective oval passenger windows along both flanks
    for (let x = 165; x < w - 165; x += 22) {
      if (Math.abs(x - 490) < 28 || Math.abs(x - 815) < 28) continue;
      ctx.fillStyle = '#0b1926';
      ctx.beginPath();
      ctx.roundRect(x, h * 0.405, 9, 14, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(205,228,248,0.42)';
      ctx.fillRect(x + 1, h * 0.405 + 1, 7, 4.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Realistic layered volumetric cloud puff texture */
export function createCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const lobes = [
    [128, 128, 92, 0.72],
    [82, 138, 66, 0.56],
    [174, 136, 68, 0.54],
    [108, 96, 62, 0.5],
    [152, 100, 56, 0.46],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy - r * 0.16, 4, cx, cy, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.55, `rgba(235,240,246,${a * 0.58})`);
    grad.addColorStop(1, 'rgba(218,226,236,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Architectural concrete + reflective curtain wall facade texture */
export function createBuildingFacadeTexture(
  baseColor: string,
  windowColor: string,
  rows: number,
  cols: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rnd = Math.random();
      ctx.fillStyle = rnd > 0.78 ? '#edd7a2' : rnd > 0.45 ? windowColor : '#1c2b36';
      ctx.globalAlpha = rnd > 0.78 ? 0.55 : 0.88;
      ctx.fillRect(c * cw + 4, r * ch + 5, cw - 8, ch - 9);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** High-detail modern glass skyscraper curtain-wall PBR texture + warm night emissive window map */
export function createGlassTowerTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = w;
  ec.height = h;
  const eCtx = ec.getContext('2d')!;

  // Cool architectural tinted glass base
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#5a7f99');
  grad.addColorStop(0.5, '#355670');
  grad.addColorStop(1, '#243c4f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rows = 20;
  const cols = 10;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    // Aluminum floor spandrel band
    ctx.fillStyle = '#8094a3';
    ctx.fillRect(0, r * ch, w, 4.5);

    const floorLit = rand() > 0.32;
    for (let col = 0; col < cols; col++) {
      const rnd = rand();
      const wx = col * cw + 3;
      const wy = r * ch + 5.5;
      const ww = cw - 6;
      const wh = ch - 7;

      // Subtle sky reflection sheen variation per window pane
      ctx.fillStyle =
        rnd > 0.8 ? '#93bad4' : rnd > 0.45 ? '#2b4a62' : '#1b3142';
      ctx.fillRect(wx, wy, ww, wh);

      // Diagonal glass glare highlight
      if (rnd > 0.65) {
        ctx.fillStyle = 'rgba(210, 234, 250, 0.2)';
        ctx.fillRect(wx, wy, ww * 0.35, wh);
      }

      // Warm/cool illuminated office windows for sunset & night skyline glow
      if (floorLit && rnd > 0.48) {
        eCtx.fillStyle = rnd > 0.82 ? '#ffe5ad' : rnd > 0.62 ? '#ffd080' : '#a8d6f5';
        eCtx.globalAlpha = 0.5 + rand() * 0.5;
        eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }
  eCtx.globalAlpha = 1;

  // Vertical mullions
  ctx.fillStyle = 'rgba(22, 34, 46, 0.72)';
  for (let col = 0; col <= cols; col++) {
    ctx.fillRect(col * cw - 1.5, 0, 3, h);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

/** Authentic South Asian / Dhaka residential & mixed-use concrete apartment block facade + night glow */
export function createResidentialFacadeTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = w;
  ec.height = h;
  const eCtx = ec.getContext('2d')!;

  // Clean neutral stucco concrete so instanceColor tints realistic cream, terracotta, sage & grey
  ctx.fillStyle = '#d4d0c8';
  ctx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rows = 10;
  const cols = 6;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    // Horizontal concrete balcony ledge shadow
    ctx.fillStyle = 'rgba(72, 68, 62, 0.35)';
    ctx.fillRect(0, r * ch, w, 5);
    ctx.fillStyle = 'rgba(255, 252, 245, 0.32)';
    ctx.fillRect(0, r * ch + 5, w, 3);

    for (let col = 0; col < cols; col++) {
      const rnd = rand();
      const bx = col * cw + 8;
      const by = r * ch + 11;
      const bw = cw - 16;
      const bh = ch - 18;

      // Recessed balcony / window opening
      ctx.fillStyle = rnd > 0.35 ? '#263038' : '#3a4247';
      ctx.fillRect(bx, by, bw, bh);

      // Subtle window frame / railing line
      ctx.fillStyle = 'rgba(185, 180, 170, 0.65)';
      ctx.fillRect(bx, by + bh * 0.68, bw, 3);

      // Warm lit apartment rooms at night
      if (rnd > 0.56) {
        eCtx.fillStyle = rnd > 0.8 ? '#ffe2a3' : '#ffc875';
        eCtx.globalAlpha = 0.45 + rand() * 0.5;
        eCtx.fillRect(bx + 2, by + 2, bw - 4, bh * 0.65);
      }
    }
  }
  eCtx.globalAlpha = 1;

  // Fine plaster weathering grain
  ctx.fillStyle = 'rgba(0,0,0,0.045)';
  for (let i = 0; i < 1200; i++) {
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

/** Realistic aerial urban street-grid ground map with boulevards, city blocks, parks, rooftops & night streetlights */
export function createCityGroundTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = size;
  ec.height = size;
  const eCtx = ec.getContext('2d')!;

  const ac = document.createElement('canvas');
  ac.width = size;
  ac.height = size;
  const aCtx = ac.getContext('2d')!;

  // Urban concrete/asphalt apron base
  ctx.fillStyle = '#474c48';
  ctx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Smooth circular radial edge fade so cities blend seamlessly into green delta fields
  const radGrad = aCtx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.49);
  radGrad.addColorStop(0, '#ffffff');
  radGrad.addColorStop(0.68, '#d8d8d8');
  radGrad.addColorStop(1, '#000000');
  aCtx.fillStyle = radGrad;
  aCtx.fillRect(0, 0, size, size);

  let seed = 7717;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // City blocks with rooftops & tiny parks
  const step = 32;
  for (let gx = 0; gx < size; gx += step) {
    for (let gy = 0; gy < size; gy += step) {
      const dist = Math.hypot(gx + step / 2 - size / 2, gy + step / 2 - size / 2) / (size / 2);
      if (dist > 0.96) continue;

      const isPark = rand() > 0.84;
      if (isPark) {
        ctx.fillStyle = '#334d2c';
        ctx.fillRect(gx + 3, gy + 3, step - 6, step - 6);
      } else {
        ctx.fillStyle = rand() > 0.5 ? '#595d5a' : '#63615c';
        ctx.fillRect(gx + 3, gy + 3, step - 6, step - 6);
        // Micro low-rise rooftop specks inside block
        for (let b = 0; b < 6; b++) {
          const rx = gx + 4 + rand() * (step - 13);
          const ry = gy + 4 + rand() * (step - 13);
          const rw = 4 + rand() * 6;
          const rh = 4 + rand() * 6;
          const roofPal = ['#8c8982', '#73797d', '#9e8d7e', '#63686c', '#a3a5a1'];
          ctx.fillStyle = roofPal[Math.floor(rand() * roofPal.length)];
          ctx.fillRect(rx, ry, rw, rh);
        }
      }

      // Main asphalt roads
      ctx.fillStyle = '#2d3135';
      ctx.fillRect(gx, gy, step, 3);
      ctx.fillRect(gx, gy, 3, step);

      // Night streetlights along roads & subtle warm urban glow
      if (dist < 0.82) {
        eCtx.fillStyle = '#ffbc6b';
        eCtx.globalAlpha = (1 - dist) * 0.72;
        eCtx.fillRect(gx, gy + 0.5, step, 1.8);
        eCtx.fillRect(gx + 0.5, gy, 1.8, step);
        if (rand() > 0.35) {
          eCtx.fillStyle = '#ffdb99';
          eCtx.globalAlpha = (1 - dist) * 0.45;
          eCtx.fillRect(gx + 6 + rand() * 14, gy + 6 + rand() * 14, 3, 3);
        }
      }
    }
  }
  eCtx.globalAlpha = 1;

  // Major cross-city expressway arteries with yellow dashed centerlines
  [size * 0.25, size * 0.5, size * 0.75].forEach((pos) => {
    ctx.fillStyle = '#23272b';
    ctx.fillRect(0, pos - 4, size, 8);
    ctx.fillRect(pos - 4, 0, 8, size);
    ctx.fillStyle = '#d4b468';
    for (let d = 0; d < size; d += 14) {
      ctx.fillRect(d, pos - 0.6, 6, 1.2);
      ctx.fillRect(pos - 0.6, d, 1.2, 6);
    }
    eCtx.fillStyle = '#ffd27d';
    eCtx.globalAlpha = 0.85;
    eCtx.fillRect(0, pos - 2, size, 4);
    eCtx.fillRect(pos - 2, 0, 4, size);
  });
  eCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  const alphaMap = new THREE.CanvasTexture(ac);

  return { map, emissiveMap, alphaMap };
}

/** Realistic water ripple color + bump normal map for shimmering Bay of Bengal & Padma River */
export function createWaterTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#214d5c';
  ctx.fillRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rw = 8 + Math.random() * 34;
    const light = Math.random() > 0.5;
    ctx.fillStyle = light ? 'rgba(135, 182, 196, 0.14)' : 'rgba(14, 38, 48, 0.16)';
    ctx.fillRect(x, y, rw, 2);

    bCtx.fillStyle = light ? '#ababab' : '#585858';
    bCtx.fillRect(x, y, rw, 2.2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(32, 32);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(32, 32);
  return { map, bumpMap };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
