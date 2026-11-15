import * as THREE from 'three';
import type { RaceClassificationEntry } from './types';

export interface PodiumRig {
  root: THREE.Group;
  anchorPos: THREE.Vector3;
  anchorHeading: number;
  update: (dt: number, time: number) => void;
  dispose: () => void;
}

function createStepPlaqueTexture(num: string, subText: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 900 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, 128, 86);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(subText, 128, 152);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBackdropBannerTexture(trackName: string, winnerTeam: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 192);
  grad.addColorStop(0, '#090d16');
  grad.addColorStop(0.5, '#171f32');
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 182, 512, 10);
  ctx.fillStyle = '#facc15';
  ctx.font = 'italic 900 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${trackName} GRAND PRIX`, 256, 66);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'italic 900 38px sans-serif';
  ctx.fillText('FIA PODIUM CEREMONY', 256, 114);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(winnerTeam.toUpperCase(), 256, 156);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDriverFigure(entry: RaceClassificationEntry, isWinner: boolean): {
  group: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
} {
  const group = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(entry.teamColor),
    roughness: 0.45,
    metalness: 0.15,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(entry.helmetColor),
    metalness: 0.35,
    roughness: 0.18,
    clearcoat: 0.8,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x090d16,
    metalness: 0.9,
    roughness: 0.08,
  });

  // Legs
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.82, 10), suitMat);
    leg.position.set(side * 0.13, 0.41, 0);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.24), bootMat);
    boot.position.set(side * 0.13, 0.06, 0.04);
    group.add(leg, boot);
  }

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.68, 12), suitMat);
  torso.position.set(0, 1.15, 0);
  torso.castShadow = true;
  group.add(torso);

  // Helmet + Visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), helmetMat);
  helmet.position.set(0, 1.68, 0);
  helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.14), visorMat);
  visor.position.set(0, 1.69, 0.14);
  group.add(helmet, visor);

  // Arms
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.28, 1.42, 0);
  const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8), suitMat);
  rArm.position.set(0.04, 0.26, 0);
  rightArmPivot.add(rArm);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.28, 1.42, 0);
  const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8), suitMat);
  lArm.position.set(-0.04, 0.26, 0);
  leftArmPivot.add(lArm);

  if (isWinner) {
    // Golden F1 Grand Prix Trophy held high
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.92,
      roughness: 0.16,
      emissive: 0x854d0e,
      emissiveIntensity: 0.22,
    });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.06, 0.34, 14), goldMat);
    cup.position.set(0.04, 0.64, 0.04);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.08, 0.16, 10), goldMat);
    stem.position.set(0.04, 0.44, 0.04);
    rightArmPivot.add(cup, stem);
  } else {
    // Champagne bottle in right hand
    const bottleMat = new THREE.MeshStandardMaterial({ color: 0x064e3b, metalness: 0.3, roughness: 0.25 });
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.28, 10), bottleMat);
    bottle.position.set(0.04, 0.58, 0.08);
    bottle.rotation.x = 0.45;
    rightArmPivot.add(bottle);
  }

  group.add(rightArmPivot, leftArmPivot);
  return { group, rightArmPivot, leftArmPivot };
}

export function buildPodiumCeremony(
  scene: THREE.Scene,
  anchorPos: THREE.Vector3,
  anchorHeading: number,
  trackName: string,
  top3: RaceClassificationEntry[],
): PodiumRig {
  const root = new THREE.Group();
  root.position.copy(anchorPos);
  root.rotation.y = anchorHeading;
  scene.add(root);

  const stageMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42, metalness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });

  // Base Deck Platform
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.24, 4.4), stageMat);
  deck.position.set(0, 0.12, 0);
  deck.receiveShadow = true;
  root.add(deck);

  // Backdrop Sponsor Wall + Spotlight
  const p1Entry = top3[0];
  const backdrop = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 3.6, 0.3),
    new THREE.MeshStandardMaterial({
      map: createBackdropBannerTexture(trackName, p1Entry?.teamName ?? 'WORLD CHAMPION'),
      roughness: 0.45,
    }),
  );
  backdrop.position.set(0, 2.8, -1.65);
  root.add(backdrop);

  const podiumLight = new THREE.SpotLight(0xfffbeb, 5.5, 24, Math.PI * 0.4, 0.45);
  podiumLight.position.set(0, 6.2, 4.2);
  podiumLight.target.position.set(0, 1.4, 0);
  root.add(podiumLight, podiumLight.target);

  // Steps configuration: P1 Center, P2 Left (-2.1), P3 Right (+2.1)
  const stepSpecs: Array<{ idx: number; x: number; h: number; label: string; color: string }> = [
    { idx: 0, x: 0, h: 1.32, label: '1', color: '#facc15' },
    { idx: 1, x: -2.15, h: 0.92, label: '2', color: '#cbd5e1' },
    { idx: 2, x: 2.15, h: 0.66, label: '3', color: '#fb923c' },
  ];

  const driverAnimators: Array<{ rightArmPivot: THREE.Group; leftArmPivot: THREE.Group; phase: number }> = [];

  for (const spec of stepSpecs) {
    const entry = top3[spec.idx];
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.9, spec.h, 1.8), stageMat);
    step.position.set(spec.x, 0.24 + spec.h * 0.5, 0);
    step.castShadow = true;
    step.receiveShadow = true;
    root.add(step);

    const stepTrim = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 1.84), trimMat);
    stepTrim.position.set(spec.x, 0.24 + spec.h, 0);
    root.add(stepTrim);

    if (entry) {
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 0.85),
        new THREE.MeshBasicMaterial({
          map: createStepPlaqueTexture(spec.label, entry.shortName, spec.color),
        }),
      );
      plaque.position.set(spec.x, 0.24 + spec.h * 0.5, 0.91);
      root.add(plaque);

      const drv = buildDriverFigure(entry, spec.idx === 0);
      drv.group.position.set(spec.x, 0.24 + spec.h, 0);
      root.add(drv.group);
      driverAnimators.push({
        rightArmPivot: drv.rightArmPivot,
        leftArmPivot: drv.leftArmPivot,
        phase: spec.idx * 1.4,
      });
    }
  }

  // Celebratory Confetti & Champagne Mist InstancedMesh
  const CONFETTI_COUNT = 160;
  const confGeo = new THREE.BoxGeometry(0.08, 0.08, 0.02);
  const confMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const confetti = new THREE.InstancedMesh(confGeo, confMat, CONFETTI_COUNT);
  confetti.frustumCulled = false;

  const cx = new Float32Array(CONFETTI_COUNT);
  const cy = new Float32Array(CONFETTI_COUNT);
  const cz = new Float32Array(CONFETTI_COUNT);
  const cvx = new Float32Array(CONFETTI_COUNT);
  const cvy = new Float32Array(CONFETTI_COUNT);
  const cvz = new Float32Array(CONFETTI_COUNT);
  const dummy = new THREE.Object3D();
  const cCol = new THREE.Color();
  const palette = [0xfacc15, 0xe11d48, 0xf8fafc, 0x38bdf8, 0x10b981];

  const resetParticle = (i: number) => {
    const isSpray = i % 3 === 0;
    cx[i] = isSpray ? (i % 2 === 0 ? -2.1 : 2.1) : (Math.random() - 0.5) * 6.5;
    cy[i] = isSpray ? 1.8 : 4.2 + Math.random() * 2.0;
    cz[i] = (Math.random() - 0.5) * 2.4;
    cvx[i] = (Math.random() - 0.5) * (isSpray ? 2.4 : 0.8);
    cvy[i] = isSpray ? 2.8 + Math.random() * 2.2 : -1.2 - Math.random() * 1.4;
    cvz[i] = isSpray ? 1.2 + Math.random() * 1.4 : (Math.random() - 0.5) * 0.8;
  };

  for (let i = 0; i < CONFETTI_COUNT; i++) {
    resetParticle(i);
    cy[i] = Math.random() * 5.0;
    cCol.setHex(i % 3 === 0 ? 0xe0f2fe : palette[i % palette.length]);
    confetti.setColorAt(i, cCol);
  }
  if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
  root.add(confetti);

  const update = (dt: number, time: number) => {
    for (const d of driverAnimators) {
      d.rightArmPivot.rotation.z = -0.25 + Math.sin(time * 4.5 + d.phase) * 0.22;
      d.rightArmPivot.rotation.x = -0.3 + Math.cos(time * 3.8 + d.phase) * 0.16;
      d.leftArmPivot.rotation.z = 0.28 + Math.cos(time * 4.2 + d.phase) * 0.24;
    }

    for (let i = 0; i < CONFETTI_COUNT; i++) {
      cx[i] += cvx[i] * dt;
      cy[i] += cvy[i] * dt;
      cz[i] += cvz[i] * dt;
      if (i % 3 === 0) cvy[i] -= 4.2 * dt; // champagne droplet gravity
      if (cy[i] < 0.2) {
        resetParticle(i);
      }
      dummy.position.set(cx[i], cy[i], cz[i]);
      dummy.rotation.set(time * 3 + i, time * 2 + i, 0);
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const disposeMat = (m: THREE.Material) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      };
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(disposeMat);
        } else {
          disposeMat(mesh.material);
        }
      }
    });
    scene.remove(root);
  };

  return {
    root,
    anchorPos,
    anchorHeading,
    update,
    dispose,
  };
}
