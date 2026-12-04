/**
 * "Drona", the 3D mentor bot. Built procedurally with three.js (no model
 * files to download).
 *
 *  - createBotRig():    just the robot, to place in any three.js scene (the classroom)
 *  - createMentorBot(): the robot on its own transparent canvas (cards, VS Code panel)
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type LookDirection = 'center' | 'left' | 'right' | 'up' | 'down';

export interface BotControls {
  /** Turn head and body toward a part of the screen, and point at it. */
  look(direction: LookDirection): void;
  setTalking(talking: boolean): void;
  /** Gliding locomotion: leaning forward with swinging arms. */
  setWalking(walking: boolean): void;
  wave(): void;
  celebrate(): void;
}

export interface BotRig extends BotControls {
  /** Add this to your scene. Origin is at the bot's feet. */
  root: THREE.Group;
  /** Call every frame with elapsed seconds. */
  update(time: number): void;
  dispose(): void;
}

export interface MentorBot extends BotControls {
  dispose(): void;
}

export interface MentorBotOptions {
  glow?: string;
  reducedMotion?: boolean;
}

const LOOK: Record<LookDirection, { yaw: number; pitch: number; lean: number }> = {
  center: { yaw: 0, pitch: 0, lean: 0 },
  left: { yaw: -0.6, pitch: 0.05, lean: 0.12 },
  right: { yaw: 0.6, pitch: 0.05, lean: -0.12 },
  up: { yaw: 0, pitch: -0.32, lean: 0 },
  down: { yaw: 0, pitch: 0.38, lean: 0 },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createBotRig(options: MentorBotOptions = {}): BotRig {
  const glow = new THREE.Color(options.glow ?? '#8b5cf6');
  const reducedMotion =
    options.reducedMotion ?? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const shell = new THREE.MeshPhysicalMaterial({ color: '#f4f1ff', roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const accent = new THREE.MeshPhysicalMaterial({ color: '#6d3df5', roughness: 0.35, clearcoat: 0.5 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: '#15102a', roughness: 0.15, clearcoat: 1 });
  const glowMat = new THREE.MeshStandardMaterial({ color: '#d9ccff', emissive: glow, emissiveIntensity: 2.2 });

  // root (feet at y=0) -> body (hover/bob) -> head, arms
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.5;
  root.add(body);

  const head = new THREE.Group();
  head.position.y = 0.25;
  body.add(head);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(1.55, 1.2, 1.15, 6, 0.42), shell));

  const visor = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.72, 0.12, 4, 0.06), visorMat);
  visor.position.set(0, -0.02, 0.55);
  head.add(visor);

  const eyeGeo = new THREE.CapsuleGeometry(0.075, 0.14, 4, 12);
  const eyes = [-0.26, 0.26].map((x) => {
    const eye = new THREE.Mesh(eyeGeo, glowMat);
    eye.position.set(x, 0.06, 0.63);
    head.add(eye);
    return eye;
  });

  const mouth = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.05, 0.03, 2, 0.02), glowMat);
  mouth.position.set(0, -0.19, 0.63);
  head.add(mouth);

  for (const x of [-0.82, 0.82]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 24), accent);
    ear.rotation.z = Math.PI / 2;
    ear.position.x = x;
    head.add(ear);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8), accent);
  antenna.position.y = 0.74;
  head.add(antenna);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), glowMat);
  bulb.position.y = 0.94;
  head.add(bulb);

  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.78, 0.78, 5, 0.32), shell);
  torso.position.y = -0.82;
  body.add(torso);
  const chest = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), glowMat);
  chest.position.set(0, -0.76, 0.4);
  body.add(chest);

  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.55, -0.6, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.36, 4, 12), accent);
    arm.position.y = -0.26;
    pivot.add(arm);
    pivot.rotation.z = side * 0.18;
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Hover thruster glow under the body.
  const thruster = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 32),
    new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.35 }),
  );
  thruster.rotation.x = -Math.PI / 2;
  thruster.position.y = 0.02;
  root.add(thruster);

  let look: LookDirection = 'center';
  let talking = false;
  let walking = false;
  let walkBlend = 0;
  let waveUntil = -1;
  let celebrateFrom = -10;
  let nextBlink = 1.5;
  let now = 0;

  const armTargets = (t: number): { left: [number, number]; right: [number, number] } => {
    if (t < waveUntil) return { left: [0, -0.18], right: [0, 2.5 + Math.sin(t * 12) * 0.35] };
    if (walking) {
      const swing = Math.sin(t * 7) * 0.5;
      return { left: [swing, -0.15], right: [-swing, 0.15] };
    }
    switch (look) {
      case 'left':
        return { left: [0, -1.45], right: [0, 0.18] };
      case 'right':
        return { left: [0, -0.18], right: [0, 1.45] };
      case 'up':
        return { left: [0, -0.18], right: [0, 2.7] };
      case 'down':
        return { left: [0, -0.18], right: [-0.9, 0.35] };
      default:
        return { left: [0, -0.18], right: [0, 0.18] };
    }
  };

  return {
    root,
    update(t) {
      now = t;
      walkBlend = lerp(walkBlend, walking ? 1 : 0, 0.1);
      const target = LOOK[look];
      const s = 0.08;
      head.rotation.y = lerp(head.rotation.y, walking ? 0 : target.yaw, s);
      head.rotation.x = lerp(head.rotation.x, walking ? 0.1 : target.pitch, s);
      body.rotation.z = lerp(body.rotation.z, walking ? 0 : target.lean, s);
      body.rotation.x = lerp(body.rotation.x, walkBlend * 0.18, s); // lean into the glide

      const sinceCelebrate = t - celebrateFrom;
      if (sinceCelebrate < 1) {
        body.position.y = 1.5 + Math.sin(sinceCelebrate * Math.PI) * 0.45;
        body.rotation.y = sinceCelebrate * Math.PI * 2;
      } else {
        body.rotation.y = lerp(body.rotation.y, walking ? 0 : target.yaw * 0.35, s);
        const bob = walking ? Math.abs(Math.sin(t * 7)) * 0.08 : Math.sin(t * 1.6) * 0.08;
        body.position.y = 1.5 + (reducedMotion ? 0 : bob);
      }
      thruster.scale.setScalar(1 - (body.position.y - 1.5) * 0.6 + walkBlend * 0.2);

      const arms = armTargets(t);
      leftArm.rotation.x = lerp(leftArm.rotation.x, arms.left[0], 0.12);
      leftArm.rotation.z = lerp(leftArm.rotation.z, arms.left[1], 0.12);
      rightArm.rotation.x = lerp(rightArm.rotation.x, arms.right[0], 0.12);
      rightArm.rotation.z = lerp(rightArm.rotation.z, arms.right[1], 0.12);

      if (t > nextBlink) nextBlink = t + 2.5 + Math.random() * 3;
      const blinking = nextBlink - t > 0 && nextBlink - t < 0.12;
      for (const eye of eyes) eye.scale.y = lerp(eye.scale.y, blinking ? 0.1 : 1, 0.5);

      const talk = talking ? Math.abs(Math.sin(t * 16)) : 0;
      mouth.scale.x = lerp(mouth.scale.x, 1 + talk * 1.3, 0.4);
      mouth.scale.y = lerp(mouth.scale.y, 1 + talk * 2.2, 0.4);
      glowMat.emissiveIntensity = 2 + (talking ? Math.sin(t * 8) * 0.6 : Math.sin(t * 2) * 0.25);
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
      waveUntil = now + 1.6;
    },
    celebrate() {
      celebrateFrom = now;
    },
    dispose() {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((m) => m.dispose());
      });
    },
  };
}

/** The bot alone on a transparent canvas. */
export function createMentorBot(canvas: HTMLCanvasElement, options: MentorBotOptions = {}): MentorBot {
  const glow = new THREE.Color(options.glow ?? '#8b5cf6');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 1.65, 7);
  camera.lookAt(0, 1.1, 0);

  scene.add(new THREE.HemisphereLight('#ffffff', '#c4b5fd', 1.4));
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(2.5, 4.5, 4);
  scene.add(key);
  const rim = new THREE.PointLight(glow, 18, 10);
  rim.position.set(-2, 3, -2);
  scene.add(rim);

  const rig = createBotRig(options);
  scene.add(rig.root);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 12, 48),
    new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.55 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  const clock = new THREE.Clock();
  let frame = 0;
  let lastW = 0;
  let lastH = 0;
  const render = () => {
    frame = requestAnimationFrame(render);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w && h && (w !== lastW || h !== lastH)) {
      lastW = w;
      lastH = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    rig.update(clock.getElapsedTime());
    renderer.render(scene, camera);
  };
  render();

  return {
    look: rig.look,
    setTalking: rig.setTalking,
    setWalking: rig.setWalking,
    wave: rig.wave,
    celebrate: rig.celebrate,
    dispose() {
      cancelAnimationFrame(frame);
      rig.dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      renderer.dispose();
    },
  };
}
