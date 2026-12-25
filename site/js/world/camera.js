// Câmera: enquadramentos com nome, transição suave, paralaxe do ponteiro,
// tremor e zoom. O deslocamento da lente põe o tabuleiro onde a tela tem espaço.
import * as THREE from '../../vendor/three.module.min.js';
import { approach, ease } from './tween.js';

const up = new THREE.Vector3(0, 1, 0);

export function createCamera(tweens) {
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
  const now = { eye: new THREE.Vector3(0, 8, 20), at: new THREE.Vector3(), fov: 30, shift: new THREE.Vector2() };
  const pointer = new THREE.Vector2();
  const drift = new THREE.Vector2();
  const zoom = { level: 1, target: 1, focus: new THREE.Vector2(), pan: new THREE.Vector2() };
  let sway = 0.25;
  let shake = 0;
  let moving = null;
  let calm = false;

  const copy = (shot) => ({ eye: shot.eye.clone(), at: shot.at.clone(), fov: shot.fov, shift: shot.shift ? shot.shift.clone() : new THREE.Vector2() });

  // Vai até um enquadramento. time 0 corta seco.
  function go(shot, { time = 1.4, curve = ease.inOut, parallax = 0.25 } = {}) {
    const from = copy(now);
    const to = copy(shot);
    moving?.stop();
    sway = parallax;
    moving = tweens.run({
      time, curve,
      step(t) {
        now.eye.lerpVectors(from.eye, to.eye, t);
        now.at.lerpVectors(from.at, to.at, t);
        now.fov = from.fov + (to.fov - from.fov) * t;
        now.shift.lerpVectors(from.shift, to.shift, t);
      },
    });
    zoom.target = 1;
    zoom.pan.set(0, 0);
  }

  function update(dt, time) {
    drift.x = approach(drift.x, pointer.x, 3, dt);
    drift.y = approach(drift.y, pointer.y, 3, dt);
    shake = approach(shake, 0, 6, dt);
    zoom.level = approach(zoom.level, zoom.target, 10, dt);
    const forward = new THREE.Vector3().subVectors(now.at, now.eye);
    const right = new THREE.Vector3().crossVectors(forward, up).normalize();
    const over = new THREE.Vector3().crossVectors(right, forward).normalize();
    const breathe = calm ? 0 : 1;
    camera.position.copy(now.eye)
      .addScaledVector(right, (drift.x * sway * 2 + Math.sin(time * 0.31) * 0.12 * sway) * breathe)
      .addScaledVector(over, (drift.y * sway + Math.sin(time * 0.23) * 0.1 * sway) * breathe);
    if (shake > 0.002 && !calm) {
      camera.position.addScaledVector(right, Math.sin(time * 71) * shake * 0.3).addScaledVector(over, Math.sin(time * 53) * shake * 0.3);
    }
    camera.fov = now.fov;
    camera.lookAt(now.at);
    camera.updateProjectionMatrix();
    // desloca a lente e aplica o zoom em torno do ponto escolhido
    const e = camera.projectionMatrix.elements;
    const z = zoom.level;
    const x = now.shift.x + zoom.pan.x;
    const y = now.shift.y + zoom.pan.y;
    e[0] *= z;
    e[5] *= z;
    e[8] = -(x * z);
    e[9] = -(y * z);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
  }

  // Zoom na direção de um ponto da tela (coordenadas de -1 a 1).
  function magnify(factor, ndc) {
    const before = zoom.target;
    zoom.target = Math.min(3.2, Math.max(1, before * factor));
    if (zoom.target === 1) return zoom.pan.set(0, 0);
    const k = 1 / zoom.target - 1 / before;
    return nudge(ndc.x * k, ndc.y * k);
  }
  function nudge(dx, dy) {
    const limit = 1.1 * (1 - 1 / zoom.target);
    zoom.pan.set(THREE.MathUtils.clamp(zoom.pan.x + dx, -limit, limit), THREE.MathUtils.clamp(zoom.pan.y + dy, -limit, limit));
  }

  return {
    camera, go, update, magnify,
    drag: (dx, dy) => nudge(dx / zoom.target, dy / zoom.target),
    zoomed: () => zoom.target > 1.01,
    resetZoom() { zoom.target = 1; zoom.pan.set(0, 0); },
    point: (x, y) => pointer.set(x, y),
    kick: (amount) => { shake = Math.max(shake, amount); },
    setCalm: (value) => { calm = value; },
    shot: now,
  };
}

// Enquadramento que encaixa pontos do mundo dentro de um retângulo da tela.
// box: { left, right, top, bottom } em pixels; dir: de onde a câmera olha.
export function fitShot({ points, box, width, height, fov, dir, stick = null }) {
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.5, 400);
  const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
  const direction = dir.clone().normalize();
  const target = { w: ((box.right - box.left) / width) * 2, h: ((box.bottom - box.top) / height) * 2 };
  const project = (distance) => {
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const area = new THREE.Box2();
    for (const p of points) {
      const q = p.clone().project(camera);
      area.expandByPoint(new THREE.Vector2(q.x, q.y));
    }
    return area;
  };
  let near = 2;
  let far = 200;
  for (let k = 0; k < 26; k++) {
    const middle = (near + far) / 2;
    const size = project(middle).getSize(new THREE.Vector2());
    if (size.x > target.w || size.y > target.h) near = middle;
    else far = middle;
  }
  const area = project(far);
  const middle = area.getCenter(new THREE.Vector2());
  const wanted = new THREE.Vector2((box.left + box.right) / width - 1, 1 - (box.top + box.bottom) / height);
  // stick 'bottom': encosta no pé do retângulo em vez de centralizar
  if (stick === 'bottom') wanted.y = 1 - (box.bottom / height) * 2 + (area.max.y - area.min.y) / 2;
  return { eye: camera.position.clone(), at: center, fov, shift: wanted.sub(middle) };
}
