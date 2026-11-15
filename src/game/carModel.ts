import * as THREE from 'three';
import { COMPOUND_SPECS } from './physics';
import type { TyreCompound } from './types';

export interface F1CarVisual {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  drsFlap: THREE.Mesh;
  drsLinkage: THREE.Mesh;
  steeringWheel: THREE.Group;
  rainLightMat: THREE.MeshStandardMaterial;
  exhaustGlowMat: THREE.MeshStandardMaterial;
  tyreMat: THREE.MeshStandardMaterial;
  sidewallMat: THREE.MeshStandardMaterial;
  currentCompound: TyreCompound;
  maxAniso: number;
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  wheelMeshes: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  compoundRingMats: THREE.MeshStandardMaterial[];
  brakeGlowMats: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
}

let sharedContactShadowTex: THREE.CanvasTexture | null = null;
let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedWheelCoverTex: THREE.CanvasTexture | null = null;
let sharedTyreRubberTex: THREE.CanvasTexture | null = null;
let sharedWetTyreTex: THREE.CanvasTexture | null = null;
const liveryTexCache = new Map<string, THREE.CanvasTexture>();
const sponsorPlateTexCache = new Map<string, THREE.CanvasTexture>();
const pirelliSidewallCache = new Map<string, THREE.CanvasTexture>();

function getContrastTextColor(bgHex: string): string {
  const c = new THREE.Color(bgHex);
  const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  return lum > 0.54 ? '#090d16' : '#f8fafc';
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 16, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.96)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.58)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedContactShadowTex = tex;
  return tex;
}

function getCarbonWeaveTexture(): THREE.CanvasTexture {
  if (sharedCarbonTex) return sharedCarbonTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c0f15';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 4) {
    for (let x = 0; x < 64; x += 4) {
      ctx.fillStyle = ((x + y) / 4) % 2 === 0 ? '#1b202b' : '#090b10';
      ctx.fillRect(x, y, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  sharedCarbonTex = tex;
  return tex;
}

function getWheelCoverTexture(): THREE.CanvasTexture {
  if (sharedWheelCoverTex) return sharedWheelCoverTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#12161f';
  ctx.fillRect(0, 0, 256, 256);
  ctx.translate(128, 128);

  // Outer sculpted turbofan cooling lip
  const rimGrad = ctx.createRadialGradient(0, 0, 20, 0, 0, 126);
  rimGrad.addColorStop(0, '#0f172a');
  rimGrad.addColorStop(0.55, '#1e293b');
  rimGrad.addColorStop(0.85, '#0f172a');
  rimGrad.addColorStop(1, '#334155');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  for (const r of [42, 70, 98, 118]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 32, Math.sin(a) * 32);
    ctx.lineTo(Math.cos(a + 0.14) * 116, Math.sin(a + 0.14) * 116);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedWheelCoverTex = tex;
  return tex;
}

function getTyreRubberTexture(): THREE.CanvasTexture {
  if (sharedTyreRubberTex) return sharedTyreRubberTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#15181e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 17 + ((Math.random() * 14) | 0);
    ctx.fillStyle = `rgb(${g},${g + 1},${g + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  sharedTyreRubberTex = tex;
  return tex;
}

function getWetTyreRubberTexture(): THREE.CanvasTexture {
  if (sharedWetTyreTex) return sharedWetTyreTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14171d';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#07090d';
  ctx.lineWidth = 7;
  for (let y = -128; y < 384; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y + 48);
    ctx.lineTo(128, y);
    ctx.lineTo(256, y + 48);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  sharedWetTyreTex = tex;
  return tex;
}

function getPirelliSidewallTexture(compound: TyreCompound, maxAniso: number): THREE.CanvasTexture {
  const key = `${compound}|${maxAniso}`;
  const existing = pirelliSidewallCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.translate(128, 128);

  // Dark matte sidewall backing
  ctx.fillStyle = '#15181e';
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.fill();

  const accentHex = `#${COMPOUND_SPECS[compound].accentNum.toString(16).padStart(6, '0')}`;

  // Authentic twin Pirelli P-Zero colored sidewall arcs
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  for (const baseAng of [0.35, Math.PI + 0.35]) {
    ctx.beginPath();
    ctx.arc(0, 0, 102, baseAng, baseAng + 0.85);
    ctx.stroke();
  }

  // White / yellow PIRELLI & P ZERO radial lettering
  const drawRadialText = (text: string, radius: number, startAngle: number, stepAngle: number, color: string) => {
    ctx.fillStyle = color;
    ctx.font = '900 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < text.length; i++) {
      const a = startAngle + i * stepAngle;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -radius);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
  };

  drawRadialText('PIRELLI', 102, -0.45, 0.145, '#f8fafc');
  drawRadialText(
    compound === 'INTERMEDIATE' || compound === 'WET' ? 'CINTURATO' : 'P ZERO',
    102,
    Math.PI - 0.38,
    0.145,
    accentHex,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  pirelliSidewallCache.set(key, tex);
  return tex;
}

function getSponsorPlateTexture(
  label: string,
  bgHex: string,
  accentHex: string,
  textOverride?: string,
  maxAniso = 4,
): THREE.CanvasTexture {
  const key = `${label}|${bgHex}|${accentHex}|${textOverride ?? ''}|${maxAniso}`;
  const existing = sponsorPlateTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  // Subtle metallic highlight + top/bottom aero stripe
  const sheen = ctx.createLinearGradient(0, 0, 512, 128);
  sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 118, 512, 10);

  ctx.fillStyle = textOverride ?? getContrastTextColor(bgHex);
  ctx.font = 'italic 900 66px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66, 468);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  sponsorPlateTexCache.set(key, tex);
  return tex;
}

function getLiveryTexture(
  primaryHex: string,
  accentHex: string,
  carNumber: string,
  secondarySponsor: string,
  maxAniso = 4,
): THREE.CanvasTexture {
  const key = `${primaryHex}|${accentHex}|${carNumber}|${secondarySponsor}|${maxAniso}`;
  const existing = liveryTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Base automotive team paint across full chassis ring
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 1024, 1024);

  // NOTE on monocoque UV mapping:
  // u = 0.00 (x=0)   -> +X midline
  // u = 0.25 (x=256) -> TOP CENTER spine of nose & engine cover
  // u = 0.50 (x=512) -> -X midline
  // u = 0.75 (x=768) -> BOTTOM floor belly
  // With Three.js flipY=true: canvas y=1024 is v=0 (NOSE TIP z=+2.82), y=0 is v=1 (TAIL z=-2.22).

  // Carbon-fiber lower tub belly (bottom half u = 0.54..0.96 -> x = 550..985) & rear tail cone (y = 0..170)
  ctx.fillStyle = '#0d1016';
  ctx.fillRect(550, 0, 435, 1024);
  ctx.fillRect(0, 0, 1024, 165);

  // Twin longitudinal racing stripes framing the top cockpit/nose spine (symmetrical around x=256)
  ctx.fillStyle = accentHex;
  ctx.fillRect(168, 170, 22, 854);
  ctx.fillRect(322, 170, 22, 854);

  // Centerline nose speed flash (around x=256, v=0..0.35 -> y=660..1024)
  ctx.fillStyle = accentHex;
  ctx.fillRect(240, 700, 32, 324);

  // Nose-tip partner crest (e.g., Shell / Red Bull / INEOS / CHROME) at top-center nose tip
  ctx.save();
  ctx.translate(256, 912);
  ctx.fillStyle = 'rgba(10, 14, 22, 0.90)';
  ctx.fillRect(-68, -28, 136, 56);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(-66, -26, 132, 52);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 900 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(secondarySponsor.toUpperCase(), 0, 1, 120);
  ctx.restore();

  // Crisp FIA Racing Number centered on upper nose bridge (visible ahead of Halo & on Title Camera)
  ctx.save();
  ctx.translate(256, 780);
  ctx.fillStyle = 'rgba(10, 14, 22, 0.88)';
  ctx.fillRect(-64, -44, 128, 88);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3;
  ctx.strokeRect(-62, -42, 124, 84);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 900 62px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(carNumber, 0, 2);
  ctx.restore();

  // Subtle aero panel shutlines across bodywork
  ctx.strokeStyle = 'rgba(0,0,0,0.40)';
  ctx.lineWidth = 2.5;
  for (let y = 200; y < 960; y += 160) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  liveryTexCache.set(key, tex);
  return tex;
}

function buildAeroBodyGeometry(
  stations: Array<[number, number, number, number, number]>,
  ringSegs = 32,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < stations.length; s++) {
    const [z, yBot, yTop, halfW, topPow] = stations[s];
    const yMid = (yBot + yTop) * 0.5;
    const halfH = Math.max(0.015, (yTop - yBot) * 0.5);
    const vCoord = s / (stations.length - 1);

    for (let r = 0; r <= ringSegs; r++) {
      const theta = (r / ringSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const x = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.62) * halfW;
      const y =
        sinT >= 0
          ? yMid + Math.pow(sinT, topPow) * halfH
          : yBot + (1 - Math.pow(-sinT, 0.30)) * (yMid - yBot);
      positions.push(x, y, z);
      uvs.push(r / ringSegs, vCoord);
    }
  }

  const stride = ringSegs + 1;
  for (let s = 0; s < stations.length - 1; s++) {
    for (let r = 0; r < ringSegs; r++) {
      const a = s * stride + r;
      const b = a + 1;
      const c = (s + 1) * stride + r;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSweptWingElement(
  halfSpan: number,
  chord: number,
  thickness: number,
  sweepZ: number,
  dihedralY: number,
  spoonCurve = 0,
): THREE.BufferGeometry {
  const spanSegs = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= spanSegs; i++) {
    const u = i / spanSegs;
    const x = (u * 2 - 1) * halfSpan;
    const normX = Math.abs(u * 2 - 1);
    const localSweep = (1 - normX * normX) * sweepZ;
    const localY = Math.pow(normX, 1.4) * dihedralY - Math.pow(normX, 2) * spoonCurve;
    const localChord = chord * (1 - normX * 0.16);

    const zLead = localSweep + localChord * 0.5;
    const zTrail = localSweep - localChord * 0.5;
    const yTop = localY + thickness * 0.5;
    const yBot = localY - thickness * 0.5;

    positions.push(
      x, yTop, zLead,
      x, yTop - thickness * 0.15, zTrail,
      x, yBot, zTrail,
      x, yBot, zLead,
    );
    uvs.push(u, 0, u, 0.35, u, 0.7, u, 1.0);
  }

  for (let i = 0; i < spanSegs; i++) {
    const base = i * 4;
    const next = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const kNext = (k + 1) % 4;
      const a = base + k;
      const b = base + kNext;
      const c = next + k;
      const d = next + kNext;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildF1TyreGeometry(width: number, radius: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const rRim = 0.226;
  const rShoulder = radius - 0.024;
  const pts = [
    new THREE.Vector2(rRim, -hw + 0.012),
    new THREE.Vector2(rShoulder, -hw),
    new THREE.Vector2(radius, -hw + 0.044),
    new THREE.Vector2(radius, hw - 0.044),
    new THREE.Vector2(rShoulder, hw),
    new THREE.Vector2(rRim, hw - 0.012),
  ];
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

/**
 * High-detail 2026 Formula 1 Race Car:
 * - Clearcoated 32-ring sculpted needle-nose monocoque, curved cockpit coaming & halo
 * - Authentic team livery + real F1 sponsor decals on nose, sidepods, rear wing DRS flap & endplates
 * - Curved swan-neck rear wing pylons, Venturi-cutout endplates, 3-channel rear diffuser & twin wastegates
 * - 18" Pirelli P-Zero / Cinturato tyres with radial sidewall decals & glowing carbon brake discs
 */
export function buildF1CarModel(options: {
  primaryColor: string;
  accentColor: string;
  compound: TyreCompound;
  isPlayer?: boolean;
  carNumber?: string;
  helmetColor?: string;
  titleSponsor?: string;
  secondarySponsor?: string;
  rearWingSponsor?: string;
  driverCode?: string;
  maxAniso?: number;
}): F1CarVisual {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const carNumber = options.carNumber ?? '44';
  const titleSponsor = options.titleSponsor ?? 'APEX F1';
  const secondarySponsor = options.secondarySponsor ?? 'PIRELLI';
  const rearWingSponsor = options.rearWingSponsor ?? titleSponsor;
  const maxAniso = options.maxAniso ?? 4;

  const liveryTex = getLiveryTexture(
    options.primaryColor,
    options.accentColor,
    carNumber,
    secondarySponsor,
    maxAniso,
  );
  const primaryMat = new THREE.MeshPhysicalMaterial({
    map: liveryTex,
    color: 0xffffff,
    metalness: 0.14,
    roughness: 0.34,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.42,
  });

  const solidPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.primaryColor),
    metalness: 0.14,
    roughness: 0.34,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.42,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.accentColor),
    metalness: 0.16,
    roughness: 0.30,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.42,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: getCarbonWeaveTexture(),
    color: 0xffffff,
    metalness: 0.24,
    roughness: 0.48,
    envMapIntensity: 0.26,
  });

  const darkIntakeMat = new THREE.MeshStandardMaterial({
    color: 0x050608,
    roughness: 0.94,
    metalness: 0.04,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2d1,
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 0.58,
  });

  const rainLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.18,
  });

  const sidepodSponsorMat = new THREE.MeshStandardMaterial({
    map: getSponsorPlateTexture(titleSponsor, options.primaryColor, options.accentColor, undefined, maxAniso),
    roughness: 0.34,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const rearWingSponsorMat = new THREE.MeshStandardMaterial({
    map: getSponsorPlateTexture(rearWingSponsor, '#090d16', options.accentColor, '#f8fafc', maxAniso),
    roughness: 0.32,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const endplateSponsorMat = new THREE.MeshStandardMaterial({
    map: getSponsorPlateTexture(secondarySponsor, options.primaryColor, options.accentColor, undefined, maxAniso),
    roughness: 0.34,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  // 1. Sleek 32-ring 2026 Needle-Nose Monocoque & Sculpted Roll-Hoop Spine
  const monocoqueGeo = buildAeroBodyGeometry(
    [
      [2.82, 0.122, 0.168, 0.056, 1.02], // Low-slung F1-26 tapered nose cone tip
      [2.44, 0.126, 0.215, 0.098, 1.05], // Forward nose bridge
      [2.02, 0.125, 0.295, 0.148, 1.08], // Front bulkhead suspension mount
      [1.46, 0.118, 0.415, 0.212, 1.12], // Nose-to-chassis transition
      [0.92, 0.114, 0.488, 0.254, 1.15], // Cockpit front vanity bulkhead
      [0.32, 0.114, 0.506, 0.272, 1.15], // Driver survival cell flank
      [-0.18, 0.116, 0.835, 0.210, 1.38], // Sculpted teardrop roll-hoop peak
      [-0.86, 0.124, 0.650, 0.164, 1.34], // Cannon engine cover
      [-1.56, 0.134, 0.410, 0.104, 1.24], // Tight coke-bottle waist
      [-2.22, 0.162, 0.285, 0.064, 1.1],  // Gearbox & FIA crash structure cone
    ],
    32,
  );
  const monocoque = new THREE.Mesh(monocoqueGeo, primaryMat);
  monocoque.castShadow = true;
  monocoque.receiveShadow = true;
  chassisGroup.add(monocoque);

  // Nose Tip Pitot Aero Sensor + FIA Forward Camera Pods + Carbon Cockpit Coaming
  const pitotTube = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.18, 6), titaniumMat);
  pitotTube.position.set(0, 0.34, 1.88);
  pitotTube.rotation.x = 0.25;
  chassisGroup.add(pitotTube);

  for (const side of [-1, 1]) {
    const noseCam = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.022, 0.052), carbonMat);
    noseCam.position.set(side * 0.145, 0.265, 2.04);
    chassisGroup.add(noseCam);
  }

  const cockpitTub = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.84), darkIntakeMat);
  cockpitTub.position.set(0, 0.455, 0.18);
  chassisGroup.add(cockpitTub);

  const coamingRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.022, 8, 22),
    carbonMat,
  );
  coamingRing.rotation.x = Math.PI / 2;
  coamingRing.scale.set(1.0, 1.85, 1.0);
  coamingRing.position.set(0, 0.502, 0.14);
  chassisGroup.add(coamingRing);

  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.24), carbonMat);
  headrest.position.set(0, 0.535, -0.14);
  chassisGroup.add(headrest);

  const airboxIntake = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.14, 16), darkIntakeMat);
  airboxIntake.rotation.x = Math.PI / 2;
  airboxIntake.scale.set(1.05, 1.0, 0.85);
  airboxIntake.position.set(0, 0.725, -0.14);
  chassisGroup.add(airboxIntake);

  // Driver fireproof suit shoulders & gloved arms gripping steering wheel
  const suitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.primaryColor),
    roughness: 0.72,
    metalness: 0.05,
  });
  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.20), suitMat);
  torsoMesh.position.set(0, 0.42, 0.06);
  chassisGroup.add(torsoMesh);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.28, 8), suitMat);
    arm.position.set(side * 0.115, 0.455, 0.22);
    arm.rotation.x = Math.PI / 2 - 0.18;
    arm.rotation.z = side * 0.12;
    chassisGroup.add(arm);
  }

  // Central exhaust + Twin compact wastegate pipes
  const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.060, 0.28, 16), titaniumMat);
  exhaustPipe.rotation.x = Math.PI / 2;
  exhaustPipe.position.set(0, 0.258, -2.18);
  chassisGroup.add(exhaustPipe);

  const exhaustGlowMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.16,
    roughness: 0.2,
  });
  const exhaustCore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.04, 14), exhaustGlowMat);
  exhaustCore.rotation.x = Math.PI / 2;
  exhaustCore.position.set(0, 0.258, -2.30);
  chassisGroup.add(exhaustCore);

  // Dorsal Sharkfin with accent spine
  const sharkShape = new THREE.Shape();
  sharkShape.moveTo(-0.20, 0.80);
  sharkShape.lineTo(-1.76, 0.43);
  sharkShape.lineTo(-1.76, 0.32);
  sharkShape.lineTo(-0.20, 0.58);
  sharkShape.closePath();
  const sharkGeo = new THREE.ExtrudeGeometry(sharkShape, { depth: 0.020, bevelEnabled: false });
  sharkGeo.rotateY(Math.PI / 2);
  sharkGeo.translate(-0.010, 0, 0);
  const sharkfin = new THREE.Mesh(sharkGeo, solidPaintMat);
  sharkfin.castShadow = true;
  chassisGroup.add(sharkfin);

  const sharkTrim = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 1.56), accentMat);
  sharkTrim.position.set(0, 0.615, -0.98);
  sharkTrim.rotation.x = -0.23;
  chassisGroup.add(sharkTrim);

  // 2. Sculpted Deep-Undercut Water-Slide Sidepods + Title Sponsor Flank Plates + Cooling Louvers
  for (const side of [-1, 1]) {
    const podGeo = buildAeroBodyGeometry(
      [
        [0.90, 0.23, 0.48, 0.22, 1.2],
        [0.36, 0.175, 0.46, 0.315, 1.25],
        [-0.34, 0.145, 0.385, 0.245, 1.25],
        [-1.04, 0.128, 0.275, 0.142, 1.2],
        [-1.60, 0.122, 0.195, 0.072, 1.1],
      ],
      28,
    );
    const pod = new THREE.Mesh(podGeo, solidPaintMat);
    pod.position.set(side * 0.43, 0, 0);
    pod.rotation.y = side * -0.05;
    pod.castShadow = true;
    chassisGroup.add(pod);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.08), darkIntakeMat);
    intake.position.set(side * 0.44, 0.34, 0.87);
    chassisGroup.add(intake);

    // P-shaped overbite inlet hood
    const overbite = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.022, 0.17), solidPaintMat);
    overbite.position.set(side * 0.44, 0.436, 0.92);
    chassisGroup.add(overbite);

    // Sidepod flank title sponsor decal (upright & forward-readable on left & right)
    const flankDecalPivot = new THREE.Group();
    flankDecalPivot.position.set(side * 0.728, 0.305, 0.10);
    flankDecalPivot.rotation.y = side * (Math.PI / 2) - side * 0.10;
    const flankDecal = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.175), sidepodSponsorMat);
    flankDecal.rotation.x = -0.18;
    flankDecalPivot.add(flankDecal);
    chassisGroup.add(flankDecalPivot);

    // Top engine-cover cooling gill louvers
    for (let g = 0; g < 6; g++) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.008, 0.036), darkIntakeMat);
      gill.position.set(side * 0.43, 0.436 - g * 0.013, 0.10 - g * 0.13);
      gill.rotation.y = side * 0.24;
      chassisGroup.add(gill);
    }

    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 1.38), accentMat);
    sideStripe.position.set(side * 0.71, 0.405, 0.05);
    sideStripe.rotation.y = side * -0.095;
    chassisGroup.add(sideStripe);

    // Floor edge bargeboard fence
    const bargeVane = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.38), carbonMat);
    bargeVane.position.set(side * 0.785, 0.20, 0.94);
    bargeVane.rotation.y = side * -0.14;
    chassisGroup.add(bargeVane);

    // Dual-stalk aerodynamic wing mirrors
    const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.014, 0.028), carbonMat);
    mirrorStalk.position.set(side * 0.42, 0.535, 0.54);
    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.042, 0.082), solidPaintMat);
    mirrorPod.position.set(side * 0.53, 0.55, 0.54);
    chassisGroup.add(mirrorStalk, mirrorPod);
  }

  // 3. Carbon Venturi Floor, Edge Wings & 5-Strake Rear Diffuser
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.76, -1.92);
  floorShape.lineTo(0.76, -1.92);
  floorShape.lineTo(0.87, -0.35);
  floorShape.lineTo(0.84, 0.80);
  floorShape.lineTo(0.36, 1.15);
  floorShape.lineTo(-0.36, 1.15);
  floorShape.lineTo(-0.84, 0.80);
  floorShape.lineTo(-0.87, -0.35);
  floorShape.closePath();

  const floorGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.032, bevelEnabled: false });
  floorGeo.rotateX(Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, carbonMat);
  floorMesh.position.set(0, 0.112, 0);
  floorMesh.castShadow = true;
  floorMesh.receiveShadow = true;
  chassisGroup.add(floorMesh);

  for (const side of [-1, 1]) {
    const edgeWing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 1.56), carbonMat);
    edgeWing.position.set(side * 0.86, 0.115, -0.12);
    chassisGroup.add(edgeWing);

    const floorEdgeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 1.24), accentMat);
    floorEdgeAccent.position.set(side * 0.875, 0.12, -0.10);
    chassisGroup.add(floorEdgeAccent);

    const diffuserFence = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.15, 0.38), carbonMat);
    diffuserFence.position.set(side * 0.34, 0.175, -2.04);
    const diffuserInner = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.13, 0.34), carbonMat);
    diffuserInner.position.set(side * 0.16, 0.17, -2.04);
    chassisGroup.add(diffuserFence, diffuserInner);
  }

  // 4. Sculpted Swept 4-Element Front Wing + Curved Endplates & Diveplanes
  const frontWingGroup = new THREE.Group();
  frontWingGroup.position.set(0, 0.105, 2.42);

  for (let elem = 0; elem < 4; elem++) {
    const chord = 0.145 - elem * 0.012;
    const halfSpan = 0.98 - elem * 0.012;
    const mat = elem === 3 ? solidPaintMat : carbonMat;
    const flapGeo = buildSweptWingElement(halfSpan, chord, 0.016, 0.14 - elem * 0.018, 0.032 + elem * 0.006, 0);
    const flap = new THREE.Mesh(flapGeo, mat);
    flap.position.set(0, elem * 0.028, 0.15 - elem * 0.105);
    flap.rotation.x = 0.08 + elem * 0.095;
    flap.castShadow = true;
    frontWingGroup.add(flap);
  }

  const fwAccentGeo = buildSweptWingElement(0.92, 0.036, 0.01, 0.08, 0.045, 0);
  const fwAccent = new THREE.Mesh(fwAccentGeo, accentMat);
  fwAccent.position.set(0, 0.108, -0.17);
  frontWingGroup.add(fwAccent);

  const fwEpShape = new THREE.Shape();
  fwEpShape.moveTo(-0.25, 0.0);
  fwEpShape.lineTo(0.32, 0.0);
  fwEpShape.quadraticCurveTo(0.25, 0.19, -0.15, 0.28);
  fwEpShape.quadraticCurveTo(-0.25, 0.27, -0.25, 0.0);
  const fwEndGeo = new THREE.ExtrudeGeometry(fwEpShape, { depth: 0.022, bevelEnabled: false });
  fwEndGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(fwEndGeo, solidPaintMat);
    ep.position.set(side * 0.985 - 0.011, -0.005, 0);
    ep.rotation.z = side * -0.10;
    frontWingGroup.add(ep);

    const diveplane = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.01, 0.16), accentMat);
    diveplane.position.set(side * 1.005, 0.13, 0.02);
    diveplane.rotation.x = 0.18;
    frontWingGroup.add(diveplane);
  }
  chassisGroup.add(frontWingGroup);

  // 5. Spooned Swan-Neck Rear Wing + Real Sponsor DRS Flap & Endplate Boards + FIA Rain Light
  const rearWingGroup = new THREE.Group();
  rearWingGroup.position.set(0, 0.85, -2.18);

  const rwMainGeo = buildSweptWingElement(0.515, 0.24, 0.024, 0.0, 0.0, 0.032);
  const rwMain = new THREE.Mesh(rwMainGeo, carbonMat);
  rwMain.rotation.x = 0.12;
  rwMain.castShadow = true;
  rearWingGroup.add(rwMain);

  const beamWing = new THREE.Mesh(buildSweptWingElement(0.45, 0.145, 0.02, 0.02, 0.02, 0.015), carbonMat);
  beamWing.position.set(0, -0.34, 0.06);
  beamWing.rotation.x = 0.22;
  rearWingGroup.add(beamWing);

  const drsFlapGeo = buildSweptWingElement(0.505, 0.165, 0.022, 0.0, 0.0, 0.022);
  drsFlapGeo.translate(0, 0, 0.075);
  const drsFlap = new THREE.Mesh(drsFlapGeo, carbonMat);
  drsFlap.position.set(0, 0.098, -0.075);
  drsFlap.rotation.x = 0.22;

  const drsAccentStrip = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.012, 0.036), accentMat);
  drsAccentStrip.position.set(0, 0.012, 0.13);
  drsFlap.add(drsAccentStrip);

  // Backward & slightly upward-facing rear wing DRS flap sponsor billboard (clearly visible in Chase Cam, tilts with DRS!)
  const rwSponsorHolder = new THREE.Group();
  rwSponsorHolder.position.set(0, 0.018, 0.062);
  rwSponsorHolder.rotation.x = 0.34;
  const rwSponsorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.155), rearWingSponsorMat);
  rwSponsorFace.rotation.y = Math.PI;
  rwSponsorHolder.add(rwSponsorFace);
  drsFlap.add(rwSponsorHolder);
  rearWingGroup.add(drsFlap);

  const drsPod = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.088, 0.17), carbonMat);
  drsPod.position.set(0, 0.052, 0.02);
  rearWingGroup.add(drsPod);

  const drsLinkage = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.095, 0.028), titaniumMat);
  drsLinkage.position.set(0, 0.095, -0.02);
  rearWingGroup.add(drsLinkage);

  // Curved swan-neck rear wing pylons arching from gearbox over the mainplane
  const pylonShape = new THREE.Shape();
  pylonShape.moveTo(0.0, -0.46);
  pylonShape.lineTo(0.11, -0.46);
  pylonShape.quadraticCurveTo(0.16, -0.16, 0.07, 0.06);
  pylonShape.lineTo(-0.02, 0.06);
  pylonShape.quadraticCurveTo(0.06, -0.15, 0.0, -0.46);
  pylonShape.closePath();
  const swanPylonGeo = new THREE.ExtrudeGeometry(pylonShape, { depth: 0.018, bevelEnabled: false });
  swanPylonGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(swanPylonGeo, carbonMat);
    pylon.position.set(side * 0.082 - 0.009, 0, 0.04);
    rearWingGroup.add(pylon);

    const rwEpShape = new THREE.Shape();
    rwEpShape.moveTo(-0.14, -0.42);
    rwEpShape.lineTo(0.13, -0.42);
    rwEpShape.quadraticCurveTo(0.21, -0.12, 0.21, 0.15);
    rwEpShape.quadraticCurveTo(0.04, 0.20, -0.15, 0.17);
    rwEpShape.quadraticCurveTo(-0.18, -0.12, -0.14, -0.42);
    rwEpShape.closePath();
    const rwEpGeo = new THREE.ExtrudeGeometry(rwEpShape, { depth: 0.022, bevelEnabled: false });
    rwEpGeo.rotateY(Math.PI / 2);
    const ep = new THREE.Mesh(rwEpGeo, solidPaintMat);
    ep.position.set(side * 0.525 - 0.011, 0, 0);
    ep.castShadow = true;
    rearWingGroup.add(ep);

    // Endplate outer sponsor badge sized flush inside curved endplate silhouette
    const epSponsor = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.085), endplateSponsorMat);
    epSponsor.position.set(side * 0.538, -0.02, 0.02);
    epSponsor.rotation.y = side * (Math.PI / 2);
    rearWingGroup.add(epSponsor);
  }

  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.135, 0.036), rainLightMat);
  rainLight.position.set(0, -0.585, 0.05);
  rearWingGroup.add(rainLight);
  chassisGroup.add(rearWingGroup);

  // 6. Carbon Halo + Broadcast T-Cam + Sculpted Helmet + Interactive F1 Steering Wheel
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.51, -0.14),
    new THREE.Vector3(-0.19, 0.648, 0.22),
    new THREE.Vector3(0, 0.678, 0.48),
    new THREE.Vector3(0.19, 0.648, 0.22),
    new THREE.Vector3(0.22, 0.51, -0.14),
  ]);
  const haloGeo = new THREE.TubeGeometry(haloCurve, 26, 0.024, 8, false);
  const haloMesh = new THREE.Mesh(haloGeo, carbonMat);
  haloMesh.castShadow = true;
  chassisGroup.add(haloMesh);

  const haloPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.22, 8), carbonMat);
  haloPillar.position.set(0, 0.57, 0.52);
  haloPillar.rotation.x = 0.55;
  chassisGroup.add(haloPillar);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.51, 0.36);
  steeringWheel.rotation.x = -0.35;
  const wheelBody = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.125, 0.024), carbonMat);
  const wheelDisplay = new THREE.Mesh(
    new THREE.BoxGeometry(0.088, 0.046, 0.028),
    new THREE.MeshBasicMaterial({ color: 0x0f172a }),
  );
  wheelDisplay.position.set(0, 0.01, -0.002);
  const rpmStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.084, 0.012, 0.03),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  rpmStrip.position.set(0, 0.044, -0.002);
  steeringWheel.add(wheelBody, wheelDisplay, rpmStrip);
  chassisGroup.add(steeringWheel);

  const tcamMat = new THREE.MeshStandardMaterial({
    color: options.isPlayer ? 0xfacc15 : 0x0f172a,
    roughness: 0.3,
    metalness: 0.35,
  });
  const tcamStem = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.09), carbonMat);
  tcamStem.position.set(0, 0.87, -0.18);
  const tcamBar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.075), tcamMat);
  tcamBar.position.set(0, 0.94, -0.18);
  chassisGroup.add(tcamStem, tcamBar);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.128, 20, 16),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(options.helmetColor ?? (options.isPlayer ? '#f8fafc' : options.accentColor)),
      metalness: 0.28,
      roughness: 0.18,
      clearcoat: 0.78,
      envMapIntensity: 0.55,
    }),
  );
  helmet.position.set(0, 0.555, 0.05);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.185, 0.052, 0.13),
    new THREE.MeshPhysicalMaterial({
      color: 0x0a1020,
      metalness: 0.92,
      roughness: 0.06,
      clearcoat: 0.88,
      envMapIntensity: 0.7,
    }),
  );
  visor.position.set(0, 0.565, 0.108);
  chassisGroup.add(helmet, visor);

  // 7. Exposed Carbon Double-Wishbone Suspension & Pullrod/Pushrod Links
  const makeWishbone = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    const p1 = new THREE.Vector3(x1, y1, z1);
    const p2 = new THREE.Vector3(x2, y2, z2);
    const len = p1.distanceTo(p2);
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.012, len), carbonMat);
    arm.position.copy(mid);
    arm.lookAt(p2);
    chassisGroup.add(arm);
  };
  for (const side of [-1, 1]) {
    makeWishbone(side * 0.17, 0.33, 1.82, side * 0.72, 0.35, 1.66);
    makeWishbone(side * 0.17, 0.31, 1.48, side * 0.72, 0.35, 1.66);
    makeWishbone(side * 0.17, 0.20, 1.70, side * 0.72, 0.27, 1.66);
    makeWishbone(side * 0.17, 0.39, 1.54, side * 0.72, 0.28, 1.66);
    makeWishbone(side * 0.12, 0.32, -1.32, side * 0.72, 0.35, -1.52);
    makeWishbone(side * 0.12, 0.30, -1.66, side * 0.72, 0.35, -1.52);
    makeWishbone(side * 0.12, 0.20, -1.46, side * 0.72, 0.27, -1.52);
    makeWishbone(side * 0.12, 0.24, -1.64, side * 0.72, 0.38, -1.52);
  }

  // Sculpted Front Wheel Aero Wake Deflector Brow Shields
  const wakeShape = new THREE.Shape();
  wakeShape.moveTo(-0.22, -0.06);
  wakeShape.lineTo(0.18, 0.12);
  wakeShape.quadraticCurveTo(0.24, 0.22, 0.08, 0.24);
  wakeShape.lineTo(-0.24, 0.04);
  wakeShape.closePath();
  const wakeGeo = new THREE.ExtrudeGeometry(wakeShape, { depth: 0.016, bevelEnabled: false });
  wakeGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const wakeShield = new THREE.Mesh(wakeGeo, carbonMat);
    wakeShield.position.set(side * 0.645 - 0.008, 0.42, 1.80);
    wakeShield.rotation.z = side * 0.15;
    chassisGroup.add(wakeShield);
  }

  // 8. 4x 18-Inch Pirelli P-Zero / Cinturato Tyres + Sidewall Logos + Glowing Carbon Brakes
  const isGroovedCompound = options.compound === 'INTERMEDIATE' || options.compound === 'WET';
  const tyreMat = new THREE.MeshStandardMaterial({
    map: isGroovedCompound ? getWetTyreRubberTexture() : getTyreRubberTexture(),
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.06,
  });
  const sidewallMat = new THREE.MeshStandardMaterial({
    map: getPirelliSidewallTexture(options.compound, maxAniso),
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.08,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const coverMat = new THREE.MeshStandardMaterial({
    map: getWheelCoverTexture(),
    color: 0xffffff,
    roughness: 0.40,
    metalness: 0.48,
    envMapIntensity: 0.42,
  });
  const lugMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.9,
    roughness: 0.22,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.5,
    roughness: 0.28,
  });
  const compoundColor = COMPOUND_SPECS[options.compound].accentNum;
  const compoundRingMats: THREE.MeshStandardMaterial[] = [];

  const frontLeftPivot = new THREE.Group();
  const frontRightPivot = new THREE.Group();
  frontLeftPivot.position.set(0.84, 0.35, 1.66);
  frontRightPivot.position.set(-0.84, 0.35, 1.66);
  root.add(frontLeftPivot, frontRightPivot);

  const sidewallGeo = new THREE.RingGeometry(0.228, 0.33, 36);

  const makeWheel = (isRear: boolean): THREE.Group => {
    const wGroup = new THREE.Group();
    const width = isRear ? 0.42 : 0.33;
    const radius = 0.35;

    const tyreGeo = buildF1TyreGeometry(width, radius);
    const tyre = new THREE.Mesh(tyreGeo, tyreMat);
    tyre.castShadow = true;
    wGroup.add(tyre);

    const coverGeo = new THREE.CylinderGeometry(0.226, 0.226, width + 0.008, 30);
    coverGeo.rotateZ(Math.PI / 2);
    const cover = new THREE.Mesh(coverGeo, coverMat);
    wGroup.add(cover);

    const centerNutGeo = new THREE.CylinderGeometry(0.052, 0.052, width + 0.02, 12);
    centerNutGeo.rotateZ(Math.PI / 2);
    const centerNut = new THREE.Mesh(centerNutGeo, lugMat);
    wGroup.add(centerNut);

    // Outer & inner Pirelli P-Zero sidewall rings + glowing compound band
    const ringMat = new THREE.MeshStandardMaterial({
      color: compoundColor,
      emissive: compoundColor,
      emissiveIntensity: 0.3,
      roughness: 0.35,
    });
    compoundRingMats.push(ringMat);
    const ringGeo = new THREE.TorusGeometry(0.264, 0.011, 8, 36);
    ringGeo.rotateY(Math.PI / 2);
    for (const s of [-1, 1]) {
      const sidewallDisc = new THREE.Mesh(sidewallGeo, sidewallMat);
      sidewallDisc.position.x = s * (width * 0.5 - 0.004);
      sidewallDisc.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      wGroup.add(sidewallDisc);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.x = s * (width * 0.5 - 0.005);
      wGroup.add(ring);
    }

    return wGroup;
  };

  const brakeGlowMats: THREE.MeshStandardMaterial[] = [];
  for (const [bx, bz] of [
    [0.67, 1.66],
    [-0.67, 1.66],
    [0.67, -1.52],
    [-0.67, -1.52],
  ]) {
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 12), carbonMat);
    duct.rotation.z = Math.PI / 2;
    duct.position.set(bx, 0.35, bz);
    const rotorMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      emissive: 0xff3b00,
      emissiveIntensity: 0,
      roughness: 0.45,
      metalness: 0.4,
    });
    brakeGlowMats.push(rotorMat);
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.036, 18), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.set(bx > 0 ? bx + 0.045 : bx - 0.045, 0.35, bz);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.10), caliperMat);
    cal.position.set(bx > 0 ? bx - 0.01 : bx + 0.01, 0.37, bz - 0.09);
    chassisGroup.add(duct, rotor, cal);
  }

  const wheelFL = makeWheel(false);
  const wheelFR = makeWheel(false);
  const wheelRL = makeWheel(true);
  const wheelRR = makeWheel(true);

  frontLeftPivot.add(wheelFL);
  frontRightPivot.add(wheelFR);

  wheelRL.position.set(0.86, 0.35, -1.52);
  wheelRR.position.set(-0.86, 0.35, -1.52);
  root.add(wheelRL, wheelRR);

  const shadowGeo = new THREE.PlaneGeometry(2.55, 5.75);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowDisc = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.80,
      depthWrite: false,
    }),
  );
  shadowDisc.position.set(0, 0.02, 0.15);
  root.add(shadowDisc);

  return {
    root,
    chassisGroup,
    drsFlap,
    drsLinkage,
    steeringWheel,
    rainLightMat,
    exhaustGlowMat,
    tyreMat,
    sidewallMat,
    currentCompound: options.compound,
    maxAniso,
    frontLeftPivot,
    frontRightPivot,
    wheelMeshes: [wheelFL, wheelFR, wheelRL, wheelRR],
    compoundRingMats,
    brakeGlowMats,
    shadowDisc,
  };
}

export function updateF1CarVisual(
  visual: F1CarVisual,
  params: {
    x: number;
    y: number;
    z: number;
    heading: number;
    pitch: number;
    roll: number;
    steerAngle: number;
    speed: number;
    drsOpen: boolean;
    pitLimiter: boolean;
    ersHarvesting: boolean;
    wetWeather?: boolean;
    compound: TyreCompound;
    wheelSpinAccum: number;
    time: number;
    brakeIntensity?: number;
  },
): void {
  visual.root.position.set(params.x, params.y, params.z);
  visual.root.rotation.set(0, params.heading, 0);

  visual.chassisGroup.rotation.x = params.pitch;
  visual.chassisGroup.rotation.z = params.roll;

  visual.frontLeftPivot.rotation.y = params.steerAngle;
  visual.frontRightPivot.rotation.y = params.steerAngle;
  visual.steeringWheel.rotation.z = -params.steerAngle * 0.95;

  for (const w of visual.wheelMeshes) {
    w.rotation.x = params.wheelSpinAccum;
  }

  const targetDrsRot = params.drsOpen ? -0.62 : 0.22;
  visual.drsFlap.rotation.x += (targetDrsRot - visual.drsFlap.rotation.x) * 0.28;
  visual.drsLinkage.rotation.x = visual.drsFlap.rotation.x * 0.85;
  visual.drsLinkage.position.y = params.drsOpen ? 0.118 : 0.092;

  visual.exhaustGlowMat.emissiveIntensity =
    params.speed > 55 ? 0.35 + Math.sin(params.time * 42) * 0.15 : 0.08;

  if (visual.currentCompound !== params.compound) {
    visual.currentCompound = params.compound;
    const isGrooved = params.compound === 'INTERMEDIATE' || params.compound === 'WET';
    const desiredMap = isGrooved ? getWetTyreRubberTexture() : getTyreRubberTexture();
    if (visual.tyreMat.map !== desiredMap) {
      visual.tyreMat.map = desiredMap;
      visual.tyreMat.needsUpdate = true;
    }
    visual.sidewallMat.map = getPirelliSidewallTexture(params.compound, visual.maxAniso);
    visual.sidewallMat.needsUpdate = true;
  }

  const blinking = params.pitLimiter || params.ersHarvesting || params.wetWeather;
  visual.rainLightMat.emissiveIntensity = blinking
    ? Math.sin(params.time * 18) > 0
      ? 2.6
      : 0.15
    : 0.65;

  const targetBrakeGlow =
    (params.brakeIntensity ?? 0) > 0.2 && params.speed > 18
      ? Math.min(2.8, (params.brakeIntensity ?? 0) * (params.speed / 35) * 1.45)
      : 0;
  for (const bm of visual.brakeGlowMats) {
    bm.emissiveIntensity += (targetBrakeGlow - bm.emissiveIntensity) * 0.28;
  }

  const targetColor = COMPOUND_SPECS[params.compound].accentNum;
  for (const mat of visual.compoundRingMats) {
    if (mat.color.getHex() !== targetColor) {
      mat.color.setHex(targetColor);
      mat.emissive.setHex(targetColor);
    }
  }
}
