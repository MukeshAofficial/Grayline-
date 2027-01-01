import * as THREE from 'three';

export interface ProceduralTextureSet {
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  groundCityMap: THREE.CanvasTexture;
  groundForestMap: THREE.CanvasTexture;
  groundSnowMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  sandbagMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  skylineWindowMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  particleSoftMap: THREE.CanvasTexture;
  glintMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function pseudoRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createNoiseGrain(
  baseRgb: [number, number, number],
  variance: number,
  seed: number,
  streakCount = 0,
  cracks = 0
): HTMLCanvasElement {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const rand = pseudoRand(seed);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = (rand() - 0.5) * variance;
      const coarse =
        Math.sin(x * 0.08 + seed) * Math.cos(y * 0.08 + seed * 0.7) * (variance * 0.35);
      data[idx] = Math.max(0, Math.min(255, baseRgb[0] + n + coarse));
      data[idx + 1] = Math.max(0, Math.min(255, baseRgb[1] + n + coarse));
      data[idx + 2] = Math.max(0, Math.min(255, baseRgb[2] + n + coarse));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  if (streakCount > 0) {
    for (let i = 0; i < streakCount; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const len = 18 + rand() * 70;
      ctx.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.08})`;
      ctx.fillRect(sx, sy, 1 + rand() * 3, len);
    }
  }

  if (cracks > 0) {
    ctx.strokeStyle = 'rgba(22, 20, 18, 0.38)';
    for (let i = 0; i < cracks; i++) {
      ctx.lineWidth = 0.8 + rand() * 1.4;
      ctx.beginPath();
      let cx = rand() * size;
      let cy = rand() * size;
      ctx.moveTo(cx, cy);
      const segs = 4 + Math.floor(rand() * 5);
      for (let s = 0; s < segs; s++) {
        cx += (rand() - 0.5) * 34;
        cy += (rand() - 0.5) * 34;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }

  return c;
}

function createConcreteCanvas(seed: number): HTMLCanvasElement {
  const c = createNoiseGrain([138, 134, 126], 28, seed, 24, 6);
  const ctx = c.getContext('2d')!;
  // Subtle panel seams
  ctx.strokeStyle = 'rgba(40,38,34,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 128);
  ctx.strokeRect(0, 128, 256, 128);
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 128);
  ctx.stroke();
  return c;
}

function createBrickCanvas(seed: number): HTMLCanvasElement {
  const size = 256;
  const c = createNoiseGrain([118, 92, 80], 22, seed, 8, 2);
  const ctx = c.getContext('2d')!;
  const rand = pseudoRand(seed + 7);
  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const bx = col * bw + off;
      const by = r * bh;
      const shade = Math.floor((rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${112 + shade}, ${84 + Math.floor(shade * 0.7)}, ${72 + Math.floor(shade * 0.5)})`;
      ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
    }
  }
  ctx.fillStyle = 'rgba(55,50,44,0.3)';
  for (let i = 0; i < 40; i++) {
    ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 20, 6 + rand() * 14);
  }
  return c;
}

function createWoodCanvas(seed: number): HTMLCanvasElement {
  const size = 256;
  const c = createNoiseGrain([112, 84, 56], 20, seed);
  const ctx = c.getContext('2d')!;
  const rand = pseudoRand(seed + 19);
  for (let y = 0; y < size; y += 2) {
    const alpha = 0.04 + rand() * 0.09;
    ctx.fillStyle = rand() > 0.5 ? `rgba(45,30,18,${alpha})` : `rgba(170,136,96,${alpha * 0.7})`;
    ctx.fillRect(0, y, size, 1 + rand() * 2);
  }
  // Plank seams
  ctx.strokeStyle = 'rgba(30,20,12,0.45)';
  ctx.lineWidth = 2;
  for (let x = 64; x < size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  return c;
}

function createBrushedMetalCanvas(seed: number): HTMLCanvasElement {
  const size = 256;
  const c = createNoiseGrain([108, 114, 120], 18, seed);
  const ctx = c.getContext('2d')!;
  const rand = pseudoRand(seed + 31);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle =
      rand() > 0.5 ? `rgba(255,255,255,${0.02 + rand() * 0.04})` : `rgba(0,0,0,${0.03 + rand() * 0.05})`;
    ctx.fillRect(0, rand() * size, size, 1);
  }
  return c;
}

function createSandbagCanvas(seed: number): HTMLCanvasElement {
  const size = 256;
  const c = createNoiseGrain([152, 138, 108], 26, seed);
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = 'rgba(65,55,38,0.32)';
  ctx.lineWidth = 3;
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * 32;
    for (let x = -32; x < size; x += 64) {
      ctx.beginPath();
      ctx.roundRect(x + off + 3, r * 64 + 4, 58, 56, 16);
      ctx.stroke();
    }
  }
  return c;
}

function createRadialTexture(stops: Array<[number, string]>, size = 128): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) {
    g.addColorStop(offset, color);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlintTexture(size = 128): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size);
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, 'rgba(255,255,245,1)');
  g.addColorStop(0.18, 'rgba(255,235,190,0.85)');
  g.addColorStop(0.45, 'rgba(255,205,130,0.25)');
  g.addColorStop(1, 'rgba(255,190,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal & vertical star streaks
  ctx.strokeStyle = 'rgba(255,250,235,0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(4, half);
  ctx.lineTo(size - 4, half);
  ctx.moveTo(half, 14);
  ctx.lineTo(half, size - 14);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltCanvas(seed: number): HTMLCanvasElement {
  const size = 256;
  const c = createNoiseGrain([62, 63, 66], 24, seed, 0, 8);
  const ctx = c.getContext('2d')!;
  const rand = pseudoRand(seed + 13);
  // Darkened tire tracks along left/right lanes
  ctx.fillStyle = 'rgba(26, 27, 29, 0.24)';
  ctx.fillRect(42, 0, 34, size);
  ctx.fillRect(180, 0, 34, size);
  // Dust patches along shoulders
  ctx.fillStyle = 'rgba(132, 122, 108, 0.26)';
  ctx.fillRect(0, 0, 26, size);
  ctx.fillRect(230, 0, 26, size);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 86, 78, 0.16)' : 'rgba(30, 32, 34, 0.16)';
    ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 18, 4 + rand() * 12);
  }
  return c;
}

function createSkylineWindowCanvas(seed: number): HTMLCanvasElement {
  const size = 256;
  const c = createNoiseGrain([84, 80, 76], 18, seed, 14, 0);
  const ctx = c.getContext('2d')!;
  const rand = pseudoRand(seed + 41);
  // Architectural floor ledges
  for (let y = 0; y < size; y += 24) {
    ctx.fillStyle = 'rgba(42, 40, 38, 0.4)';
    ctx.fillRect(0, y, size, 3);
    for (let x = 10; x < size - 14; x += 26) {
      const broken = rand() > 0.65;
      ctx.fillStyle = broken ? 'rgba(24, 26, 29, 0.85)' : 'rgba(64, 72, 80, 0.72)';
      ctx.fillRect(x, y + 7, 16, 12);
    }
  }
  return c;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const concreteMap = finalizeTexture(createConcreteCanvas(11), 2, 2, true, maxAniso);
  const concreteBump = finalizeTexture(createConcreteCanvas(11), 2, 2, false, maxAniso);
  const brickMap = finalizeTexture(createBrickCanvas(22), 2, 2, true, maxAniso);

  const groundCityCanvas = createNoiseGrain([92, 85, 76], 30, 33, 0, 10);
  const gCityCtx = groundCityCanvas.getContext('2d')!;
  const rand = pseudoRand(77);
  for (let i = 0; i < 65; i++) {
    gCityCtx.fillStyle =
      rand() > 0.5 ? 'rgba(62,56,50,0.28)' : 'rgba(128,118,104,0.2)';
    gCityCtx.fillRect(rand() * 256, rand() * 256, 8 + rand() * 28, 8 + rand() * 28);
  }
  const groundCityMap = finalizeTexture(groundCityCanvas, 26, 26, true, maxAniso);

  const groundForestCanvas = createNoiseGrain([68, 82, 54], 34, 44);
  const gForCtx = groundForestCanvas.getContext('2d')!;
  for (let i = 0; i < 90; i++) {
    gForCtx.fillStyle = rand() > 0.45 ? 'rgba(48,62,38,0.28)' : 'rgba(98,84,60,0.22)';
    gForCtx.beginPath();
    gForCtx.arc(rand() * 256, rand() * 256, 4 + rand() * 14, 0, Math.PI * 2);
    gForCtx.fill();
  }
  const groundForestMap = finalizeTexture(groundForestCanvas, 28, 28, true, maxAniso);

  const groundSnowCanvas = createNoiseGrain([210, 220, 230], 24, 55);
  const gSnowCtx = groundSnowCanvas.getContext('2d')!;
  for (let i = 0; i < 45; i++) {
    gSnowCtx.fillStyle = rand() > 0.5 ? 'rgba(160,176,192,0.26)' : 'rgba(242,247,252,0.34)';
    gSnowCtx.beginPath();
    gSnowCtx.ellipse(rand() * 256, rand() * 256, 18 + rand() * 34, 6 + rand() * 14, 0.2, 0, Math.PI * 2);
    gSnowCtx.fill();
  }
  const groundSnowMap = finalizeTexture(groundSnowCanvas, 26, 26, true, maxAniso);

  const groundBump = finalizeTexture(createNoiseGrain([128, 128, 128], 75, 66), 24, 24, false, maxAniso);
  const woodMap = finalizeTexture(createWoodCanvas(77), 1, 1, true, maxAniso);
  const metalMap = finalizeTexture(createBrushedMetalCanvas(88), 1, 1, true, maxAniso);
  const sandbagMap = finalizeTexture(createSandbagCanvas(99), 2, 1, true, maxAniso);
  const asphaltMap = finalizeTexture(createAsphaltCanvas(111), 1, 10, true, maxAniso);
  const skylineWindowMap = finalizeTexture(createSkylineWindowCanvas(121), 2, 4, true, maxAniso);

  const contactShadowMap = createRadialTexture([
    [0, 'rgba(0,0,0,0.52)'],
    [0.55, 'rgba(0,0,0,0.24)'],
    [1, 'rgba(0,0,0,0)'],
  ]);

  const particleSoftMap = createRadialTexture([
    [0, 'rgba(255,255,255,0.95)'],
    [0.45, 'rgba(255,255,255,0.45)'],
    [1, 'rgba(255,255,255,0)'],
  ], 64);

  const glintMap = createGlintTexture(128);

  const all = [
    concreteMap,
    concreteBump,
    brickMap,
    groundCityMap,
    groundForestMap,
    groundSnowMap,
    groundBump,
    woodMap,
    metalMap,
    sandbagMap,
    asphaltMap,
    skylineWindowMap,
    contactShadowMap,
    particleSoftMap,
    glintMap,
  ];

  return {
    concreteMap,
    concreteBump,
    brickMap,
    groundCityMap,
    groundForestMap,
    groundSnowMap,
    groundBump,
    woodMap,
    metalMap,
    sandbagMap,
    asphaltMap,
    skylineWindowMap,
    contactShadowMap,
    particleSoftMap,
    glintMap,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
