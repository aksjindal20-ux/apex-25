import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  EVOLUTION_LANES,
  EVOLUTION_SEGMENTS,
  laneIndexToLateralOffset,
  TrackEvolutionState,
} from './evolution';
import { FlagStatus, getSectorForSplineT, MarshalRaceEvents } from './flags';
import { KERB_WIDTH, PIT_HALF_WIDTH, RaceTrack, TRACK_HALF_WIDTH } from './track';
import type { WeatherState } from './types';

export interface WorldHandles {
  root: THREE.Group;
  keySun: THREE.DirectionalLight;
  startLights: THREE.Mesh[];
  pitBoxHighlightMat: THREE.MeshStandardMaterial;
  pitCrewGroup: THREE.Group;
  pitCrewArms: THREE.Mesh[];
  particleMesh: THREE.InstancedMesh;
  spawnParticles: (x: number, y: number, z: number, vx: number, vy: number, vz: number, colorHex: number, count?: number) => void;
  updateParticles: (dt: number) => void;
  updateEnvironment: (
    dt: number,
    playerX: number,
    playerZ: number,
    playerY?: number,
    playerSpeed?: number,
    playerHeading?: number,
  ) => void;
  updateWeatherVisuals: (weather: WeatherState, playerX: number, playerY: number, playerZ: number, dt: number) => void;
  updateMarshals: (flagEvents: MarshalRaceEvents, time: number) => void;
  updateTrackEvolution: (evo: TrackEvolutionState) => void;
  dispose: () => void;
}

interface MarshalPostRig {
  sector: 1 | 2 | 3;
  armPivot: THREE.Group;
  flagMesh: THREE.Mesh;
  flagMat: THREE.MeshStandardMaterial;
  flagBasePos: Float32Array;
  ledMat: THREE.MeshStandardMaterial;
  currentStatus: FlagStatus;
  phaseOffset: number;
}

const FLAG_COLORS_HEX: Record<FlagStatus, number> = {
  GREEN: 0x10b981,
  YELLOW: 0xfacc15,
  DOUBLE_YELLOW: 0xf59e0b,
  BLUE: 0x38bdf8,
  CHECKERED: 0xf8fafc,
};

function createAsphaltTexture(maxAniso: number, totalLengthM: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#363c46');
  grad.addColorStop(0.18, '#2f3540');
  grad.addColorStop(0.5, '#343b46');
  grad.addColorStop(0.82, '#2f3540');
  grad.addColorStop(1, '#363c46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Realistic multi-tone mineral aggregate noise
  for (let i = 0; i < 32000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 34 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Subtle weathered longitudinal asphalt paving joints
  ctx.fillStyle = 'rgba(15, 20, 28, 0.22)';
  ctx.fillRect(170, 0, 2, 512);
  ctx.fillRect(340, 0, 2, 512);

  // Crisp FIA white track limit edge lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(8, 0, 11, 512);
  ctx.fillRect(493, 0, 11, 512);

  // Crisp subtle transverse paving joint lines for unmistakable ground speed rush at 200+ km/h
  ctx.fillStyle = 'rgba(12, 17, 25, 0.24)';
  ctx.fillRect(0, 128, 512, 3);
  ctx.fillRect(0, 384, 512, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, Math.max(520, Math.round(totalLengthM / 3.8)));
  tex.anisotropy = maxAniso;
  return tex;
}

function createAsphaltRoughnessMap(totalLengthM: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, 256, 256);

  // High-contrast standing-water puddle pockets & damp tyre-groove sheen bands for wet weather reflections
  for (let i = 0; i < 64; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 14 + Math.random() * 36;
    const ry = 20 + Math.random() * 58;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, ry);
    grad.addColorStop(0, 'rgba(12, 12, 12, 0.94)');
    grad.addColorStop(0.65, 'rgba(42, 42, 42, 0.65)');
    grad.addColorStop(1, 'rgba(220, 220, 220, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, Math.max(180, Math.round(totalLengthM / 12)));
  return tex;
}

function createMicroBumpTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 90 + ((Math.random() * 130) | 0);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function createKerbTexture(primaryHex: string, secondaryHex: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  if (primaryHex === '#dc2626' && secondaryHex === '#16a34a') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 128, 86);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 86, 128, 85);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(0, 171, 128, 85);
  } else {
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = secondaryHex;
    ctx.fillRect(0, 128, 128, 128);
  }
  // Subtle serrated kerb shadow lines
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 128, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 460);
  tex.anisotropy = maxAniso;
  return tex;
}

function createBarrierTexture(accentHex: string, maxAniso: number, totalLengthM: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Steel Armco & TecPro concrete wall base
  ctx.fillStyle = '#182230';
  ctx.fillRect(0, 0, 512, 128);

  // Horizontal F1 corrugated Armco ribs
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 14, 512, 16);
  ctx.fillRect(0, 82, 512, 16);

  // Authentic FIA circuit accent / TecPro barrier ribbon
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 38, 256, 36);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(256, 38, 256, 36);

  // Bold F1 partner color flash blocks
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(72, 42, 112, 28);
  ctx.fillRect(328, 42, 112, 28);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(82, 48, 92, 16);
  ctx.fillStyle = accentHex;
  ctx.fillRect(338, 48, 92, 16);

  // Vertical Armco post seams
  ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
  ctx.fillRect(0, 0, 6, 128);
  ctx.fillRect(253, 0, 6, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(120, Math.round(totalLengthM / 18)), 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function createTrackSponsorBoardTexture(
  brand: string,
  bgHex: string,
  fgHex: string,
  accentHex: string,
  maxAniso: number,
  subtitle?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 116, 512, 12);

  ctx.fillStyle = fgHex;
  ctx.font = subtitle ? 'italic 900 54px sans-serif' : 'italic 900 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand, 256, subtitle ? 52 : 66, 468);

  if (subtitle) {
    ctx.fillStyle = accentHex;
    ctx.font = '800 20px sans-serif';
    ctx.fillText(subtitle, 256, 98, 440);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCheckeredTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const w = 256 / cols;
  const h = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(c * w, r * h, w, h);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGrassTexture(baseHex: string, altHex: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 32000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = altHex;
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle natural turf striping
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 32, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(280, 280);
  tex.anisotropy = maxAniso;
  return tex;
}

function createCatchFenceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 128; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 2);
  return tex;
}

function createBrakingBoardTexture(distText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 96);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 128, 12);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 120, 88);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(distText, 64, 53);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGantryBannerTexture(circuitTitle: string, accentHex: string, bgHex = '#0f172a'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 56, 512, 8);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 900 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(circuitTitle, 256, 33, 470);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitEntrySignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#facc15';
  ctx.font = '900 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIT LANE 80 KM/H', 128, 48, 224);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMarshalFlagTextures(): Record<FlagStatus, THREE.CanvasTexture> {
  const mk = (status: FlagStatus): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    if (status === 'GREEN') {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, 0, 128, 96);
    } else if (status === 'YELLOW') {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 0, 128, 96);
    } else if (status === 'DOUBLE_YELLOW') {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 0, 128, 96);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 38, 128, 20);
    } else if (status === 'BLUE') {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, 128, 96);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(0, 96);
      ctx.lineTo(128, 0);
      ctx.stroke();
    } else {
      const cols = 8;
      const rows = 6;
      const w = 128 / cols;
      const h = 96 / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(c * w, r * h, w, h);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    GREEN: mk('GREEN'),
    YELLOW: mk('YELLOW'),
    DOUBLE_YELLOW: mk('DOUBLE_YELLOW'),
    BLUE: mk('BLUE'),
    CHECKERED: mk('CHECKERED'),
  };
}

function buildRibbonGeometry(
  samples: Array<{ x: number; y: number; z: number; nx: number; nz: number; curvature?: number }>,
  leftOffset: number,
  rightOffset: number,
  yOffset: number,
  closed: boolean,
  clampInnerRadius = false,
): THREE.BufferGeometry {
  const count = samples.length;
  const ringCount = closed ? count + 1 : count;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const s = samples[r % count];
    let lOff = leftOffset;
    let rOff = rightOffset;
    if (clampInnerRadius && s.curvature && Math.abs(s.curvature) > 0.008) {
      const safeRadius = 0.9 / Math.abs(s.curvature);
      if (s.curvature > 0 && lOff < -safeRadius) lOff = -safeRadius;
      if (s.curvature > 0 && rOff < -safeRadius) rOff = -safeRadius;
      if (s.curvature < 0 && rOff > safeRadius) rOff = safeRadius;
      if (s.curvature < 0 && lOff > safeRadius) lOff = safeRadius;
      if (lOff > rOff) {
        const mid = (lOff + rOff) * 0.5;
        lOff = mid;
        rOff = mid;
      }
    }

    positions.push(
      s.x + s.nx * lOff,
      s.y + yOffset,
      s.z + s.nz * lOff,
      s.x + s.nx * rOff,
      s.y + yOffset,
      s.z + s.nz * rOff,
    );
    const v = r / Math.max(1, ringCount - 1);
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < ringCount - 1; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3D Raised Beveled FIA Kerb Ribbon with sloped inner ramp + 8.5cm crest + outer apron drop
 */
function buildBeveledKerbGeometry(
  samples: Array<{ x: number; y: number; z: number; nx: number; nz: number }>,
  side: -1 | 1,
  innerDist: number,
  outerDist: number,
): THREE.BufferGeometry {
  const count = samples.length;
  const ringCount = count + 1;
  const cols = 3;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const offsets = [
    innerDist * side,
    (innerDist + (outerDist - innerDist) * 0.52) * side,
    outerDist * side,
  ];
  const heights = [0.008, 0.085, 0.012];
  if (side < 0) {
    offsets.reverse();
    heights.reverse();
  }

  for (let r = 0; r < ringCount; r++) {
    const s = samples[r % count];
    const v = r / count;
    for (let c = 0; c < cols; c++) {
      positions.push(s.x + s.nx * offsets[c], s.y + heights[c], s.z + s.nz * offsets[c]);
      uvs.push(c / (cols - 1), v);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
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
 * Continuous Extruded Armco / Concrete Safety Barrier Ribbon framing corners seamlessly.
 * Automatically leaves clean openings on the left (-nx) pit corridor and Suzuka crossover.
 */
function buildContinuousBarrierGeometry(
  samples: Array<{ t: number; x: number; y: number; z: number; nx: number; nz: number; curvature: number }>,
  side: -1 | 1,
  lateralDist: number,
  height: number,
  skipFn?: (s: { t: number; x: number; z: number }) => boolean,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const n = samples.length;
  let prevEmitted = false;

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    if (skipFn && skipFn(s)) {
      prevEmitted = false;
      continue;
    }

    let effDist = lateralDist;
    if (Math.abs(s.curvature) > 0.008) {
      const safeR = 0.88 / Math.abs(s.curvature);
      if (s.curvature > 0 && side < 0 && effDist > safeR) effDist = safeR;
      if (s.curvature < 0 && side > 0 && effDist > safeR) effDist = safeR;
    }

    const wx = s.x + s.nx * side * effDist;
    const wz = s.z + s.nz * side * effDist;
    const baseIdx = positions.length / 3;
    const u = i / n;

    // 2 vertices: bottom & top of track-facing barrier face
    positions.push(wx, s.y - 0.1, wz);
    positions.push(wx, s.y + height, wz);
    uvs.push(u, 0, u, 1);

    if (prevEmitted) {
      const prevBase = baseIdx - 2;
      if (side > 0) {
        indices.push(prevBase, prevBase + 1, baseIdx, prevBase + 1, baseIdx + 1, baseIdx);
      } else {
        indices.push(prevBase, baseIdx, prevBase + 1, prevBase + 1, baseIdx, baseIdx + 1);
      }
    }
    prevEmitted = true;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-lane asphalt ribbon supporting smooth per-vertex rubber darkening (Track Evolution)
 * across EVOLUTION_SEGMENTS longitudinal rings × EVOLUTION_LANES cross-track lanes.
 */
function buildTrackAsphaltEvolutionGeometry(track: RaceTrack): THREE.BufferGeometry {
  const ringCount = EVOLUTION_SEGMENTS + 1;
  const cols = EVOLUTION_LANES;
  const positions = new Float32Array(ringCount * cols * 3);
  const colors = new Float32Array(ringCount * cols * 3);
  const uvs = new Float32Array(ringCount * cols * 2);
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const t = (r % EVOLUTION_SEGMENTS) / EVOLUTION_SEGMENTS;
    const s = track.getSampleAtT(t);
    const v = r / EVOLUTION_SEGMENTS;
    for (let c = 0; c < cols; c++) {
      const lat = laneIndexToLateralOffset(c);
      const u = c / (cols - 1);
      const vIdx = r * cols + c;
      positions[vIdx * 3] = s.x + s.nx * lat;
      positions[vIdx * 3 + 1] = s.y;
      positions[vIdx * 3 + 2] = s.z + s.nz * lat;

      colors[vIdx * 3] = 1.0;
      colors[vIdx * 3 + 1] = 1.0;
      colors[vIdx * 3 + 2] = 1.0;

      uvs[vIdx * 2] = u;
      uvs[vIdx * 2 + 1] = v;
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates sculpted 3D terrain hills centered directly over the real GPS circuit footprint
 * while protecting the Suzuka figure-eight lower overpass road and sloped roadbeds from terrain clipping.
 */
interface WaterBasinSpec {
  kind: 'circle' | 'rect';
  cx: number;
  cz: number;
  waterY: number;
  radius?: number;
  halfW?: number;
  halfD?: number;
}

function getWaterBasinSpec(trackId: string): WaterBasinSpec | null {
  if (trackId === 'MONACO') {
    return { kind: 'rect', cx: -220, cz: 120, halfW: 380, halfD: 380, waterY: -1.6 };
  }
  if (trackId === 'SINGAPORE') {
    return { kind: 'rect', cx: -340, cz: 260, halfW: 550, halfD: 550, waterY: -1.5 };
  }
  if (trackId === 'MELBOURNE') {
    return { kind: 'circle', cx: -440, cz: 280, radius: 190, waterY: -0.8 };
  }
  if (trackId === 'MONTREAL') {
    return { kind: 'circle', cx: 340, cz: 480, radius: 240, waterY: -1.2 };
  }
  if (trackId === 'INTERLAGOS') {
    return { kind: 'circle', cx: -310, cz: 500, radius: 92, waterY: -10.5 };
  }
  return null;
}

function buildSculptedTerrainGeometry(track: RaceTrack): THREE.BufferGeometry {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of track.samples) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const span = Math.max(maxX - minX, maxZ - minZ) + 2800;

  const geo = new THREE.PlaneGeometry(span, span, 160, 160);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, 0, cz);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const hillGain =
    track.id === 'SPA' ? 58 : track.id === 'SUZUKA' ? 30 : track.id === 'MONZA' ? 20 : 12;
  const ov = track.def.overpassCrossover;
  const waterSpec = getWaterBasinSpec(track.id);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const proj = track.projectOntoTrack(x, z);
    const dist = proj.absDist;

    let baseGroundY = proj.groundY;
    if (ov && Math.hypot(x - ov.x, z - ov.z) < 95) {
      baseGroundY = 0;
    }

    let y = baseGroundY - 0.48;
    if (dist > 44) {
      const ramp = Math.min(1, (dist - 44) / 185);
      const ridge =
        Math.sin(x * 0.0075 + 0.7) * Math.cos(z * 0.0075 - 0.4) * 0.5 +
        Math.sin((x + z) * 0.004) * 0.5 +
        0.5;
      const outerBowl = Math.min(2.1, Math.max(0, (Math.hypot(x - cx, z - cz) - span * 0.30) / 480));
      y += ramp * (ridge * hillGain + outerBowl * hillGain * 0.9);
    } else if (dist > 24) {
      y -= 0.16;
    }

    if (waterSpec && dist > 30) {
      let edgeDist = Infinity;
      if (waterSpec.kind === 'circle' && waterSpec.radius !== undefined) {
        edgeDist = Math.hypot(x - waterSpec.cx, z - waterSpec.cz) - waterSpec.radius;
      } else if (waterSpec.kind === 'rect' && waterSpec.halfW !== undefined && waterSpec.halfD !== undefined) {
        edgeDist = Math.max(
          Math.abs(x - waterSpec.cx) - waterSpec.halfW,
          Math.abs(z - waterSpec.cz) - waterSpec.halfD,
        );
      }
      if (edgeDist < 28) {
        const shoreBlend = 1 - Math.max(0, Math.min(1, (edgeDist + 10) / 38));
        const trackEdgeBlend = Math.min(1, (dist - 30) / 22);
        const basinY = waterSpec.waterY - 1.5;
        y = y + (Math.min(y, basinY) - y) * shoreBlend * trackEdgeBlend;
      }
    }

    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildGrandPrixWorld(
  scene: THREE.Scene,
  track: RaceTrack,
  maxAniso: number,
  isSoftwareGl = false,
): WorldHandles {
  const root = new THREE.Group();
  scene.add(root);

  // Per-Circuit Sky + Atmospheric Horizon Fog + Sculpted 3-Point Rig
  const isNightCircuit = track.id === 'SINGAPORE';
  const isTwilightCircuit = track.id === 'ABUDHABI';
  scene.background = isNightCircuit ? new THREE.Color(0x050914) : null;
  const sky = new Sky();
  sky.scale.setScalar(5600);
  sky.visible = !isNightCircuit;
  root.add(sky);
  const skyUniforms = sky.material.uniforms;
  skyUniforms['turbidity'].value = track.meta.skyTurbidity;
  skyUniforms['rayleigh'].value = isNightCircuit ? 0.35 : isTwilightCircuit ? 2.4 : track.id === 'SPA' ? 1.85 : 1.35;
  skyUniforms['mieCoefficient'].value = isTwilightCircuit ? 0.008 : 0.0045;
  skyUniforms['mieDirectionalG'].value = 0.84;

  const sunDir = new THREE.Vector3();
  sunDir.setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - track.meta.sunElevationDeg),
    THREE.MathUtils.degToRad(track.meta.sunAzimuthDeg),
  );
  skyUniforms['sunPosition'].value.copy(sunDir);
  const fogHex = isNightCircuit
    ? 0x0b1322
    : isTwilightCircuit
      ? 0x2a1f36
      : track.id === 'SPA'
        ? 0xb7cadc
        : 0xcbd9e8;
  const baseFogDensity = isNightCircuit ? 0.00065 : 0.00055;
  scene.fog = new THREE.FogExp2(fogHex, baseFogDensity);

  const hemi = new THREE.HemisphereLight(
    isNightCircuit ? 0x3b4d6b : isTwilightCircuit ? 0xc084fc : 0xd4e7ff,
    isNightCircuit ? 0x0f172a : 0x243320,
    isNightCircuit ? 0.58 : isTwilightCircuit ? 0.68 : 0.76,
  );
  root.add(hemi);

  const keySun = new THREE.DirectionalLight(
    isNightCircuit ? 0xe0f2fe : isTwilightCircuit ? 0xfdba74 : 0xfff1d6,
    isNightCircuit ? 1.55 : isTwilightCircuit ? 1.85 : 2.05,
  );
  keySun.position.copy(sunDir).multiplyScalar(220);
  if (isNightCircuit) {
    keySun.position.set(80, 140, 80); // Stadium floodlight elevation key at night
  }
  keySun.castShadow = true;
  const shadowRes = isSoftwareGl ? 1024 : 2048;
  keySun.shadow.mapSize.set(shadowRes, shadowRes);
  keySun.shadow.camera.near = 15;
  keySun.shadow.camera.far = 520;
  keySun.shadow.camera.left = -110;
  keySun.shadow.camera.right = 110;
  keySun.shadow.camera.top = 110;
  keySun.shadow.camera.bottom = -110;
  keySun.shadow.bias = -0.0005;
  keySun.shadow.normalBias = 0.02;
  root.add(keySun);
  root.add(keySun.target);

  const rimLight = new THREE.DirectionalLight(isNightCircuit ? 0x38bdf8 : 0x93c5fd, isNightCircuit ? 0.65 : 0.42);
  rimLight.position.set(-sunDir.x * 160, 85, -sunDir.z * 160);
  root.add(rimLight);

  // Sculpted Terrain Apron
  const grassBump = createMicroBumpTexture(260, 260);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: createGrassTexture(track.meta.grassBase, track.meta.grassAlt, maxAniso),
    bumpMap: grassBump,
    bumpScale: 0.14,
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
  });
  const terrain = new THREE.Mesh(buildSculptedTerrainGeometry(track), terrainMat);
  terrain.receiveShadow = true;
  root.add(terrain);

  // Main Asphalt Circuit Ribbon with aggregate grain bump relief + puddle roughnessMap + Track Evolution
  const asphaltTex = createAsphaltTexture(maxAniso, track.totalLength);
  const asphaltRoughMap = createAsphaltRoughnessMap(track.totalLength);
  const asphaltBump = createMicroBumpTexture(8, Math.max(220, Math.round(track.totalLength / 8)));
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughnessMap: asphaltRoughMap,
    bumpMap: asphaltBump,
    bumpScale: 0.048,
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.05,
    envMapIntensity: 0.14,
  });
  const trackGeo = buildTrackAsphaltEvolutionGeometry(track);
  const trackMesh = new THREE.Mesh(trackGeo, asphaltMat);
  trackMesh.receiveShadow = true;
  root.add(trackMesh);

  // Pit Lane Ribbon + Yellow FIA Pit Lane Borders
  const pitAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x262b36,
    roughnessMap: asphaltRoughMap,
    bumpMap: asphaltBump,
    bumpScale: 0.035,
    roughness: 0.78,
    metalness: 0.05,
    envMapIntensity: 0.14,
  });
  const pitMesh = new THREE.Mesh(
    buildRibbonGeometry(track.pitSamples, -PIT_HALF_WIDTH, PIT_HALF_WIDTH, -0.008, false, false),
    pitAsphaltMat,
  );
  pitMesh.receiveShadow = true;
  root.add(pitMesh);

  const pitStripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  root.add(
    new THREE.Mesh(buildRibbonGeometry(track.pitSamples, -PIT_HALF_WIDTH, -(PIT_HALF_WIDTH - 0.25), 0.012, false, false), pitStripeMat),
    new THREE.Mesh(buildRibbonGeometry(track.pitSamples, PIT_HALF_WIDTH - 0.25, PIT_HALF_WIDTH, 0.012, false, false), pitStripeMat),
  );

  // Circuit-Themed 3D Raised Beveled FIA Kerbs
  const kerbTex = createKerbTexture(track.meta.kerbPrimary, track.meta.kerbSecondary, maxAniso);
  kerbTex.repeat.set(1, Math.max(460, Math.round(track.totalLength / 6)));
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbTex,
    color: 0xffffff,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  root.add(
    new THREE.Mesh(buildBeveledKerbGeometry(track.samples, -1, TRACK_HALF_WIDTH, TRACK_HALF_WIDTH + 1.48), kerbMat),
    new THREE.Mesh(buildBeveledKerbGeometry(track.samples, 1, TRACK_HALF_WIDTH, TRACK_HALF_WIDTH + 1.48), kerbMat),
  );

  // F1 Painted FIA Green/Circuit Verge Strip + Tarmac Runoff + Gravel Traps
  const fiaVergeColor = track.id === 'MONZA' ? 0x1e5c32 : track.id === 'SILVERSTONE' ? 0x22466e : 0x1b5239;
  const vergeMat = new THREE.MeshStandardMaterial({
    color: fiaVergeColor,
    roughness: 0.78,
  });
  const runoffMat = new THREE.MeshStandardMaterial({
    color: track.id === 'SILVERSTONE' ? 0x283244 : track.id === 'MONZA' ? 0x2c3439 : 0x363e4d,
    roughness: 0.88,
  });
  const gravelMat = new THREE.MeshStandardMaterial({
    color: track.id === 'SPA' ? 0x7c7568 : 0xa3957e,
    bumpMap: grassBump,
    bumpScale: 0.16,
    roughness: 0.98,
  });
  root.add(
    new THREE.Mesh(buildRibbonGeometry(track.samples, -(TRACK_HALF_WIDTH + 3.0), -(TRACK_HALF_WIDTH + 1.48), -0.02, true, true), vergeMat),
    new THREE.Mesh(buildRibbonGeometry(track.samples, TRACK_HALF_WIDTH + 1.48, TRACK_HALF_WIDTH + 3.0, -0.02, true, true), vergeMat),
    new THREE.Mesh(buildRibbonGeometry(track.samples, -13.2, -(TRACK_HALF_WIDTH + 3.0), -0.04, true, true), runoffMat),
    new THREE.Mesh(buildRibbonGeometry(track.samples, TRACK_HALF_WIDTH + 3.0, 13.2, -0.04, true, true), runoffMat),
    new THREE.Mesh(buildRibbonGeometry(track.samples, -18.5, -13.2, -0.07, true, true), gravelMat),
    new THREE.Mesh(buildRibbonGeometry(track.samples, 13.2, 18.5, -0.07, true, true), gravelMat),
  );

  // Checkered Start/Finish Line & All 10 F1 Starting Grid Boxes aligned to Start Tangent
  const s0 = track.getSampleAtT(0);
  const startHeading = Math.atan2(s0.tx, s0.tz);
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, 3.4),
    new THREE.MeshStandardMaterial({
      map: createCheckeredTexture(maxAniso),
      color: 0xffffff,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  finishLine.rotation.x = -Math.PI / 2;
  finishLine.rotation.z = startHeading;
  finishLine.position.set(s0.x, s0.y + 0.03, s0.z);
  root.add(finishLine);

  const gridBoxMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
  for (let i = 0; i < 22; i++) {
    const slot = track.getStartGridTransform(i);
    const box = new THREE.Mesh(new THREE.RingGeometry(1.38, 1.54, 4), gridBoxMat);
    box.rotation.x = -Math.PI / 2;
    box.rotation.z = Math.PI / 4 + slot.heading;
    box.position.set(slot.x, slot.y + 0.025, slot.z);
    root.add(box);
  }

  // Circuit-Branded Starting Lights Truss Gantry aligned to Start Line
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(s0.x, s0.y, s0.z);
  gantryGroup.rotation.y = startHeading;
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.28 });
  const accentBannerHex =
    track.id === 'MONZA'
      ? '#16a34a'
      : track.id === 'SPA'
        ? '#eab308'
        : track.id === 'SILVERSTONE'
          ? '#2563eb'
          : '#e11d48';
  const bannerMat = new THREE.MeshStandardMaterial({
    map: createGantryBannerTexture(`ROLEX · ${track.meta.name} GRAND PRIX`, accentBannerHex, '#064e3b'),
    roughness: 0.38,
    metalness: 0.22,
  });

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.8, 0.85), steelMat);
    pillar.position.set(side * (TRACK_HALF_WIDTH + 2.2), 3.9, 0);
    pillar.castShadow = true;
    gantryGroup.add(pillar);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 5.4, 1.5, 1.05), bannerMat);
  bridge.position.set(0, 6.8, 0);
  bridge.castShadow = true;
  gantryGroup.add(bridge);

  const startLights: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.05, 0.3), steelMat);
    pod.position.set((i - 2) * 1.45, 5.45, -0.42);
    gantryGroup.add(pod);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x3f0e0e, emissive: 0xef4444, emissiveIntensity: 0 }),
    );
    bulb.position.set((i - 2) * 1.45, 5.45, -0.58);
    gantryGroup.add(bulb);
    startLights.push(bulb);
  }
  root.add(gantryGroup);

  // FIA DRS Zone Overhead Arches, Asphalt "DRS" Stencil Lines & Entry/Exit Boards
  const drsMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.72,
  });
  const drsLineMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const drsStencilCanvas = document.createElement('canvas');
  drsStencilCanvas.width = 256;
  drsStencilCanvas.height = 128;
  const dCtx = drsStencilCanvas.getContext('2d')!;
  dCtx.clearRect(0, 0, 256, 128);
  dCtx.fillStyle = '#10b981';
  dCtx.fillRect(0, 8, 256, 14);
  dCtx.fillStyle = '#f8fafc';
  dCtx.font = 'italic 900 72px sans-serif';
  dCtx.textAlign = 'center';
  dCtx.textBaseline = 'middle';
  dCtx.fillText('DRS', 128, 76);
  const drsStencilTex = new THREE.CanvasTexture(drsStencilCanvas);
  drsStencilTex.colorSpace = THREE.SRGBColorSpace;
  const drsStencilMat = new THREE.MeshBasicMaterial({
    map: drsStencilTex,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  const drsBoardTex = createGantryBannerTexture('DRS ZONE', '#10b981');
  const drsBoardMat = new THREE.MeshBasicMaterial({ map: drsBoardTex });

  for (const zone of track.drsZones) {
    const sStart = track.getSampleAtT(zone.startT);
    const startYaw = Math.atan2(sStart.tx, sStart.tz);
    const drsArch = new THREE.Group();
    drsArch.position.set(sStart.x, sStart.y, sStart.z);
    drsArch.rotation.y = startYaw;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 2.4, 0.58, 0.4), drsMat);
    bar.position.y = 5.5;
    drsArch.add(bar);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.6, 0.35), steelMat);
      post.position.set(side * (TRACK_HALF_WIDTH + 1.2), 2.8, 0);
      drsArch.add(post);
    }
    root.add(drsArch);

    // Asphalt painted "DRS" stencil & white/green detection line at zone entry
    const startStencil = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.6), drsStencilMat);
    startStencil.rotation.x = -Math.PI / 2;
    startStencil.rotation.z = startYaw;
    startStencil.position.set(sStart.x, sStart.y + 0.035, sStart.z);
    root.add(startStencil);

    // Side-of-track DRS Entry board + DRS End Line
    const entryBoard = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 0.16), drsBoardMat);
    entryBoard.position.set(
      sStart.x + sStart.nx * (TRACK_HALF_WIDTH + 2.5),
      sStart.y + 1.45,
      sStart.z + sStart.nz * (TRACK_HALF_WIDTH + 2.5),
    );
    entryBoard.rotation.y = startYaw;
    root.add(entryBoard);

    const sEnd = track.getSampleAtT(zone.endT);
    const endYaw = Math.atan2(sEnd.tx, sEnd.tz);
    const endLine = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, 0.65), drsLineMat);
    endLine.rotation.x = -Math.PI / 2;
    endLine.rotation.z = endYaw;
    endLine.position.set(sEnd.x, sEnd.y + 0.032, sEnd.z);
    root.add(endLine);
  }

  // Braking Distance Marker Boards (150m, 100m, 50m) with mounting posts
  const boardMats = [
    new THREE.MeshBasicMaterial({ map: createBrakingBoardTexture('150') }),
    new THREE.MeshBasicMaterial({ map: createBrakingBoardTexture('100') }),
    new THREE.MeshBasicMaterial({ map: createBrakingBoardTexture('50') }),
  ];
  const boardGeo = new THREE.BoxGeometry(1.55, 1.08, 0.14);
  const boardPostGeo = new THREE.BoxGeometry(0.14, 1.25, 0.14);
  for (const bzT of track.brakingZoneTs) {
    [135, 90, 45].forEach((mBack, idx) => {
      const sampleT = ((bzT - mBack / track.totalLength) % 1 + 1) % 1;
      const s = track.getSampleAtT(sampleT);
      const sideSign = -1;
      const bx = s.x + s.nx * sideSign * (TRACK_HALF_WIDTH + 3.2);
      const bz = s.z + s.nz * sideSign * (TRACK_HALF_WIDTH + 3.2);
      const yaw = Math.atan2(s.tx, s.tz);
      const board = new THREE.Mesh(boardGeo, boardMats[idx]);
      board.position.set(bx, s.y + 1.28, bz);
      board.rotation.y = yaw;
      const post = new THREE.Mesh(boardPostGeo, steelMat);
      post.position.set(bx, s.y + 0.52, bz);
      post.rotation.y = yaw;
      root.add(board, post);
    });
  }

  // Pit Entry 80 KM/H Speed Limit Overhead Gantry & Pit Exit Signal
  const pitEntrySample = track.pitSamples[14] ?? track.pitSamples[0];
  const pitEntryArch = new THREE.Group();
  pitEntryArch.position.set(pitEntrySample.x, pitEntrySample.y, pitEntrySample.z);
  pitEntryArch.rotation.y = Math.atan2(pitEntrySample.tx, pitEntrySample.tz);
  const pitSign = new THREE.Mesh(
    new THREE.BoxGeometry(PIT_HALF_WIDTH * 2 + 1.2, 1.25, 0.35),
    new THREE.MeshBasicMaterial({ map: createPitEntrySignTexture() }),
  );
  pitSign.position.y = 4.6;
  pitEntryArch.add(pitSign);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.8, 0.28), steelMat);
    leg.position.set(side * (PIT_HALF_WIDTH + 0.45), 2.4, 0);
    pitEntryArch.add(leg);
  }
  root.add(pitEntryArch);

  // Heading-Aligned F1 Pit Complex, Race Control Tower, Illuminated Pit Box & Animated Pit Crew
  const boxMidIdx = Math.round(0.54 * (track.pitSamples.length - 1));
  const boxSample = track.pitSamples[boxMidIdx];
  const boxHeading = Math.atan2(boxSample.tx, boxSample.tz);

  const pitComplexGroup = new THREE.Group();
  pitComplexGroup.position.set(boxSample.x, boxSample.y, boxSample.z);
  pitComplexGroup.rotation.y = boxHeading;
  root.add(pitComplexGroup);

  // Local coordinates relative to pitBox: -X is left paddock side (+nx = -cos/sin; actually boxNx = -hz, so -boxNx is +X local? Wait: rotation.y = theta maps local +Z to fwd(sin,cos) and local +X to (cos, -sin) = -nx!! So local +X IS paddock left side!)
  const bldgOffsetX = 12; // 12m into local +X paddock side (-boxNx)
  const pitBuilding = new THREE.Mesh(
    new THREE.BoxGeometry(10, 10.0, 126),
    new THREE.MeshStandardMaterial({
      color: track.id === 'SILVERSTONE' ? 0x334155 : 0x1b212c,
      roughness: 0.46,
      metalness: 0.48,
    }),
  );
  pitBuilding.position.set(bldgOffsetX, 3.8, 0);
  pitBuilding.castShadow = true;
  pitBuilding.receiveShadow = true;
  pitComplexGroup.add(pitBuilding);

  const paddockGlassMat = new THREE.MeshPhysicalMaterial({
    color: track.id === 'SILVERSTONE' ? 0x7dd3fc : 0x38bdf8,
    metalness: 0.85,
    roughness: 0.08,
    clearcoat: 1.0,
    envMapIntensity: 1.2,
  });
  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.4, 118), paddockGlassMat);
  glassBand.position.set(bldgOffsetX - 5.1, 6.3, 0);
  pitComplexGroup.add(glassBand);

  const controlTowerBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 19.7, 7.2), steelMat);
  controlTowerBase.position.set(bldgOffsetX + 3.5, 8.65, -62);
  controlTowerBase.castShadow = true;
  const controlTowerCab = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.8, 9.6), paddockGlassMat);
  controlTowerCab.position.set(bldgOffsetX + 3.5, 19.6, -62);
  const controlTowerRoof = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.7, 11.0), steelMat);
  controlTowerRoof.position.set(bldgOffsetX + 3.5, 21.8, -62);
  pitComplexGroup.add(controlTowerBase, controlTowerCab, controlTowerRoof);

  const garageDoorMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.38, metalness: 0.65 });
  const garageLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.95,
  });
  for (let g = -48; g <= 60; g += 12) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 7.6), garageDoorMat);
    door.position.set(bldgOffsetX - 5.1, 1.7, g);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 8.0), garageLightMat);
    strip.position.set(bldgOffsetX - 5.1, 3.6, g);
    pitComplexGroup.add(door, strip);
  }

  const pitRoofColor =
    track.id === 'MONZA'
      ? 0xdc2626
      : track.id === 'SILVERSTONE'
        ? 0xe2e8f0
        : track.id === 'SPA'
          ? 0xeab308
          : 0xe11d48;
  const pitRoofTrim = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 0.7, 130),
    new THREE.MeshStandardMaterial({ color: pitRoofColor, roughness: 0.32, metalness: 0.42 }),
  );
  pitRoofTrim.position.set(bldgOffsetX - 0.8, 9.0, 0);
  if (track.id === 'SILVERSTONE') {
    pitRoofTrim.rotation.z = -0.14;
  }
  pitComplexGroup.add(pitRoofTrim);

  // Paddock Roof Track-Facing Real F1 Sponsor Fascia Billboards
  const fasciaSponsors: Array<[string, string, string, string, string]> = [
    ['FORMULA 1', '#0f172a', '#f8fafc', '#e11d48', '2026 WORLD CHAMPIONSHIP'],
    ['PIRELLI', '#111827', '#facc15', '#dc2626', 'OFFICIAL TYRE SUPPLIER'],
    ['aramco', '#064e3b', '#f8fafc', '#14b8a6', 'GLOBAL PARTNER'],
    ['ROLEX', '#052e16', '#facc15', '#eab308', 'OFFICIAL TIMEPIECE'],
  ];
  for (let fi = 0; fi < fasciaSponsors.length; fi++) {
    const [brand, bg, fg, acc, sub] = fasciaSponsors[fi];
    const fMat = new THREE.MeshStandardMaterial({
      map: createTrackSponsorBoardTexture(brand, bg, fg, acc, maxAniso, sub),
      roughness: 0.36,
      metalness: 0.18,
    });
    const fMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 2.2), fMat);
    fMesh.position.set(bldgOffsetX - 5.2, 8.2, -42 + fi * 28);
    fMesh.rotation.y = -Math.PI / 2;
    pitComplexGroup.add(fMesh);
  }

  // Pit Exit Bollards + Light Gantry
  const pitExitPt = track.pitSamples[track.pitSamples.length - 8];
  const pitExitPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.8, 0.28), steelMat);
  pitExitPost.position.set(pitExitPt.x + pitExitPt.nx * 5.2, pitExitPt.y + 1.9, pitExitPt.z + pitExitPt.nz * 5.2);
  const pitExitLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.35, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x10b981, emissiveIntensity: 1.5 }),
  );
  pitExitLight.position.set(pitExitPt.x + pitExitPt.nx * 5.2, pitExitPt.y + 3.4, pitExitPt.z + pitExitPt.nz * 5.2);
  root.add(pitExitPost, pitExitLight);

  // Illuminated Heading-Aligned Pit Box Target Pad + Lollipop Sign & Pit Crew
  const pitBoxHighlightMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.92,
  });
  const pitBoxOutline = new THREE.Mesh(new THREE.RingGeometry(3.0, 3.55, 4), pitBoxHighlightMat);
  pitBoxOutline.rotation.x = -Math.PI / 2;
  pitBoxOutline.rotation.z = Math.PI / 4;
  pitBoxOutline.position.set(0, 0.035, 0);
  pitComplexGroup.add(pitBoxOutline);

  const pitCrewGroup = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.48 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.4 });
  const pitCrewArms: THREE.Mesh[] = [];
  for (const [cx, cz] of [
    [-1.7, 1.8],
    [1.7, 1.8],
    [-1.7, -1.6],
    [1.7, -1.6],
    [0, 3.6],
  ]) {
    const mech = new THREE.Group();
    mech.position.set(cx, 0, cz);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.15, 8), suitMat);
    torso.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), helmetMat);
    head.position.y = 1.48;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.55), suitMat);
    arm.position.set(0, 0.95, cx > 0 ? -0.25 : 0.25);
    mech.add(torso, head, arm);
    pitCrewArms.push(arm);
    pitCrewGroup.add(mech);
  }
  pitComplexGroup.add(pitCrewGroup);

  const isNearPitLane = (x: number, z: number, clearance: number) => {
    for (let i = 0; i < track.pitSamples.length; i += 2) {
      const p = track.pitSamples[i];
      if (Math.hypot(x - p.x, z - p.z) < clearance) return true;
    }
    return false;
  };

  // Continuous Textured FIA Armco & TecPro Perimeter Safety Walls + Painted Pit Wall!
  const barrierTex = createBarrierTexture(accentBannerHex, maxAniso, track.totalLength);
  const barrierMat = new THREE.MeshStandardMaterial({
    map: barrierTex,
    roughness: 0.68,
    metalness: 0.25,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const isPitCorridorSample = (s: { t: number; x: number; z: number }) => {
    if (s.t >= track.def.pitEntryT - 0.015 || s.t <= track.def.pitExitT + 0.015) return true;
    if (track.id === 'SUZUKA' && track.def.overpassCrossover) {
      const ov = track.def.overpassCrossover;
      if (Math.hypot(s.x - ov.x, s.z - ov.z) < 28) return true;
    }
    return false;
  };
  const isCrossoverSample = (s: { x: number; z: number }) => {
    if (track.id === 'SUZUKA' && track.def.overpassCrossover) {
      const ov = track.def.overpassCrossover;
      return Math.hypot(s.x - ov.x, s.z - ov.z) < 28;
    }
    return false;
  };

  const barrierRight = new THREE.Mesh(
    buildContinuousBarrierGeometry(track.samples, 1, 18.4, 1.28, isCrossoverSample),
    barrierMat,
  );
  const barrierLeft = new THREE.Mesh(
    buildContinuousBarrierGeometry(track.samples, -1, 18.4, 1.28, isPitCorridorSample),
    barrierMat,
  );
  root.add(barrierRight, barrierLeft);

  // Continuous FIA Pit Wall separating main straight from Pit Lane, strictly outside track + kerb
  const pitWallSamples = track.pitSamples.filter((ps) => {
    const wx = ps.x + ps.nx * PIT_HALF_WIDTH;
    const wz = ps.z + ps.nz * PIT_HALF_WIDTH;
    const proj = track.projectOntoTrack(wx, wz);
    return ps.t >= 0.16 && ps.t <= 0.84 && proj.absDist >= TRACK_HALF_WIDTH + KERB_WIDTH + 0.15;
  });
  if (pitWallSamples.length > 6) {
    const pitWallLeft = new THREE.Mesh(
      buildRibbonGeometry(pitWallSamples, PIT_HALF_WIDTH, PIT_HALF_WIDTH + 0.65, 0.55, false, false),
      barrierMat,
    );
    const pitWallFace = new THREE.Mesh(
      buildContinuousBarrierGeometry(
        pitWallSamples.map((p) => ({ ...p, curvature: 0 })),
        1,
        PIT_HALF_WIDTH + 0.05,
        1.15,
      ),
      barrierMat,
    );
    root.add(pitWallLeft, pitWallFace);
  }

  // Track-Aligned Covered Grandstands + Instanced Spectator Crowds
  const standMat = new THREE.MeshStandardMaterial({ color: 0x2a3342, roughness: 0.72 });
  const tierColor =
    track.id === 'MONZA' ? 0xdc2626 : track.id === 'SPA' ? 0xeab308 : track.id === 'SILVERSTONE' ? 0x2563eb : 0xe11d48;
  const tierMat = new THREE.MeshStandardMaterial({ color: tierColor, roughness: 0.58 });
  const standRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.45 });

  const crowdPositions: Array<{ x: number; y: number; z: number }> = [];
  for (const standT of [0.986, 0.012, 0.11, 0.30, 0.48, 0.67, 0.85]) {
    const s = track.getSampleAtT(standT);
    const side = standT === 0.986 || standT === 0.012 ? 1 : standT > 0.5 ? 1 : -1;
    const gx = s.x + s.nx * side * 27.5;
    const gz = s.z + s.nz * side * 27.5;
    const projCheck = track.projectOntoTrack(gx, gz);
    if (
      projCheck.absDist < 22 ||
      isNearPitLane(gx, gz, 26) ||
      Math.hypot(gx - track.pitBuildingPos.x, gz - track.pitBuildingPos.z) < 46
    ) {
      continue;
    }

    const stand = new THREE.Group();
    stand.position.set(gx, s.y, gz);
    const yaw = Math.atan2(s.tx, s.tz) + (side > 0 ? Math.PI : 0);
    stand.rotation.y = yaw;
    const len = standT === 0.986 || standT === 0.012 ? 78 : 48;
    const base = new THREE.Mesh(new THREE.BoxGeometry(10, 6.4, len), standMat);
    base.position.y = 2.0;
    base.castShadow = true;
    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, len - 2), tierMat);
    tier1.position.set(2.4, 3.6, 0);
    const tier2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, len - 2), tierMat);
    tier2.position.set(-0.6, 5.1, 0);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.5, len + 2), standRoofMat);
    canopy.position.set(0.8, 8.2, 0);
    stand.add(base, tier1, tier2, canopy);
    root.add(stand);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    for (let zLoc = -(len * 0.44); zLoc <= len * 0.44; zLoc += 2.2) {
      for (const [xLoc, yLoc] of [
        [2.4, 4.9],
        [-0.6, 6.4],
      ]) {
        const wx = gx + xLoc * cosY + zLoc * sinY;
        const wz = gz - xLoc * sinY + zLoc * cosY;
        crowdPositions.push({ x: wx, y: s.y + yLoc, z: wz });
      }
    }
  }

  if (crowdPositions.length > 0) {
    const specGeo = new THREE.CapsuleGeometry(0.24, 0.48, 3, 5);
    const specMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const crowdInst = new THREE.InstancedMesh(specGeo, specMat, crowdPositions.length);
    const cDummy = new THREE.Object3D();
    const specPalette = [
      new THREE.Color(0xef4444),
      new THREE.Color(0xfacc15),
      new THREE.Color(0x38bdf8),
      new THREE.Color(0xf8fafc),
      new THREE.Color(0xf97316),
      new THREE.Color(0x10b981),
    ];
    for (let i = 0; i < crowdPositions.length; i++) {
      const cp = crowdPositions[i];
      cDummy.position.set(cp.x, cp.y, cp.z);
      cDummy.rotation.set(0, (i * 0.7) % Math.PI, 0);
      cDummy.updateMatrix();
      crowdInst.setMatrixAt(i, cDummy.matrix);
      crowdInst.setColorAt(i, specPalette[(i * 7) % specPalette.length]);
    }
    crowdInst.instanceMatrix.needsUpdate = true;
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    crowdInst.computeBoundingSphere();
    root.add(crowdInst);
  }

  // Real F1 Sponsor Trackside Barrier Hoarding Billboards (always upright & facing drivers)
  const trackSponsorConfigs: Array<[string, string, string, string, string]> = [
    ['PIRELLI', '#0f172a', '#facc15', '#dc2626', 'POWER IS NOTHING WITHOUT CONTROL'],
    ['aramco', '#064e3b', '#f8fafc', '#2dd4bf', 'FORMULA 1 GLOBAL PARTNER'],
    ['ROLEX', '#052e16', '#facc15', '#eab308', 'OFFICIAL TIMEPIECE'],
    ['DHL', '#facc15', '#dc2626', '#dc2626', 'OFFICIAL LOGISTICS PARTNER'],
    ['QATAR AIRWAYS', '#4c0519', '#f8fafc', '#f43f5e', 'OFFICIAL AIRLINE PARTNER'],
    ['AWS', '#0f172a', '#f8fafc', '#f97316', 'OFFICIAL CLOUD PROVIDER'],
    ['Lenovo', '#b91c1c', '#f8fafc', '#0f172a', 'OFFICIAL TECHNOLOGY PARTNER'],
    ['CRYPTO.COM', '#0c1638', '#38bdf8', '#2563eb', 'FORMULA 1 PARTNER'],
  ];
  const sponsorBoardMats = trackSponsorConfigs.map(
    ([brand, bg, fg, acc, sub]) =>
      new THREE.MeshStandardMaterial({
        map: createTrackSponsorBoardTexture(brand, bg, fg, acc, maxAniso, sub),
        roughness: 0.42,
        metalness: 0.14,
      }),
  );
  const trackBoardGeo = new THREE.PlaneGeometry(11.5, 2.1);
  const trackBoardCount = 34;
  for (let i = 0; i < trackBoardCount; i++) {
    const bt = (0.025 + i / trackBoardCount) % 1;
    const s = track.getSampleAtT(bt);
    const side: -1 | 1 = i % 2 === 0 ? 1 : -1;
    const dist = 17.8;
    const bx = s.x + s.nx * side * dist;
    const bz = s.z + s.nz * side * dist;
    if (
      (side < 0 && isPitCorridorSample(s)) ||
      isNearPitLane(bx, bz, 15) ||
      isCrossoverSample(s)
    ) {
      continue;
    }
    const board = new THREE.Mesh(trackBoardGeo, sponsorBoardMats[i % sponsorBoardMats.length]);
    board.position.set(bx, s.y + 1.55, bz);
    board.rotation.y = Math.atan2(-s.nx * side, -s.nz * side);
    root.add(board);
  }

  // Real F1 Sponsor Overhead Bridges Around the Circuit
  const bridgeSpecs: Array<{ t: number; title: string; accent: string; bg: string }> = [
    { t: 0.14, title: 'PIRELLI · P ZERO', accent: '#facc15', bg: '#0f172a' },
    { t: 0.28, title: 'aramco · GLOBAL PARTNER', accent: '#14b8a6', bg: '#064e3b' },
    { t: 0.44, title: 'ROLEX · OFFICIAL TIMEPIECE', accent: '#eab308', bg: '#052e16' },
    { t: 0.59, title: 'DHL · OFFICIAL LOGISTICS', accent: '#dc2626', bg: '#854d0e' },
    { t: 0.74, title: 'QATAR AIRWAYS · FORMULA 1', accent: '#fb7185', bg: '#4c0519' },
    { t: 0.89, title: 'AWS · POWERED BY AWS', accent: '#f97316', bg: '#0f172a' },
  ];
  bridgeSpecs.forEach((b) => {
    const s = track.getSampleAtT(b.t);
    const bridgeGrp = new THREE.Group();
    bridgeGrp.position.set(s.x, s.y, s.z);
    bridgeGrp.rotation.y = Math.atan2(s.tx, s.tz);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.2, 0.6), steelMat);
      post.position.set(side * (TRACK_HALF_WIDTH + 2.5), 3.6, 0);
      bridgeGrp.add(post);
    }
    const mat = new THREE.MeshStandardMaterial({
      map: createGantryBannerTexture(b.title, b.accent, b.bg),
      roughness: 0.36,
      metalness: 0.18,
    });
    const span = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 5.8, 1.45, 0.75),
      mat,
    );
    span.position.y = 6.6;
    bridgeGrp.add(span);
    root.add(bridgeGrp);
  });

  // Animated 3D Track Marshal Stations + Synced FIA Digital Flag LED Boards
  const marshalStations: MarshalPostRig[] = [];
  const flagTextures = createMarshalFlagTextures();
  const suitOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
  const vestYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.16,
    roughness: 0.5,
  });
  const marshalHelmetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.35 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 });

  const stationDefs: Array<{ t: number; side: number; sectorOverride?: 1 | 2 | 3 }> = [
    { t: 0.988, side: 1 },
    { t: 0.04, side: 1 },
    { t: 0.14, side: 1 },
    { t: 0.35, side: -1 },
    { t: 0.50, side: 1 },
    { t: 0.68, side: -1 },
    { t: 0.85, side: 1 },
  ];

  stationDefs.forEach((stDef, idx) => {
    const s = track.getSampleAtT(stDef.t);
    const side = stDef.side;
    const postX = s.x + s.nx * side * 14.2;
    const postZ = s.z + s.nz * side * 14.2;
    if (track.projectOntoTrack(postX, postZ).inPitLane || isNearPitLane(postX, postZ, 15)) return;

    const stationGrp = new THREE.Group();
    stationGrp.position.set(postX, s.y, postZ);
    stationGrp.rotation.y = Math.atan2(-s.nx * side, -s.nz * side);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 2.4), steelMat);
    deck.position.y = 1.65;
    stationGrp.add(deck);
    for (const pxOff of [-1.2, 1.2]) {
      for (const pzOff of [-1.0, 1.0]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.45, 0.16), steelMat);
        leg.position.set(pxOff, 0.425, pzOff);
        stationGrp.add(leg);
      }
    }
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.1), vestYellowMat);
    frontRail.position.set(0, 2.45, 1.15);
    const canopyPostL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), steelMat);
    canopyPostL.position.set(-1.25, 2.75, -1.0);
    const canopyPostR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), steelMat);
    canopyPostR.position.set(1.25, 2.75, -1.0);
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.14, 2.7), suitOrangeMat);
    canopyRoof.position.set(0, 3.85, -0.05);
    stationGrp.add(frontRail, canopyPostL, canopyPostR, canopyRoof);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.15,
    });
    const ledPanel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.16), ledMat);
    ledPanel.position.set(1.75, 2.75, 0.5);
    const ledPole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), steelMat);
    ledPole.position.set(1.75, 1.4, 0.5);
    stationGrp.add(ledPanel, ledPole);

    const marshalBody = new THREE.Group();
    marshalBody.position.set(-0.25, 1.77, 0.2);

    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.78, 8), bootMat);
    legL.position.set(-0.14, 0.39, 0);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.78, 8), bootMat);
    legR.position.set(0.14, 0.39, 0);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.18, 0.62, 10), suitOrangeMat);
    torso.position.set(0, 1.08, 0);
    const hiVisVest = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.195, 0.46, 10), vestYellowMat);
    hiVisVest.position.set(0, 1.10, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), marshalHelmetMat);
    head.position.set(0, 1.56, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), visorMat);
    visor.position.set(0, 1.57, 0.12);
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.52, 8), suitOrangeMat);
    leftArm.position.set(-0.25, 1.06, 0.08);
    leftArm.rotation.z = 0.22;
    leftArm.rotation.x = -0.35;
    marshalBody.add(legL, legR, torso, hiVisVest, head, visor, leftArm);

    const armPivot = new THREE.Group();
    armPivot.position.set(0.24, 1.32, 0.04);
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.54, 8), suitOrangeMat);
    rightArm.position.set(0.08, 0.18, 0.18);
    rightArm.rotation.x = Math.PI * 0.36;
    rightArm.rotation.z = -0.22;
    armPivot.add(rightArm);

    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.85, 8), poleMat);
    flagPole.position.set(0.14, 0.85, 0.32);
    flagPole.rotation.x = 0.25;
    armPivot.add(flagPole);

    const flagGeo = new THREE.PlaneGeometry(1.18, 0.80, 8, 4);
    flagGeo.translate(0.59, 0, 0);
    const flagBasePos = Float32Array.from((flagGeo.attributes.position as THREE.BufferAttribute).array as ArrayLike<number>);
    const flagMat = new THREE.MeshStandardMaterial({
      map: flagTextures.GREEN,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(0.14, 1.28, 0.43);
    armPivot.add(flagMesh);

    marshalBody.add(armPivot);
    stationGrp.add(marshalBody);
    root.add(stationGrp);

    marshalStations.push({
      sector: stDef.sectorOverride ?? getSectorForSplineT(stDef.t),
      armPivot,
      flagMesh,
      flagMat,
      flagBasePos,
      ledMat,
      currentStatus: 'GREEN',
      phaseOffset: idx * 1.15,
    });
  });

  // High FIA Debris Catch-Fencing along Braking Zones & Main Straight Grandstands
  const catchFenceTex = createCatchFenceTexture();
  const catchFenceMat = new THREE.MeshStandardMaterial({
    map: catchFenceTex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    alphaTest: 0.12,
  });
  const fenceGeo = new THREE.PlaneGeometry(46, 3.6);
  for (const ft of [0.01, 0.11, 0.31, 0.48, 0.67, 0.86]) {
    const s = track.getSampleAtT(ft);
    const side = ft === 0.01 ? 1 : ft > 0.5 ? 1 : -1;
    const fx = s.x + s.nx * side * 19.2;
    const fz = s.z + s.nz * side * 19.2;
    if (track.projectOntoTrack(fx, fz).inPitLane || isNearPitLane(fx, fz, 20)) continue;
    const fence = new THREE.Mesh(fenceGeo, catchFenceMat);
    fence.position.set(fx, s.y + 2.9, fz);
    fence.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI / 2;
    root.add(fence);
  }

  // Track-Aligned Stadium Floodlight Pylons
  const floodHeadMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfff7ed,
    emissiveIntensity: 0.95,
  });
  for (const ft of [0.95, 0.985, 0.015, 0.05]) {
    const s = track.getSampleAtT(ft);
    const px = s.x + s.nx * 36;
    const pz = s.z + s.nz * 36;
    if (track.projectOntoTrack(px, pz).absDist < 28 || isNearPitLane(px, pz, 28)) continue;
    const pylon = new THREE.Group();
    pylon.position.set(px, s.y, pz);
    pylon.rotation.y = Math.atan2(s.tx, s.tz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 18, 8), steelMat);
    pole.position.set(0, 9, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 4.2), floodHeadMat);
    head.position.set(1.2, 17.6, 0);
    head.rotation.z = -0.35;
    pylon.add(pole, head);
    root.add(pylon);
  }

  // Animated F1 Broadcast TV Helicopter patrolling Sector 1 & Main Straight
  const heliGroup = new THREE.Group();
  const heliBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.95, 2.6, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.4 }),
  );
  heliBody.rotation.x = Math.PI / 2;
  const heliTail = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.28, 3.6),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 }),
  );
  heliTail.position.set(0, 0.2, -2.5);
  const heliRotor = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.06, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x1e293b }),
  );
  heliRotor.position.set(0, 1.15, 0);
  const heliRotorCross = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.06, 7.2),
    new THREE.MeshStandardMaterial({ color: 0x1e293b }),
  );
  heliRotorCross.position.set(0, 1.15, 0);
  heliGroup.add(heliBody, heliTail, heliRotor, heliRotorCross);
  heliGroup.position.set(45, 46, 120);
  root.add(heliGroup);

  // Circuit-Specific Architectural Landmarks
  let ferrisWheelGroup: THREE.Group | null = null;
  if (track.id === 'MONZA') {
    const bankingMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * 0.72 + (i / 15) * (Math.PI * 0.65);
      const rx = -90 + Math.cos(a) * 140;
      const rz = -290 + Math.sin(a) * 190;
      if (track.projectOntoTrack(rx, rz).absDist < 28) continue;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, 28), bankingMat);
      slab.position.set(rx, 5.8, rz);
      slab.rotation.y = -a;
      slab.rotation.z = 0.56;
      slab.castShadow = true;
      root.add(slab);
    }
  } else if (track.id === 'SILVERSTONE') {
    const hangarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.35 });
    const sHangar = track.getSampleAtT(0.18);
    for (let h = 0; h < 2; h++) {
      const hx = sHangar.x - sHangar.nx * (68 + h * 46);
      const hz = sHangar.z - sHangar.nz * (68 + h * 46);
      if (track.projectOntoTrack(hx, hz).absDist < 32) continue;
      const hangar = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 52, 14, 1, false, 0, Math.PI), hangarMat);
      hangar.rotation.z = Math.PI / 2;
      hangar.position.set(hx, sHangar.y, hz);
      hangar.castShadow = true;
      root.add(hangar);
    }
  } else if (track.id === 'SPA') {
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.88 });
    const slateRoofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    for (const [ct, off] of [
      [0.125, -42],
      [0.15, 42],
    ]) {
      const s = track.getSampleAtT(ct);
      const cx = s.x + s.nx * off;
      const cz = s.z + s.nz * off;
      if (track.projectOntoTrack(cx, cz).absDist < 28) continue;
      const chalet = new THREE.Group();
      chalet.position.set(cx, s.y + 3.5, cz);
      chalet.rotation.y = Math.atan2(s.tx, s.tz);
      const body = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 12), timberMat);
      body.position.y = 3.75;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(12.5, 5.0, 4), slateRoofMat);
      roof.position.y = 9.9;
      roof.rotation.y = Math.PI / 4;
      chalet.add(body, roof);
      root.add(chalet);
    }
  } else if (track.id === 'SUZUKA') {
    if (track.def.overpassCrossover) {
      const ov = track.def.overpassCrossover;
      const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
      const perpX = Math.cos(ov.upperHeading);
      const perpZ = -Math.sin(ov.upperHeading);
      const pier1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, ov.yTop, 3.8), bridgeMat);
      pier1.position.set(ov.x + perpX * 14, ov.yTop * 0.5, ov.z + perpZ * 14);
      const pier2 = new THREE.Mesh(new THREE.BoxGeometry(3.8, ov.yTop, 3.8), bridgeMat);
      pier2.position.set(ov.x - perpX * 14, ov.yTop * 0.5, ov.z - perpZ * 14);
      const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(21, 1.5, 52), bridgeMat);
      deckSlab.position.set(ov.x, ov.yTop - 0.85, ov.z);
      deckSlab.rotation.y = ov.upperHeading;
      root.add(pier1, pier2, deckSlab);
    }

    const wheelBase = new THREE.Group();
    wheelBase.position.set(-72, 0, -90);
    const supportMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.35 });
    for (const legSide of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 28, 1.2), supportMat);
      leg.position.set(0, 13, legSide * 7);
      leg.rotation.x = legSide * 0.25;
      wheelBase.add(leg);
    }
    ferrisWheelGroup = new THREE.Group();
    ferrisWheelGroup.position.set(0, 26, 0);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(20.5, 0.65, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe11d48, emissiveIntensity: 0.28 }),
    );
    rim.rotation.y = Math.PI / 2;
    ferrisWheelGroup.add(rim);
    const spokeGeo = new THREE.BoxGeometry(0.45, 41, 0.45);
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Mesh(spokeGeo, supportMat);
      sp.rotation.x = (k * Math.PI) / 6;
      ferrisWheelGroup.add(sp);
    }
    const podMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 });
    for (let g = 0; g < 16; g++) {
      const ang = (g / 16) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 2.0), podMat);
      pod.position.set(0, Math.sin(ang) * 20.5, Math.cos(ang) * 20.5);
      ferrisWheelGroup.add(pod);
    }
    wheelBase.add(ferrisWheelGroup);
    root.add(wheelBase);
  } else if (track.id === 'MONACO') {
    // Mediterranean Azure Harbor Water + Docked Superyachts beside Piscine/Rascasse
    const seaMat = new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.9,
    });
    const harbor = new THREE.Mesh(new THREE.PlaneGeometry(760, 760), seaMat);
    harbor.rotation.x = -Math.PI / 2;
    harbor.position.set(-220, -1.6, 120);
    root.add(harbor);

    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    for (let y = 0; y < 7; y++) {
      const yx = -255 + (y % 3) * 32;
      const yz = -185 + y * 38;
      if (track.projectOntoTrack(yx, yz).absDist < 28) continue;
      const yacht = new THREE.Group();
      yacht.position.set(yx, -0.5, yz);
      yacht.rotation.y = 0.25 + (y % 2) * 0.15;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.2, 24), hullMat);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.4, 13), deckMat);
      cabin.position.set(0, 2.0, -1.5);
      yacht.add(hull, cabin);
      root.add(yacht);
    }
  } else if (track.id === 'SINGAPORE') {
    // Illuminated Marina Bay Night Harbor + Marina Bay Sands 3-Tower SkyPark Silhouette
    const bayMat = new THREE.MeshPhysicalMaterial({
      color: 0x082f49,
      roughness: 0.12,
      metalness: 0.45,
      clearcoat: 0.95,
    });
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), bayMat);
    bay.rotation.x = -Math.PI / 2;
    bay.position.set(-340, -1.5, 260);
    root.add(bay);

    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const mbs = new THREE.Group();
    mbs.position.set(-850, 0, 180);
    for (const tz of [-55, 0, 55]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(22, 135, 34), towerMat);
      t.position.set(0, 67.5, tz);
      mbs.add(t);
    }
    const skypark = new THREE.Mesh(
      new THREE.BoxGeometry(30, 8, 185),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfef08a, emissiveIntensity: 0.55 }),
    );
    skypark.position.set(0, 138, 0);
    mbs.add(skypark);
    root.add(mbs);
  } else if (track.id === 'ABUDHABI') {
    // Illuminated Yas Viceroy Hotel Grid-Shell Canopy spanning across the Marina Waterfront corner
    const sHotel = track.getSampleAtT(0.84);
    const hotelGrp = new THREE.Group();
    hotelGrp.position.set(sHotel.x, sHotel.y, sHotel.z);
    hotelGrp.rotation.y = Math.atan2(sHotel.tx, sHotel.tz);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.68,
      wireframe: true,
    });
    const canopyArch = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 36, 54, 18, 1, true, 0, Math.PI),
      canopyMat,
    );
    canopyArch.rotation.z = Math.PI / 2;
    canopyArch.rotation.y = Math.PI / 2;
    canopyArch.position.y = 4.5;
    hotelGrp.add(canopyArch);
    root.add(hotelGrp);
  } else if (track.id === 'MELBOURNE' || track.id === 'MONTREAL' || track.id === 'INTERLAGOS') {
    // Iconic Circuit Lake / River Feature inside / adjacent to the Circuit
    const lakeSpec = getWaterBasinSpec(track.id)!;
    const lakeMat = new THREE.MeshPhysicalMaterial({
      color: track.id === 'MELBOURNE' ? 0x0284c7 : 0x0369a1,
      roughness: 0.16,
      metalness: 0.2,
      clearcoat: 0.85,
    });
    const lake = new THREE.Mesh(new THREE.CircleGeometry(lakeSpec.radius ?? 190, 32), lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(lakeSpec.cx, lakeSpec.waterY, lakeSpec.cz);
    root.add(lake);
  } else if (track.id === 'REDBULLRING') {
    // Styrian Alpine Mountain Backdrop & Iconic Red Bull Arch Silhouette
    const alpineMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    for (let m = 0; m < 8; m++) {
      const ang = (m / 8) * Math.PI * 1.4 - 0.3;
      const mx = -420 + Math.cos(ang) * 760;
      const mz = 240 + Math.sin(ang) * 760;
      const h = 110 + (m % 3) * 45;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(95, h, 7), alpineMat);
      peak.position.set(mx, h * 0.45, mz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(34, h * 0.35, 7), snowMat);
      cap.position.set(mx, h * 0.78, mz);
      root.add(peak, cap);
    }
  } else if (track.id === 'AUSTIN') {
    // Iconic COTA 77m Observation Tower beside the Stadium Complex
    const sTower = track.getSampleAtT(0.75);
    const towerGrp = new THREE.Group();
    towerGrp.position.set(sTower.x + sTower.nx * 54, sTower.y, sTower.z + sTower.nz * 54);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 4.2, 68, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.3 }),
    );
    shaft.position.y = 34;
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 6.5, 4.5, 16),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.35 }),
    );
    deck.position.y = 66;
    towerGrp.add(shaft, deck);
    root.add(towerGrp);
  }

  // Organic Sculpted Multi-Cluster Foliage (Natural Rounded Tree Canopies — No Low-Poly Triangle Cones!)
  const treeCount = 1100;
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.56, 5.2, 6);
  const crownGeo = new THREE.IcosahedronGeometry(4.1, 2);
  crownGeo.scale(1.15, 0.92, 1.15);
  const crownTopGeo = new THREE.IcosahedronGeometry(3.0, 2);
  crownTopGeo.scale(1.05, 0.95, 1.05);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453021, roughness: 0.94 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: track.id === 'SPA' ? 0x1b3f23 : 0x265229,
    roughness: 0.88,
  });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const crownsTop = new THREE.InstancedMesh(crownTopGeo, crownMat, treeCount);
  const treeTint = new THREE.Color();
  const dummy = new THREE.Object3D();
  let tIdx = 0;
  for (let i = 0; i < treeCount * 3 && tIdx < treeCount; i++) {
    const s = track.samples[(i * 7) % track.samples.length];
    const side = i % 2 === 0 ? 1 : -1;
    const band = 32 + ((i * 43) % 180);
    const jitterAlong = ((i % 13) - 6) * 5.4;
    const tx = s.x + s.nx * side * band + s.tx * jitterAlong;
    const tz = s.z + s.nz * side * band + s.tz * jitterAlong;

    const proj = track.projectOntoTrack(tx, tz);
    if (proj.absDist < 28 || proj.inPitLane || isNearPitLane(tx, tz, 24)) continue;
    if (Math.hypot(tx - track.pitBuildingPos.x, tz - track.pitBuildingPos.z) < 52) continue;

    const sc = 0.85 + ((i * 19) % 100) / 145;
    const baseY = proj.groundY;
    dummy.position.set(tx, baseY + 2.2 * sc, tz);
    dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(tIdx, dummy.matrix);

    const ox = Math.sin(i * 1.7) * 0.9 * sc;
    const oz = Math.cos(i * 2.3) * 0.9 * sc;
    dummy.position.set(tx, baseY + 6.4 * sc, tz);
    dummy.scale.set(sc * 1.05, sc * 1.02, sc * 1.05);
    dummy.updateMatrix();
    crowns.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx + ox, baseY + 9.2 * sc, tz + oz);
    dummy.scale.set(sc * 0.95, sc * 0.98, sc * 0.95);
    dummy.updateMatrix();
    crownsTop.setMatrixAt(tIdx, dummy.matrix);

    treeTint.setHSL(0.30 + ((i % 11) - 5) * 0.01, 0.36, 0.18 + (i % 7) * 0.016);
    crowns.setColorAt(tIdx, treeTint);
    crownsTop.setColorAt(tIdx, treeTint.clone().offsetHSL(0, 0, 0.035));
    tIdx++;
  }
  trunks.count = tIdx;
  crowns.count = tIdx;
  crownsTop.count = tIdx;
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  crownsTop.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  if (crownsTop.instanceColor) crownsTop.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  crownsTop.computeBoundingSphere();
  root.add(trunks, crowns, crownsTop);

  // Trackside FIA Speed-Reference Distance Pylons every ~12m for genuine 200+ km/h peripheral motion cue
  const pylonGeo = new THREE.BoxGeometry(0.16, 1.45, 0.16);
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.35 });
  const pylonCount = Math.floor(track.samples.length / 2);
  const pylonMesh = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonCount);
  const pylonColor = new THREE.Color();
  let pylonIdx = 0;
  for (let i = 0; i < track.samples.length && pylonIdx < pylonCount; i += 2) {
    const s = track.samples[i];
    const side = i % 4 === 0 ? 1 : -1;
    const pxP = s.x + s.nx * side * 19.2;
    const pzP = s.z + s.nz * side * 19.2;
    if (side < 0 && isPitCorridorSample(s)) continue;
    if (isCrossoverSample(s)) continue;
    dummy.position.set(pxP, s.y + 0.72, pzP);
    dummy.rotation.set(0, Math.atan2(s.tx, s.tz), 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    pylonMesh.setMatrixAt(pylonIdx, dummy.matrix);
    pylonColor.setHex(pylonIdx % 3 === 0 ? 0xef4444 : 0xe2e8f0);
    pylonMesh.setColorAt(pylonIdx, pylonColor);
    pylonIdx++;
  }
  pylonMesh.count = pylonIdx;
  pylonMesh.instanceMatrix.needsUpdate = true;
  if (pylonMesh.instanceColor) pylonMesh.instanceColor.needsUpdate = true;
  pylonMesh.computeBoundingSphere();
  root.add(pylonMesh);

  // Zero-GC Pooled Particle System (sparks, tyre smoke & heavy wet spray plumes)
  const POOL_SIZE = 420;
  const pGeo = new THREE.BoxGeometry(0.28, 0.26, 0.36);
  const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, depthWrite: false });
  const particleMesh = new THREE.InstancedMesh(pGeo, pMat, POOL_SIZE);
  particleMesh.frustumCulled = false;

  const px = new Float32Array(POOL_SIZE);
  const py = new Float32Array(POOL_SIZE);
  const pz = new Float32Array(POOL_SIZE);
  const pvx = new Float32Array(POOL_SIZE);
  const pvy = new Float32Array(POOL_SIZE);
  const pvz = new Float32Array(POOL_SIZE);
  const plife = new Float32Array(POOL_SIZE);
  const pmax = new Float32Array(POOL_SIZE);
  const pColor = new THREE.Color();
  let pCursor = 0;

  for (let i = 0; i < POOL_SIZE; i++) {
    dummy.position.set(0, -50, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    particleMesh.setMatrixAt(i, dummy.matrix);
    particleMesh.setColorAt(i, pColor.setHex(0xffffff));
  }
  particleMesh.instanceMatrix.needsUpdate = true;
  if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  root.add(particleMesh);

  const spawnParticles = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    count = 3,
  ) => {
    pColor.setHex(colorHex);
    for (let c = 0; c < count; c++) {
      const idx = pCursor;
      pCursor = (pCursor + 1) % POOL_SIZE;
      px[idx] = x + (Math.random() - 0.5) * 0.75;
      py[idx] = y + Math.random() * 0.35;
      pz[idx] = z + (Math.random() - 0.5) * 0.75;
      pvx[idx] = vx + (Math.random() - 0.5) * 4.4;
      pvy[idx] = vy + Math.random() * 3.1;
      pvz[idx] = vz + (Math.random() - 0.5) * 4.4;
      pmax[idx] = 0.40 + Math.random() * 0.30;
      plife[idx] = pmax[idx];
      particleMesh.setColorAt(idx, pColor);
    }
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  };

  const updateParticles = (dt: number) => {
    let anyChanged = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      if (plife[i] <= 0) continue;
      anyChanged = true;
      plife[i] -= dt;
      if (plife[i] <= 0) {
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        particleMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      px[i] += pvx[i] * dt;
      py[i] += pvy[i] * dt;
      pz[i] += pvz[i] * dt;
      pvy[i] -= 4.2 * dt;
      const ratio = plife[i] / pmax[i];
      dummy.position.set(px[i], py[i], pz[i]);
      dummy.rotation.set(ratio * 4, ratio * 3, 0);
      dummy.scale.setScalar(0.65 + (1 - ratio) * 2.1);
      dummy.updateMatrix();
      particleMesh.setMatrixAt(i, dummy.matrix);
    }
    if (anyChanged) {
      particleMesh.instanceMatrix.needsUpdate = true;
    }
  };

  // High-Density 3D Sleek Diagonal Rain Streaks (1400 subtle, fine atmospheric streaks)
  const RAIN_POOL = 1400;
  const rainGeo = new THREE.BoxGeometry(0.017, 2.25, 0.017);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_POOL);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;

  const rainRx = new Float32Array(RAIN_POOL);
  const rainRy = new Float32Array(RAIN_POOL);
  const rainRz = new Float32Array(RAIN_POOL);
  for (let i = 0; i < RAIN_POOL; i++) {
    rainRx[i] = (Math.random() - 0.5) * 56;
    rainRy[i] = Math.random() * 22;
    rainRz[i] = (Math.random() - 0.5) * 56;
  }
  root.add(rainMesh);

  // Track-Surface Raindrop Splash Ripples (160 subtle, road-only impacts around player)
  const SPLASH_POOL = 160;
  const splashGeo = new THREE.RingGeometry(0.035, 0.088, 10);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    color: 0xbfdbfe,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, SPLASH_POOL);
  splashMesh.frustumCulled = false;
  splashMesh.visible = false;

  const spx = new Float32Array(SPLASH_POOL);
  const spy = new Float32Array(SPLASH_POOL);
  const spz = new Float32Array(SPLASH_POOL);
  const splife = new Float32Array(SPLASH_POOL);
  for (let i = 0; i < SPLASH_POOL; i++) {
    splife[i] = Math.random() * 0.24;
    spx[i] = (Math.random() - 0.5) * 28;
    spy[i] = -50;
    spz[i] = (Math.random() - 0.5) * 28;
  }
  root.add(splashMesh);

  // High-Speed 3D Aero Wind Streaks (>160 km/h peripheral air stream rushing past camera)
  const WIND_POOL = 96;
  const windGeo = new THREE.BoxGeometry(0.024, 0.024, 4.8);
  const windMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const windMesh = new THREE.InstancedMesh(windGeo, windMat, WIND_POOL);
  windMesh.frustumCulled = false;
  windMesh.visible = false;

  const wx = new Float32Array(WIND_POOL);
  const wy = new Float32Array(WIND_POOL);
  const wz = new Float32Array(WIND_POOL);
  for (let i = 0; i < WIND_POOL; i++) {
    // Cylindrical shell around sightline so air streaks never obscure center of screen
    const angle = Math.random() * Math.PI * 2;
    const rad = 2.6 + Math.random() * 5.2;
    wx[i] = Math.cos(angle) * rad;
    wy[i] = 0.6 + Math.random() * 3.4;
    wz[i] = (Math.random() - 0.5) * 32;
  }
  root.add(windMesh);

  const baseFogColor = new THREE.Color(fogHex);
  const stormFogColor = new THREE.Color(isNightCircuit ? 0x050811 : isTwilightCircuit ? 0x1b1526 : 0x475569);
  const fogWorkColor = new THREE.Color();
  const baseTurbidity = track.meta.skyTurbidity;
  const baseKeyIntensity = keySun.intensity;
  const baseHemiIntensity = hemi.intensity;

  const updateWeatherVisuals = (
    weather: WeatherState,
    playerX: number,
    playerY: number,
    playerZ: number,
    dt: number,
  ) => {
    const wet = weather.trackWetness;
    const rain = weather.rainIntensity;

    // Realistic wet asphalt mirror sheen, dark rain-soaked charcoal & visible standing-water glint
    asphaltMat.roughness = Math.max(0.09, 0.78 - wet * 0.68);
    asphaltMat.metalness = 0.05 + wet * 0.26;
    asphaltMat.envMapIntensity = 0.16 + wet * 1.15;
    const wetShade = 1 - wet * 0.52;
    asphaltMat.color.setRGB(wetShade * 0.90, wetShade * 0.95, wetShade * 1.06);

    pitAsphaltMat.roughness = Math.max(0.11, 0.78 - wet * 0.65);
    pitAsphaltMat.metalness = 0.05 + wet * 0.22;
    pitAsphaltMat.envMapIntensity = 0.16 + wet * 1.0;
    pitAsphaltMat.color.setRGB(wetShade * 0.90, wetShade * 0.95, wetShade * 1.06);

    skyUniforms['turbidity'].value = baseTurbidity + rain * 15.0 + wet * 3.5;
    keySun.intensity = baseKeyIntensity * (1 - rain * 0.62);
    hemi.intensity = baseHemiIntensity * (1 - rain * 0.24);

    if (scene.fog instanceof THREE.FogExp2) {
      fogWorkColor.copy(baseFogColor).lerp(stormFogColor, Math.min(1, rain * 0.90 + wet * 0.25));
      scene.fog.color.copy(fogWorkColor);
      scene.fog.density = baseFogDensity + rain * 0.0028;
    }

    const activeCount = rain > 0.03 ? Math.max(220, Math.floor(rain * RAIN_POOL)) : 0;
    if (activeCount === 0) {
      rainMesh.visible = false;
      splashMesh.visible = false;
      return;
    }

    rainMesh.visible = true;
    rainMesh.count = activeCount;
    rainMat.opacity = Math.min(0.52, 0.22 + rain * 0.30);

    const fallSpeed = 34 + rain * 18;
    for (let i = 0; i < activeCount; i++) {
      rainRy[i] -= fallSpeed * dt;
      rainRx[i] -= 4.8 * dt;
      if (rainRy[i] < -1) {
        rainRy[i] += 22;
        rainRx[i] = (Math.random() - 0.5) * 56;
        rainRz[i] = (Math.random() - 0.5) * 56;
      }
      dummy.position.set(playerX + rainRx[i], playerY + rainRy[i], playerZ + rainRz[i]);
      dummy.rotation.set(0.16, 0, 0.22);
      dummy.scale.set(1, 0.75 + rain * 0.65, 1);
      dummy.updateMatrix();
      rainMesh.setMatrixAt(i, dummy.matrix);
    }
    rainMesh.instanceMatrix.needsUpdate = true;

    // Road-surface raindrop splash ripples (kept strictly on tarmac/kerbs)
    const activeSplashes = rain > 0.06 ? Math.max(30, Math.floor(rain * SPLASH_POOL)) : 0;
    if (activeSplashes === 0) {
      splashMesh.visible = false;
    } else {
      splashMesh.visible = true;
      splashMesh.count = activeSplashes;
      splashMat.opacity = Math.min(0.42, 0.16 + rain * 0.26);
      for (let i = 0; i < activeSplashes; i++) {
        splife[i] -= dt;
        if (splife[i] <= 0) {
          splife[i] = 0.16 + Math.random() * 0.14;
          const ox = (Math.random() - 0.5) * 28;
          const oz = (Math.random() - 0.5) * 28;
          const wxPos = playerX + ox;
          const wzPos = playerZ + oz;
          const proj = track.projectOntoTrack(wxPos, wzPos, undefined, playerY);
          if (proj.absDist <= TRACK_HALF_WIDTH + 1.2) {
            spx[i] = wxPos;
            spz[i] = wzPos;
            spy[i] = proj.groundY + 0.03;
          } else {
            spy[i] = -60;
          }
        }
        const prog = 1 - Math.max(0, Math.min(1, splife[i] / 0.30));
        dummy.position.set(spx[i], spy[i], spz[i]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(spy[i] < -40 ? 0 : 0.4 + prog * 1.35);
        dummy.updateMatrix();
        splashMesh.setMatrixAt(i, dummy.matrix);
      }
      splashMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const updateMarshals = (flagEvents: MarshalRaceEvents, time: number) => {
    for (let m = 0; m < marshalStations.length; m++) {
      const rig = marshalStations[m];
      const sectorInfo = flagEvents.sectorFlags[rig.sector - 1];
      const status = sectorInfo.status;

      if (status !== rig.currentStatus) {
        rig.currentStatus = status;
        rig.flagMat.map = flagTextures[status];
        rig.flagMat.needsUpdate = true;
        const cHex = FLAG_COLORS_HEX[status];
        rig.ledMat.color.setHex(cHex);
        rig.ledMat.emissive.setHex(cHex);
      }

      const isUrgent = status === 'YELLOW' || status === 'DOUBLE_YELLOW' || status === 'CHECKERED' || status === 'BLUE';
      const waveSpeed = status === 'DOUBLE_YELLOW' || status === 'CHECKERED' ? 11.5 : isUrgent ? 8.2 : 2.1;
      const waveAmpZ = isUrgent ? 0.55 : 0.10;
      const waveAmpX = isUrgent ? 0.26 : 0.04;
      const phase = time * waveSpeed + rig.phaseOffset;

      rig.armPivot.rotation.z = (isUrgent ? -0.25 : 0.05) + Math.sin(phase) * waveAmpZ;
      rig.armPivot.rotation.x = Math.cos(phase * 0.85) * waveAmpX;

      if (status === 'DOUBLE_YELLOW' || status === 'YELLOW') {
        rig.ledMat.emissiveIntensity = 1.0 + Math.max(0, Math.sin(time * 12)) * 1.4;
      } else {
        rig.ledMat.emissiveIntensity = isUrgent ? 1.45 : 0.85;
      }

      const posAttr = rig.flagMesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = rig.flagBasePos;
      const flutterFreq = isUrgent ? 13.0 : 5.5;
      const flutterAmp = isUrgent ? 0.14 : 0.05;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const edgeRatio = Math.min(1, bx / 1.18);
        arr[i * 3 + 2] = Math.sin(bx * 5.2 - time * flutterFreq + rig.phaseOffset + by * 1.8) * flutterAmp * edgeRatio;
      }
      posAttr.needsUpdate = true;
    }
  };

  let heliOrbit = 0;
  const sunOffset = sunDir.clone().multiplyScalar(200);
  const updateEnvironment = (
    dt: number,
    playerX: number,
    playerZ: number,
    playerY = 0,
    playerSpeed = 0,
    playerHeading = 0,
  ) => {
    keySun.position.set(playerX + sunOffset.x, sunOffset.y, playerZ + sunOffset.z);
    keySun.target.position.set(playerX, playerY, playerZ);
    keySun.target.updateMatrixWorld();

    if (ferrisWheelGroup) {
      ferrisWheelGroup.rotation.x += 0.14 * dt;
    }

    heliOrbit += 0.14 * dt;
    heliGroup.position.set(Math.cos(heliOrbit) * 180 - 60, 52 + Math.sin(heliOrbit * 2) * 4, Math.sin(heliOrbit) * 240 + 60);
    heliGroup.rotation.y = -heliOrbit;
    heliRotor.rotation.y += 28 * dt;
    heliRotorCross.rotation.y += 28 * dt;

    // 3D High-Speed Aero Wind Streaks above 158 km/h (44 m/s)
    if (playerSpeed > 44) {
      const speedNorm = Math.min(1, (playerSpeed - 44) / 48);
      windMesh.visible = true;
      windMesh.count = Math.max(18, Math.floor(speedNorm * WIND_POOL));
      windMat.opacity = 0.12 + speedNorm * 0.30;
      const fwdX = Math.sin(playerHeading);
      const fwdZ = Math.cos(playerHeading);
      const rightX = -Math.cos(playerHeading);
      const rightZ = Math.sin(playerHeading);
      const flowSpeed = playerSpeed * 1.35;
      for (let i = 0; i < windMesh.count; i++) {
        wz[i] -= flowSpeed * dt;
        if (wz[i] < -12) {
          wz[i] += 36;
          const angle = Math.random() * Math.PI * 2;
          const rad = 2.6 + Math.random() * 5.2;
          wx[i] = Math.cos(angle) * rad;
          wy[i] = 0.6 + Math.random() * 3.4;
        }
        const sx = playerX + rightX * wx[i] + fwdX * wz[i];
        const sz = playerZ + rightZ * wx[i] + fwdZ * wz[i];
        dummy.position.set(sx, playerY + wy[i], sz);
        dummy.rotation.set(0, playerHeading, 0);
        dummy.scale.set(1, 1, 0.75 + speedNorm * 0.9);
        dummy.updateMatrix();
        windMesh.setMatrixAt(i, dummy.matrix);
      }
      windMesh.instanceMatrix.needsUpdate = true;
    } else {
      windMesh.visible = false;
    }
  };

  let lastEvoVersion = -1;
  const updateTrackEvolution = (evo: TrackEvolutionState) => {
    if (evo.dirtyVersion === lastEvoVersion) return;
    lastEvoVersion = evo.dirtyVersion;
    const colorAttr = trackGeo.attributes.color as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    const cols = EVOLUTION_LANES;
    const ringCount = EVOLUTION_SEGMENTS + 1;

    for (let r = 0; r < ringCount; r++) {
      const seg = r % EVOLUTION_SEGMENTS;
      const srcBase = seg * cols;
      const dstRing = r * cols;
      for (let c = 0; c < cols; c++) {
        const rubber = evo.rubberGrid[srcBase + c];
        const marbles = evo.marbleGrid[srcBase + c];
        const grooveDarken = Math.max(0.36, 1.0 - rubber * 0.62);
        // Subtle warm dusty tint & darkened speckled tone where loose marbles accumulate off-line
        const marbleTint = Math.min(0.28, marbles * 0.34);
        const shadeR = Math.max(0.34, grooveDarken - marbleTint * 0.22);
        const shadeG = Math.max(0.32, grooveDarken * 0.99 - marbleTint * 0.34);
        const shadeB = Math.max(0.30, grooveDarken * 0.97 - marbleTint * 0.46);
        const idx3 = (dstRing + c) * 3;
        arr[idx3] = shadeR;
        arr[idx3 + 1] = shadeG;
        arr[idx3 + 2] = shadeB;
      }
    }
    colorAttr.needsUpdate = true;
  };

  const dispose = () => {
    const disposedTextures = new Set<THREE.Texture>();
    const disposeMaterial = (m: THREE.Material) => {
      const std = m as THREE.MeshStandardMaterial;
      for (const tex of [std.map, std.bumpMap, std.roughnessMap, std.emissiveMap, std.normalMap]) {
        if (tex && !disposedTextures.has(tex)) {
          disposedTextures.add(tex);
          tex.dispose();
        }
      }
      m.dispose();
    };
    for (const tex of Object.values(flagTextures)) {
      if (tex && !disposedTextures.has(tex)) {
        disposedTextures.add(tex);
        tex.dispose();
      }
    }
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(disposeMaterial);
        } else {
          disposeMaterial(mesh.material);
        }
      }
    });
    scene.remove(root);
  };

  return {
    root,
    keySun,
    startLights,
    pitBoxHighlightMat,
    pitCrewGroup,
    pitCrewArms,
    particleMesh,
    spawnParticles,
    updateParticles,
    updateEnvironment,
    updateWeatherVisuals,
    updateMarshals,
    updateTrackEvolution,
    dispose,
  };
}
