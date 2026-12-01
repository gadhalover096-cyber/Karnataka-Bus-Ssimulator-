import * as THREE from 'three';
import { BusId, TimeOfDay, WeatherMode } from '../types/game';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  wrapS: THREE.Wrapping = THREE.ClampToEdgeWrapping,
  wrapT: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper for crisp reproducible textures
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface RoadTextureBundle {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export function createRoadTextureSet(maxAnisotropy: number): RoadTextureBundle {
  const rand = seededRandom(4286);

  // 1. High-res Albedo Map (1024x1024)
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Base aged Indian highway bitumen
  ctx.fillStyle = '#282c34';
  ctx.fillRect(0, 0, 1024, 1024);

  // Shoulder dust / wear gradient along outer margins
  const dustL = ctx.createLinearGradient(0, 0, 72, 0);
  dustL.addColorStop(0, 'rgba(118, 95, 72, 0.45)');
  dustL.addColorStop(1, 'rgba(118, 95, 72, 0)');
  ctx.fillStyle = dustL;
  ctx.fillRect(0, 0, 72, 1024);

  const dustR = ctx.createLinearGradient(952, 0, 1024, 0);
  dustR.addColorStop(0, 'rgba(118, 95, 72, 0)');
  dustR.addColorStop(1, 'rgba(118, 95, 72, 0.45)');
  ctx.fillStyle = dustR;
  ctx.fillRect(952, 0, 72, 1024);

  // Darker rubberized tire tracks in left & right lanes
  [185, 345, 675, 835].forEach((tx) => {
    const g = ctx.createLinearGradient(tx - 65, 0, tx + 65, 0);
    g.addColorStop(0, 'rgba(14, 17, 22, 0)');
    g.addColorStop(0.5, 'rgba(14, 17, 22, 0.34)');
    g.addColorStop(1, 'rgba(14, 17, 22, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(tx - 65, 0, 130, 1024);
  });

  // Repaired bitumen patches (authentic Indian highway patching)
  const patches = [
    { x: 160, y: 180, w: 140, h: 95 },
    { x: 640, y: 540, w: 175, h: 120 },
    { x: 260, y: 780, w: 120, h: 80 },
  ];
  patches.forEach((p) => {
    ctx.fillStyle = 'rgba(20, 22, 28, 0.65)';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(12, 13, 16, 0.85)';
    ctx.lineWidth = 4;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  });

  // Asphalt mineral aggregate speckles
  for (let i = 0; i < 16000; i++) {
    const x = rand() * 1024;
    const y = rand() * 1024;
    const shade = 30 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Tar-sealed asphalt cracks
  ctx.strokeStyle = 'rgba(10, 11, 14, 0.85)';
  ctx.lineWidth = 2.5;
  for (let c = 0; c < 11; c++) {
    let cx = 80 + rand() * 860;
    let cy = rand() * 1024;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let seg = 0; seg < 6; seg++) {
      cx += (rand() - 0.5) * 44;
      cy += (rand() - 0.3) * 38;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Crisp Edge Shoulder Lines (Continuous White IRC Highway Marking)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.fillRect(46, 0, 16, 1024);
  ctx.fillRect(962, 0, 16, 1024);

  // Subtle shoulder cat-eye / edge rumble ticks
  ctx.fillStyle = '#e2e8f0';
  for (let y = 0; y < 1024; y += 128) {
    ctx.fillRect(18, y, 16, 56);
    ctx.fillRect(990, y, 16, 56);
  }

  // Center Line: Double Amber/Yellow Broken-Solid Highway Divider Line
  ctx.fillStyle = '#eab308';
  ctx.fillRect(496, 0, 11, 1024);
  ctx.fillStyle = 'rgba(234, 179, 8, 0.88)';
  for (let y = 24; y < 1024; y += 170) {
    ctx.fillRect(517, y, 11, 98);
  }

  // Lane divider dashes (2 lanes per direction)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  for (let y = 32; y < 1024; y += 256) {
    ctx.fillRect(268, y, 10, 112);
    ctx.fillRect(746, y, 10, 112);
  }

  const map = finalizeColorTexture(canvas, maxAnisotropy);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;

  // 2. Normal Map (512x512, tangent space)
  const nCanvas = document.createElement('canvas');
  nCanvas.width = 512;
  nCanvas.height = 512;
  const nCtx = nCanvas.getContext('2d')!;
  const imgData = nCtx.createImageData(512, 512);
  const data = imgData.data;
  const nRand = seededRandom(7711);

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const idx = (y * 512 + x) * 4;
      const nx = 128 + Math.floor((nRand() - 0.5) * 34);
      const ny = 128 + Math.floor((nRand() - 0.5) * 34);
      data[idx] = nx;
      data[idx + 1] = ny;
      data[idx + 2] = 245;
      data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(imgData, 0, 0);

  // Subtle recessed grooves along patch outlines & cracks
  nCtx.strokeStyle = 'rgb(110, 110, 220)';
  nCtx.lineWidth = 2;
  patches.forEach((p) => {
    nCtx.strokeRect(p.x * 0.5, p.y * 0.5, p.w * 0.5, p.h * 0.5);
  });

  const normalMap = finalizeDataTexture(nCanvas, maxAnisotropy);

  // 3. Roughness Map (512x512, grayscale: darker = glossier wet puddles/tire tracks)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(218, 218, 218)';
  rCtx.fillRect(0, 0, 512, 512);

  // Tire wheel tracks slightly polished (lower roughness)
  [92, 172, 338, 418].forEach((tx) => {
    const g = rCtx.createLinearGradient(tx - 28, 0, tx + 28, 0);
    g.addColorStop(0, 'rgba(145,145,145,0)');
    g.addColorStop(0.5, 'rgba(145,145,145,0.65)');
    g.addColorStop(1, 'rgba(145,145,145,0)');
    rCtx.fillStyle = g;
    rCtx.fillRect(tx - 28, 0, 56, 512);
  });

  // Puddle patches for dynamic wet-asphalt rain reflections
  const puddleSpots = [
    [130, 110, 48, 72],
    [360, 260, 54, 88],
    [180, 410, 42, 66],
    [390, 80, 38, 52],
  ];
  puddleSpots.forEach(([px, py, rx, ry]) => {
    const pg = rCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    pg.addColorStop(0, 'rgba(55, 55, 55, 0.85)');
    pg.addColorStop(0.7, 'rgba(95, 95, 95, 0.5)');
    pg.addColorStop(1, 'rgba(218, 218, 218, 0)');
    rCtx.fillStyle = pg;
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, ry, 0.2, 0, Math.PI * 2);
    rCtx.fill();
  });

  const roughnessMap = finalizeDataTexture(rCanvas, maxAnisotropy);

  // 4. Ambient Occlusion Map (512x512, crevices, wheel ruts, kerb shoulders & patches)
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 512;
  aoCanvas.height = 512;
  const aoCtx = aoCanvas.getContext('2d')!;
  aoCtx.fillStyle = 'rgb(245, 245, 245)';
  aoCtx.fillRect(0, 0, 512, 512);

  // Edge kerb shadow occlusion
  const aoL = aoCtx.createLinearGradient(0, 0, 48, 0);
  aoL.addColorStop(0, 'rgb(148, 148, 148)');
  aoL.addColorStop(1, 'rgb(245, 245, 245)');
  aoCtx.fillStyle = aoL;
  aoCtx.fillRect(0, 0, 48, 512);

  const aoR = aoCtx.createLinearGradient(464, 0, 512, 0);
  aoR.addColorStop(0, 'rgb(245, 245, 245)');
  aoR.addColorStop(1, 'rgb(148, 148, 148)');
  aoCtx.fillStyle = aoR;
  aoCtx.fillRect(464, 0, 48, 512);

  // Subtle occlusion in worn tire paths & patch outlines
  [92, 172, 338, 418].forEach((tx) => {
    const g = aoCtx.createLinearGradient(tx - 24, 0, tx + 24, 0);
    g.addColorStop(0, 'rgba(210, 210, 210, 0)');
    g.addColorStop(0.5, 'rgba(182, 182, 182, 0.55)');
    g.addColorStop(1, 'rgba(210, 210, 210, 0)');
    aoCtx.fillStyle = g;
    aoCtx.fillRect(tx - 24, 0, 48, 512);
  });
  aoCtx.strokeStyle = 'rgb(145, 145, 145)';
  aoCtx.lineWidth = 3;
  patches.forEach((p) => {
    aoCtx.strokeRect(p.x * 0.5, p.y * 0.5, p.w * 0.5, p.h * 0.5);
  });
  const aoMap = finalizeDataTexture(aoCanvas, maxAnisotropy);

  return { map, normalMap, roughnessMap, aoMap };
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return createRoadTextureSet(maxAnisotropy).map;
}

export function createUrbanFacadeTextures(
  maxAnisotropy: number,
  style: 'glass' | 'concrete'
): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const rand = seededRandom(style === 'glass' ? 3141 : 2718);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = 512;
  eCanvas.height = 512;
  const eCtx = eCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;

  if (style === 'glass') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 512);
    rCtx.fillStyle = 'rgb(110, 110, 110)';
    rCtx.fillRect(0, 0, 512, 512);
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle plaster grain
    for (let i = 0; i < 3200; i++) {
      const shade = 185 + Math.floor(rand() * 35);
      ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      ctx.fillRect(rand() * 512, rand() * 512, 3, 2);
    }
    rCtx.fillStyle = 'rgb(220, 220, 220)';
    rCtx.fillRect(0, 0, 512, 512);
  }

  const cols = 8;
  const rows = 12;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + 5;
      const y = r * cellH + 5;
      const w = cellW - 10;
      const h = cellH - 10;

      // Architectural window pane tint
      const litRoll = rand();
      const skyTint = rand();
      if (style === 'glass') {
        const bGrad = ctx.createLinearGradient(x, y, x, y + h);
        bGrad.addColorStop(0, skyTint > 0.5 ? '#1e40af' : '#0f3460');
        bGrad.addColorStop(1, '#0b1730');
        ctx.fillStyle = bGrad;
        ctx.fillRect(x, y, w, h);
        rCtx.fillStyle = 'rgb(22, 22, 22)';
        rCtx.fillRect(x, y, w, h);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
        rCtx.fillStyle = 'rgb(34, 34, 34)';
        rCtx.fillRect(x, y, w, h);
      }

      // Warm interior room glow for night-time emissive illumination
      if (litRoll > 0.42) {
        const warm = litRoll > 0.72 ? '#fef08a' : litRoll > 0.55 ? '#fed7aa' : '#bae6fd';
        eCtx.fillStyle = warm;
        eCtx.fillRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
    // Concrete floor slab band
    if (style === 'glass') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, r * cellH, 512, 4);
    } else {
      ctx.fillStyle = 'rgba(71, 85, 105, 0.35)';
      ctx.fillRect(0, r * cellH, 512, 3);
    }
  }

  return {
    map: finalizeColorTexture(canvas, maxAnisotropy, 1, 2),
    emissiveMap: finalizeColorTexture(eCanvas, maxAnisotropy, 1, 2),
    roughnessMap: finalizeDataTexture(rCanvas, maxAnisotropy, THREE.RepeatWrapping, THREE.RepeatWrapping),
  };
}

export function createVillageHouseTextures(maxAnisotropy: number): {
  wallMap: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
} {
  const rand = seededRandom(5512);
  // 1. Karnataka Plaster & Stone Plinth Wall with Shuttered Windows
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 512;
  wCanvas.height = 256;
  const wCtx = wCanvas.getContext('2d')!;
  wCtx.fillStyle = '#f3e7cf';
  wCtx.fillRect(0, 0, 512, 256);

  // Red laterite stone foundation plinth
  wCtx.fillStyle = '#7c4532';
  wCtx.fillRect(0, 206, 512, 50);
  wCtx.fillStyle = '#5c3122';
  for (let x = 0; x < 512; x += 32) {
    wCtx.strokeRect(x, 206, 32, 25);
    wCtx.strokeRect(x + 16, 231, 32, 25);
  }

  // Painted wooden windows + center doorway
  [76, 366].forEach((wx) => {
    wCtx.fillStyle = '#1e3a8a';
    wCtx.fillRect(wx, 72, 68, 84);
    wCtx.fillStyle = '#0f172a';
    wCtx.fillRect(wx + 8, 80, 52, 68);
    wCtx.strokeStyle = '#92400e';
    wCtx.lineWidth = 4;
    wCtx.strokeRect(wx, 72, 68, 84);
  });
  // Carved wooden entrance door
  wCtx.fillStyle = '#78350f';
  wCtx.fillRect(224, 90, 64, 116);
  wCtx.strokeStyle = '#451a03';
  wCtx.lineWidth = 4;
  wCtx.strokeRect(226, 92, 60, 114);

  // Subtle plaster weathering
  for (let i = 0; i < 1600; i++) {
    wCtx.fillStyle = rand() < 0.5 ? 'rgba(120,85,55,0.08)' : 'rgba(255,255,255,0.08)';
    wCtx.fillRect(rand() * 512, rand() * 204, 3, 2);
  }

  // 2. Scalloped Mangalore Terracotta Roof Tiles
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#9a3412';
  rCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 24) {
      const tone = Math.floor((rand() - 0.5) * 28);
      rCtx.fillStyle = `rgb(${168 + tone}, ${68 + Math.floor(tone * 0.5)}, ${34 + Math.floor(tone * 0.3)})`;
      rCtx.fillRect(x + 1, y + 1, 22, 28);
      rCtx.fillStyle = 'rgba(40, 12, 5, 0.38)';
      rCtx.fillRect(x, y + 27, 24, 5);
    }
  }

  return {
    wallMap: finalizeColorTexture(wCanvas, maxAnisotropy),
    roofMap: finalizeColorTexture(rCanvas, maxAnisotropy, 3, 2),
  };
}

export function createGrassFarmNormalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const nCanvas = document.createElement('canvas');
  nCanvas.width = 256;
  nCanvas.height = 256;
  const nCtx = nCanvas.getContext('2d')!;
  const img = nCtx.createImageData(256, 256);
  const rand = seededRandom(6123);
  for (let y = 0; y < 256; y++) {
    const furrow = Math.sin((y / 256) * Math.PI * 16) * 20;
    for (let x = 0; x < 256; x++) {
      const idx = (y * 256 + x) * 4;
      img.data[idx] = 128 + Math.floor((rand() - 0.5) * 30);
      img.data[idx + 1] = 128 + Math.floor(furrow + (rand() - 0.5) * 26);
      img.data[idx + 2] = 240;
      img.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(img, 0, 0);
  const nTex = finalizeDataTexture(nCanvas, maxAnisotropy, THREE.RepeatWrapping, THREE.RepeatWrapping);
  nTex.repeat.set(44, 44);
  return nTex;
}

export function createShoulderTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(901);

  // Concrete kerb & drainage strip near road + Karnataka red laterite gravel shoulder
  ctx.fillStyle = '#6b5344';
  ctx.fillRect(0, 0, 256, 256);

  // Concrete gutter strip along inner edge
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 46, 256);
  ctx.fillStyle = '#6b7280';
  ctx.fillRect(42, 0, 6, 256);

  for (let i = 0; i < 2400; i++) {
    const x = 48 + rand() * 208;
    const y = rand() * 256;
    const v = rand();
    ctx.fillStyle =
      v < 0.35
        ? 'rgba(138, 86, 56, 0.55)'
        : v < 0.7
          ? 'rgba(82, 64, 52, 0.45)'
          : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(x, y, 2 + rand() * 2, 2 + rand() * 2);
  }

  const tex = finalizeColorTexture(canvas, maxAnisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createGrassFarmTexture(maxAnisotropy: number, biome: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(biome.length * 131 + 19);

  if (biome === 'coastal_ghat') {
    ctx.fillStyle = '#254220';
  } else if (biome === 'expressway') {
    ctx.fillStyle = '#365124';
  } else {
    ctx.fillStyle = '#2e5120';
  }
  ctx.fillRect(0, 0, 512, 512);

  // Farmland patchwork, lush foliage clumps & red Karnataka laterite soil
  for (let i = 0; i < 48; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 28 + rand() * 96;
    const h = 28 + rand() * 96;
    const pick = rand();
    ctx.fillStyle =
      pick < 0.18
        ? 'rgba(116, 63, 38, 0.28)'
        : pick < 0.56
          ? 'rgba(68, 114, 42, 0.26)'
          : 'rgba(28, 56, 22, 0.28)';
    ctx.fillRect(x, y, w, h);
  }

  for (let i = 0; i < 5500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(86,138,50,0.22)' : 'rgba(22,40,16,0.24)';
    ctx.fillRect(x, y, 2, 3);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 44, 44);
}

export function createTireTextureSet(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#15171a';
  ctx.fillRect(0, 0, 256, 256);

  // Circumferential highway bus tire ribs & chevron sipes
  ctx.fillStyle = '#0c0d0f';
  for (let x = 28; x < 240; x += 50) {
    ctx.fillRect(x, 0, 12, 256);
  }
  for (let y = 0; y < 256; y += 24) {
    ctx.fillRect(10, y, 236, 7);
  }

  const map = finalizeColorTexture(canvas, maxAnisotropy);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 5);

  const nCanvas = document.createElement('canvas');
  nCanvas.width = 256;
  nCanvas.height = 256;
  const nCtx = nCanvas.getContext('2d')!;
  nCtx.fillStyle = 'rgb(128, 128, 255)';
  nCtx.fillRect(0, 0, 256, 256);
  nCtx.fillStyle = 'rgb(128, 86, 200)';
  for (let x = 28; x < 240; x += 50) {
    nCtx.fillRect(x, 0, 12, 256);
  }
  for (let y = 0; y < 256; y += 24) {
    nCtx.fillRect(10, y, 236, 7);
  }
  const normalMap = finalizeDataTexture(nCanvas, maxAnisotropy, THREE.RepeatWrapping, THREE.RepeatWrapping);
  normalMap.repeat.set(1, 5);

  return { map, normalMap };
}

export function createEngineLouverTexture(maxAnisotropy: number, baseColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 192);

  // Panel door border seam
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 172);

  // Horizontal cooling grille louvers
  for (let y = 30; y < 146; y += 14) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(28, y, 200, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(28, y + 7, 200, 2);
  }

  // Twin chrome T-latches
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(104, 156, 14, 16);
  ctx.fillRect(138, 156, 14, 16);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createJerseyBarrierTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 256, 128);

  // Yellow & black reflective highway divider top hazard stripes
  for (let x = 0; x < 256; x += 64) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x, 0, 32, 34);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(x + 32, 0, 32, 34);
  }

  // Weathering grime at base
  const g = ctx.createLinearGradient(0, 75, 0, 128);
  g.addColorStop(0, 'rgba(30, 41, 59, 0)');
  g.addColorStop(1, 'rgba(30, 41, 59, 0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 75, 256, 53);

  const tex = finalizeColorTexture(canvas, maxAnisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createSkyDomeTexture(timeOfDay: TimeOfDay, weather: WeatherMode): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  const isStorm = weather === 'thunderstorm';
  const isHeavyRain = weather === 'heavy_rain';
  const isLightRain = weather === 'light_rain';
  const isRain = isStorm || isHeavyRain || isLightRain;
  const isFog = weather === 'morning_fog' || weather === 'mountain_fog';
  const isCloudy = weather === 'cloudy';

  if (timeOfDay === 'night') {
    if (isStorm) {
      grad.addColorStop(0, '#02040a');
      grad.addColorStop(0.55, '#0b1020');
      grad.addColorStop(1, '#111827');
    } else {
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.45, '#071127');
      grad.addColorStop(0.76, '#122140');
      grad.addColorStop(1, '#091121');
    }
  } else if (timeOfDay === 'sunrise') {
    if (isRain || isStorm) {
      grad.addColorStop(0, '#334155');
      grad.addColorStop(0.58, '#6b5b73');
      grad.addColorStop(1, '#9a7b78');
    } else {
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.36, '#6366f1');
      grad.addColorStop(0.64, '#f472b6');
      grad.addColorStop(0.84, '#fb923c');
      grad.addColorStop(1, '#fde68a');
    }
  } else if (timeOfDay === 'evening') {
    if (isRain) {
      grad.addColorStop(0, '#2b384c');
      grad.addColorStop(0.55, '#596378');
      grad.addColorStop(1, '#7a757e');
    } else {
      grad.addColorStop(0, '#0c4a6e');
      grad.addColorStop(0.42, '#0284c7');
      grad.addColorStop(0.75, '#f59e0b');
      grad.addColorStop(1, '#fde047');
    }
  } else if (timeOfDay === 'sunset') {
    if (isRain) {
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.52, '#4c465e');
      grad.addColorStop(1, '#6e5662');
    } else {
      grad.addColorStop(0, '#172554');
      grad.addColorStop(0.34, '#6d28d9');
      grad.addColorStop(0.62, '#ea580c');
      grad.addColorStop(0.84, '#fb923c');
      grad.addColorStop(1, '#fed7aa');
    }
  } else if (isStorm) {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.52, '#334155');
    grad.addColorStop(1, '#475569');
  } else if (isHeavyRain) {
    grad.addColorStop(0, '#334155');
    grad.addColorStop(0.55, '#526378');
    grad.addColorStop(1, '#64748b');
  } else if (isLightRain || isCloudy) {
    grad.addColorStop(0, '#475569');
    grad.addColorStop(0.48, '#778da3');
    grad.addColorStop(1, '#94a3b8');
  } else if (isFog) {
    grad.addColorStop(0, weather === 'morning_fog' ? '#cbd5e1' : '#94a3b8');
    grad.addColorStop(0.55, weather === 'morning_fog' ? '#e2e8f0' : '#cbd5e1');
    grad.addColorStop(1, '#dbe4ee');
  } else if (timeOfDay === 'morning') {
    grad.addColorStop(0, '#0369a1');
    grad.addColorStop(0.44, '#38bdf8');
    grad.addColorStop(0.78, '#bae6fd');
    grad.addColorStop(1, '#fef9c3');
  } else {
    // Afternoon
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.4, '#38bdf8');
    grad.addColorStop(0.76, '#7dd3fc');
    grad.addColorStop(1, '#bae6fd');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle multi-magnitude night starfield on clear/cloudy nights
  if (timeOfDay === 'night' && !isRain && !isFog) {
    const rand = seededRandom(889);
    for (let i = 0; i < 240; i++) {
      const sx = rand() * 256;
      const sy = rand() * 265;
      const a = 0.28 + rand() * 0.72;
      const sz = rand() > 0.88 ? 2 : 1;
      ctx.fillStyle = `rgba(248, 250, 252, ${a.toFixed(2)})`;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBusLiveryTexture(busId: BusId, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  if (busId === 'ksrtc_ordinary') {
    // Classic KSRTC Red & Cream Karnataka Sarige
    ctx.fillStyle = '#f6f0e2';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#c81e1e';
    ctx.fillRect(0, 174, 1024, 210);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, 1024, 38);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 160, 1024, 16);
    ctx.fillRect(0, 298, 1024, 9);

    ctx.fillStyle = '#f6f0e2';
    ctx.beginPath();
    ctx.moveTo(760, 174);
    ctx.lineTo(835, 174);
    ctx.lineTo(745, 384);
    ctx.lineTo(680, 384);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('K S R T C', 120, 238);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('ಕರ್ನಾಟಕ ಸಾರಿಗೆ  ·  KARNATAKA SARIGE', 120, 276);
  } else if (busId === 'ksrtc_rajahamsa') {
    // KSRTC Rajahamsa Executive Deluxe
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 170, 1024, 214);

    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.moveTo(0, 168);
    ctx.bezierCurveTo(340, 130, 680, 215, 1024, 155);
    ctx.lineTo(1024, 222);
    ctx.bezierCurveTo(680, 278, 340, 195, 0, 226);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 168);
    ctx.bezierCurveTo(340, 130, 680, 215, 1024, 155);
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 40px "Chakra Petch", sans-serif';
    ctx.fillText('RAJAHAMSA EXECUTIVE', 115, 256);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('KSRTC  ·  ರಾಜಹಂಸ ಡಿಲಕ್ಸ್', 115, 294);
  } else if (busId === 'ksrtc_airavat_volvo') {
    // KSRTC Airavat Volvo Club Class
    const grad = ctx.createLinearGradient(0, 0, 0, 384);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.65, '#e2e8f0');
    grad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 384);

    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.moveTo(0, 230);
    ctx.bezierCurveTo(320, 190, 620, 290, 1024, 210);
    ctx.lineTo(1024, 384);
    ctx.lineTo(0, 384);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 226);
    ctx.bezierCurveTo(320, 186, 620, 286, 1024, 206);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 38px "Chakra Petch", sans-serif';
    ctx.fillText('KSRTC AIRAVAT CLUB CLASS', 105, 218);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ಐರಾವತ  ·  VOLVO B11R MULTI-AXLE', 105, 328);
  } else if (busId === 'nwkrtc_express') {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#881337';
    ctx.fillRect(0, 165, 1024, 219);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 148, 1024, 22);
    ctx.fillRect(0, 0, 1024, 34);

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(680, 165);
    ctx.lineTo(800, 165);
    ctx.lineTo(680, 384);
    ctx.lineTo(575, 384);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 40px "Chakra Petch", sans-serif';
    ctx.fillText('N W K R T C  EXPRESS', 115, 236);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ವಾಯವ್ಯ ಕರ್ನಾಟಕ ಸಾರಿಗೆ  ·  HUBBALLI - BELAGAVI', 115, 276);
  } else if (busId === 'nwkrtc_ordinary') {
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(0, 175, 1024, 140);
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 315, 1024, 69);
    ctx.fillRect(0, 0, 1024, 34);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 164, 1024, 12);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('NWKRTC ORDINARY', 120, 240);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ವಾಯವ್ಯ ಗ್ರಾಮೀಣ ಸಾರಿಗೆ  ·  NORTH KARNATAKA', 120, 276);
  } else if (busId === 'kkrtc_express') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 170, 1024, 214);
    ctx.fillStyle = '#115e59';
    ctx.fillRect(0, 0, 1024, 36);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 158, 1024, 16);

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(740, 170);
    ctx.lineTo(840, 170);
    ctx.lineTo(750, 384);
    ctx.lineTo(660, 384);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 40px "Chakra Petch", sans-serif';
    ctx.fillText('K K R T C  EXPRESS', 115, 238);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ಕಲ್ಯಾಣ ಕರ್ನಾಟಕ  ·  KALYANA RATHA', 115, 278);
  } else if (busId === 'kkrtc_ordinary') {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#881337';
    ctx.fillRect(0, 172, 1024, 145);
    ctx.fillStyle = '#4c0519';
    ctx.fillRect(0, 317, 1024, 67);
    ctx.fillRect(0, 0, 1024, 34);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(0, 160, 1024, 14);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('KKRTC ORDINARY', 120, 238);
    ctx.fillStyle = '#fed7aa';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ಕಲ್ಯಾಣ ಕರ್ನಾಟಕ ಸಾರಿಗೆ  ·  KALABURAGI - BALLARI', 120, 274);
  } else if (busId === 'bmtc_city') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 162, 1024, 172);
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 334, 1024, 50);
    ctx.fillRect(0, 0, 1024, 34);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 150, 1024, 14);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Chakra Petch", sans-serif';
    ctx.fillText('B M T C   CITY BUS', 120, 232);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ಬೆಂಗಳೂರು ಮಹಾನಗರ ಸಾರಿಗೆ  ·  METRO FEEDER', 120, 272);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, 384);
    grad.addColorStop(0, '#e0f2fe');
    grad.addColorStop(0.5, '#bae6fd');
    grad.addColorStop(1, '#93c5fd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 384);

    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 185, 1024, 199);

    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(0, 185);
    ctx.bezierCurveTo(340, 140, 700, 240, 1024, 175);
    ctx.lineTo(1024, 225);
    ctx.bezierCurveTo(700, 280, 340, 190, 0, 225);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px "Chakra Petch", sans-serif';
    ctx.fillText('BMTC VAJRA VOLVO AC', 105, 275);
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ವಜ್ರ ಎಸಿ  ·  BENGALURU LOW-FLOOR COACH', 105, 316);
  }

  // Clearcoat metallic sheen highlight & subtle bottom road-grime AO gradient
  const sheenGrad = ctx.createLinearGradient(0, 0, 0, 384);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  sheenGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.02)');
  sheenGrad.addColorStop(0.84, 'rgba(15, 23, 42, 0.0)');
  sheenGrad.addColorStop(1, 'rgba(15, 23, 42, 0.24)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, 1024, 384);

  // Authentic Aluminum Body Panel Seams, Rivets, Luggage Bay Hatches & Amber Side Reflectors
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.lineWidth = 2;
  for (let x = 140; x < 920; x += 155) {
    ctx.beginPath();
    ctx.moveTo(x, 170);
    ctx.lineTo(x, 376);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(x + 2, 174, 1, 198);
  }
  // Luggage compartment latches & keyhole recesses on lower skirt
  ctx.fillStyle = '#1e293b';
  for (let x = 210; x < 850; x += 155) {
    ctx.fillRect(x, 336, 28, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + 11, 338, 6, 4);
    ctx.fillStyle = '#1e293b';
  }
  // Amber AIS-090 side marker reflectors along skirt
  ctx.fillStyle = '#f59e0b';
  [105, 345, 585, 835].forEach((rx) => {
    ctx.fillRect(rx, 354, 24, 10);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1;
    ctx.strokeRect(rx, 354, 24, 10);
  });

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createDestinationBoardTexture(
  englishText: string,
  maxAnisotropy: number,
  kannadaText = 'ಕರ್ನಾಟಕ ಸಾರಿಗೆ · ಬೆಂಗಳೂರು'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 106);

  // Subtle LED matrix grid sheen
  ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
  for (let y = 10; y < 104; y += 6) {
    ctx.fillRect(8, y, 496, 1);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Top line: Kannada destination
  ctx.fillStyle = '#fcd34d';
  ctx.font = 'bold 26px "Noto Sans Kannada", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(kannadaText, 256, 34);

  // Bottom line: English destination
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 27px "Chakra Petch", monospace';
  ctx.fillText(englishText, 256, 78);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createHighwaySignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = textColor;
  ctx.lineWidth = 12;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.font = 'bold 46px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title, 256, 106);

  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 178);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createWarningSignTexture(label: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 36px "Chakra Petch", sans-serif';
  const parts = label.split('\n');
  if (parts.length === 1) {
    ctx.fillText(parts[0], 128, 128);
  } else {
    ctx.fillText(parts[0], 128, 102);
    ctx.fillText(parts[1], 128, 154);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createZebraCrossingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  for (let x = 28; x < 484; x += 48) {
    ctx.fillRect(x, 12, 26, 104);
  }
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createSpeedBreakerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#facc15';
  for (let x = 0; x < 512; x += 48) {
    ctx.fillRect(x, 4, 24, 56);
  }
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createNumberPlateTexture(plateText: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px "Chakra Petch", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText, 128, 34);
  return finalizeColorTexture(canvas, maxAnisotropy);
}

export interface CockpitClusterRenderer {
  texture: THREE.CanvasTexture;
  draw: (
    speedKmh: number,
    maxSpeedKmh: number,
    rpmRatio: number,
    gearLabel: string,
    fuelPercent: number,
    headlightsOn: boolean,
    leftInd: boolean,
    rightInd: boolean
  ) => void;
}

export function createCockpitClusterRenderer(maxAnisotropy: number): CockpitClusterRenderer {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const texture = finalizeColorTexture(canvas, maxAnisotropy);

  const drawDial = (
    cx: number,
    cy: number,
    r: number,
    ratio: number,
    valueText: string,
    unitText: string,
    accent: string,
    redlineStart = 1
  ) => {
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    const startAng = Math.PI * 0.78;
    const spanAng = Math.PI * 1.44;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 12, startAng, startAng + spanAng);
    ctx.stroke();

    if (redlineStart < 1) {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 12, startAng + spanAng * redlineStart, startAng + spanAng);
      ctx.stroke();
    }

    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 12, startAng, startAng + spanAng * clamped);
    ctx.stroke();

    const ang = startAng + spanAng * clamped;
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * (r - 18), cy + Math.sin(ang) * (r - 18));
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px "Chakra Petch", monospace';
    ctx.fillText(valueText, cx, cy + 28);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(unitText, cx, cy + 44);
  };

  const draw = (
    speedKmh: number,
    maxSpeedKmh: number,
    rpmRatio: number,
    gearLabel: string,
    fuelPercent: number,
    headlightsOn: boolean,
    leftInd: boolean,
    rightInd: boolean
  ) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 188);

    drawDial(104, 98, 76, speedKmh / Math.max(100, maxSpeedKmh), String(speedKmh), 'KM/H', '#38bdf8');
    const rpmDisplay = (0.7 + rpmRatio * 2.1).toFixed(1);
    drawDial(408, 98, 76, rpmRatio, rpmDisplay, 'x1000 RPM', '#22c55e', 0.78);

    ctx.textAlign = 'center';

    ctx.fillStyle = leftInd ? '#f59e0b' : '#1e293b';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('◀', 216, 30);

    ctx.fillStyle = headlightsOn ? '#38bdf8' : '#1e293b';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('LIGHTS', 256, 29);

    ctx.fillStyle = rightInd ? '#f59e0b' : '#1e293b';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('▶', 296, 30);

    ctx.fillStyle = '#020617';
    ctx.fillRect(216, 44, 80, 62);
    ctx.strokeStyle = gearLabel === 'R' ? '#ef4444' : '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(216, 44, 80, 62);
    ctx.fillStyle = gearLabel === 'R' ? '#f87171' : '#fbbf24';
    ctx.font = 'bold 36px "Chakra Petch", monospace';
    ctx.fillText(gearLabel, 256, 86);

    const fuelClamped = Math.max(0, Math.min(100, fuelPercent));
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`FUEL ${Math.round(fuelClamped)}%`, 256, 132);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(200, 142, 112, 16);
    ctx.fillStyle = fuelClamped < 20 ? '#ef4444' : '#22c55e';
    ctx.fillRect(202, 144, (108 * fuelClamped) / 100, 12);

    texture.needsUpdate = true;
  };

  draw(0, 100, 0.12, 'D1', 100, false, false, false);
  return { texture, draw };
}

export function createAutomotivePaintPBRMaps(maxAnisotropy: number): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const rand = seededRandom(9201);
  const nCanvas = document.createElement('canvas');
  nCanvas.width = 256;
  nCanvas.height = 256;
  const nCtx = nCanvas.getContext('2d')!;
  const img = nCtx.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const idx = i * 4;
    // Ultra-fine metallic flake & brushed sheet-metal micro-normal
    img.data[idx] = 128 + Math.floor((rand() - 0.5) * 14);
    img.data[idx + 1] = 128 + Math.floor((rand() - 0.5) * 14);
    img.data[idx + 2] = 252;
    img.data[idx + 3] = 255;
  }
  nCtx.putImageData(img, 0, 0);
  const normalMap = finalizeDataTexture(
    nCanvas,
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping
  );
  normalMap.repeat.set(6, 4);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(210, 210, 210)';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 188 + Math.floor(rand() * 44);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  const roughnessMap = finalizeDataTexture(
    rCanvas,
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping
  );
  roughnessMap.repeat.set(4, 3);

  return { normalMap, roughnessMap };
}

export function createSpeakerCabinetTextures(maxAnisotropy: number): {
  cabinetMap: THREE.CanvasTexture;
  grilleMap: THREE.CanvasTexture;
  grilleNormal: THREE.CanvasTexture;
} {
  const rand = seededRandom(4488);
  // Textured black polyurea spray cabinet finish
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 256;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#14161b';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const s = 14 + Math.floor(rand() * 26);
    cCtx.fillStyle = `rgb(${s},${s + 1},${s + 4})`;
    cCtx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  cCtx.strokeStyle = '#27272a';
  cCtx.lineWidth = 6;
  cCtx.strokeRect(4, 4, 248, 248);

  // Perforated honeycomb acoustic grille mesh
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 256;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#18181b';
  gCtx.fillRect(0, 0, 256, 256);

  const gnCanvas = document.createElement('canvas');
  gnCanvas.width = 256;
  gnCanvas.height = 256;
  const gnCtx = gnCanvas.getContext('2d')!;
  gnCtx.fillStyle = 'rgb(128,128,255)';
  gnCtx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 28; row++) {
    for (let col = 0; col < 28; col++) {
      const cx = col * 9 + (row % 2) * 4.5 + 4;
      const cy = row * 9 + 4;
      gCtx.fillStyle = '#07080a';
      gCtx.beginPath();
      gCtx.arc(cx, cy, 3.1, 0, Math.PI * 2);
      gCtx.fill();

      gnCtx.fillStyle = 'rgb(128, 96, 200)';
      gnCtx.beginPath();
      gnCtx.arc(cx, cy, 3.1, 0, Math.PI * 2);
      gnCtx.fill();
    }
  }

  return {
    cabinetMap: finalizeColorTexture(cCanvas, maxAnisotropy),
    grilleMap: finalizeColorTexture(gCanvas, maxAnisotropy),
    grilleNormal: finalizeDataTexture(
      gnCanvas,
      maxAnisotropy,
      THREE.RepeatWrapping,
      THREE.RepeatWrapping
    ),
  };
}

export function createGeneratorCanopyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#16a34a');
  grad.addColorStop(0.5, '#15803d');
  grad.addColorStop(1, '#14532d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Industrial acoustic doors & seams
  ctx.strokeStyle = 'rgba(5, 25, 12, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 22, 224, 212);
  ctx.strokeRect(270, 22, 224, 212);

  // Chrome T-latches
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(220, 118, 12, 22);
  ctx.fillRect(280, 118, 12, 22);

  // Slotted intake louvers
  for (let y = 132; y < 214; y += 11) {
    ctx.fillStyle = '#052e16';
    ctx.fillRect(36, y, 165, 6);
    ctx.fillRect(306, y, 165, 6);
  }

  // Yellow & black safety band + crisp rating badge
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 232, 512, 24);
  ctx.fillStyle = '#18181b';
  for (let x = 0; x < 512; x += 32) {
    ctx.fillRect(x, 232, 16, 24);
  }

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 28px "Chakra Petch", sans-serif';
  ctx.fillText('125 kVA SILENT DG', 34, 68);
  ctx.fillStyle = '#dcfce7';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('KIRLOSKAR GREEN · ACOUSTIC ENCLOSURE', 34, 96);

  return finalizeColorTexture(c, maxAnisotropy);
}

export function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const rand = seededRandom(7070);

  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  grad.addColorStop(0, '#2a3548');
  grad.addColorStop(0.55, '#1b2434');
  grad.addColorStop(1, '#0c1220');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4500; i++) {
    const shade = 20 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgba(${shade}, ${shade + 8}, ${shade + 18}, 0.14)`;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  // Precision calibration rings on turntable concrete
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  [120, 178, 224, 246].forEach((r) => {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  return finalizeColorTexture(c, maxAnisotropy);
}

