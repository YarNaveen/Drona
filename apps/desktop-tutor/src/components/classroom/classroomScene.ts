/**
 * The 3D classroom: a warm room with a big board on the back wall, a teacher's
 * desk, a window and the front row of student desks (that's you). Drona glides
 * in through the door and teaches standing next to the board.
 *
 * The board's face is left blank on purpose: the React board (crisp HTML text,
 * code and animated SVG diagrams) is laid exactly over it using boardRect().
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBotEnvironment, createCuteBotRig, type Expression, type ExpressiveRig, type LookDirection } from '@mentor/mentor-bot';

export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ClassroomScene {
  /** Drona glides from the door to the board. Resolves when it arrives. */
  enter(): Promise<void>;
  look(direction: LookDirection): void;
  setTalking(talking: boolean): void;
  wave(): void;
  celebrate(): void;
  /** Drona's face: happy, wow, sad, thinking… for a few seconds (0 = keep). */
  setExpression(expression: Expression, seconds?: number): void;
  /** Where the board's writable area is on screen, in CSS pixels relative to the canvas. */
  boardRect(): ScreenRect;
  onResize(cb: () => void): void;
  dispose(): void;
}

const BOARD = { x: -0.75, y: 3.0, z: -2.88, w: 8.6, h: 4.77 };
const CAMERA = { x: 0.55, y: 2.85, z: 7.6, fov: 42 };
const BOT_SPOT = new THREE.Vector3(4.15, 0, -0.4);
const DOOR_SPOT = new THREE.Vector3(6.6, 0, -2.2);

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function woodFloor(): THREE.CanvasTexture {
  const t = canvasTexture(512, 512, (ctx) => {
    const tones = ['#c7a07a', '#c09872', '#cda784', '#bb926c', '#c59d76'];
    const plank = 64;
    for (let row = 0; row < 512 / plank; row++) {
      let x = row % 2 ? -140 : 0;
      while (x < 512) {
        const len = 180 + ((row * 37 + x) % 120);
        ctx.fillStyle = tones[(row * 3 + Math.floor(x / 50)) % tones.length]!;
        ctx.fillRect(x, row * plank, len, plank);
        ctx.fillStyle = 'rgba(80,50,30,0.06)';
        for (let g = 0; g < 4; g++) ctx.fillRect(x, row * plank + 10 + g * 13, len, 2);
        ctx.fillStyle = 'rgba(70,45,25,0.35)';
        ctx.fillRect(x, row * plank, 2, plank);
        x += len;
      }
      ctx.fillStyle = 'rgba(70,45,25,0.3)';
      ctx.fillRect(0, row * plank, 512, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 3);
  return t;
}

function blobShadow(): THREE.Mesh {
  const tex = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(30,15,60,0.45)');
    g.addColorStop(1, 'rgba(30,15,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.01;
  return m;
}

function box(w: number, h: number, d: number, color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts }));
}

function rounded(w: number, h: number, d: number, r: number, color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.Mesh {
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...opts }));
}

function buildRoom(scene: THREE.Scene): void {
  const W = 16;
  const D = 13;
  const H = 6.2;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: woodFloor(), roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = D / 2 - 3;
  scene.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: '#ece7f7', roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  back.position.set(0, H / 2, -3);
  scene.add(back);

  // Lower wall panel (wainscot) and skirting.
  const wainscot = box(W, 1.05, 0.06, '#d9d0ef');
  wainscot.position.set(0, 0.52, -2.97);
  scene.add(wainscot);
  const rail = box(W, 0.06, 0.1, '#c4b6e6');
  rail.position.set(0, 1.06, -2.95);
  scene.add(rail);

  const left = new THREE.Mesh(new THREE.PlaneGeometry(D, H), new THREE.MeshStandardMaterial({ color: '#e4def3', roughness: 0.95 }));
  left.rotation.y = Math.PI / 2;
  left.position.set(-W / 2 + 1.2, H / 2, D / 2 - 3);
  scene.add(left);

  const right = new THREE.Mesh(new THREE.PlaneGeometry(D, H), new THREE.MeshStandardMaterial({ color: '#e4def3', roughness: 0.95 }));
  right.rotation.y = -Math.PI / 2;
  right.position.set(W / 2 - 1.2, H / 2, D / 2 - 3);
  scene.add(right);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: '#f6f3fc' }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, D / 2 - 3);
  scene.add(ceiling);

  // Ceiling light panels.
  for (const x of [-3.5, 0, 3.5]) {
    const panel = box(2.2, 0.05, 0.9, '#ffffff', { emissive: '#fff8ec', emissiveIntensity: 1.4 });
    panel.position.set(x, H - 0.03, 1.2);
    scene.add(panel);
  }

  // Board: frame, dark slate face, chalk tray and a few chalk sticks.
  const frame = rounded(BOARD.w + 0.34, BOARD.h + 0.34, 0.14, 0.06, '#7a5a3c', { roughness: 0.55 });
  frame.position.set(BOARD.x, BOARD.y, BOARD.z - 0.05);
  scene.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshStandardMaterial({ color: '#1f2a2a', roughness: 0.9 }));
  face.position.set(BOARD.x, BOARD.y, BOARD.z + 0.03);
  scene.add(face);
  const tray = box(BOARD.w + 0.2, 0.07, 0.24, '#6b4d33');
  tray.position.set(BOARD.x, BOARD.y - BOARD.h / 2 - 0.2, BOARD.z + 0.1);
  scene.add(tray);
  const chalkColors = ['#ffffff', '#ffe08a', '#a7f3d0'];
  chalkColors.forEach((c, i) => {
    const chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8), new THREE.MeshStandardMaterial({ color: c }));
    chalk.rotation.z = Math.PI / 2;
    chalk.position.set(BOARD.x - 2.2 + i * 0.35, BOARD.y - BOARD.h / 2 - 0.14, BOARD.z + 0.12);
    scene.add(chalk);
  });
  const eraser = rounded(0.42, 0.1, 0.16, 0.03, '#3b2b5e');
  eraser.position.set(BOARD.x + 2.4, BOARD.y - BOARD.h / 2 - 0.12, BOARD.z + 0.12);
  scene.add(eraser);

  // Wall clock.
  const clock = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 40), new THREE.MeshStandardMaterial({ color: '#3b2b5e' }));
  rim.rotation.x = Math.PI / 2;
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.36, 40), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  dial.position.z = 0.045;
  clock.add(rim, dial);
  const handMat = new THREE.MeshStandardMaterial({ color: '#1c1830' });
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.01), handMat);
  hourHand.geometry.translate(0, 0.1, 0);
  hourHand.position.z = 0.055;
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.3, 0.01), handMat);
  minHand.geometry.translate(0, 0.15, 0);
  minHand.position.z = 0.06;
  clock.add(hourHand, minHand);
  const now = new Date();
  hourHand.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6);
  minHand.rotation.z = -now.getMinutes() * (Math.PI / 30);
  clock.position.set(4.75, 4.85, -2.95);
  scene.add(clock);

  // Window on the right wall with a soft sky.
  const sky = canvasTexture(256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#9ec5ff');
    g.addColorStop(1, '#e9e2ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y, r] of [[60, 70, 26], [90, 64, 32], [124, 74, 22], [180, 140, 20], [204, 132, 26]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), new THREE.MeshBasicMaterial({ map: sky }));
  win.rotation.y = -Math.PI / 2;
  win.position.set(W / 2 - 1.22, 3.3, 3.2);
  scene.add(win);
  const winFrame = box(0.1, 2.6, 3.6, '#ffffff');
  winFrame.position.set(W / 2 - 1.25, 3.3, 3.2);
  scene.add(winFrame);
  win.position.x -= 0.04;
  const mullion = box(0.12, 2.4, 0.08, '#ffffff');
  mullion.position.set(W / 2 - 1.3, 3.3, 3.2);
  scene.add(mullion);

  // Teacher's desk with a laptop and a mug.
  const desk = new THREE.Group();
  const top = rounded(2.4, 0.12, 1.0, 0.04, '#8a6a4a');
  top.position.y = 1.0;
  desk.add(top);
  const front = box(2.3, 0.85, 0.06, '#6e5236');
  front.position.set(0, 0.55, 0.45);
  desk.add(front);
  for (const x of [-1.1, 1.1]) {
    const leg = box(0.08, 0.95, 0.9, '#6e5236');
    leg.position.set(x, 0.48, 0);
    desk.add(leg);
  }
  const laptopBase = rounded(0.7, 0.03, 0.46, 0.02, '#cfd3dc', { metalness: 0.4, roughness: 0.4 });
  laptopBase.position.set(-0.4, 1.08, 0);
  const laptopLid = rounded(0.7, 0.46, 0.03, 0.02, '#cfd3dc', { metalness: 0.4, roughness: 0.4 });
  laptopLid.position.set(-0.4, 1.3, -0.22);
  laptopLid.rotation.x = -0.25;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.38), new THREE.MeshBasicMaterial({ color: '#7c5cf6' }));
  screen.position.set(-0.4, 1.3, -0.2);
  screen.rotation.x = -0.25;
  desk.add(laptopBase, laptopLid, screen);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.18, 20), new THREE.MeshStandardMaterial({ color: '#8b5cf6' }));
  mug.position.set(0.55, 1.15, 0.1);
  desk.add(mug);
  desk.position.set(-5.3, 0, 0.6);
  desk.rotation.y = 0.35;
  scene.add(desk);

  // A plant in the corner.
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.6, 20), new THREE.MeshStandardMaterial({ color: '#efe9fb' }));
  pot.position.set(-6.0, 0.3, -2.2);
  scene.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#4c9a6a', roughness: 0.7 });
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), leafMat);
    leaf.scale.set(0.55, 1.4, 0.3);
    const a = (i / 9) * Math.PI * 2;
    leaf.position.set(-6.0 + Math.cos(a) * 0.22, 0.95 + (i % 3) * 0.18, -2.2 + Math.sin(a) * 0.22);
    leaf.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5);
    scene.add(leaf);
  }

  // Front row of student desks: the student is sitting in this class.
  const deskMat = new THREE.MeshStandardMaterial({ color: '#f3effc', roughness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#4b3f6b', roughness: 0.4, metalness: 0.3 });
  for (const x of [-4.6, -0.6, 3.4]) {
    const g = new THREE.Group();
    const t = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.1, 1.2, 3, 0.04), deskMat);
    t.position.y = 1.0;
    g.add(t);
    for (const lx of [-1.15, 1.15]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 10), legMat);
      leg.position.set(lx, 0.5, 0);
      g.add(leg);
    }
    const book = rounded(0.6, 0.06, 0.45, 0.02, ['#8b5cf6', '#f59e0b', '#22c55e'][Math.abs(x) % 3 === 0 ? 0 : x > 0 ? 1 : 2]!);
    book.position.set(0.5, 1.09, 0.1);
    book.rotation.y = 0.3;
    g.add(book);
    g.position.set(x, 0, 4.4);
    scene.add(g);
  }

  // Door on the right side of the back wall, where Drona comes in.
  const door = box(1.5, 3.2, 0.08, '#b48a62');
  door.position.set(6.4, 1.6, -2.94);
  scene.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshStandardMaterial({ color: '#e2c27a', metalness: 0.8, roughness: 0.3 }));
  knob.position.set(5.85, 1.55, -2.88);
  scene.add(knob);
}

export function createClassroomScene(canvas: HTMLCanvasElement): ClassroomScene {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e4f6');
  scene.fog = new THREE.Fog('#e9e4f6', 14, 26);

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 60);
  camera.position.set(CAMERA.x, CAMERA.y, CAMERA.z);
  camera.lookAt(CAMERA.x, CAMERA.y, 0);

  scene.add(new THREE.HemisphereLight('#ffffff', '#c9b8e8', 1.5));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.6);
  sun.position.set(6, 8, 6);
  scene.add(sun);
  const boardLight = new THREE.SpotLight('#ffffff', 18, 12, 0.6, 0.6);
  boardLight.position.set(BOARD.x, 5.8, 1.5);
  boardLight.target.position.set(BOARD.x, BOARD.y, BOARD.z);
  scene.add(boardLight, boardLight.target);

  buildRoom(scene);

  const botEnv = createBotEnvironment(renderer);
  const bot: ExpressiveRig = createCuteBotRig({ reducedMotion, envMap: botEnv.texture });
  bot.root.scale.setScalar(0.82);
  bot.root.position.copy(reducedMotion ? BOT_SPOT : DOOR_SPOT);
  bot.root.rotation.y = reducedMotion ? -0.35 : -Math.PI / 2;
  scene.add(bot.root);
  const shadow = blobShadow();
  scene.add(shadow);

  // Gliding between spots.
  let walk: { from: THREE.Vector3; to: THREE.Vector3; t0: number; dur: number; resolve: () => void } | null = null;
  let facing = bot.root.rotation.y;
  let targetFacing = facing;

  const resizeListeners = new Set<() => void>();
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Narrow screens (phones, portrait tablets): aim at the middle of "board + Drona"
    // and widen the lens just enough that both fit, so nothing is cut off.
    // Drona stands nearer the camera than the board, so measure each at its own depth.
    const left = BOARD.x - BOARD.w / 2 - 0.3;
    const right = BOT_SPOT.x + 0.75;
    const dBoard = CAMERA.z - BOARD.z;
    const dBot = CAMERA.z - BOT_SPOT.z;
    const halfTan = (cx: number) => Math.max((cx - left) / dBoard, (right - cx) / dBot);
    const tanDefault = Math.tan(THREE.MathUtils.degToRad(CAMERA.fov) / 2) * camera.aspect;
    const fitsDefault = tanDefault >= halfTan(CAMERA.x);
    // Centre that balances both edges: (cx - left)/dBoard = (right - cx)/dBot.
    const cx = fitsDefault ? CAMERA.x : (left * dBot + right * dBoard) / (dBot + dBoard);
    const need = fitsDefault ? 0 : halfTan(cx) / camera.aspect;
    camera.fov = Math.max(CAMERA.fov, THREE.MathUtils.radToDeg(2 * Math.atan(need)));
    camera.position.set(cx, CAMERA.y, CAMERA.z);
    camera.lookAt(cx, CAMERA.y, 0);
    camera.updateProjectionMatrix();
    resizeListeners.forEach((l) => l());
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const clock = new THREE.Clock();
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const t = clock.getElapsedTime();
    if (walk) {
      const k = Math.min(1, (t - walk.t0) / walk.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      bot.root.position.lerpVectors(walk.from, walk.to, e);
      if (k >= 1) {
        const done = walk.resolve;
        walk = null;
        bot.setWalking(false);
        targetFacing = -0.35;
        done();
      }
    }
    facing += (targetFacing - facing) * 0.08;
    bot.root.rotation.y = facing;
    shadow.position.set(bot.root.position.x, 0.01, bot.root.position.z);
    bot.update(t);
    renderer.render(scene, camera);
  };
  frame();

  return {
    enter() {
      if (reducedMotion || bot.root.position.distanceTo(BOT_SPOT) < 0.01) {
        targetFacing = -0.35;
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        bot.setWalking(true);
        targetFacing = -Math.PI / 2 - 0.15;
        walk = { from: bot.root.position.clone(), to: BOT_SPOT.clone(), t0: clock.getElapsedTime(), dur: 2.6, resolve };
      });
    },
    look: (d) => bot.look(d),
    setTalking: (v) => bot.setTalking(v),
    wave: () => bot.wave(),
    celebrate: () => bot.celebrate(),
    setExpression: (e, seconds) => bot.setExpression(e, seconds),
    boardRect() {
      const corners = [
        new THREE.Vector3(BOARD.x - BOARD.w / 2, BOARD.y + BOARD.h / 2, BOARD.z + 0.03),
        new THREE.Vector3(BOARD.x + BOARD.w / 2, BOARD.y - BOARD.h / 2, BOARD.z + 0.03),
      ].map((v) => v.project(camera));
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const [tl, br] = corners as [THREE.Vector3, THREE.Vector3];
      const left = ((tl.x + 1) / 2) * w;
      const top = ((1 - tl.y) / 2) * h;
      return { left, top, width: ((br.x + 1) / 2) * w - left, height: ((1 - br.y) / 2) * h - top };
    },
    onResize(cb) {
      resizeListeners.add(cb);
      cb();
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      resizeListeners.clear();
      bot.dispose();
      botEnv.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            (m as THREE.MeshStandardMaterial).map?.dispose();
            m.dispose();
          }
        }
      });
      renderer.dispose();
    },
  };
}
