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

function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.95)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.58)');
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
      ctx.fillStyle = ((x + y) / 4) % 2 === 0 ? '#1b2029' : '#090b10';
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
  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, 256, 256);
  ctx.translate(128, 128);

  // Aero dish concentric cooling rings
  ctx.strokeStyle = '#262b36';
  ctx.lineWidth = 4;
  for (const r of [42, 68, 96, 114]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 10 radial carbon aero vanes
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 5;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
    ctx.lineTo(Math.cos(a + 0.16) * 116, Math.sin(a + 0.16) * 116);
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
  ctx.fillStyle = '#14161b';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 16 + ((Math.random() * 16) | 0);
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
  // Diagonal Cinturato Intermediate / Full Wet water evacuation channels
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

function getLiveryTexture(primaryHex: string, accentHex: string, carNumber = '25'): THREE.CanvasTexture {
  const key = `${primaryHex}|${accentHex}|${carNumber}`;
  const existing = liveryTexCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich satin-to-gloss automotive gradient base
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(0.75, primaryHex);
  grad.addColorStop(1, '#11141a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Exposed carbon aero floor & rear coke-bottle undercut trim
  ctx.fillStyle = '#0e1117';
  ctx.fillRect(0, 405, 512, 107);
  ctx.fillRect(0, 0, 48, 512);
  ctx.fillRect(464, 0, 48, 512);

  // F1 25 angular speed-stripe graphics along nose & engine cover
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(106, 0);
  ctx.lineTo(132, 0);
  ctx.lineTo(118, 512);
  ctx.lineTo(92, 512);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(380, 0);
  ctx.lineTo(406, 0);
  ctx.lineTo(420, 512);
  ctx.lineTo(394, 512);
  ctx.closePath();
  ctx.fill();

  // Front nose sponsor flash + racing number emblem
  ctx.fillStyle = accentHex;
  ctx.fillRect(236, 10, 40, 148);
  ctx.fillStyle = 'rgba(10, 14, 22, 0.84)';
  ctx.fillRect(208, 62, 96, 56);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.strokeRect(209, 63, 94, 54);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 900 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(carNumber, 256, 91);

  // Subtle metallic aero shut-lines
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 2;
  for (let y = 96; y < 440; y += 84) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  liveryTexCache.set(key, tex);
  return tex;
}

/**
 * Generates a sleek, sculpted aero fuselage BufferGeometry from axial stations along Z.
 */
function buildAeroBodyGeometry(
  stations: Array<[number, number, number, number, number]>,
): THREE.BufferGeometry {
  const ringSegs = 26;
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

/**
 * Generates a gracefully swept/gull-winged aerodynamic foil across X (`-halfSpan .. +halfSpan`)
 * with realistic F1 front-wing forward nose sweep & spooned rear-wing camber.
 */
function buildSweptWingElement(
  halfSpan: number,
  chord: number,
  thickness: number,
  sweepZ: number,
  dihedralY: number,
  spoonCurve = 0,
): THREE.BufferGeometry {
  const spanSegs = 14;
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

    // 4-point closed airfoil loop at this span slice (leading-top, trailing-top, trailing-bot, leading-bot)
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
  const rRim = 0.228;
  const rShoulder = radius - 0.024;
  const pts = [
    new THREE.Vector2(rRim, -hw + 0.012),
    new THREE.Vector2(rShoulder, -hw),
    new THREE.Vector2(radius, -hw + 0.044),
    new THREE.Vector2(radius, hw - 0.044),
    new THREE.Vector2(rShoulder, hw),
    new THREE.Vector2(rRim, hw - 0.012),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

/**
 * High-detail EA Sports F1 25 inspired Ground-Effect Formula 1 Car:
 * - Clearcoated automotive bodywork with sky/sun reflections
 * - Swept gull-wing 4-element front wing & sculpted diveplane endplates
 * - Deep-undercut water-slide sidepods + cooling louvers + Venturi floor edge wing
 * - Spooned swan-neck rear wing, actuated DRS flap & flashing FIA vertical rain light
 * - F1 butterfly steering wheel with illuminated OLED telemetry display in cockpit
 * - 18" Pirelli P-Zero tyres with aero wheel covers & glowing carbon brake discs
 */
export function buildF1CarModel(options: {
  primaryColor: string;
  accentColor: string;
  compound: TyreCompound;
  isPlayer?: boolean;
  carNumber?: string;
  helmetColor?: string;
}): F1CarVisual {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const liveryTex = getLiveryTexture(options.primaryColor, options.accentColor, options.carNumber ?? '25');
  const primaryMat = new THREE.MeshPhysicalMaterial({
    map: liveryTex,
    color: 0xffffff,
    metalness: 0.12,
    roughness: 0.38,
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.34,
  });

  const solidPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.primaryColor),
    metalness: 0.12,
    roughness: 0.38,
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.34,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(options.accentColor),
    metalness: 0.14,
    roughness: 0.34,
    clearcoat: 0.58,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.34,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: getCarbonWeaveTexture(),
    color: 0xffffff,
    metalness: 0.22,
    roughness: 0.52,
    envMapIntensity: 0.24,
  });

  const darkIntakeMat = new THREE.MeshStandardMaterial({
    color: 0x050608,
    roughness: 0.94,
    metalness: 0.04,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xb0bac9,
    metalness: 0.88,
    roughness: 0.24,
    envMapIntensity: 0.55,
  });

  const rainLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
    roughness: 0.18,
  });

  // 1. Sleek 2025 Needle-Nose Monocoque & Sculpted Roll-Hoop Spine
  const monocoqueGeo = buildAeroBodyGeometry([
    [2.78, 0.125, 0.185, 0.068, 1.04], // Tapered wide F1-25 nose tip
    [2.26, 0.13, 0.255, 0.132, 1.08],  // Nose bridge over front suspension
    [1.64, 0.125, 0.385, 0.198, 1.1],  // Front bulkhead
    [0.98, 0.115, 0.48, 0.248, 1.15],  // Forward cockpit rim
    [0.35, 0.115, 0.50, 0.268, 1.15],  // Cockpit tub surround
    [-0.18, 0.115, 0.82, 0.205, 1.38], // Airbox roll-hoop peak
    [-0.86, 0.125, 0.66, 0.168, 1.35], // Tapered engine cover spine
    [-1.56, 0.135, 0.42, 0.108, 1.25], // Coke-bottle waist
    [-2.18, 0.165, 0.29, 0.068, 1.1],  // Rear gearbox & exhaust housing
  ]);
  const monocoque = new THREE.Mesh(monocoqueGeo, primaryMat);
  monocoque.castShadow = true;
  monocoque.receiveShadow = true;
  chassisGroup.add(monocoque);

  // Nose Tip Pitot Aero Sensor + Nose Camera Pods + Recessed Cockpit + Airbox Scoop + Tail Exhaust
  const pitotTube = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.19, 6), titaniumMat);
  pitotTube.position.set(0, 0.355, 1.86);
  pitotTube.rotation.x = 0.25;
  chassisGroup.add(pitotTube);

  for (const side of [-1, 1]) {
    const noseCam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.055), carbonMat);
    noseCam.position.set(side * 0.15, 0.27, 2.02);
    chassisGroup.add(noseCam);
  }

  const cockpitTub = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.84), darkIntakeMat);
  cockpitTub.position.set(0, 0.455, 0.18);
  chassisGroup.add(cockpitTub);

  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.24), carbonMat);
  headrest.position.set(0, 0.535, -0.14);
  chassisGroup.add(headrest);

  const airboxIntake = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.12), darkIntakeMat);
  airboxIntake.position.set(0, 0.72, -0.14);
  chassisGroup.add(airboxIntake);

  const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.26, 14), titaniumMat);
  exhaustPipe.rotation.x = Math.PI / 2;
  exhaustPipe.position.set(0, 0.255, -2.16);
  chassisGroup.add(exhaustPipe);

  const exhaustGlowMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });
  const exhaustCore = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.04, 12), exhaustGlowMat);
  exhaustCore.rotation.x = Math.PI / 2;
  exhaustCore.position.set(0, 0.255, -2.28);
  chassisGroup.add(exhaustCore);

  // Dorsal Sharkfin with accent highlight spine
  const sharkShape = new THREE.Shape();
  sharkShape.moveTo(-0.20, 0.80);
  sharkShape.lineTo(-1.74, 0.44);
  sharkShape.lineTo(-1.74, 0.33);
  sharkShape.lineTo(-0.20, 0.58);
  sharkShape.closePath();
  const sharkGeo = new THREE.ExtrudeGeometry(sharkShape, { depth: 0.022, bevelEnabled: false });
  sharkGeo.rotateY(Math.PI / 2);
  sharkGeo.translate(-0.011, 0, 0);
  const sharkfin = new THREE.Mesh(sharkGeo, solidPaintMat);
  sharkfin.castShadow = true;
  chassisGroup.add(sharkfin);

  const sharkTrim = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 1.54), accentMat);
  sharkTrim.position.set(0, 0.62, -0.97);
  sharkTrim.rotation.x = -0.23;
  chassisGroup.add(sharkTrim);

  // 2. Sculpted Deep-Undercut Water-Slide Sidepods + Cooling Louver Gills + Floor Stay Struts
  for (const side of [-1, 1]) {
    const podGeo = buildAeroBodyGeometry([
      [0.88, 0.23, 0.48, 0.22, 1.2],
      [0.36, 0.18, 0.46, 0.31, 1.25],
      [-0.32, 0.15, 0.39, 0.25, 1.25],
      [-1.02, 0.13, 0.28, 0.15, 1.2],
      [-1.56, 0.125, 0.20, 0.075, 1.1],
    ]);
    const pod = new THREE.Mesh(podGeo, solidPaintMat);
    pod.position.set(side * 0.43, 0, 0);
    pod.rotation.y = side * -0.05;
    pod.castShadow = true;
    chassisGroup.add(pod);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.08), darkIntakeMat);
    intake.position.set(side * 0.44, 0.34, 0.85);
    chassisGroup.add(intake);

    // Upper overbite cooling lip above radiator inlet
    const overbite = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.022, 0.16), solidPaintMat);
    overbite.position.set(side * 0.44, 0.435, 0.90);
    chassisGroup.add(overbite);

    // Sidepod top engine cooling louver gills
    for (let g = 0; g < 5; g++) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.008, 0.036), darkIntakeMat);
      gill.position.set(side * 0.43, 0.435 - g * 0.014, 0.08 - g * 0.14);
      gill.rotation.y = side * 0.24;
      chassisGroup.add(gill);
    }

    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 1.38), accentMat);
    sideStripe.position.set(side * 0.705, 0.355, 0.05);
    sideStripe.rotation.y = side * -0.095;
    chassisGroup.add(sideStripe);

    // Sculpted sidepod floor-edge winglet fence
    const bargeVane = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.36), carbonMat);
    bargeVane.position.set(side * 0.78, 0.20, 0.94);
    bargeVane.rotation.y = side * -0.14;
    chassisGroup.add(bargeVane);

    // Aero wing mirrors with dual stalks
    const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.014, 0.028), carbonMat);
    mirrorStalk.position.set(side * 0.42, 0.535, 0.54);
    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.042, 0.082), solidPaintMat);
    mirrorPod.position.set(side * 0.53, 0.55, 0.54);
    chassisGroup.add(mirrorStalk, mirrorPod);
  }

  // 3. Carbon Venturi Ground-Effect Floor & Multi-Channel Rear Diffuser
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.76, -1.90);
  floorShape.lineTo(0.76, -1.90);
  floorShape.lineTo(0.86, -0.35);
  floorShape.lineTo(0.84, 0.80);
  floorShape.lineTo(0.36, 1.15);
  floorShape.lineTo(-0.36, 1.15);
  floorShape.lineTo(-0.84, 0.80);
  floorShape.lineTo(-0.86, -0.35);
  floorShape.closePath();

  const floorGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.032, bevelEnabled: false });
  floorGeo.rotateX(Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, carbonMat);
  floorMesh.position.set(0, 0.112, 0);
  floorMesh.castShadow = true;
  floorMesh.receiveShadow = true;
  chassisGroup.add(floorMesh);

  for (const side of [-1, 1]) {
    const edgeWing = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.024, 1.54), carbonMat);
    edgeWing.position.set(side * 0.855, 0.115, -0.12);
    chassisGroup.add(edgeWing);

    const floorEdgeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 1.22), accentMat);
    floorEdgeAccent.position.set(side * 0.87, 0.12, -0.10);
    chassisGroup.add(floorEdgeAccent);

    const diffuserFence = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.36), carbonMat);
    diffuserFence.position.set(side * 0.32, 0.175, -2.02);
    const diffuserInner = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.12, 0.32), carbonMat);
    diffuserInner.position.set(side * 0.15, 0.17, -2.02);
    chassisGroup.add(diffuserFence, diffuserInner);
  }

  // 4. Sculpted Swept Gull-Wing 4-Element Front Wing + Curved Endplates
  const frontWingGroup = new THREE.Group();
  frontWingGroup.position.set(0, 0.105, 2.40);

  for (let elem = 0; elem < 4; elem++) {
    const chord = 0.145 - elem * 0.012;
    const halfSpan = 0.975 - elem * 0.012;
    const mat = elem === 3 ? solidPaintMat : carbonMat;
    const flapGeo = buildSweptWingElement(halfSpan, chord, 0.016, 0.14 - elem * 0.018, 0.032 + elem * 0.006, 0);
    const flap = new THREE.Mesh(flapGeo, mat);
    flap.position.set(0, elem * 0.028, 0.15 - elem * 0.105);
    flap.rotation.x = 0.08 + elem * 0.095;
    flap.castShadow = true;
    frontWingGroup.add(flap);
  }

  const fwAccentGeo = buildSweptWingElement(0.91, 0.036, 0.01, 0.08, 0.045, 0);
  const fwAccent = new THREE.Mesh(fwAccentGeo, accentMat);
  fwAccent.position.set(0, 0.108, -0.17);
  frontWingGroup.add(fwAccent);

  const fwEpShape = new THREE.Shape();
  fwEpShape.moveTo(-0.24, 0.0);
  fwEpShape.lineTo(0.30, 0.0);
  fwEpShape.quadraticCurveTo(0.24, 0.18, -0.14, 0.27);
  fwEpShape.quadraticCurveTo(-0.24, 0.26, -0.24, 0.0);
  const fwEndGeo = new THREE.ExtrudeGeometry(fwEpShape, { depth: 0.022, bevelEnabled: false });
  fwEndGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(fwEndGeo, solidPaintMat);
    ep.position.set(side * 0.98 - 0.011, -0.005, 0);
    ep.rotation.z = side * -0.10;
    frontWingGroup.add(ep);

    const diveplane = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.16), carbonMat);
    diveplane.position.set(side * 1.00, 0.13, 0.02);
    diveplane.rotation.x = 0.18;
    frontWingGroup.add(diveplane);
  }
  chassisGroup.add(frontWingGroup);

  // 5. Sleek Modern Spooned Swan-Neck Rear Wing + DRS Actuator Pod + Double Beam Wing + FIA Rain Light
  const rearWingGroup = new THREE.Group();
  rearWingGroup.position.set(0, 0.85, -2.17);

  const rwMainGeo = buildSweptWingElement(0.515, 0.24, 0.024, 0.0, 0.0, 0.032);
  const rwMain = new THREE.Mesh(rwMainGeo, carbonMat);
  rwMain.rotation.x = 0.12;
  rwMain.castShadow = true;
  rearWingGroup.add(rwMain);

  const beamWing = new THREE.Mesh(buildSweptWingElement(0.44, 0.14, 0.02, 0.02, 0.02, 0.015), carbonMat);
  beamWing.position.set(0, -0.34, 0.06);
  beamWing.rotation.x = 0.22;
  rearWingGroup.add(beamWing);

  const drsFlapGeo = buildSweptWingElement(0.505, 0.155, 0.022, 0.0, 0.0, 0.022);
  drsFlapGeo.translate(0, 0, 0.07);
  const drsFlap = new THREE.Mesh(drsFlapGeo, carbonMat);
  drsFlap.position.set(0, 0.095, -0.07);
  drsFlap.rotation.x = 0.22;
  const drsAccentStrip = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.012, 0.038), accentMat);
  drsAccentStrip.position.set(0, 0.012, 0.12);
  drsFlap.add(drsAccentStrip);
  rearWingGroup.add(drsFlap);

  const drsPod = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.088, 0.17), carbonMat);
  drsPod.position.set(0, 0.052, 0.02);
  rearWingGroup.add(drsPod);

  const drsLinkage = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.095, 0.028), titaniumMat);
  drsLinkage.position.set(0, 0.095, -0.02);
  rearWingGroup.add(drsLinkage);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.48, 0.12), carbonMat);
    pylon.position.set(side * 0.085, -0.22, 0.08);
    rearWingGroup.add(pylon);

    const rwEpShape = new THREE.Shape();
    rwEpShape.moveTo(-0.15, -0.40);
    rwEpShape.lineTo(0.14, -0.40);
    rwEpShape.quadraticCurveTo(0.20, -0.12, 0.20, 0.14);
    rwEpShape.quadraticCurveTo(0.04, 0.19, -0.15, 0.16);
    rwEpShape.closePath();
    const rwEpGeo = new THREE.ExtrudeGeometry(rwEpShape, { depth: 0.022, bevelEnabled: false });
    rwEpGeo.rotateY(Math.PI / 2);
    const ep = new THREE.Mesh(rwEpGeo, solidPaintMat);
    ep.position.set(side * 0.52 - 0.011, 0, 0);
    ep.castShadow = true;
    rearWingGroup.add(ep);
  }

  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.135, 0.036), rainLightMat);
  rainLight.position.set(0, -0.585, 0.05);
  rearWingGroup.add(rainLight);
  chassisGroup.add(rearWingGroup);

  // 6. Carbon Halo + Broadcast T-Cam + Sculpted Helmet + Interactive F1 Steering Wheel
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.51, -0.14),
    new THREE.Vector3(-0.19, 0.645, 0.22),
    new THREE.Vector3(0, 0.675, 0.48),
    new THREE.Vector3(0.19, 0.645, 0.22),
    new THREE.Vector3(0.22, 0.51, -0.14),
  ]);
  const haloGeo = new THREE.TubeGeometry(haloCurve, 24, 0.024, 8, false);
  const haloMesh = new THREE.Mesh(haloGeo, carbonMat);
  haloMesh.castShadow = true;
  chassisGroup.add(haloMesh);

  const haloPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 8), carbonMat);
  haloPillar.position.set(0, 0.57, 0.52);
  haloPillar.rotation.x = 0.55;
  chassisGroup.add(haloPillar);

  // F1 Multi-Function Butterfly Steering Wheel visible in Cockpit/T-Cam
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
    new THREE.SphereGeometry(0.128, 18, 14),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(options.helmetColor ?? (options.isPlayer ? '#f8fafc' : options.accentColor)),
      metalness: 0.28,
      roughness: 0.20,
      clearcoat: 0.72,
      envMapIntensity: 0.5,
    }),
  );
  helmet.position.set(0, 0.555, 0.05);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.185, 0.052, 0.13),
    new THREE.MeshPhysicalMaterial({
      color: 0x0a1020,
      metalness: 0.9,
      roughness: 0.08,
      clearcoat: 0.85,
      envMapIntensity: 0.65,
    }),
  );
  visor.position.set(0, 0.565, 0.108);
  chassisGroup.add(helmet, visor);

  // 7. Exposed Carbon Double-Wishbone Suspension + Brake Duct Scoops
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
    makeWishbone(side * 0.18, 0.33, 1.80, side * 0.72, 0.35, 1.66);
    makeWishbone(side * 0.18, 0.31, 1.48, side * 0.72, 0.35, 1.66);
    makeWishbone(side * 0.18, 0.21, 1.70, side * 0.72, 0.28, 1.66);
    makeWishbone(side * 0.12, 0.32, -1.32, side * 0.72, 0.35, -1.52);
    makeWishbone(side * 0.12, 0.30, -1.66, side * 0.72, 0.35, -1.52);
    makeWishbone(side * 0.12, 0.20, -1.46, side * 0.72, 0.28, -1.52);
  }

  // Front Wheel Aero Wake Deflectors (2025/2026 F1 wheel brow shields)
  const wakeGeo = new THREE.BoxGeometry(0.032, 0.22, 0.44);
  for (const side of [-1, 1]) {
    const wakeShield = new THREE.Mesh(wakeGeo, carbonMat);
    wakeShield.position.set(side * 0.65, 0.48, 1.84);
    wakeShield.rotation.x = 0.34;
    wakeShield.rotation.z = side * 0.16;
    chassisGroup.add(wakeShield);
  }

  // 8. 4x 18-Inch Rounded-Shoulder Pirelli Tyres (Dynamic Slick/Grooved Tread + Glowing Carbon Brakes)
  const isGroovedCompound = options.compound === 'INTERMEDIATE' || options.compound === 'WET';
  const tyreMat = new THREE.MeshStandardMaterial({
    map: isGroovedCompound ? getWetTyreRubberTexture() : getTyreRubberTexture(),
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.06,
  });
  const coverMat = new THREE.MeshStandardMaterial({
    map: getWheelCoverTexture(),
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.45,
    envMapIntensity: 0.38,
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

  const makeWheel = (isRear: boolean): THREE.Group => {
    const wGroup = new THREE.Group();
    const width = isRear ? 0.42 : 0.33;
    const radius = 0.35;

    const tyreGeo = buildF1TyreGeometry(width, radius);
    const tyre = new THREE.Mesh(tyreGeo, tyreMat);
    tyre.castShadow = true;
    wGroup.add(tyre);

    const coverGeo = new THREE.CylinderGeometry(0.228, 0.228, width + 0.008, 28);
    coverGeo.rotateZ(Math.PI / 2);
    const cover = new THREE.Mesh(coverGeo, coverMat);
    wGroup.add(cover);

    const centerNutGeo = new THREE.CylinderGeometry(0.052, 0.052, width + 0.018, 12);
    centerNutGeo.rotateZ(Math.PI / 2);
    const centerNut = new THREE.Mesh(centerNutGeo, lugMat);
    wGroup.add(centerNut);

    const ringMat = new THREE.MeshStandardMaterial({
      color: compoundColor,
      emissive: compoundColor,
      emissiveIntensity: 0.34,
      roughness: 0.35,
    });
    compoundRingMats.push(ringMat);
    const ringGeo = new THREE.TorusGeometry(0.268, 0.016, 8, 36);
    ringGeo.rotateY(Math.PI / 2);
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.x = s * (width * 0.5 - 0.008);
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
      opacity: 0.78,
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

  const isGrooved = params.compound === 'INTERMEDIATE' || params.compound === 'WET';
  const desiredMap = isGrooved ? getWetTyreRubberTexture() : getTyreRubberTexture();
  if (visual.tyreMat.map !== desiredMap) {
    visual.tyreMat.map = desiredMap;
    visual.tyreMat.needsUpdate = true;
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
