// O corvo. Pousado ou voando, sempre o mesmo corpo com dois jogos de asas.
import * as THREE from '../../../vendor/three.module.min.js';
import { RED, ink, outline } from '../ink.js';
import { blade, loft, merge, mirrorX } from '../shape.js';
import { approach, ease } from '../tween.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const plume = () => ink({ lit: 0x2e2e2e, mid: 0x000000, shade: 0x000000, cut: [0.42, 0.78], rimSize: 0.3, rim: 0xffffff });

function dress(geometry, material, line = 1.3) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  if (line) mesh.add(new THREE.Mesh(geometry, outline({ width: line, color: 0x000000 })));
  return mesh;
}

// Corpo do peito até a cauda, com a origem entre os pés.
function bodyGeometry() {
  return loft([
    [[0, 1.98, 0.62], 0.05, 0.05], [[0, 1.93, 0.52], 0.2, 0.22], [[0, 1.72, 0.36], 0.34, 0.36, 0.4], [[0, 1.42, 0.16], 0.5, 0.42, 0.56],
    [[0, 1.16, -0.12], 0.58, 0.44, 0.58], [[0, 0.98, -0.5], 0.52, 0.38, 0.5], [[0, 0.86, -0.9], 0.36, 0.27, 0.34], [[0, 0.78, -1.25], 0.2, 0.14, 0.18], [[0, 0.74, -1.5], 0.06, 0.05],
  ], { sides: 18, steps: 5 });
}

function foldedWing() {
  const feathers = [];
  const row = (count, from, to, length, width, lift) => {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const root = V().lerpVectors(from, to, t);
      const tip = root.clone().add(V(-0.3 - 0.12 * t, -0.42 - 0.16 * t, -length * (1 - 0.16 * t)));
      feathers.push(blade([root, root.clone().lerp(tip, 0.45).add(V(0.13, 0.06, 0)), tip], [1, 0.5, 0.1], width, { thick: 0.22, blunt: 0.75 + lift }));
    }
  };
  row(6, V(0.44, 1.5, 0.05), V(0.52, 0.98, -0.12), 1.95, 0.15, 0.06);
  row(5, V(0.47, 1.56, 0.16), V(0.6, 1.02, 0.1), 1.1, 0.16, 0);
  row(4, V(0.45, 1.6, 0.26), V(0.62, 1.12, 0.26), 0.62, 0.17, 0);
  return merge(feathers);
}

// Asa aberta em duas partes, para dobrar no meio da batida.
function openWing() {
  const inner = [loft([[[0, 0, 0.1], 0.14, 0.16], [[0.7, 0.06, 0.22], 0.13, 0.11], [[1.45, 0.04, 0.06], 0.08, 0.07]], { sides: 8, up: [0, 0, 1] })];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    inner.push(blade([[0.1 + t * 1.35, 0, 0.1 - t * 0.02], [0.2 + t * 1.42, 0.05, -0.55], [0.12 + t * 1.55, -0.04, -1.25 - 0.1 * t]], [0, 1, 0.1], 0.2, { thick: 0.12, blunt: 0.8 }));
  }
  const outer = [loft([[[0, 0, 0], 0.08, 0.07], [[0.6, 0, -0.1], 0.06, 0.05], [[1.05, -0.02, -0.34], 0.03, 0.03]], { sides: 7, up: [0, 0, 1] })];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const angle = -1.42 + t * 1.25;
    const length = 1.35 + 0.42 * Math.sin(t * Math.PI * 0.72);
    const root = V(t * 0.95, 0, -0.06 - t * 0.24);
    outer.push(blade([root, root.clone().add(V(Math.cos(angle) * length * 0.55, 0.06, Math.sin(angle) * length * 0.55)), root.clone().add(V(Math.cos(angle) * length, -0.02, Math.sin(angle) * length - 0.1))], [0, 1, 0.05], 0.15, { thick: 0.12, blunt: 0.74 }));
  }
  return { inner: merge(inner), outer: merge(outer) };
}

const tail = () => merge([-0.32, -0.16, 0, 0.16, 0.32].map((a) => blade([[a * 0.4, 0.8, -1.15], [a * 0.85, 0.66, -1.75], [a * 1.15, 0.5 - Math.abs(a) * 0.1, -2.35 + Math.abs(a) * 0.5]], [0, 1, 0.3], 0.15, { thick: 0.14, blunt: 0.82 })));

function leg() {
  const parts = [loft([[[0, 0.78, -0.18], 0.13, 0.13], [[0, 0.5, -0.1], 0.06, 0.06], [[0, 0.06, 0], 0.035, 0.035]], { sides: 6, steps: 3, up: [0, 0, 1] })];
  for (const [x, z] of [[0, 0.36], [0.2, 0.28], [-0.2, 0.28], [0, -0.24]]) parts.push(loft([[[0, 0.06, 0], 0.035, 0.035], [[x * 0.6, 0.06, z * 0.6], 0.03, 0.03], [[x, 0.01, z], 0.008, 0.008]], { sides: 5, steps: 2 }));
  return merge(parts);
}

export function createCrow({ tweens }) {
  const root = new THREE.Group();
  const bird = new THREE.Group();
  root.add(bird);
  const black = plume();
  const horn = ink({ lit: 0x8a8a8a, mid: 0x1c1c1c, shade: 0x000000, cut: [0.3, 0.72], rimSize: 0.2 });
  const body = dress(merge([bodyGeometry(), tail()]), black);

  const head = new THREE.Group();
  head.position.set(0, 1.86, 0.52);
  const skull = dress(loft([[[0, -0.22, -0.22], 0.3, 0.3], [[0, 0.02, -0.02], 0.33, 0.33], [[0, 0.12, 0.2], 0.29, 0.27], [[0, 0.1, 0.4], 0.15, 0.16, 0.13], [[0, 0.08, 0.5], 0.07, 0.08]], { sides: 16 }), black);
  const upper = dress(loft([[[0, 0.1, 0.36], 0.13, 0.13, 0.02], [[0, 0.1, 0.62], 0.1, 0.11, 0.01], [[0, 0.05, 0.86], 0.055, 0.075, 0.01], [[0, -0.05, 1.02], 0.008, 0.008]], { sides: 10 }), horn, 1.2);
  const lower = dress(loft([[[0, 0.06, 0.34], 0.11, 0.02, 0.08], [[0, 0.05, 0.6], 0.08, 0.01, 0.06], [[0, 0.01, 0.9], 0.008, 0.008]], { sides: 8 }), horn, 1.2);
  head.add(skull, upper, lower);
  for (const side of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.set(side * 0.25, 0.16, 0.24);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), new THREE.MeshBasicMaterial({ color: RED }));
    dot.position.set(side * 0.285, 0.165, 0.262);
    head.add(eye, dot);
  }

  const folded = foldedWing();
  const rest = new THREE.Group();
  rest.add(dress(folded, black), dress(mirrorX(folded), black));
  const legs = new THREE.Group();
  for (const side of [1, -1]) {
    const one = dress(leg(), horn, 1);
    one.position.x = side * 0.2;
    legs.add(one);
  }
  const wing = openWing();
  const spread = new THREE.Group();
  const wings = [1, -1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 1.34, 0.12);
    const inner = dress(side > 0 ? wing.inner : mirrorX(wing.inner), black);
    const elbow = new THREE.Group();
    elbow.position.set(side * 1.42, 0.04, 0.06);
    elbow.add(dress(side > 0 ? wing.outer : mirrorX(wing.outer), black));
    shoulder.add(inner, elbow);
    spread.add(shoulder);
    return { shoulder, elbow, side };
  });
  spread.visible = false;
  bird.add(body, head, rest, legs, spread);

  // ---- comportamento ----
  const look = { yaw: 0, pitch: 0, roll: 0, yawTo: 0, pitchTo: 0, rollTo: 0, wait: 1 };
  const flight = { on: false, t: 0, time: 1, from: V(), to: V(), top: V(), done: null };
  const facing = { turn: 0, to: 0 };
  let flap = 0;
  let hop = 0;
  let focus = null;

  function perch(on) {
    rest.visible = legs.visible = on;
    spread.visible = !on;
  }

  // Voa até um ponto e pousa. arc é a altura extra no meio do caminho.
  function flyTo(point, { time = 1.1, arc = 2.6, turn = null, done } = {}) {
    if (tweens.isCalm()) {
      root.position.copy(point);
      if (turn !== null) facing.turn = facing.to = turn;
      done?.();
      return;
    }
    Object.assign(flight, { on: true, t: 0, time, from: root.position.clone(), to: point.clone(), done, land: turn });
    flight.top.lerpVectors(flight.from, flight.to, 0.5);
    flight.top.y = Math.max(flight.from.y, flight.to.y) + arc;
    perch(false);
  }

  function stepFlight(dt, time) {
    flight.t = Math.min(1, flight.t + dt / flight.time);
    const t = ease.inOut(flight.t) * 0.35 + flight.t * 0.65;
    const a = V().lerpVectors(flight.from, flight.top, t);
    const b = V().lerpVectors(flight.top, flight.to, t);
    const before = root.position.clone();
    root.position.lerpVectors(a, b, t);
    const move = root.position.clone().sub(before);
    if (move.lengthSq() > 1e-7) facing.turn = facing.to = Math.atan2(move.x, move.z);
    flap += dt * (flight.t < 0.75 ? 21 : 27);
    const beat = Math.sin(flap);
    for (const { shoulder, elbow, side } of wings) {
      shoulder.rotation.z = side * (0.15 + beat * 0.75);
      elbow.rotation.z = side * (-0.12 + Math.sin(flap - 0.9) * 0.55);
      shoulder.rotation.y = side * 0.12;
    }
    bird.rotation.x = 0.55 - flight.t * 0.75;
    bird.position.y = Math.sin(flap + 0.6) * 0.07 - 0.5 * Math.sin(flight.t * Math.PI);
    if (flight.t < 1) return;
    flight.on = false;
    perch(true);
    bird.rotation.x = 0;
    bird.position.y = 0;
    if (flight.land !== null) facing.to = flight.land;
    hop = 0.4;
    flight.done?.();
  }

  // Movimentos de cabeça secos, como os de um pássaro de verdade.
  function stepIdle(dt, time) {
    look.wait -= dt;
    if (look.wait < 0) {
      look.wait = 0.5 + Math.random() * 1.9;
      if (focus && Math.random() < 0.6) {
        const local = root.worldToLocal(focus.clone()).sub(head.position);
        look.yawTo = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -1.5, 1.5);
        look.pitchTo = THREE.MathUtils.clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.5, 0.8);
      } else {
        look.yawTo = (Math.random() - 0.5) * 2;
        look.pitchTo = (Math.random() - 0.4) * 0.6;
      }
      look.rollTo = (Math.random() - 0.5) * 0.7;
      if (Math.random() < 0.16) hop = 0.34;
    }
    hop = Math.max(0, hop - dt);
    bird.position.y = Math.sin((hop / 0.34) * Math.PI) * 0.22 * (hop > 0 ? 1 : 0);
    body.scale.y = 1 + Math.sin(time * 2.1) * 0.008;
  }

  function update(dt, time) {
    if (flight.on) stepFlight(dt, time);
    else stepIdle(dt, time);
    look.yaw = approach(look.yaw, look.yawTo, 22, dt);
    look.pitch = approach(look.pitch, look.pitchTo, 22, dt);
    look.roll = approach(look.roll, look.rollTo, 22, dt);
    head.rotation.set(look.pitch, look.yaw, look.roll, 'YXZ');
    facing.turn = approach(facing.turn, facing.to, 9, dt);
    root.rotation.y = facing.turn;
  }

  function caw() {
    look.wait = 0.7;
    look.pitchTo = -0.35;
    look.rollTo = 0;
    tweens.run({ time: 0.36, curve: ease.linear, step: (t) => { const open = Math.abs(Math.sin(t * Math.PI * 2)); lower.rotation.x = open * 0.42; upper.rotation.x = -open * 0.14; } });
  }

  return {
    group: root, update, flyTo, caw,
    stand(point, turn = 0) { flight.on = false; perch(true); root.position.copy(point); facing.turn = facing.to = turn; bird.rotation.x = 0; },
    watch: (point) => { focus = point; },
    face: (turn) => { facing.to = turn; },
    flying: () => flight.on,
    beak: () => head.localToWorld(V(0, 0, 1.0)),
  };
}
