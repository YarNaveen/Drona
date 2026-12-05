/**
 * "Drona", the 3D mentor bot. Built procedurally with three.js (no model
 * files to download).
 *
 *  - createBotRig():    just the robot, to place in any three.js scene (the classroom)
 *  - createMentorBot(): the robot on its own transparent canvas (cards, VS Code panel)
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCuteBotRig, type Expression } from './cuteBot';

export { createCuteBotRig, type Expression, type ExpressiveRig } from './cuteBot';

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
  /** Show a feeling (blink/smile/wow/sad/thinking/wink); only the glTF Drona has a face for it. */
  setExpression(expression: Expression, seconds?: number): void;
  dispose(): void;
}

export interface MentorBotOptions {
  glow?: string;
  reducedMotion?: boolean;
  /** Reflections for the glossy materials (see createBotEnvironment). */
  envMap?: THREE.Texture | null;
  /** 'cute' (default): the floating robot with an animated face. 'classic': the older robot. */
  style?: 'cute' | 'classic';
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
  const env = options.envMap ?? null;

  // Glossy pearl shell, violet accents, a deep glass visor. The env map gives real reflections.
  const shell = new THREE.MeshPhysicalMaterial({
    color: '#f8f6ff', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08,
    sheen: 0.6, sheenColor: new THREE.Color('#d8ccff'), envMap: env, envMapIntensity: 0.9,
  });
  const accent = new THREE.MeshPhysicalMaterial({
    color: '#6d3df5', roughness: 0.28, metalness: 0.15, clearcoat: 0.9, clearcoatRoughness: 0.15, envMap: env, envMapIntensity: 1,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: '#0e0a1f', roughness: 0.05, metalness: 0.4, clearcoat: 1, envMap: env, envMapIntensity: 1.4,
  });
  const glowMat = new THREE.MeshStandardMaterial({ color: '#e4dbff', emissive: glow, emissiveIntensity: 2.4 });
  const additive = (color: THREE.ColorRepresentation, opacity: number) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  // root (feet at y=0) -> body (hover/bob) -> head, arms
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.5;
  root.add(body);

  // ---- head ----
  const head = new THREE.Group();
  head.position.y = 0.25;
  body.add(head);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(1.55, 1.2, 1.15, 8, 0.44), shell));

  const visor = new THREE.Mesh(new RoundedBoxGeometry(1.26, 0.76, 0.12, 6, 0.08), visorMat);
  visor.position.set(0, -0.02, 0.55);
  head.add(visor);
  // A soft violet glow inside the visor glass.
  const visorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6), additive(glow, 0.12));
  visorGlow.position.set(0, -0.02, 0.615);
  head.add(visorGlow);

  // Eyes: tall glowing pills with a sparkle; they turn into happy arcs when Drona waves or cheers.
  const eyeGeo = new THREE.CapsuleGeometry(0.085, 0.13, 6, 16);
  const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyes = [-0.27, 0.27].map((x) => {
    const eye = new THREE.Group();
    eye.position.set(x, 0.07, 0.625);
    eye.add(new THREE.Mesh(eyeGeo, glowMat));
    const shine = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), shineMat);
    shine.position.set(-0.03, 0.07, 0.09);
    eye.add(shine);
    head.add(eye);
    return eye;
  });
  const happyEyes = [-0.27, 0.27].map((x) => {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 8, 24, Math.PI), glowMat);
    arc.position.set(x, 0.04, 0.63);
    arc.visible = false;
    head.add(arc);
    return arc;
  });

  // Blush and a smile.
  for (const x of [-0.44, 0.44]) {
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), additive('#f472b6', 0.55));
    cheek.position.set(x, -0.17, 0.622);
    cheek.scale.y = 0.6;
    head.add(cheek);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.024, 8, 24, Math.PI), glowMat);
  mouth.rotation.z = Math.PI; // arc opens upward: a smile
  mouth.position.set(0, -0.12, 0.628);
  head.add(mouth);

  // Ears: violet pods with a glowing ring, like headphones.
  for (const x of [-0.82, 0.82]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 32), accent);
    ear.rotation.z = Math.PI / 2;
    ear.position.x = x;
    head.add(ear);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 32), glowMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = x + Math.sign(x) * 0.085;
    head.add(ring);
  }

  // Antenna with a pulsing bulb and halo.
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.34, 10), accent);
  antenna.position.y = 0.75;
  head.add(antenna);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 20), glowMat);
  bulb.position.y = 0.96;
  head.add(bulb);
  const bulbHalo = new THREE.Mesh(new THREE.CircleGeometry(0.15, 32), additive(glow, 0.22));
  bulbHalo.position.set(0, 0.96, 0.02);
  head.add(bulbHalo);

  // ---- torso ----
  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.8, 0.8, 6, 0.34), shell);
  torso.position.y = -0.82;
  body.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.44, 0.1, 40, 1, true), accent);
  belt.position.y = -1.08;
  body.add(belt);
  // Chest core: a glowing ring around a pulsing heart.
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 10, 36), glowMat);
  coreRing.position.set(0, -0.76, 0.405);
  body.add(coreRing);
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.075, 28), glowMat);
  core.position.set(0, -0.76, 0.41);
  body.add(core);

  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.56, -0.6, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 20), accent);
    pivot.add(shoulder);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 6, 14), shell);
    arm.position.y = -0.24;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 20), accent);
    hand.position.y = -0.48;
    pivot.add(hand);
    pivot.rotation.z = side * 0.18;
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // ---- hover: thruster glow and two counter-rotating holo rings ----
  const thruster = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), additive(glow, 0.45));
  thruster.rotation.x = -Math.PI / 2;
  thruster.position.y = 0.02;
  root.add(thruster);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 0.5, 32, 1, true), additive(glow, 0.12));
  beam.position.y = 0.3;
  root.add(beam);
  const rings = [0.5, 0.66].map((r, i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 64), additive(i ? '#f0abfc' : glow, 0.6));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04 + i * 0.02;
    root.add(ring);
    return ring;
  });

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
    if (t - celebrateFrom < 1.2) return { left: [0, -2.6], right: [0, 2.6] };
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
      // A tiny idle sway so Drona never looks frozen.
      const idle = reducedMotion ? 0 : Math.sin(t * 0.7) * 0.06;
      head.rotation.y = lerp(head.rotation.y, walking ? 0 : target.yaw + idle, s);
      head.rotation.x = lerp(head.rotation.x, walking ? 0.1 : target.pitch, s);
      head.rotation.z = lerp(head.rotation.z, talking && !reducedMotion ? Math.sin(t * 2.4) * 0.05 : 0, s);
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
      const lift = body.position.y - 1.5;
      thruster.scale.setScalar(1 - lift * 0.6 + walkBlend * 0.2);
      (thruster.material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.sin(t * 3) * 0.08;
      beam.scale.set(1, 1 + lift * 1.5, 1);
      if (!reducedMotion) {
        rings[0]!.rotation.z = t * 0.8;
        rings[1]!.rotation.z = -t * 0.55;
        rings[0]!.position.y = 0.04 + Math.sin(t * 1.6) * 0.03;
        rings[1]!.position.y = 0.07 + Math.sin(t * 1.6 + 1.2) * 0.04;
      }

      const arms = armTargets(t);
      leftArm.rotation.x = lerp(leftArm.rotation.x, arms.left[0], 0.12);
      leftArm.rotation.z = lerp(leftArm.rotation.z, arms.left[1], 0.12);
      rightArm.rotation.x = lerp(rightArm.rotation.x, arms.right[0], 0.12);
      rightArm.rotation.z = lerp(rightArm.rotation.z, arms.right[1], 0.12);

      // Happy eyes while waving or cheering; otherwise blink now and then.
      const happy = t < waveUntil || sinceCelebrate < 1.6;
      if (t > nextBlink) nextBlink = t + 2.5 + Math.random() * 3;
      const blinking = nextBlink - t > 0 && nextBlink - t < 0.12;
      eyes.forEach((eye, i) => {
        eye.visible = !happy;
        eye.scale.y = lerp(eye.scale.y, blinking ? 0.1 : 1, 0.5);
        happyEyes[i]!.visible = happy;
      });

      const talk = talking ? Math.abs(Math.sin(t * 16)) : 0;
      mouth.scale.x = lerp(mouth.scale.x, 1 + talk * 0.4, 0.4);
      mouth.scale.y = lerp(mouth.scale.y, 1 + talk * 2.6, 0.4);
      const pulse = Math.sin(t * (talking ? 8 : 2));
      glowMat.emissiveIntensity = 2.2 + pulse * (talking ? 0.6 : 0.25);
      core.scale.setScalar(1 + pulse * 0.12);
      bulb.scale.setScalar(1 + Math.sin(t * 3) * 0.1);
      bulbHalo.scale.setScalar(1 + Math.sin(t * 3) * 0.25);
      bulbHalo.lookAt(bulbHalo.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 1)));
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

/** Studio reflections for the bot's glossy shell, made from three.js's built-in room (no files). */
export function createBotEnvironment(renderer: THREE.WebGLRenderer): { texture: THREE.Texture; dispose(): void } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
  pmrem.dispose();
  return { texture: target.texture, dispose: () => target.dispose() };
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
  camera.position.set(0, 1.9, 7.2);
  camera.lookAt(0, 1.5, 0);

  scene.add(new THREE.HemisphereLight('#ffffff', '#c4b5fd', 1.4));
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(2.5, 4.5, 4);
  scene.add(key);
  const rim = new THREE.PointLight(glow, 18, 10);
  rim.position.set(-2, 3, -2);
  scene.add(rim);

  const env = createBotEnvironment(renderer);
  const opts = { ...options, envMap: options.envMap ?? env.texture };
  // Drona: the floating robot with a face. style: 'classic' keeps the older robot.
  const glb = options.style === 'classic' ? null : createCuteBotRig(opts);
  const rig: BotRig = glb ?? createBotRig(opts);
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
    look: (d) => rig.look(d),
    setTalking: (t) => rig.setTalking(t),
    setWalking: (w) => rig.setWalking(w),
    wave: () => rig.wave(),
    celebrate: () => rig.celebrate(),
    setExpression: (e, seconds) => glb?.setExpression(e, seconds),
    dispose() {
      cancelAnimationFrame(frame);
      rig.dispose();
      env.dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      renderer.dispose();
    },
  };
}
