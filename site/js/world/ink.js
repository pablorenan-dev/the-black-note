// Tinta: o sombreamento do jogo inteiro. Tudo tem no máximo três tons chapados
// (luz, meio-tom e sombra), com um filete de luz por trás e contorno opcional.
import * as THREE from '../../vendor/three.module.min.js';

export const RED = 0xd3122a;
export const BLACK = 0x000000;
export const WHITE = 0xffffff;

// Valores compartilhados por todos os materiais.
export const shared = {
  uTime: { value: 0 },
  uRimDir: { value: new THREE.Vector3(-0.6, 0.5, -0.6).normalize() },
  uFogColor: { value: new THREE.Color(0x000000) },
  uFogRange: { value: new THREE.Vector2(60, 140) },
  uPixel: { value: new THREE.Vector2(1440, 900) },
  uSunDir: { value: new THREE.Vector3(-0.5, 0.8, 0.4).normalize() },
  uGobo: { value: new THREE.Vector4(0, 0, 0, 0) }, // tipo, valor da luz na sombra, ângulo, fase
  uLantern: { value: new THREE.Vector4(0, 0, 0, 3) }, // centro (x, z), y: quão seca é a borda, w: alcance
  uLanternOn: { value: 0 },
  uHide: { value: 1 }, // quanto o escuro esconde os números
};

// Apagão: fora do alcance da lanterna sobra quase nada.
export const LANTERN = /* glsl */ `
uniform vec4 uLantern;
uniform float uLanternOn;
float unlit(vec3 w) { return uLanternOn * smoothstep(uLantern.w * mix(0.88, 0.99, uLantern.y), uLantern.w, distance(w.xz, uLantern.xz) + max(0.0, w.y - 1.0) * 0.5); }`;

// Recortes de luz: janela, lampejos do trem e mostrador do relógio. A sombra é
// calculada na direção da luz, então dobra certo sobre mesa, roupa e chão.
const GOBO = /* glsl */ `
uniform vec3 uSunDir;
uniform vec4 uGobo;
float gobo(vec3 w) {
  if (uGobo.x < 0.5) return 1.0;
  vec2 p = w.xz - uSunDir.xz * (w.y / max(uSunDir.y, 0.25));
  float c = cos(uGobo.z), s = sin(uGobo.z);
  p = mat2(c, -s, s, c) * p;
  float open = 1.0;
  if (uGobo.x < 1.5) {
    vec2 pane = abs(fract(p / vec2(5.2, 6.4) + 0.5) - 0.5);
    vec2 bay = abs(fract(p / vec2(15.6, 60.0) + 0.5) - 0.5);
    open = min(edge(0.05, pane.x), edge(0.04, pane.y)) * (1.0 - edge(0.455, bay.x));
  } else if (uGobo.x < 2.5) {
    float x = fract((p.x + uGobo.w) / 34.0);
    open = edge(0.1, x) * (1.0 - edge(0.62, x)) + edge(0.7, x) * (1.0 - edge(0.78, x));
  } else {
    float r = length(p);
    float a = atan(p.y, p.x);
    float tick = abs(fract(a / 0.5236 + 0.5) - 0.5);
    float hand = abs(sin(a - uGobo.w)) * r;
    open = 1.0 - (1.0 - edge(0.06, tick)) * edge(12.5, r) * (1.0 - edge(17.0, r));
    open *= 1.0 - edge(18.5, r);
    open *= 1.0 - (1.0 - edge(0.35, hand)) * step(0.0, cos(a - uGobo.w)) * (1.0 - edge(11.5, r));
  }
  return open;
}`;

const VERTEX = /* glsl */ `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec2 vUv;
#ifdef USE_FIELD
attribute vec2 field;
varying vec2 vField;
#endif
VERTEX_HEAD
void main() {
  vUv = uv;
  #ifdef USE_FIELD
  vField = field;
  #endif
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  VERTEX_BODY
  vLocal = transformed;
  #include <skinning_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vNormal = normalize(transformedNormal);
  vView = -mvPosition.xyz;
  vWorld = worldPosition.xyz;
}`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform vec3 uLit;
uniform vec3 uMid;
uniform vec3 uShade;
uniform vec3 uRim;
uniform vec2 uCut;
uniform float uRimSize;
uniform float uOpacity;
uniform float uTime;
uniform vec3 uRimDir;
uniform vec3 uFogColor;
uniform vec2 uFogRange;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec2 vUv;
#ifdef USE_FIELD
varying vec2 vField;
#endif
// degrau com borda suavizada na medida do pixel
float edge(float at, float v) {
  float w = fwidth(v) * 0.75 + 1e-4;
  return smoothstep(at - w, at + w, v);
}
${GOBO}
${LANTERN}
FRAGMENT_HEAD
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vView);
  if (!gl_FrontFacing) n = -n;
  float light = dot(n, directionalLights[0].direction);
  float shadow = getShadowMask();
  light = min(light, mix(-0.6, 1.0, smoothstep(0.35, 0.65, shadow)));
  #ifndef CLEAR
  light = min(light, mix(uGobo.y, 1.0, gobo(vWorld)));
  #endif
  vec3 lit = uLit;
  vec3 mid = uMid;
  vec3 shade = uShade;
  FRAGMENT_TONES
  vec3 color = mix(shade, mid, edge(uCut.x, light));
  color = mix(color, lit, edge(uCut.y, light));
  float facing = 1.0 - max(dot(n, v), 0.0);
  float back = dot(n, (viewMatrix * vec4(uRimDir, 0.0)).xyz);
  float rim = edge(1.0 - uRimSize, facing * smoothstep(-0.2, 0.5, back)) * (1.0 - edge(uCut.y, light));
  color = mix(color, uRim, rim * step(0.001, uRimSize));
  FRAGMENT_BODY
  color *= mix(1.0, 0.2, unlit(vWorld));
  float depth = length(vView);
  color = mix(color, uFogColor, smoothstep(uFogRange.x, uFogRange.y, depth));
  gl_FragColor = vec4(color, uOpacity);
  #include <colorspace_fragment>
}`;

const fill = (source, chunks) => source.replace(/\b(VERTEX_HEAD|VERTEX_BODY|FRAGMENT_HEAD|FRAGMENT_TONES|FRAGMENT_BODY)\b/g, (key) => chunks[key] ?? '');

// lit, mid, shade: os três tons. cut: onde a sombra vira meio-tom e luz.
export function ink({
  lit = WHITE, mid = 0x9b9b9b, shade = BLACK, rim = WHITE, rimSize = 0, cut = [-0.05, 0.18],
  side = THREE.FrontSide, opacity = 1, chunks = {}, uniforms = {}, defines = {}, ...rest
} = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: fill(VERTEX, chunks),
    fragmentShader: fill(FRAGMENT, chunks),
    lights: true,
    side,
    transparent: opacity < 1,
    defines,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uLit: { value: new THREE.Color(lit) },
      uMid: { value: new THREE.Color(mid) },
      uShade: { value: new THREE.Color(shade) },
      uRim: { value: new THREE.Color(rim) },
      uRimSize: { value: rimSize },
      uCut: { value: new THREE.Vector2(...cut) },
      uOpacity: { value: opacity },
      ...shared,
      ...uniforms,
    },
    ...rest,
  });
}

// Contorno: o avesso da malha, inflado alguns pixels na tela.
export function outline({ color = BLACK, width = 2, uniforms = {}, chunks = {}, ...rest } = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uWidth: { value: width }, ...shared, ...uniforms },
    vertexShader: fill(/* glsl */ `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float uWidth;
uniform vec2 uPixel;
varying float vDepth;
VERTEX_HEAD
void main() {
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  VERTEX_BODY
  #include <skinning_vertex>
  #include <project_vertex>
  #ifdef USE_INSTANCING
  objectNormal = mat3(instanceMatrix) * objectNormal;
  #endif
  vec2 away = (normalMatrix * objectNormal).xy;
  gl_Position.xy += normalize(away + 1e-5) * uWidth * 2.0 / uPixel * gl_Position.w;
  vDepth = length(mvPosition.xyz);
}`, chunks),
    fragmentShader: /* glsl */ `
uniform vec3 uColor;
uniform vec3 uFogColor;
uniform vec2 uFogRange;
varying float vDepth;
void main() {
  gl_FragColor = vec4(mix(uColor, uFogColor, smoothstep(uFogRange.x, uFogRange.y, vDepth)), 1.0);
  #include <colorspace_fragment>
}`,
    ...rest,
  });
}

// Cor chapada, sem luz nenhuma.
export function flat(color, options = {}) {
  return new THREE.MeshBasicMaterial({ color, ...options });
}
