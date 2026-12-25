// Tinta: a ameaça estoura numa coroa de gotas e a poça come o tabuleiro.
import * as THREE from '../../vendor/three.module.min.js';
import { ink, outline } from './ink.js';
import { ease } from './tween.js';

const DROPS = 70;
const GRAVITY = 21;

export function createSplash({ tweens }) {
  const group = new THREE.Group();
  const live = new Set();

  // poça de contorno irregular, desenhada no material
  const puddleGeometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  function puddle(point, size, { delay = 0, time = 0.9 } = {}) {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uSize: { value: 0 }, uSeed: { value: Math.random() * 50 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uSize; uniform float uSeed; varying vec2 vP;
        void main() {
          float a = atan(vP.y, vP.x);
          float lobes = 0.70 + 0.10 * sin(a * 3.0 + uSeed) + 0.08 * sin(a * 7.0 - uSeed * 1.7) + 0.07 * pow(abs(sin(a * 5.5 + uSeed * 0.6)), 6.0) + 0.05 * sin(a * 13.0 + uSeed * 3.1);
          float d = length(vP) - lobes * uSize;
          float w = fwidth(d);
          float alpha = 1.0 - smoothstep(-w, w, d);
          vec2 g = vP - vec2(-0.16, -0.24) * uSize;
          float shine = 1.0 - smoothstep(-w, w, length(g * vec2(1.0, 2.6)) - 0.13 * uSize);
          gl_FragColor = vec4(vec3(shine * 0.9), alpha);
          if (alpha < 0.01) discard;
        }`,
    });
    const mesh = new THREE.Mesh(puddleGeometry, material);
    mesh.position.copy(point);
    mesh.scale.setScalar(size);
    mesh.rotation.y = Math.random() * 6;
    mesh.renderOrder = 4;
    group.add(mesh);
    live.add(mesh);
    tweens.run({ time, delay, curve: ease.out, step: (t) => { material.uniforms.uSize.value = t; } });
    return mesh;
  }

  // Coroa: gotas em arco, esticadas na direção em que voam.
  const dropGeometry = new THREE.SphereGeometry(1, 10, 8);
  const black = ink({ lit: 0x000000, mid: 0x000000, shade: 0x000000, rimSize: 0.24, rim: 0xffffff });
  function burst(point, strength = 1) {
    const mesh = new THREE.InstancedMesh(dropGeometry, black, DROPS);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    const hand = new THREE.Object3D();
    const drops = Array.from({ length: DROPS }, (_, i) => {
      const crown = i < DROPS * 0.62;
      const a = (i / (DROPS * 0.62)) * Math.PI * 2 + Math.random() * 0.4;
      const out = (crown ? 2.6 + Math.random() * 2.4 : Math.random() * 2.2) * strength;
      const up = (crown ? 6 + Math.random() * 3.4 : 8 + Math.random() * 4.6) * strength;
      return { v: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out), size: (crown ? 0.1 + Math.random() * 0.13 : 0.08 + Math.random() * 0.24) * strength, delay: crown ? 0 : Math.random() * 0.12 };
    });
    group.add(mesh);
    live.add(mesh);
    const forward = new THREE.Vector3(0, 0, 1);
    const place = (time) => {
      drops.forEach(({ v, size, delay }, i) => {
        const t = Math.max(0, time - delay);
        const y = v.y * t - (GRAVITY * t * t) / 2;
        const now = new THREE.Vector3(v.x, v.y - GRAVITY * t, v.z);
        hand.position.set(point.x + v.x * t, point.y + y, point.z + v.z * t);
        hand.quaternion.setFromUnitVectors(forward, now.clone().normalize());
        const stretch = 1 + now.length() * 0.09;
        const alive = t > 0 && y > -0.35 ? 1 : 0.0001;
        hand.scale.set(size * alive, size * alive, size * stretch * alive);
        hand.updateMatrix();
        mesh.setMatrixAt(i, hand.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    place(0);
    tweens.run({ time: 1.25, to: 1.25, curve: ease.linear, step: place, done: () => { group.remove(mesh); live.delete(mesh); mesh.dispose(); } });
    // a coluna do meio sobe e desaba
    const column = new THREE.Mesh(dropGeometry, black);
    column.add(new THREE.Mesh(dropGeometry, outline({ width: 1 })));
    column.position.copy(point);
    group.add(column);
    live.add(column);
    tweens.run({ time: 0.62, curve: ease.linear, step: (t) => { const h = Math.sin(t * Math.PI); column.scale.set(0.34 * strength * (1.1 - h * 0.35), 0.2 + h * 1.9 * strength, 0.34 * strength * (1.1 - h * 0.35)); column.position.y = point.y + h * 0.9 * strength; }, done: () => { group.remove(column); live.delete(column); } });
  }

  function clear() {
    for (const mesh of live) {
      group.remove(mesh);
      if (mesh.material !== black) mesh.material.dispose();
    }
    live.clear();
  }
  return { group, puddle, burst, clear };
}
