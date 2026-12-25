// Teo Breu, o investigador. O corpo vem pronto do modelo; aqui ele respira,
// olha, pisca e escreve no caderno de verdade, com o braço resolvido por alvo.
import * as THREE from '../../../vendor/three.module.min.js';
import { loadModel } from '../model.js';
import { createNotebook, createPen } from '../props.js';
import { approach, ease } from '../tween.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const LIMIT = { yaw: 1.05, up: 0.5, down: 0.62 };

export async function createTeo({ tweens }) {
  const model = await loadModel('models/teo.json');
  const { bones, meshes, data } = model;
  const seat = new THREE.Group(); // origem no tampo da mesa, à frente do peito
  model.root.position.y = -data.desk;
  seat.add(model.root);

  const notebook = createNotebook();
  notebook.group.position.set(0.12, 0, 3.72);
  notebook.group.rotation.y = Math.PI - 0.24;
  seat.add(notebook.group);

  const pen = createPen();
  pen.quaternion.setFromUnitVectors(UP, V(...data.pen).normalize());
  model.root.add(pen);

  const head = createHead(bones, data);
  const arm = createArm(bones, data);
  const face = createFace(meshes, tweens);

  const nibRest = seat.worldToLocal(notebook.group.localToWorld(notebook.rest()));
  const nib = V().copy(nibRest);
  const jobs = [];
  let job = null;
  let mode = 'watch'; // para onde olha quando não está escrevendo
  const target = V(3, 0, 6);
  const pageUp = 0.22;

  // Põe uma linha no caderno. Se ele já tem trabalho demais, a mais antiga sai.
  function write(text, options = {}) {
    if (jobs.length > 1) jobs.shift();
    jobs.push({ text, ...options });
  }

  function work(dt, time) {
    if (!job && jobs.length) {
      const { text, mark, pace = 1 } = jobs.shift();
      const start = toSeat(notebook.rest());
      const line = notebook.writeLine(text, { mark });
      job = { line, phase: 'reach', age: 0, from: nib.clone(), start, time: Math.max(0.5, (line.width / 340) * 2.6) / pace };
    }
    if (!job) {
      const idle = toSeat(notebook.rest());
      idle.y += pageUp + Math.sin(time * 1.3) * 0.02;
      nib.lerp(idle, 1 - Math.exp(-5 * dt));
      return;
    }
    job.age += dt;
    if (job.phase === 'reach') {
      const t = Math.min(1, job.age / 0.28);
      nib.lerpVectors(job.from, job.start, ease.inOut(t));
      nib.y += Math.sin(t * Math.PI) * 0.12;
      if (t === 1) Object.assign(job, { phase: 'write', age: 0 });
      return;
    }
    const t = Math.min(1, job.age / job.time);
    nib.copy(toSeat(job.line.step(t)));
    // o vaivém miúdo da letra, com pequenos saltos entre palavras
    nib.z += Math.sin(time * 34) * 0.028;
    nib.y += Math.max(0, Math.sin(time * 9.7) - 0.82) * 0.22;
    if (t === 1) job = null;
  }

  const toSeat = (local) => seat.worldToLocal(notebook.group.localToWorld(local.clone()));
  const spot = V();

  function update(dt, time, { eye } = {}) {
    seat.updateWorldMatrix(true, false);
    notebook.group.updateWorldMatrix(false, false);
    work(dt, time);
    // respiração
    const breath = Math.sin(time * 1.25);
    bones.chest.rotation.x = breath * 0.007;
    bones.chest.position.y = arm.chestY + breath * 0.008;
    if (job) spot.copy(nib).setY(0.05);
    else if (mode === 'camera' && eye) seat.worldToLocal(spot.copy(eye));
    else seat.worldToLocal(spot.copy(target));
    spot.y += data.desk;
    head.look(spot, dt, time, job ? 5 : 3.4);
    arm.reach(V(nib.x, nib.y + data.desk, nib.z));
    pen.position.set(nib.x, nib.y + data.desk, nib.z);
    face.update(dt, head.lead);
    seat.updateMatrixWorld(true);
  }

  return {
    group: seat, notebook, write, update, face,
    lookAt(point) { mode = 'watch'; target.copy(point); },
    faceCamera() { mode = 'camera'; },
    busy: () => Boolean(job || jobs.length),
    // ponto da cabeça no mundo, para os closes
    headPoint: () => bones.head.getWorldPosition(V()).add(V(0, 0.55, 0.25)),
    model,
  };
}

// ---- Cabeça: divide o giro com o pescoço e deixa os olhos chegarem antes ----
function createHead(bones, data) {
  const basis = (forward, up) => {
    const z = forward.clone().normalize();
    const x = V().crossVectors(up, z).normalize();
    return new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z);
  };
  const rest = new THREE.Quaternion().setFromRotationMatrix(basis(V(...data.face), V(...data.crown)));
  const undo = rest.clone().invert();
  const turn = { yaw: Math.atan2(data.face[0], data.face[2]), pitch: Math.asin(data.face[1]) };
  const lead = new THREE.Vector2();
  const at = V(...data.bones.find((b) => b.name === 'head').at).add(V(0, 0.55, 0.9));
  const all = new THREE.Quaternion();
  const half = new THREE.Quaternion();
  const none = new THREE.Quaternion();
  let swing = 0;

  function look(point, dt, time, speed) {
    const d = point.clone().sub(at);
    const flat = Math.hypot(d.x, d.z);
    const wantYaw = THREE.MathUtils.clamp(Math.atan2(d.x, d.z), -LIMIT.yaw, LIMIT.yaw);
    const wantPitch = THREE.MathUtils.clamp(Math.atan2(d.y, flat), -LIMIT.down, LIMIT.up);
    const before = turn.yaw;
    turn.yaw = approach(turn.yaw, wantYaw * 0.88, speed, dt);
    turn.pitch = approach(turn.pitch, wantPitch * 0.86, speed, dt);
    lead.set(THREE.MathUtils.clamp((wantYaw - turn.yaw) * 0.75, -0.34, 0.34), THREE.MathUtils.clamp((wantPitch - turn.pitch) * 0.75, -0.24, 0.24));
    const yaw = turn.yaw + Math.sin(time * 0.43) * 0.012;
    const pitch = turn.pitch + Math.sin(time * 0.61) * 0.01;
    const forward = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const tilt = V(Math.sin(yaw) * 0.12, 1, 0);
    all.setFromRotationMatrix(basis(forward, tilt)).multiply(undo);
    half.copy(none).slerp(all, 0.42);
    bones.neck.quaternion.copy(half);
    bones.head.quaternion.copy(half.clone().invert().multiply(all));
    // o rabo de cavalo atrasa em relação à cabeça
    swing = approach(swing, THREE.MathUtils.clamp((turn.yaw - before) / Math.max(dt, 0.004), -2, 2) * 0.35, 4, dt);
    bones.tail.rotation.set(Math.sin(time * 1.1) * 0.03, 0, swing + Math.sin(time * 0.9) * 0.025);
  }
  return { look, lead };
}

// ---- Braço direito: a ponta da pena manda, o resto acompanha ----
function createArm(bones, data) {
  const at = (name) => V(...data.bones.find((b) => b.name === name).at);
  const [shoulder0, elbow0, wrist0] = ['upperarm_r', 'lowerarm_r', 'hand_r'].map(at);
  const chest0 = at('chest');
  const spine0 = at('spine');
  const upper = shoulder0.distanceTo(elbow0);
  const fore = elbow0.distanceTo(wrist0);
  const toNib = V(...data.nib).sub(wrist0);
  const dirU = elbow0.clone().sub(shoulder0).normalize();
  const dirF = wrist0.clone().sub(elbow0).normalize();
  const line0 = wrist0.clone().sub(shoulder0).normalize();
  const pole = elbow0.clone().sub(shoulder0).projectOnPlane(line0).normalize();
  const qu = new THREE.Quaternion();
  const qf = new THREE.Quaternion();
  const parent = new THREE.Quaternion();

  function reach(nib) {
    const wrist = nib.clone().sub(toNib);
    parent.copy(bones.chest.quaternion);
    const shoulder = shoulder0.clone().sub(chest0).applyQuaternion(parent).add(chest0).add(V(0, bones.chest.position.y - (chest0.y - spine0.y), 0));
    const line = wrist.clone().sub(shoulder);
    const length = Math.min(line.length(), (upper + fore) * 0.998);
    line.normalize();
    const along = (upper * upper + length * length - fore * fore) / (2 * length);
    const side = pole.clone().projectOnPlane(line).normalize();
    const elbow = shoulder.clone().addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, upper * upper - along * along)));
    qu.setFromUnitVectors(dirU, elbow.clone().sub(shoulder).normalize());
    qf.setFromUnitVectors(dirF, wrist.clone().sub(elbow).normalize());
    bones.upperarm_r.quaternion.copy(parent.clone().invert().multiply(qu));
    bones.lowerarm_r.quaternion.copy(qu.clone().invert().multiply(qf));
    bones.hand_r.quaternion.copy(qf.clone().invert());
  }
  return { reach, chestY: chest0.y - spine0.y };
}

// ---- Rosto: expressões, piscadas e direção do olhar ----
function createFace(meshes, tweens) {
  const parts = Object.values(meshes).filter((m) => m.morphTargetDictionary);
  const eyes = [meshes.olho_l, meshes.olho_r];
  const mood = {};
  let wait = 2;
  let lid = 0;

  const set = (name, value) => {
    for (const part of parts) if (name in part.morphTargetDictionary) part.morphTargetInfluences[part.morphTargetDictionary[name]] = value;
  };
  function express(name, amount = 1, time = 0.35) {
    for (const key of Object.keys(mood)) if (key !== name) tweens.run({ from: mood[key], to: 0, time, step: (v) => { mood[key] = v; set(key, v); } });
    if (name) tweens.run({ from: mood[name] ?? 0, to: amount, time, step: (v) => { mood[name] = v; set(name, v); } });
  }
  function update(dt, lead) {
    wait -= dt;
    if (wait < 0) {
      wait = 2.4 + Math.random() * 4;
      tweens.run({ time: 0.17, curve: ease.linear, step: (t) => { lid = Math.sin(t * Math.PI); set('blink', lid); } });
    }
    for (const eye of eyes) eye.material.uniforms.uGaze.value.set(lead.x, 0.02 + lead.y);
  }
  return { express, update };
}
