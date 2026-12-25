// Um material para cada parte dos personagens. "field" e "uv" vêm do modelo:
// em vez de textura, as regiões são campos cortados na hora, sempre nítidos.
import * as THREE from '../../vendor/three.module.min.js';
import { RED, flat, ink } from './ink.js';

const PAPER = 0xffffff;
const GREY = 0xb4b4b4;

const looks = {
  // field.x: linha do cabelo pintada no couro; field.y: rosto, onde a sombra projetada some
  skin: () => ink({
    lit: PAPER, mid: GREY, shade: 0x000000, cut: [-0.12, 0.16], defines: { USE_FIELD: '' },
    chunks: {
      FRAGMENT_TONES: 'light = mix(light, dot(n, directionalLights[0].direction), smoothstep(0.2, 0.6, vField.y));',
      FRAGMENT_BODY: 'color = mix(color, vec3(0.0), edge(0.0, vField.x));',
    },
  }),
  line: () => ink({ lit: 0x000000, mid: 0x000000, shade: 0x000000 }),
  eye: () => ink({
    uniforms: { uGaze: { value: new THREE.Vector2(0, 0.02) }, uGlow: { value: 0 } },
    chunks: {
      FRAGMENT_HEAD: 'uniform vec2 uGaze; uniform float uGlow;',
      FRAGMENT_BODY: /* glsl */ `
        vec2 p = vUv - uGaze;
        float r = length(p * vec2(1.0, 0.94));
        color = mix(vec3(1.0), vec3(0.0), 1.0 - edge(0.56, r));
        color = mix(color, mix(vec3(0.34), vec3(0.65, 0.006, 0.023), uGlow), (1.0 - edge(0.46, r)) * edge(0.05, 0.12 * p.x - p.y));
        color = mix(color, vec3(0.0), 1.0 - edge(0.2, r));
        color = mix(color, vec3(1.0), 1.0 - edge(0.115, length(p - vec2(-0.2, 0.2))));`,
    },
  }),
  hair: () => ink({
    lit: 0x000000, mid: 0x000000, shade: 0x000000, rimSize: 0.16, rim: PAPER,
    chunks: { FRAGMENT_BODY: /* glsl */ `
      float t = (vUv.y - 0.2) / 0.3;
      float w = 0.3 * sqrt(max(0.0, t * (1.0 - t)));
      color = mix(color, vec3(1.0), edge(0.0, w - abs(vUv.x - 0.46)) * step(0.0, t) * step(t, 1.0) * edge(0.35, light));` },
  }),
  // field.x: abertura do casaco, onde aparece a camisa
  coat: () => ink({
    lit: 0x303030, mid: 0x000000, shade: 0x000000, cut: [0.45, 0.8], rimSize: 0.3, rim: PAPER, defines: { USE_FIELD: '' },
    chunks: { FRAGMENT_BODY: /* glsl */ `
      vec3 linen = mix(vec3(0.0), vec3(0.46), edge(-0.1, light));
      linen = mix(linen, vec3(1.0), edge(0.2, light));
      color = mix(color, linen, edge(0.0, vField.x));` },
  }),
  lapel: () => ink({
    lit: 0x303030, mid: 0x000000, shade: 0x000000, cut: [0.45, 0.8], side: THREE.DoubleSide,
    chunks: { FRAGMENT_BODY: 'color = mix(color, vec3(1.0), edge(0.93, vUv.x) * 0.9);' },
  }),
  collar: () => ink({
    lit: 0x303030, mid: 0x000000, shade: 0x000000, cut: [0.45, 0.8], rimSize: 0.2, side: THREE.DoubleSide,
    chunks: { FRAGMENT_BODY: 'color = mix(color, vec3(1.0), edge(0.94, vUv.y) * 0.9);' },
  }),
  cloth: () => ink({ lit: PAPER, mid: GREY, shade: 0x000000, cut: [-0.1, 0.2], side: THREE.DoubleSide }),
  tie: () => ink({ lit: 0x2a2a2a, mid: 0x000000, shade: 0x000000, cut: [0.4, 0.75], side: THREE.DoubleSide }),
  red: () => ink({ lit: RED, mid: RED, shade: 0x4d040f, cut: [-0.2, 0.2] }),
  flat: () => flat(0x000000),
};

export const lookOf = (name) => (looks[name] ?? looks.cloth)();
export const outlineColor = { hair: 0x3a3a3a, coat: 0x000000 };
