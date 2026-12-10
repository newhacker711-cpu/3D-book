import * as THREE from 'three';
import gsap from 'gsap';
import type { Lesson } from '@/lib/lessons';

export const PAGE_W = 3.74;
export const PAGE_H = 4.92;
export const PAGE_Y = 0.24;

export interface InteractiveObject extends THREE.Object3D {
  userData: {
    interactiveId?: string;
    onTrigger?: () => void;
    [key: string]: unknown;
  };
}

export type PopupTickFn = (elapsed: number, delta: number) => void;

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function createDeskTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#CFC3AE';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,72,48,0.03)' : 'rgba(255,250,240,0.03)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 48, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export function createPageEdgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#E8DFCA';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(90,72,48,0.16)';
  for (let y = 0; y < 64; y += 4) {
    ctx.fillRect(0, y, 64, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

export function createCurvedPageGeo(side: 'left' | 'right'): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(PAGE_W, PAGE_H, 24, 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const localX = pos.getX(i);
    const distFromSpine = side === 'left' ? PAGE_W / 2 - localX : PAGE_W / 2 + localX;
    const arch =
      Math.sin(Math.min(distFromSpine / 1.4, 1) * Math.PI * 0.5) * 0.075 -
      0.055 * Math.exp(-distFromSpine * 2.4);
    pos.setY(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

export function drawRightPageInk(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  lesson: Lesson,
  lessonIdx: number
): void {
  const w = canvas.width;
  const h = canvas.height;

  // Crisp paper background
  ctx.fillStyle = '#FAF6EE';
  ctx.fillRect(0, 0, w, h);

  // Subtle paper texture dots
  ctx.fillStyle = 'rgba(26, 25, 23, 0.022)';
  for (let i = 0; i < 1200; i++) {
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  // Editorial frame
  ctx.strokeStyle = '#1A1917';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  ctx.fillStyle = '#1A1917';
  ctx.font = '700 28px "Cairo", sans-serif';
  ctx.fillText(lesson.printedLabels.header, w - 76, 100);

  ctx.fillStyle = '#5A554C';
  ctx.font = '600 20px "Cairo", sans-serif';
  ctx.fillText(lesson.printedLabels.sub, w - 76, 138);

  // Blueprint grid inside diagram box
  const bx = 96;
  const by = 186;
  const bw = w - 192;
  const bh = h - 320;

  ctx.strokeStyle = 'rgba(43, 91, 140, 0.12)';
  ctx.lineWidth = 1.5;
  for (let gx = bx; gx <= bx + bw; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, by);
    ctx.lineTo(gx, by + bh);
    ctx.stroke();
  }
  for (let gy = by; gy <= by + bh; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(bx, gy);
    ctx.lineTo(bx + bw, gy);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(26, 25, 23, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);

  // Lesson-specific printed ink diagrams on the paper surface
  ctx.save();
  ctx.direction = 'ltr';
  ctx.textAlign = 'center';

  if (lessonIdx === 0) {
    // Engel Income Benchmark line (+50%) & 3 column markers
    const refY = by + bh * 0.48;
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#C88A2B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx + 24, refY);
    ctx.lineTo(bx + bw - 24, refY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#9A5B00';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('R0=1000 -> R1=1500 (+50% Benchmark)', w / 2, refY - 14);

    const cols = [
      { x: w * 0.27, title: 'ضرورية (+25%)', color: '#2B5B8C' },
      { x: w * 0.5, title: 'كمالية (+100%)', color: '#C88A2B' },
      { x: w * 0.73, title: 'دنيا (-30%)', color: '#B8422E' },
    ];
    cols.forEach((c) => {
      ctx.fillStyle = c.color;
      ctx.font = '700 21px "Cairo", sans-serif';
      ctx.fillText(c.title, c.x, by + bh - 26);
    });
  } else if (lessonIdx === 1) {
    // 3 zones for Substitutes, Complements, Neutral
    ctx.strokeStyle = 'rgba(26, 25, 23, 0.25)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(w / 2, by + 20);
    ctx.lineTo(w / 2, by + bh * 0.56);
    ctx.moveTo(bx + 20, by + bh * 0.56);
    ctx.lineTo(bx + bw - 20, by + bh * 0.56);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#C88A2B';
    ctx.font = '700 21px "JetBrains Mono", monospace';
    ctx.fillText('Py ↑  =>  Dx ↑', w * 0.31, by + 44);
    ctx.fillStyle = '#2E6F56';
    ctx.fillText('Py ↓  =>  Dx ↑ & Dy ↑', w * 0.69, by + 44);
    ctx.fillStyle = '#5A554C';
    ctx.fillText('Py ↑ / ↓  =>  Dx = 0% (مستقلة)', w * 0.5, by + bh - 28);
  } else if (lessonIdx === 2) {
    // Plotted Demand Axes (P vs Q) + Q = 12 - 2P line
    const ox = bx + 110;
    const oy = by + bh - 120;
    const axW = bw - 200;
    const axH = bh - 220;

    ctx.strokeStyle = '#1A1917';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(ox, oy - axH);
    ctx.lineTo(ox, oy);
    ctx.lineTo(ox + axW, oy);
    ctx.stroke();

    ctx.fillStyle = '#1A1917';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('P', ox - 28, oy - axH + 14);
    ctx.fillText('Q', ox + axW + 22, oy + 8);
    ctx.fillText('O', ox - 24, oy + 26);

    // Demand curve diagonal
    ctx.strokeStyle = '#2B5B8C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ox + 20, oy - axH + 40);
    ctx.lineTo(ox + axW - 30, oy - 16);
    ctx.stroke();

    ctx.fillStyle = '#2B5B8C';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('Qdx = 12 - 2Px', ox + axW * 0.65, oy - axH * 0.68);
    ctx.fillStyle = '#C88A2B';
    ctx.fillText('B(7, 1000) <-> D(5, 3000) : ep = -3', w / 2, by + bh - 34);
  } else if (lessonIdx === 3) {
    // Left half: 5 slope lines; Right half: Total Expenditure Parabolic grid
    ctx.strokeStyle = 'rgba(26, 25, 23, 0.22)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(w * 0.48, by + 20);
    ctx.lineTo(w * 0.48, by + bh - 20);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#2B5B8C';
    ctx.font = '700 20px "Cairo", sans-serif';
    ctx.fillText('حالات المرونة (0 إلى -∞)', w * 0.28, by + 44);
    ctx.fillStyle = '#B8422E';
    ctx.fillText('ذروة الإنفاق Dep = 1,600 عند F', w * 0.72, by + 44);
  } else if (lessonIdx === 4) {
    // Income tiers & Cross Elasticity network lines
    ctx.fillStyle = '#2E6F56';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('8k -> 16k -> 24k -> 32k', w * 0.3, by + bh - 30);
    ctx.fillStyle = '#C88A2B';
    ctx.fillText('Coffee (+0.5)  |  Sugar (-0.125)', w * 0.7, by + bh - 30);
  } else {
    // Supply axes & 45 deg reference line
    const ox = bx + 110;
    const oy = by + bh - 120;
    const axW = bw - 200;
    const axH = bh - 220;

    ctx.strokeStyle = '#1A1917';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(ox, oy - axH);
    ctx.lineTo(ox, oy);
    ctx.lineTo(ox + axW, oy);
    ctx.stroke();

    // 45 deg es = 1 dashed reference
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = '#C88A2B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + axW * 0.75, oy - axH * 0.85);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#1A1917';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('P', ox - 28, oy - axH + 14);
    ctx.fillText('Qs', ox + axW + 24, oy + 8);
    ctx.fillStyle = '#C88A2B';
    ctx.fillText('es = 1 (45°)', ox + axW * 0.55, oy - axH * 0.78);
    ctx.fillStyle = '#2B5B8C';
    ctx.fillText('P = 2 Intercept => es > 1 (1.67)', w / 2, by + bh - 34);
  }
  ctx.restore();

  // Footer caption
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1A1917';
  ctx.font = '600 19px "Cairo", sans-serif';
  ctx.fillText(lesson.printedLabels.footer, w - 76, h - 76);

  tex.needsUpdate = true;
}

export function createInkLabel(
  text: string,
  x: number,
  y: number,
  z: number,
  accent = '#1A1917',
  maxAnisotropy = 4
): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 88;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(250, 246, 238, 0.96)';
  ctx.fillRect(2, 2, c.width - 4, c.height - 4);
  ctx.strokeStyle = '#1A1917';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);

  ctx.fillStyle = accent;
  ctx.font = '700 28px "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText(text, c.width / 2, c.height / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(x, y, z);
  sprite.scale.set(0.92, 0.21, 1);
  return sprite;
}

export function createCraftMesh(
  geo: THREE.BufferGeometry,
  colorHex = 0xf7f3e8,
  options: {
    roughness?: number;
    metalness?: number;
    edgeOpacity?: number;
    edgeAngle?: number;
  } = {}
): THREE.Mesh {
  const {
    roughness = 0.78,
    metalness = 0.04,
    edgeOpacity = 0.35,
    edgeAngle = 28,
  } = options;
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  if (edgeOpacity > 0) {
    const edges = new THREE.EdgesGeometry(geo, edgeAngle);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({
        color: 0x181715,
        transparent: true,
        opacity: edgeOpacity,
      })
    );
    mesh.add(line);
  }
  return mesh;
}

function addHitBox(group: THREE.Object3D, w: number, h: number, d: number, yCenter: number): void {
  const hitGeo = new THREE.BoxGeometry(w, h, d);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = yCenter;
  group.add(hitMesh);
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
        if (std.map) {
          std.map.dispose();
        }
        m.dispose();
      });
    }
  });
}

export function spawnInkParticles(
  popupStage: THREE.Group,
  origin: THREE.Vector3,
  colorHex = 0xc88a2b,
  reducedMotion = false
): void {
  if (reducedMotion) return;
  const count = 14;
  const group = new THREE.Group();
  group.position.copy(origin);
  popupStage.add(group);
  const geo = new THREE.SphereGeometry(0.028, 8, 8);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
  for (let i = 0; i < count; i++) {
    const p = new THREE.Mesh(geo, mat);
    group.add(p);
    const angle = (i / count) * Math.PI * 2;
    const r = 0.2 + Math.random() * 0.35;
    gsap.to(p.position, {
      x: Math.cos(angle) * r,
      y: 0.3 + Math.random() * 0.45,
      z: Math.sin(angle) * r,
      duration: 0.65,
      ease: 'power3.out',
    });
    gsap.to(p.scale, {
      x: 0.01,
      y: 0.01,
      z: 0.01,
      duration: 0.65,
      ease: 'power2.in',
      onComplete: () => {
        if (i === 0) {
          popupStage.remove(group);
          geo.dispose();
          mat.dispose();
        }
      },
    });
  }
}

export function buildPopupSceneForLesson(
  idx: number,
  popupStage: THREE.Group,
  interactiveObjects: InteractiveObject[],
  maxAnisotropy: number,
  isReducedMotion: () => boolean
): PopupTickFn {
  while (popupStage.children.length > 0) {
    const child = popupStage.children[0];
    popupStage.remove(child);
    disposeObject3D(child);
  }
  interactiveObjects.length = 0;

  const tickers: PopupTickFn[] = [];

  const registerInteractive = (mesh: THREE.Object3D, id: string, onTrigger: () => void) => {
    mesh.userData.interactiveId = id;
    mesh.userData.onTrigger = onTrigger;
    mesh.traverse((child) => {
      child.userData.interactiveId = id;
      child.userData.onTrigger = onTrigger;
    });
    interactiveObjects.push(mesh as InteractiveObject);
  };

  if (idx === 0) {
    // =========================================================================
    // SPREAD 1: Engel Income-Response Graduated Glass Vessels (+50% Benchmark)
    // =========================================================================
    const configs = [
      {
        id: 'tower-necessity',
        x: -1.0,
        z: 0.25,
        tubeH: 1.18,
        initialRatio: 0.42,
        targetRatio: 0.525, // +25% (below +50% benchmark ring at 0.63)
        color: 0x2b5b8c,
        label: 'ضرورية +25%',
      },
      {
        id: 'tower-luxury',
        x: 0.0,
        z: -0.08,
        tubeH: 1.38,
        initialRatio: 0.42,
        targetRatio: 0.88, // +100% (well above +50% ring)
        color: 0xc88a2b,
        label: 'كمالية +100%',
      },
      {
        id: 'tower-giffen',
        x: 1.0,
        z: 0.25,
        tubeH: 1.12,
        initialRatio: 0.42,
        targetRatio: 0.26, // -30% drop
        color: 0xb8422e,
        label: 'دنيا / جيفن -30%',
      },
    ];

    configs.forEach((cfg) => {
      const holder = new THREE.Group();
      holder.position.set(cfg.x, 0, cfg.z);

      // Multi-part pedestal: dark wood base + brass ring collar
      const plinth = createCraftMesh(new THREE.BoxGeometry(0.72, 0.1, 0.72), 0xe6dcc8, {
        roughness: 0.85,
      });
      plinth.position.y = 0.05;
      holder.add(plinth);

      const brassCollar = createCraftMesh(
        new THREE.CylinderGeometry(0.28, 0.3, 0.08, 24),
        0xd49b35,
        { roughness: 0.25, metalness: 0.85, edgeOpacity: 0.15 }
      );
      brassCollar.position.y = 0.14;
      holder.add(brassCollar);

      // Liquid column pivoted at bottom (y = 0.18) so scaling Y grows strictly upwards
      const liquidPivot = new THREE.Group();
      liquidPivot.position.y = 0.18;
      const baseLiquidH = cfg.tubeH * cfg.initialRatio;
      const liquidGeo = new THREE.CylinderGeometry(0.2, 0.2, baseLiquidH, 24);
      liquidGeo.translate(0, baseLiquidH / 2, 0);
      const liquidMesh = createCraftMesh(liquidGeo, cfg.color, {
        roughness: 0.35,
        metalness: 0.1,
        edgeOpacity: 0,
      });
      liquidPivot.add(liquidMesh);
      holder.add(liquidPivot);

      // Benchmark "+50% Income" Brass Ring around tube
      const benchY = 0.18 + cfg.tubeH * 0.63;
      const benchRing = createCraftMesh(new THREE.TorusGeometry(0.275, 0.018, 10, 32), 0xc88a2b, {
        roughness: 0.25,
        metalness: 0.85,
        edgeOpacity: 0,
      });
      benchRing.rotation.x = Math.PI / 2;
      benchRing.position.y = benchY;
      holder.add(benchRing);

      // Outer glass tube (transparent, depthWrite false)
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.15,
        metalness: 0.05,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      });
      const glassTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, cfg.tubeH, 24),
        glassMat
      );
      glassTube.position.y = 0.18 + cfg.tubeH / 2;
      glassTube.renderOrder = 2;
      holder.add(glassTube);

      // Top brass rim cap
      const topCap = createCraftMesh(new THREE.TorusGeometry(0.25, 0.02, 10, 28), 0x1a1917, {
        roughness: 0.4,
        metalness: 0.6,
        edgeOpacity: 0,
      });
      topCap.rotation.x = Math.PI / 2;
      topCap.position.y = 0.18 + cfg.tubeH;
      holder.add(topCap);

      holder.add(
        createInkLabel(cfg.label, 0, 0.18 + cfg.tubeH + 0.26, 0, '#1A1917', maxAnisotropy)
      );
      addHitBox(holder, 0.85, cfg.tubeH + 0.4, 0.85, (cfg.tubeH + 0.2) / 2);

      let active = false;
      registerInteractive(holder, cfg.id, () => {
        active = !active;
        const targetScale = active ? cfg.targetRatio / cfg.initialRatio : 1.0;
        const dur = isReducedMotion() ? 0.01 : 0.75;
        gsap.to(liquidPivot.scale, { y: targetScale, duration: dur, ease: 'power3.out' });
        gsap.fromTo(
          benchRing.scale,
          { x: 1, y: 1, z: 1 },
          { x: 1.12, y: 1.12, z: 1.12, duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut' }
        );
        spawnInkParticles(
          popupStage,
          new THREE.Vector3(cfg.x, 0.18 + cfg.tubeH * cfg.targetRatio, cfg.z),
          cfg.color,
          isReducedMotion()
        );
      });
      popupStage.add(holder);
    });
  } else if (idx === 1) {
    // =========================================================================
    // SPREAD 2: Balance Scale (Substitutes), Linked Twin-Gear Pistons, Neutral Barrier
    // =========================================================================
    // 1. Substitutes Balance Scale
    const subGroup = new THREE.Group();
    subGroup.position.set(-0.72, 0, -0.58);

    const scaleBase = createCraftMesh(new THREE.CylinderGeometry(0.32, 0.38, 0.1, 20), 0xefe8d8);
    scaleBase.position.y = 0.05;
    const scalePost = createCraftMesh(new THREE.CylinderGeometry(0.045, 0.06, 0.65, 16), 0xd49b35, {
      roughness: 0.25,
      metalness: 0.85,
      edgeOpacity: 0.1,
    });
    scalePost.position.y = 0.4;
    subGroup.add(scaleBase, scalePost);

    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 0.72, 0);
    const beamBar = createCraftMesh(new THREE.BoxGeometry(1.36, 0.06, 0.12), 0x1a1917, {
      roughness: 0.5,
      metalness: 0.3,
    });
    beamPivot.add(beamBar);

    const makePan = (xPos: number, blockColor: number) => {
      const panGroup = new THREE.Group();
      panGroup.position.set(xPos, 0, 0);
      const stem = createCraftMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 8), 0xd49b35, {
        roughness: 0.3,
        metalness: 0.8,
        edgeOpacity: 0,
      });
      stem.position.y = -0.17;
      const tray = createCraftMesh(new THREE.CylinderGeometry(0.22, 0.18, 0.04, 18), 0xfaf6ee);
      tray.position.y = -0.34;
      const weight = createCraftMesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), blockColor);
      weight.position.y = -0.24;
      panGroup.add(stem, tray, weight);
      return panGroup;
    };

    const panLeft = makePan(-0.56, 0xc88a2b);
    const panRight = makePan(0.56, 0x2b5b8c);
    beamPivot.add(panLeft, panRight);
    subGroup.add(beamPivot);
    subGroup.add(createInkLabel('سلع استبدالية (Py↑ ⇒ Dx↑)', 0, 1.05, 0, '#1A1917', maxAnisotropy));
    addHitBox(subGroup, 1.55, 1.1, 0.55, 0.55);

    let subFlipped = false;
    registerInteractive(subGroup, 'rig-substitutes', () => {
      subFlipped = !subFlipped;
      const angle = subFlipped ? 0.26 : -0.26;
      const dur = isReducedMotion() ? 0.01 : 0.65;
      gsap.to(beamPivot.rotation, { z: angle, duration: dur, ease: 'power3.out' });
      // Keep hanging pans vertical!
      gsap.to([panLeft.rotation, panRight.rotation], {
        z: -angle,
        duration: dur,
        ease: 'power3.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(-0.72, 0.8, -0.58),
        0xc88a2b,
        isReducedMotion()
      );
    });
    popupStage.add(subGroup);

    // 2. Complements Linked Pistons + Rotating Center Gear
    const compGroup = new THREE.Group();
    compGroup.position.set(0.74, 0, -0.45);
    const compBase = createCraftMesh(new THREE.BoxGeometry(1.15, 0.08, 0.55), 0xefe8d8);
    compBase.position.y = 0.04;
    compGroup.add(compBase);

    const railL = createCraftMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 10), 0x5a554c, {
      edgeOpacity: 0,
    });
    railL.position.set(-0.34, 0.5, 0);
    const railR = railL.clone();
    railR.position.set(0.34, 0.5, 0);
    compGroup.add(railL, railR);

    const carriageGroup = new THREE.Group();
    carriageGroup.position.y = 0.22;
    const pistonL = createCraftMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 16), 0x2b5b8c);
    pistonL.position.set(-0.34, 0, 0);
    const pistonR = createCraftMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 16), 0x2e6f56);
    pistonR.position.set(0.34, 0, 0);
    const tieBar = createCraftMesh(new THREE.BoxGeometry(0.84, 0.07, 0.12), 0xd49b35, {
      roughness: 0.25,
      metalness: 0.85,
    });
    tieBar.position.y = 0.2;
    const gear = createCraftMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), 0x1a1917, {
      roughness: 0.4,
      metalness: 0.5,
    });
    gear.rotation.x = Math.PI / 2;
    gear.position.set(0, 0.2, 0.08);
    carriageGroup.add(pistonL, pistonR, tieBar, gear);
    compGroup.add(carriageGroup);

    compGroup.add(createInkLabel('سلع متكاملة (معاً ↑↓)', 0, 1.18, 0, '#1A1917', maxAnisotropy));
    addHitBox(compGroup, 1.25, 1.15, 0.65, 0.55);

    let compUp = false;
    registerInteractive(compGroup, 'rig-complements', () => {
      compUp = !compUp;
      const dur = isReducedMotion() ? 0.01 : 0.6;
      gsap.to(carriageGroup.position, {
        y: compUp ? 0.62 : 0.22,
        duration: dur,
        ease: 'power3.out',
      });
      gsap.to(gear.rotation, {
        y: gear.rotation.y + (compUp ? Math.PI : -Math.PI),
        duration: dur,
        ease: 'power3.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(0.74, 0.75, -0.45),
        0x2e6f56,
        isReducedMotion()
      );
    });
    popupStage.add(compGroup);

    // 3. Neutral Isolated Barrier Gauge
    const neutGroup = new THREE.Group();
    neutGroup.position.set(0, 0, 0.92);
    const neutBase = createCraftMesh(new THREE.BoxGeometry(1.5, 0.08, 0.55), 0xefe8d8);
    neutBase.position.y = 0.04;
    neutGroup.add(neutBase);

    const glassWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.72, 0.46),
      new THREE.MeshStandardMaterial({
        color: 0xdce8f7,
        roughness: 0.15,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    glassWall.position.set(0, 0.44, 0);
    neutGroup.add(glassWall);

    const colY = createCraftMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 16), 0xc88a2b);
    colY.position.set(-0.42, 0.29, 0);
    const colX = createCraftMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 16), 0x5a554c);
    colX.position.set(0.42, 0.29, 0);
    neutGroup.add(colY, colX);
    neutGroup.add(createInkLabel('محايدة (عزل تام: Dx ثابت)', 0, 1.0, 0, '#1A1917', maxAnisotropy));
    addHitBox(neutGroup, 1.6, 0.95, 0.65, 0.48);

    let neutActive = false;
    registerInteractive(neutGroup, 'rig-neutral', () => {
      neutActive = !neutActive;
      const dur = isReducedMotion() ? 0.01 : 0.55;
      gsap.to(colY.scale, { y: neutActive ? 1.65 : 0.75, duration: dur, ease: 'power3.out' });
      gsap.to(colY.position, {
        y: 0.08 + (0.42 * (neutActive ? 1.65 : 0.75)) / 2,
        duration: dur,
        ease: 'power3.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(-0.42, 0.65, 0.92),
        0xc88a2b,
        isReducedMotion()
      );
    });
    popupStage.add(neutGroup);
  } else if (idx === 2) {
    // =========================================================================
    // SPREAD 3: Plotted 3D Demand Curve, Arc Elasticity Bead B↔D, Geometric NB/ON, Derivative D
    // =========================================================================
    const axisY = createCraftMesh(new THREE.BoxGeometry(0.06, 1.65, 0.06), 0x1a1917, {
      edgeOpacity: 0.1,
    });
    axisY.position.set(-1.12, 0.825, -0.45);
    const axisX = createCraftMesh(new THREE.BoxGeometry(2.35, 0.06, 0.06), 0x1a1917, {
      edgeOpacity: 0.1,
    });
    axisX.position.set(0.02, 0.03, -0.45);
    popupStage.add(axisY, axisX);

    // True inclined 3D Demand Curve Rail from (-0.95, 1.45) to (0.95, 0.2)
    const pStart = new THREE.Vector3(-0.95, 1.42, -0.45);
    const pEnd = new THREE.Vector3(0.95, 0.22, -0.45);
    const demandCurve = new THREE.LineCurve3(pStart, pEnd);
    const demandRail = createCraftMesh(
      new THREE.TubeGeometry(demandCurve, 12, 0.04, 10, false),
      0x2b5b8c,
      { roughness: 0.4, metalness: 0.2, edgeOpacity: 0 }
    );
    popupStage.add(demandRail);

    // 1. Arc Elasticity Bridge between B (t=0.25) and D (t=0.68)
    const ptB = demandCurve.getPoint(0.24);
    const ptD = demandCurve.getPoint(0.68);
    const midArc = ptB.clone().lerp(ptD, 0.5).add(new THREE.Vector3(0.18, 0.28, 0.25));
    const arcCurve = new THREE.QuadraticBezierCurve3(
      ptB.clone().add(new THREE.Vector3(0, 0, 0.08)),
      midArc,
      ptD.clone().add(new THREE.Vector3(0, 0, 0.08))
    );

    const arcGroup = new THREE.Group();
    const arcTube = createCraftMesh(
      new THREE.TubeGeometry(arcCurve, 28, 0.035, 12, false),
      0xc88a2b,
      { roughness: 0.3, metalness: 0.65, edgeOpacity: 0 }
    );
    const pinB = createCraftMesh(new THREE.SphereGeometry(0.075, 16, 16), 0x1a1917, {
      edgeOpacity: 0,
    });
    pinB.position.copy(ptB);
    const pinD = createCraftMesh(new THREE.SphereGeometry(0.075, 16, 16), 0x1a1917, {
      edgeOpacity: 0,
    });
    pinD.position.copy(ptD);
    const arcBead = createCraftMesh(new THREE.SphereGeometry(0.095, 18, 18), 0xb8422e, {
      roughness: 0.25,
      metalness: 0.3,
      edgeOpacity: 0,
    });
    arcBead.position.copy(arcCurve.getPoint(0.5));
    arcGroup.add(arcTube, pinB, pinD, arcBead);
    arcGroup.add(
      createInkLabel('المرونة القوسية (ep = -3)', midArc.x + 0.15, midArc.y + 0.32, midArc.z, '#1A1917', maxAnisotropy)
    );
    addHitBox(arcGroup, 1.3, 1.0, 0.8, 0.9);

    let arcDir = 0;
    const arcParam = { t: 0.5 };
    registerInteractive(arcGroup, 'curve-arc', () => {
      arcDir = arcDir === 1 ? 0 : 1;
      const dur = isReducedMotion() ? 0.01 : 0.85;
      gsap.to(arcParam, {
        t: arcDir,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: () => {
          arcBead.position.copy(arcCurve.getPoint(arcParam.t));
        },
      });
      spawnInkParticles(popupStage, arcBead.position.clone(), 0xc88a2b, isReducedMotion());
    });
    popupStage.add(arcGroup);

    // 2. Geometric Projection Triangle (NB / ON) at foreground
    const geoGroup = new THREE.Group();
    geoGroup.position.set(0.15, 0, 0.62);
    const basePlate = createCraftMesh(new THREE.BoxGeometry(1.15, 0.06, 0.6), 0xefe8d8);
    basePlate.position.y = 0.03;
    geoGroup.add(basePlate);

    const triShape = new THREE.Shape();
    triShape.moveTo(-0.42, 0);
    triShape.lineTo(0.42, 0);
    triShape.lineTo(-0.42, 0.62);
    triShape.closePath();
    const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 });
    triGeo.translate(0, 0, -0.07);
    const triPrism = createCraftMesh(triGeo, 0x2b5b8c, { roughness: 0.6 });
    triPrism.position.y = 0.06;

    const nbBar = createCraftMesh(new THREE.BoxGeometry(0.44, 0.06, 0.2), 0xc88a2b);
    nbBar.position.set(0.2, 0.09, 0.22);
    const onBar = createCraftMesh(new THREE.BoxGeometry(0.06, 0.62, 0.2), 0x2e6f56);
    onBar.position.set(-0.45, 0.37, 0.22);
    geoGroup.add(triPrism, nbBar, onBar);
    geoGroup.add(createInkLabel('الهندسية (NB / ON)', 0, 0.92, 0, '#1A1917', maxAnisotropy));
    addHitBox(geoGroup, 1.25, 0.95, 0.75, 0.48);

    let geoExpanded = false;
    registerInteractive(geoGroup, 'curve-tangent', () => {
      geoExpanded = !geoExpanded;
      const dur = isReducedMotion() ? 0.01 : 0.6;
      gsap.to(nbBar.scale, { x: geoExpanded ? 1.35 : 1.0, duration: dur, ease: 'power3.out' });
      gsap.to(onBar.scale, { y: geoExpanded ? 1.25 : 1.0, duration: dur, ease: 'power3.out' });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(0.15, 0.6, 0.62),
        0x2b5b8c,
        isReducedMotion()
      );
    });
    popupStage.add(geoGroup);

    // 3. Analytical Point Derivative Caliper at midpoint D
    const ptM = demandCurve.getPoint(0.5);
    const derivGroup = new THREE.Group();
    derivGroup.position.set(ptM.x - 0.15, ptM.y, 0.48);
    const derivStand = createCraftMesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 18), 0xefe8d8);
    derivStand.position.y = -ptM.y + 0.04;
    const derivRing = createCraftMesh(new THREE.TorusGeometry(0.18, 0.025, 10, 24), 0x2e6f56, {
      roughness: 0.3,
      metalness: 0.4,
      edgeOpacity: 0,
    });
    const caliperBar = createCraftMesh(new THREE.BoxGeometry(0.75, 0.045, 0.08), 0x1a1917);
    caliperBar.rotation.z = -0.56;
    derivGroup.add(derivStand, derivRing, caliperBar);
    derivGroup.add(createInkLabel('المشتقة عند D (ep = -1)', 0, 0.42, 0, '#1A1917', maxAnisotropy));
    addHitBox(derivGroup, 0.85, 0.95, 0.55, -0.1);

    let derivPulse = false;
    registerInteractive(derivGroup, 'curve-point', () => {
      derivPulse = !derivPulse;
      const dur = isReducedMotion() ? 0.01 : 0.55;
      gsap.to(caliperBar.scale, { x: derivPulse ? 1.3 : 1.0, duration: dur, ease: 'power3.out' });
      gsap.to(derivRing.rotation, {
        y: derivRing.rotation.y + Math.PI,
        duration: dur,
        ease: 'power2.out',
      });
      spawnInkParticles(popupStage, derivGroup.position.clone(), 0x2e6f56, isReducedMotion());
    });
    popupStage.add(derivGroup);
  } else if (idx === 3) {
    // =========================================================================
    // SPREAD 4: Corner-Hinged 5-Regime Protractor + Parabolic Expenditure Arch + Sliding Peak F
    // =========================================================================
    // 1. Hinged 5-Regime Protractor Dial
    const dialGroup = new THREE.Group();
    dialGroup.position.set(-0.78, 0, -0.35);

    const dialPlinth = createCraftMesh(new THREE.BoxGeometry(1.15, 0.08, 0.55), 0xefe8d8);
    dialPlinth.position.set(0.38, 0.04, 0);
    dialGroup.add(dialPlinth);

    // Semicircular graduated brass arc anchored at bottom-left pivot (0, 0.14, 0)
    const arcScale = createCraftMesh(
      new THREE.TorusGeometry(0.78, 0.03, 10, 32, Math.PI * 0.5),
      0xd49b35,
      { roughness: 0.25, metalness: 0.85, edgeOpacity: 0 }
    );
    arcScale.position.set(0, 0.14, -0.04);
    dialGroup.add(arcScale);

    // Corner-pivoted arm extending from (0,0,0) -> +0.85 on X!
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0.14, 0.02);
    const pivotHub = createCraftMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 16), 0x1a1917, {
      edgeOpacity: 0,
    });
    pivotHub.rotation.x = Math.PI / 2;
    const armGeo = new THREE.BoxGeometry(0.92, 0.065, 0.08);
    armGeo.translate(0.46, 0, 0);
    const armMesh = createCraftMesh(armGeo, 0x2b5b8c, { roughness: 0.45 });
    armPivot.add(pivotHub, armMesh);
    armPivot.rotation.z = Math.PI * 0.25; // Start at 45 deg (unitary)
    dialGroup.add(armPivot);

    dialGroup.add(
      createInkLabel('منقلة الحالات الـ 5', 0.35, 1.15, 0, '#1A1917', maxAnisotropy)
    );
    addHitBox(dialGroup, 1.25, 1.15, 0.65, 0.55);

    // Angles from 90° (vertical ep=0) -> 65° -> 45° (ep=-1) -> 20° -> 0° (horizontal ep=-∞)
    const regimeAngles = [Math.PI * 0.5, 1.15, Math.PI * 0.25, 0.38, 0.04];
    let regimeIdx = 2;
    registerInteractive(dialGroup, 'regime-dial', () => {
      regimeIdx = (regimeIdx + 1) % regimeAngles.length;
      const dur = isReducedMotion() ? 0.01 : 0.6;
      gsap.to(armPivot.rotation, {
        z: regimeAngles[regimeIdx],
        duration: dur,
        ease: 'power3.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(-0.4, 0.65, -0.35),
        0x2b5b8c,
        isReducedMotion()
      );
    });
    popupStage.add(dialGroup);

    // 2. True Parabolic Total Expenditure Arch + 3. Sliding Peak Bead F
    const archCenter = new THREE.Vector3(0.55, 0.1, 0.45);
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(archCenter.x - 0.72, 0.1, archCenter.z),
      new THREE.Vector3(archCenter.x - 0.38, 0.78, archCenter.z),
      new THREE.Vector3(archCenter.x, 1.05, archCenter.z),
      new THREE.Vector3(archCenter.x + 0.38, 0.78, archCenter.z),
      new THREE.Vector3(archCenter.x + 0.72, 0.1, archCenter.z),
    ]);

    const archGroup = new THREE.Group();
    const archBase = createCraftMesh(new THREE.BoxGeometry(1.65, 0.08, 0.5), 0xefe8d8);
    archBase.position.set(archCenter.x, 0.04, archCenter.z);
    const archTube = createCraftMesh(
      new THREE.TubeGeometry(archCurve, 36, 0.055, 12, false),
      0xc88a2b,
      { roughness: 0.35, metalness: 0.4, edgeOpacity: 0 }
    );
    // Support pillars under elastic, peak, inelastic points
    [0.24, 0.5, 0.76].forEach((t, i) => {
      const pt = archCurve.getPoint(t);
      const colH = pt.y - 0.08;
      const pillar = createCraftMesh(
        new THREE.CylinderGeometry(0.025, 0.025, colH, 10),
        i === 1 ? 0xb8422e : 0x5a554c,
        { edgeOpacity: 0 }
      );
      pillar.position.set(pt.x, 0.08 + colH / 2, pt.z);
      archGroup.add(pillar);
    });
    archGroup.add(archBase, archTube);
    archGroup.add(
      createInkLabel('قوس الإنفاق الكلي', archCenter.x, 0.45, archCenter.z + 0.35, '#1A1917', maxAnisotropy)
    );
    addHitBox(archGroup, 1.7, 0.9, 0.55, 0.45);

    registerInteractive(archGroup, 'expenditure-arch', () => {
      if (!isReducedMotion()) {
        gsap.fromTo(
          archTube.scale,
          { y: 0.85 },
          { y: 1.06, duration: 0.45, yoyo: true, repeat: 1, ease: 'power2.out' }
        );
      }
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(archCenter.x, 0.95, archCenter.z),
        0xc88a2b,
        isReducedMotion()
      );
    });
    popupStage.add(archGroup);

    // Peak Bead F riding directly along archCurve
    const beadGroup = new THREE.Group();
    const beadSphere = createCraftMesh(new THREE.SphereGeometry(0.13, 20, 20), 0xb8422e, {
      roughness: 0.25,
      metalness: 0.2,
      edgeOpacity: 0,
    });
    const beadHalo = createCraftMesh(new THREE.TorusGeometry(0.19, 0.02, 10, 24), 0xd49b35, {
      roughness: 0.25,
      metalness: 0.85,
      edgeOpacity: 0,
    });
    beadGroup.add(beadSphere, beadHalo);
    beadGroup.position.copy(archCurve.getPoint(0.5));
    beadGroup.add(createInkLabel('الذروة F (1600)', 0, 0.34, 0, '#B8422E', maxAnisotropy));
    addHitBox(beadGroup, 0.48, 0.48, 0.48, 0);

    const beadStops = [0.22, 0.5, 0.78]; // P=5 (1200) -> P=4 Peak (1600) -> P=3 (1500)
    let beadIdx = 1;
    const beadParam = { t: 0.5 };
    registerInteractive(beadGroup, 'peak-bead', () => {
      beadIdx = (beadIdx + 1) % beadStops.length;
      const dur = isReducedMotion() ? 0.01 : 0.7;
      gsap.to(beadParam, {
        t: beadStops[beadIdx],
        duration: dur,
        ease: 'power3.out',
        onUpdate: () => {
          beadGroup.position.copy(archCurve.getPoint(beadParam.t));
        },
      });
      spawnInkParticles(popupStage, beadGroup.position.clone(), 0xb8422e, isReducedMotion());
    });
    popupStage.add(beadGroup);

    tickers.push((elapsed) => {
      beadHalo.rotation.y = elapsed * 0.9;
    });
  } else if (idx === 4) {
    // =========================================================================
    // SPREAD 5: Dynamic Income Staircase + Animated Coffee/Sugar Copper Flow Pipes -> Tea Cup
    // =========================================================================
    // 1. Dynamic Income Staircase
    const stairGroup = new THREE.Group();
    stairGroup.position.set(-0.78, 0, -0.15);
    const stairBase = createCraftMesh(new THREE.BoxGeometry(1.32, 0.08, 0.56), 0xefe8d8);
    stairBase.position.y = 0.04;
    stairGroup.add(stairBase);

    const barDefs = [
      { x: -0.4, h: 0.95, color: 0x2e6f56 }, // eR = +2.0 (Luxury)
      { x: 0.0, h: 0.55, color: 0xc88a2b }, // eR = +0.8 (Necessity)
      { x: 0.4, h: 0.26, color: 0xb8422e }, // eR = -0.3 (Inferior)
    ];
    const barMeshes: THREE.Mesh[] = [];
    barDefs.forEach((b) => {
      const geo = new THREE.BoxGeometry(0.28, b.h, 0.28);
      geo.translate(0, b.h / 2, 0);
      const mesh = createCraftMesh(geo, b.color, { roughness: 0.55 });
      mesh.position.set(b.x, 0.08, 0);
      stairGroup.add(mesh);
      barMeshes.push(mesh);
    });
    stairGroup.add(createInkLabel('مرونة الدخل (+2 → +0.8 → -0.3)', 0, 1.24, 0, '#1A1917', maxAnisotropy));
    addHitBox(stairGroup, 1.4, 1.25, 0.65, 0.62);

    registerInteractive(stairGroup, 'income-staircase', () => {
      if (!isReducedMotion()) {
        barMeshes.forEach((m, i) => {
          gsap.fromTo(
            m.scale,
            { y: 0.25 },
            { y: 1.0, duration: 0.65, delay: i * 0.1, ease: 'power3.out' }
          );
        });
      }
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(-0.78, 0.85, -0.15),
        0x2e6f56,
        isReducedMotion()
      );
    });
    popupStage.add(stairGroup);

    // Central Tea Cup receiving both cross-elasticity flows
    const teaCupGroup = new THREE.Group();
    teaCupGroup.position.set(0.7, 0, 0.1);
    const cupWall = createCraftMesh(new THREE.CylinderGeometry(0.26, 0.2, 0.36, 20), 0xfaf6ee, {
      roughness: 0.4,
    });
    cupWall.position.y = 0.18;
    const teaSurface = createCraftMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 18), 0xc88a2b, {
      roughness: 0.2,
      edgeOpacity: 0,
    });
    teaSurface.position.y = 0.32;
    teaCupGroup.add(cupWall, teaSurface);
    teaCupGroup.add(createInkLabel('الطلب على الشاي', 0, 0.58, 0, '#1A1917', maxAnisotropy));
    popupStage.add(teaCupGroup);

    // 2. Coffee Substitute Pipe + Valve Wheel + Flowing Particles
    const coffeeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.7, 0.45, -0.78),
      new THREE.Vector3(0.7, 0.68, -0.35),
      new THREE.Vector3(0.7, 0.38, 0.02),
    ]);
    const coffeeGroup = new THREE.Group();
    const coffeeSource = createCraftMesh(new THREE.CylinderGeometry(0.2, 0.18, 0.44, 16), 0xc88a2b);
    coffeeSource.position.set(0.7, 0.22, -0.78);
    const coffeePipe = createCraftMesh(
      new THREE.TubeGeometry(coffeeCurve, 24, 0.045, 10, false),
      0xd49b35,
      { roughness: 0.3, metalness: 0.75, edgeOpacity: 0 }
    );
    const coffeeValve = createCraftMesh(new THREE.TorusGeometry(0.13, 0.024, 8, 20), 0x1a1917, {
      roughness: 0.35,
      metalness: 0.5,
      edgeOpacity: 0,
    });
    coffeeValve.position.set(0.7, 0.78, -0.35);
    coffeeValve.rotation.x = Math.PI / 2;

    const coffeeBeads: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const bead = createCraftMesh(new THREE.SphereGeometry(0.055, 10, 10), 0xffd58a, {
        edgeOpacity: 0,
      });
      coffeeGroup.add(bead);
      coffeeBeads.push(bead);
    }
    coffeeGroup.add(coffeeSource, coffeePipe, coffeeValve);
    coffeeGroup.add(
      createInkLabel('القهوة (+0.5 تبادل)', 0.7, 1.05, -0.58, '#1A1917', maxAnisotropy)
    );
    addHitBox(coffeeGroup, 0.7, 0.9, 0.95, 0.45);

    let coffeeBoost = 1.0;
    registerInteractive(coffeeGroup, 'pipe-coffee', () => {
      coffeeBoost = coffeeBoost === 1.0 ? 2.2 : 1.0;
      const dur = isReducedMotion() ? 0.01 : 0.6;
      gsap.to(coffeeValve.rotation, { z: coffeeValve.rotation.z + Math.PI, duration: dur });
      gsap.to(teaSurface.position, {
        y: coffeeBoost > 1.0 ? 0.37 : 0.32,
        duration: dur,
        ease: 'power2.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(0.7, 0.8, -0.4),
        0xc88a2b,
        isReducedMotion()
      );
    });
    popupStage.add(coffeeGroup);

    // 3. Sugar Complement Pipe + Valve Wheel + Flowing Particles
    const sugarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.7, 0.32, 0.92),
      new THREE.Vector3(0.7, 0.58, 0.52),
      new THREE.Vector3(0.7, 0.36, 0.18),
    ]);
    const sugarGroup = new THREE.Group();
    const sugarCube = createCraftMesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), 0xfaf6ee);
    sugarCube.position.set(0.7, 0.18, 0.92);
    const sugarPipe = createCraftMesh(
      new THREE.TubeGeometry(sugarCurve, 24, 0.045, 10, false),
      0xb8422e,
      { roughness: 0.45, metalness: 0.25, edgeOpacity: 0 }
    );
    const sugarValve = createCraftMesh(new THREE.TorusGeometry(0.13, 0.024, 8, 20), 0x1a1917, {
      roughness: 0.35,
      metalness: 0.5,
      edgeOpacity: 0,
    });
    sugarValve.position.set(0.7, 0.68, 0.52);
    sugarValve.rotation.x = Math.PI / 2;

    const sugarBeads: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const bead = createCraftMesh(new THREE.SphereGeometry(0.055, 10, 10), 0xfaf6ee, {
        edgeOpacity: 0,
      });
      sugarGroup.add(bead);
      sugarBeads.push(bead);
    }
    sugarGroup.add(sugarCube, sugarPipe, sugarValve);
    sugarGroup.add(
      createInkLabel('السكر (-0.125 تكامل)', 0.7, 0.95, 0.72, '#B8422E', maxAnisotropy)
    );
    addHitBox(sugarGroup, 0.7, 0.85, 0.95, 0.42);

    let sugarRestricted = false;
    registerInteractive(sugarGroup, 'pipe-sugar', () => {
      sugarRestricted = !sugarRestricted;
      const dur = isReducedMotion() ? 0.01 : 0.6;
      gsap.to(sugarValve.rotation, { z: sugarValve.rotation.z - Math.PI, duration: dur });
      gsap.to(teaSurface.position, {
        y: sugarRestricted ? 0.22 : 0.32,
        duration: dur,
        ease: 'power2.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(0.7, 0.7, 0.55),
        0xb8422e,
        isReducedMotion()
      );
    });
    popupStage.add(sugarGroup);

    tickers.push((elapsed) => {
      coffeeBeads.forEach((b, i) => {
        const t = ((elapsed * 0.42 * coffeeBoost + i / 3) % 1 + 1) % 1;
        b.position.copy(coffeeCurve.getPoint(t));
      });
      const sugarSpeed = sugarRestricted ? 0.12 : 0.38;
      sugarBeads.forEach((b, i) => {
        const t = ((elapsed * sugarSpeed + i / 3) % 1 + 1) % 1;
        b.position.copy(sugarCurve.getPoint(t));
      });
    });
  } else {
    // =========================================================================
    // SPREAD 6: Supply Intercept Ramp, 45° Origin Beacon & Hydraulic Production Crates
    // =========================================================================
    const axisY = createCraftMesh(new THREE.BoxGeometry(0.06, 1.55, 0.06), 0x1a1917, {
      edgeOpacity: 0.1,
    });
    axisY.position.set(-0.98, 0.775, -0.25);
    const axisX = createCraftMesh(new THREE.BoxGeometry(2.1, 0.06, 0.06), 0x1a1917, {
      edgeOpacity: 0.1,
    });
    axisX.position.set(0.04, 0.03, -0.25);
    popupStage.add(axisY, axisX);

    // 1. Supply Intercept Rail pivoted around midpoint
    const rampPivot = new THREE.Group();
    rampPivot.position.set(-0.15, 0.85, -0.25);
    const rampTrack = createCraftMesh(new THREE.BoxGeometry(1.65, 0.09, 0.24), 0x2b5b8c, {
      roughness: 0.45,
    });
    const rampCollar = createCraftMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 16), 0xd49b35, {
      roughness: 0.25,
      metalness: 0.85,
      edgeOpacity: 0,
    });
    rampCollar.rotation.x = Math.PI / 2;
    rampPivot.add(rampTrack, rampCollar);
    rampPivot.rotation.z = 0.56;
    rampPivot.add(
      createInkLabel('منحنى العرض (es > 1)', 0, 0.55, 0, '#1A1917', maxAnisotropy)
    );
    addHitBox(rampPivot, 1.7, 0.6, 0.5, 0);

    // Cycle: P-axis intercept (elastic) -> Origin 45° (unitary) -> Q-axis intercept (inelastic)
    const rampStates = [
      { y: 0.85, zRot: 0.56 },
      { y: 0.65, zRot: 0.785 },
      { y: 0.48, zRot: 0.46 },
    ];
    let rampMode = 0;
    registerInteractive(rampPivot, 'supply-ramp', () => {
      rampMode = (rampMode + 1) % rampStates.length;
      const dur = isReducedMotion() ? 0.01 : 0.6;
      gsap.to(rampPivot.position, { y: rampStates[rampMode].y, duration: dur, ease: 'power3.out' });
      gsap.to(rampPivot.rotation, {
        z: rampStates[rampMode].zRot,
        duration: dur,
        ease: 'power3.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(-0.15, 0.95, -0.25),
        0x2b5b8c,
        isReducedMotion()
      );
    });
    popupStage.add(rampPivot);

    // 2. Origin (0,0) 45° Reference Beacon
    const originGroup = new THREE.Group();
    originGroup.position.set(-0.98, 0.06, 0.55);
    const beaconBase = createCraftMesh(new THREE.CylinderGeometry(0.28, 0.34, 0.08, 20), 0xefe8d8);
    beaconBase.position.y = 0.04;
    const beaconRing = createCraftMesh(new THREE.TorusGeometry(0.22, 0.025, 10, 24), 0xc88a2b, {
      roughness: 0.25,
      metalness: 0.85,
      edgeOpacity: 0,
    });
    beaconRing.position.y = 0.26;
    const beam45Geo = new THREE.CylinderGeometry(0.025, 0.025, 0.95, 10);
    beam45Geo.translate(0, 0.475, 0);
    const beam45 = createCraftMesh(beam45Geo, 0xc88a2b, {
      roughness: 0.3,
      metalness: 0.7,
      edgeOpacity: 0,
    });
    beam45.position.y = 0.08;
    beam45.rotation.z = -Math.PI * 0.25;
    originGroup.add(beaconBase, beaconRing, beam45);
    originGroup.add(createInkLabel('المبدأ (0,0) : es = 1', 0.25, 0.88, 0, '#1A1917', maxAnisotropy));
    addHitBox(originGroup, 0.95, 0.9, 0.75, 0.45);

    registerInteractive(originGroup, 'supply-origin', () => {
      const dur = isReducedMotion() ? 0.01 : 0.65;
      gsap.to(beaconRing.rotation, {
        y: beaconRing.rotation.y + Math.PI,
        duration: dur,
        ease: 'power2.out',
      });
      gsap.fromTo(
        beam45.scale,
        { y: 0.6 },
        { y: 1.0, duration: dur, ease: 'power3.out' }
      );
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(-0.75, 0.45, 0.55),
        0xc88a2b,
        isReducedMotion()
      );
    });
    popupStage.add(originGroup);

    // 3. Hydraulic Production Crates (Point B: P=5, Q=6000)
    const cratesGroup = new THREE.Group();
    cratesGroup.position.set(0.68, 0, 0.58);
    const liftBase = createCraftMesh(new THREE.BoxGeometry(0.82, 0.08, 0.82), 0xefe8d8);
    liftBase.position.y = 0.04;
    const liftShaft = createCraftMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 14), 0x5a554c, {
      roughness: 0.4,
      metalness: 0.6,
      edgeOpacity: 0,
    });
    liftShaft.position.y = 0.25;
    cratesGroup.add(liftBase, liftShaft);

    const crateStack = new THREE.Group();
    crateStack.position.y = 0.08;
    const crateColors = [0xe6dcc8, 0x2b5b8c, 0x2e6f56];
    for (let i = 0; i < 3; i++) {
      const c = createCraftMesh(new THREE.BoxGeometry(0.42 - i * 0.03, 0.24, 0.42 - i * 0.03), crateColors[i]);
      c.position.y = 0.12 + i * 0.25;
      crateStack.add(c);
    }
    cratesGroup.add(crateStack);
    cratesGroup.add(createInkLabel('الإنتاج عند B (+16.7%)', 0, 1.25, 0, '#1A1917', maxAnisotropy));
    addHitBox(cratesGroup, 0.9, 1.25, 0.9, 0.62);

    let cratesElevated = false;
    registerInteractive(cratesGroup, 'supply-crates', () => {
      cratesElevated = !cratesElevated;
      const dur = isReducedMotion() ? 0.01 : 0.6;
      gsap.to(crateStack.position, {
        y: cratesElevated ? 0.36 : 0.08,
        duration: dur,
        ease: 'power3.out',
      });
      spawnInkParticles(
        popupStage,
        new THREE.Vector3(0.68, 0.95, 0.58),
        0x2e6f56,
        isReducedMotion()
      );
    });
    popupStage.add(cratesGroup);

    tickers.push((elapsed) => {
      beaconRing.position.y = 0.26 + Math.sin(elapsed * 2.0) * 0.025;
    });
  }

  return (elapsed, delta) => {
    for (let i = 0; i < tickers.length; i++) {
      tickers[i](elapsed, delta);
    }
  };
}
