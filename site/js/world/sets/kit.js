// Peças de cenário: caixas em lote, chão, painéis e chuva. Cada cenário é feito
// de poucas formas grandes, em três tons, para a mesa continuar mandando na tela.
import * as THREE from '../../../vendor/three.module.min.js';
import { ink } from '../ink.js';

export const FLOOR = -7.4;
const hand = new THREE.Object3D();

// Várias caixas num desenho só. list: [x, y, z, largura, altura, profundidade, giro?]
export function boxes(list, look, { base = true, cast = false } = {}) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), look.isMaterial ? look : ink(look), list.length);
  list.forEach(([x, y, z, w, h, d, turn = 0, tip = 0], i) => {
    hand.position.set(x, base ? y + h / 2 : y, z);
    hand.rotation.set(0, turn, tip);
    hand.scale.set(w, h, d);
    hand.updateMatrix();
    mesh.setMatrixAt(i, hand.matrix);
  });
  mesh.frustumCulled = false;
  mesh.castShadow = cast;
  return mesh;
}

export function floor(look, size = 160, y = FLOOR) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), look.isMaterial ? look : ink(look));
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

// Painel chapado, sem luz: janelas, lua, céu.
export function panel(w, h, color, at = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
  mesh.position.set(...at);
  return mesh;
}

export function disc(radius, color, at, segments = 64) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, segments), new THREE.MeshBasicMaterial({ color }));
  mesh.position.set(...at);
  return mesh;
}

// Plano com desenho próprio em GLSL (corpo recebe vec2 p em unidades do mundo).
export function painted(w, h, body, uniforms = {}, at = [0, 0, 0]) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; ${Object.entries(uniforms).map(([k, u]) => `uniform ${typeof u.value === 'number' ? 'float' : 'vec4'} ${k};`).join(' ')}
      float edge(float at, float v) { float w = fwidth(v) * 0.75 + 1e-4; return smoothstep(at - w, at + w, v); }
      float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      void main() { vec2 p = vP; vec3 color = vec3(0.0); ${body} gl_FragColor = vec4(color, 1.0); \n#include <colorspace_fragment>\n }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(...at);
  return mesh;
}

// Riscos que caem ou passam, animados na placa de vídeo.
export function streaks({ count, area, length, width, speed, slant = 0, color = 0xffffff, opacity = 0.6, axis = 'y' }) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uArea: { value: new THREE.Vector3(...area) }, uShape: { value: new THREE.Vector4(length, width, speed, slant) }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform float uTime; uniform vec3 uArea; uniform vec4 uShape; varying float vFade;
      void main() {
        float run = fract(seed.y - uTime * uShape.z * (0.75 + seed.w * 0.5) / uArea.y);
        vec3 p = vec3((seed.x - 0.5) * uArea.x, (run - 0.5) * uArea.y, (seed.z - 0.5) * uArea.z);
        p.x += uShape.w * p.y;
        vec3 q = p + vec3(position.x * uShape.y + position.y * uShape.x * uShape.w, position.y * uShape.x, 0.0);
        vFade = 0.35 + 0.65 * seed.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying float vFade; void main() { gl_FragColor = vec4(uColor, uOpacity * vFade); \n#include <colorspace_fragment>\n }',
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  mesh.userData.tick = (time) => { material.uniforms.uTime.value = time; };
  return mesh;
}

// Fileira de livros em prateleiras: devolve caixas por tom.
export function shelfBooks({ x, z, turn = 0, width, rows, gap, y0, depth = 1.1, random, fill = 0.9 }) {
  const tones = [[], [], []];
  for (let r = 0; r < rows; r++) {
    let at = -width / 2 + 0.15;
    while (at < width / 2 - 0.4) {
      const w = 0.22 + random() * 0.34;
      if (random() > fill) { at += w * 2.4; continue; }
      const h = gap * (0.58 + random() * 0.28);
      const lx = at + w / 2;
      const px = x + Math.cos(turn) * lx;
      const pz = z - Math.sin(turn) * lx;
      tones[random() < 0.16 ? 2 : random() < 0.45 ? 1 : 0].push([px, y0 + r * gap, pz, w * 0.94, h, depth, turn]);
      at += w;
    }
  }
  return tones;
}
