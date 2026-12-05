/**
 * Drona: a friendly, floating robot built in three.js (no model files).
 *
 *  - Pearl-white body with an iridescent sheen (pink / lilac / blue in the light).
 *  - A big glossy black visor with a live, glowing face: blinks, smiles, "wow",
 *    sad, thinking, wink, and a mouth that moves while talking.
 *  - Floating head, ear pods with glowing rims, a glowing antenna, little floating
 *    mitten hands that wave, point and cheer. It hovers instead of walking.
 *
 * createCuteBotRig() returns a BotRig (origin at the floor, facing +z), so any scene
 * that used the old robot can use this one unchanged.
 */
import * as THREE from 'three';
import type { BotRig, LookDirection, MentorBotOptions } from './index';

export type Expression = 'neutral' | 'happy' | 'wow' | 'sad' | 'thinking' | 'wink';

export interface ExpressiveRig extends BotRig {
  /** Show a feeling for a while (default 2.4 s), then relax back to neutral. 0 = keep it. */
  setExpression(expression: Expression, seconds?: number): void;
  /** Resolves when the robot is ready (always at once: it needs no downloads). */
  ready: Promise<boolean>;
}

// ---------------------------------------------------------------- the face

interface FaceParams {
  open: number; // 1 open … 0 closed (blink)
  happy: number; // 0 … 1: eyes become ^ ^ arcs
  size: number; // eye size (wow = big)
  sad: number; // 0 … 1: droopy lids, worried brows, a tear
  mouthCurve: number; // -1 frown … 1 big smile
  mouthOpen: number; // 0 … 1 (talking, wow)
  lookX: number; // -1 … 1
  lookY: number; // -1 … 1
  blush: number; // 0 … 1
  brow: number; // 0 … 1 raised (wow)
  wink: number; // 0 … 1: right eye closed
  think: number; // 0 … 1: thinking dots
}

const NEUTRAL: FaceParams = { open: 1, happy: 0.15, size: 1, sad: 0, mouthCurve: 0.55, mouthOpen: 0, lookX: 0, lookY: 0, blush: 0.35, brow: 0, wink: 0, think: 0 };
const EXPRESSIONS: Record<Expression, Partial<FaceParams>> = {
  neutral: {},
  happy: { happy: 1, mouthCurve: 1, blush: 0.9, size: 1.05 },
  wow: { happy: 0, size: 1.3, mouthCurve: 0, mouthOpen: 0.95, brow: 1, blush: 0.5 },
  sad: { happy: 0, sad: 1, mouthCurve: -0.85, size: 0.95, lookY: 0.3, blush: 0 },
  thinking: { happy: 0, lookX: 0.6, lookY: -0.55, mouthCurve: 0.05, think: 1, size: 0.95 },
  wink: { happy: 0, wink: 1, mouthCurve: 0.95, blush: 0.8 },
};

const FACE_W = 1024;
const FACE_H = 600;
const GLOW = '#6fe3ff';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Paints the visor: a dark rounded screen (transparent outside it) with the glowing face. */
function drawFace(ctx: CanvasRenderingContext2D, p: FaceParams, t: number) {
  ctx.clearRect(0, 0, FACE_W, FACE_H);
  // The screen itself: deep navy glass, a little lighter at the top.
  const g = ctx.createLinearGradient(0, 0, 0, FACE_H);
  g.addColorStop(0, '#12152a');
  g.addColorStop(0.5, '#03040a');
  g.addColorStop(1, '#070915');
  ctx.fillStyle = g;
  roundRect(ctx, 40, 36, FACE_W - 80, FACE_H - 72, 210);
  ctx.fill();
  // Soft inner rim light.
  ctx.strokeStyle = 'rgba(140, 200, 255, 0.22)';
  ctx.lineWidth = 6;
  roundRect(ctx, 52, 48, FACE_W - 104, FACE_H - 96, 200);
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = GLOW;
  ctx.shadowBlur = 34;
  ctx.fillStyle = GLOW;
  ctx.strokeStyle = GLOW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const ex = p.lookX * 52;
  const ey = p.lookY * 38;
  const eyes: [number, number, number][] = [
    [352, 280, -1],
    [672, 280, 1],
  ];
  for (const [x0, y0, side] of eyes) {
    const x = x0 + ex;
    const y = y0 + ey;
    const rx = 62 * p.size;
    const ry = 80 * p.size;
    const open = Math.max(0.07, p.open * (side === 1 ? 1 - p.wink : 1));
    const arc = Math.max(p.happy, side === 1 ? p.wink : 0);

    if (arc < 0.98) {
      ctx.globalAlpha = 1 - arc;
      roundRect(ctx, x - rx, y - ry * open, rx * 2, ry * 2 * open, Math.min(rx, ry * open));
      ctx.fill();
      if (p.sad > 0.01) {
        // Droopy lid: cut the top of the eye with a line sloping down to the outside.
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = '#070914';
        ctx.globalAlpha = 1;
        ctx.beginPath();
        const lift = 110 * p.sad;
        ctx.moveTo(x - side * (rx + 10), y - ry - 10 + lift * 1.1);
        ctx.lineTo(x + side * (rx + 10), y - ry - 10 + lift * 0.2);
        ctx.lineTo(x + side * (rx + 10), y - ry - 140);
        ctx.lineTo(x - side * (rx + 10), y - ry - 140);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (open > 0.5) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = (1 - arc) * 0.9;
        ctx.fillStyle = '#f2fdff';
        ctx.beginPath();
        ctx.ellipse(x - rx * 0.3, y - ry * 0.42 * open, rx * 0.24, ry * 0.15 * open, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    if (arc > 0.02) {
      // Happy ^ ^ eyes.
      ctx.globalAlpha = arc;
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.arc(x, y + 36, rx * 1.05, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const browA = Math.max(p.brow, p.sad);
    if (browA > 0.02) {
      ctx.globalAlpha = browA;
      ctx.lineWidth = 18;
      ctx.beginPath();
      const by = y - ry * p.size - 46 - p.brow * 18;
      const tilt = p.sad * 26;
      ctx.moveTo(x - 50, by - side * tilt);
      ctx.quadraticCurveTo(x, by - 18 * p.brow, x + 50, by + side * tilt);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Mouth: its bend is the mood; it opens when talking or amazed.
  const mx = 512 + ex * 0.6;
  const my = 432 + ey * 0.5;
  const w = 58 + p.mouthCurve * 16;
  const bend = p.mouthCurve * 34;
  if (p.mouthOpen > 0.08) {
    const h = 16 + p.mouthOpen * 52;
    ctx.beginPath();
    ctx.moveTo(mx - w * 0.8, my);
    ctx.quadraticCurveTo(mx, my + bend + h, mx + w * 0.8, my);
    ctx.quadraticCurveTo(mx, my - h * 0.3 + bend * 0.3, mx - w * 0.8, my);
    ctx.fill();
  } else {
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(mx - w, my - bend * 0.25);
    ctx.quadraticCurveTo(mx, my + bend, mx + w, my - bend * 0.25);
    ctx.stroke();
  }

  // Sad: a tear.
  if (p.sad > 0.4) {
    const ty = 340 + ((t * 60) % 90);
    ctx.globalAlpha = (p.sad - 0.4) * 1.6 * (1 - ((t * 60) % 90) / 90);
    ctx.beginPath();
    ctx.ellipse(300 + ex, ty, 12, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Blush.
  if (p.blush > 0.02) {
    ctx.shadowBlur = 40;
    ctx.shadowColor = '#ff6fb5';
    ctx.fillStyle = `rgba(255, 111, 181, ${0.6 * p.blush})`;
    for (const bx of [250, 774]) {
      ctx.beginPath();
      ctx.ellipse(bx + ex * 0.4, 388 + ey * 0.4, 46, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Thinking: three dots drifting up.
  if (p.think > 0.02) {
    ctx.shadowColor = GLOW;
    ctx.fillStyle = GLOW;
    for (let i = 0; i < 3; i++) {
      const phase = (t * 1.6 + i * 0.33) % 1;
      ctx.globalAlpha = p.think * Math.sin(phase * Math.PI);
      ctx.beginPath();
      ctx.arc(790 + i * 40, 170 - i * 30 - phase * 16, 13 + i * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Glass reflection across the top of the visor.
  const shine = ctx.createLinearGradient(0, 40, 0, 230);
  shine.addColorStop(0, 'rgba(255,255,255,0.20)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.ellipse(470, 120, 330, 70, -0.08, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------- materials

/**
 * Pearl with a holographic shimmer: pink at the bottom of each curve, sky blue at the
 * top, strongest at the edges (fresnel), like a soap bubble.
 */
function pearl(envMap: THREE.Texture | null | undefined, tint = '#f6f1ff') {
  const m = new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.2,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    iridescence: 1,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [300, 1100],
    sheen: 1,
    sheenColor: new THREE.Color('#ffc9f0'),
    sheenRoughness: 0.35,
    envMap: envMap ?? null,
    envMapIntensity: 1.25,
  });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      vec3 dN = normalize(vNormal);
      float fres = pow(1.0 - clamp(dot(dN, normalize(vViewPosition)), 0.0, 1.0), 2.0);
      vec3 holo = mix(vec3(1.0, 0.62, 0.88), vec3(0.55, 0.82, 1.0), 0.5 + 0.5 * dN.y);
      holo = mix(holo, vec3(0.78, 0.68, 1.0), 0.5 + 0.5 * dN.x * 0.6);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * holo, 0.22) + holo * fres * 0.42;`,
    );
  };
  return m;
}

function glowing(color: string, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.3 });
}

/** An egg: a little wider at the bottom, for the body. */
function eggGeometry(height: number, radius: number) {
  const pts: THREE.Vector2[] = [];
  const n = 32;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    const y = -Math.cos(a) * height * 0.5;
    const r = Math.sin(a) * radius * (1 + 0.14 * Math.cos(a));
    pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
  }
  return new THREE.LatheGeometry(pts, 64);
}

// ---------------------------------------------------------------- the rig

export function createCuteBotRig(options: MentorBotOptions = {}): ExpressiveRig {
  const reducedMotion =
    options.reducedMotion ?? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const env = options.envMap;

  const root = new THREE.Group(); // floor at y = 0, facing +z
  const float = new THREE.Group(); // hovers and sways
  root.add(float);

  const shell = pearl(env);
  const shellSoft = pearl(env, '#f3eefe');

  // ---- body
  const body = new THREE.Mesh(eggGeometry(0.98, 0.45), shell);
  body.position.y = 1.0;
  body.castShadow = true;
  float.add(body);
  // A glowing heart-light on the chest, with a soft ring.
  const chestLight = new THREE.Mesh(new THREE.CircleGeometry(0.075, 32), glowing('#7fdcff', 2.2));
  chestLight.position.set(0, 1.12, 0.458);
  chestLight.rotation.x = -0.12;
  float.add(chestLight);
  const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 12, 40), shellSoft);
  chestRing.position.copy(chestLight.position).add(new THREE.Vector3(0, 0, -0.005));
  chestRing.rotation.x = -0.12;
  float.add(chestRing);

  // ---- head (floats a little above the body)
  const headPivot = new THREE.Group();
  headPivot.position.y = 1.66;
  float.add(headPivot);
  const head = new THREE.Group();
  head.position.y = 0.5;
  headPivot.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.62, 64, 48), shell);
  skull.scale.set(1.2, 0.97, 1.04);
  skull.castShadow = true;
  head.add(skull);

  // The visor: a patch of a slightly bigger sphere on the front, painted with the face.
  const canvas = document.createElement('canvas');
  canvas.width = FACE_W;
  canvas.height = FACE_H;
  const ctx = canvas.getContext('2d')!;
  const faceTex = new THREE.CanvasTexture(canvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 8;
  const visorMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    emissiveMap: faceTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1.5,
    transparent: true,
    alphaTest: 0.35,
    roughness: 0.12,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMap: env ?? null,
    envMapIntensity: 0.55,
  });
  const PHI = 1.95;
  const THETA = 1.2;
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.628, 64, 40, Math.PI / 2 - PHI / 2, PHI, Math.PI / 2 - THETA / 2 + 0.06, THETA), visorMat);
  visor.scale.copy(skull.scale);
  head.add(visor);

  // Ear pods with glowing rims.
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 40), shellSoft);
    pod.rotation.z = Math.PI / 2;
    pod.position.set(side * 0.73, -0.02, 0);
    head.add(pod);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), shell);
    cap.rotation.z = -side * (Math.PI / 2);
    cap.position.set(side * 0.81, -0.02, 0);
    head.add(cap);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 12, 48), glowing('#b8a4ff', 1.4));
    rim.rotation.y = Math.PI / 2;
    rim.position.set(side * 0.815, -0.02, 0);
    head.add(rim);
  }

  // Antenna with a glowing ball.
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.26, 16), shellSoft);
  stalk.position.y = 0.7;
  head.add(stalk);
  const antennaMat = glowing('#9fe8ff', 2);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), antennaMat);
  ball.position.y = 0.86;
  head.add(ball);

  // ---- floating mitten hands
  const makeHand = (side: number) => {
    const g = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 24), shell);
    palm.scale.set(0.95, 1.12, 0.82);
    palm.castShadow = true;
    g.add(palm);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), shell);
    thumb.position.set(-side * 0.12, 0.03, 0.05);
    g.add(thumb);
    g.position.set(side * 0.6, 1.0, 0.2);
    float.add(g);
    return g;
  };
  const leftHand = makeHand(-1);
  const rightHand = makeHand(1);
  const HAND_REST = { l: leftHand.position.clone(), r: rightHand.position.clone() };

  // Soft glow on the floor (a hover shadow).
  const glowColor = new THREE.Color(options.glow ?? '#a78bfa');
  const floorGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 48),
    new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = 0.015;
  root.add(floorGlow);

  // ---- state
  const face: FaceParams = { ...NEUTRAL };
  let target: FaceParams = { ...NEUTRAL };
  let expressionUntil = 0;
  let lastFace = '';
  let look: LookDirection = 'center';
  let talking = false;
  let walking = false;
  let walkBlend = 0;
  let waveUntil = -1;
  let celebrateFrom = -10;
  let nextBlink = 1.2;
  let now = 0;

  const LOOK: Record<LookDirection, [number, number]> = {
    center: [0, 0],
    left: [-0.5, 0.04],
    right: [0.5, 0.04],
    up: [0, -0.28],
    down: [0, 0.3],
  };
  const tmp = new THREE.Vector3();

  return {
    root,
    ready: Promise.resolve(true),
    setExpression(e, seconds = 2.4) {
      target = { ...NEUTRAL, ...EXPRESSIONS[e] };
      expressionUntil = seconds > 0 ? now + seconds : Infinity;
    },
    update(t) {
      now = t;
      walkBlend += ((walking ? 1 : 0) - walkBlend) * 0.1;

      // ---- feelings
      if (t > expressionUntil) {
        target = { ...NEUTRAL };
        expressionUntil = Infinity;
      }
      const sinceCelebrate = t - celebrateFrom;
      const waving = t < waveUntil;
      const goal: FaceParams = { ...target };
      if (waving && goal.happy < 0.5 && goal.sad < 0.5) Object.assign(goal, EXPRESSIONS.happy);
      if (sinceCelebrate < 1.8) Object.assign(goal, EXPRESSIONS.wow, { happy: sinceCelebrate > 0.8 ? 1 : 0, mouthOpen: sinceCelebrate > 0.8 ? 0.5 : 0.95 });
      if (talking) goal.mouthOpen = Math.max(goal.mouthOpen, (Math.sin(t * 14) * 0.5 + 0.5) * (0.45 + 0.25 * Math.sin(t * 3.1)) + 0.12);
      const [lx, ly] = LOOK[look];
      goal.lookX = goal.lookX || lx * 0.9;
      goal.lookY = goal.lookY || ly;
      if (t > nextBlink) nextBlink = t + 2 + Math.random() * 3.4;
      const blinking = nextBlink - t < 0.14 && goal.happy < 0.5;
      goal.open = blinking ? 0 : 1;
      for (const key of Object.keys(face) as (keyof FaceParams)[]) {
        const speed = key === 'open' || key === 'mouthOpen' ? 0.45 : 0.13;
        face[key] += (goal[key] - face[key]) * speed;
      }
      const sig = Object.values(face).map((v) => v.toFixed(2)).join(',') + (face.think > 0.02 || face.sad > 0.4 ? Math.floor(t * 20) : '');
      if (sig !== lastFace) {
        lastFace = sig;
        drawFace(ctx, face, t);
        faceTex.needsUpdate = true;
      }

      // ---- hover and sway
      const hover = reducedMotion ? 0.12 : 0.14 + Math.sin(t * 1.7) * 0.06;
      if (sinceCelebrate < 1.1) {
        float.position.y = hover + Math.sin((sinceCelebrate / 1.1) * Math.PI) * 0.5;
        float.rotation.y = (sinceCelebrate / 1.1) * Math.PI * 2;
      } else {
        float.position.y = hover;
        float.rotation.y += ((walking ? 0 : lx * 0.3) - float.rotation.y) * 0.08;
      }
      float.rotation.x += (walkBlend * 0.16 - float.rotation.x) * 0.08;
      float.rotation.z += ((reducedMotion ? 0 : Math.sin(t * 1.1) * 0.03) - lx * 0.06 - float.rotation.z) * 0.08;

      // Head: looks where Drona looks; nods a little while talking; floats on its own beat.
      const idleYaw = reducedMotion ? 0 : Math.sin(t * 0.6) * 0.07;
      const nod = talking && !reducedMotion ? Math.sin(t * 2.6) * 0.06 : 0;
      head.rotation.y += ((walking ? 0 : lx) + idleYaw - head.rotation.y) * 0.1;
      head.rotation.x += (ly + face.sad * 0.2 + nod - head.rotation.x) * 0.1;
      head.rotation.z += ((talking && !reducedMotion ? Math.sin(t * 1.9) * 0.05 : 0) - head.rotation.z) * 0.1;
      headPivot.position.y = 1.66 + (reducedMotion ? 0 : Math.sin(t * 1.7 - 0.6) * 0.025);

      // Hands: wave, point, cheer, gesture while explaining, bob while idle.
      const bobL = reducedMotion ? 0 : Math.sin(t * 1.7 + 0.8) * 0.04;
      const bobR = reducedMotion ? 0 : Math.sin(t * 1.7 + 1.6) * 0.04;
      const l = tmp.copy(HAND_REST.l).add(new THREE.Vector3(0, bobL, 0));
      const lGoal = l.clone();
      const rGoal = HAND_REST.r.clone().add(new THREE.Vector3(0, bobR, 0));
      let rRoll = 0;
      let lRoll = 0;
      if (waving) {
        rGoal.set(0.86, 1.86, 0.22);
        rRoll = Math.sin(t * 11) * 0.45;
      } else if (sinceCelebrate < 1.4) {
        lGoal.set(-0.85, 1.95, 0.15);
        rGoal.set(0.85, 1.95, 0.15);
        lRoll = 0.3;
        rRoll = -0.3;
      } else if (look === 'left') {
        lGoal.set(-0.86, 1.45, 0.32);
        lRoll = 0.5;
      } else if (look === 'right') {
        rGoal.set(0.86, 1.45, 0.32);
        rRoll = -0.5;
      } else if (look === 'up') {
        rGoal.set(0.82, 2.0, 0.25);
      } else if (talking && !reducedMotion) {
        // Explaining: hands move like a teacher's.
        lGoal.add(new THREE.Vector3(0.1 + Math.sin(t * 2.3) * 0.05, 0.2 + Math.sin(t * 2.9) * 0.08, 0.2));
        rGoal.add(new THREE.Vector3(-0.1 + Math.sin(t * 2.1 + 1) * 0.05, 0.24 + Math.sin(t * 2.5 + 0.7) * 0.09, 0.2));
      }
      if (walking) {
        lGoal.z -= 0.15;
        rGoal.z -= 0.15;
      }
      leftHand.position.lerp(lGoal, 0.12);
      rightHand.position.lerp(rGoal, 0.12);
      leftHand.rotation.z += (lRoll - leftHand.rotation.z) * 0.15;
      rightHand.rotation.z += (rRoll - rightHand.rotation.z) * 0.15;

      // Lights breathe; faster while talking.
      antennaMat.emissiveIntensity = 2 + Math.sin(t * (talking ? 9 : 3)) * (talking ? 1.2 : 0.6);
      (chestLight.material as THREE.MeshStandardMaterial).emissiveIntensity = 2 + Math.sin(t * 2.2) * 0.6;
      const glowMat = floorGlow.material as THREE.MeshBasicMaterial;
      glowMat.opacity = 0.34 - (float.position.y - 0.14) * 0.5;
      floorGlow.scale.setScalar(1 - (float.position.y - 0.14) * 0.4);
    },
    look(d) {
      look = d;
    },
    setTalking(v) {
      talking = v;
    },
    setWalking(v) {
      walking = v;
    },
    wave() {
      waveUntil = now + 2;
    },
    celebrate() {
      celebrateFrom = now;
    },
    dispose() {
      faceTex.dispose();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((m) => m.dispose());
      });
    },
  };
}
