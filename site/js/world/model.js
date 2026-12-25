// Lê os modelos exportados (vetores compactados em base64) e monta malhas com
// esqueleto, expressões e contorno.
import * as THREE from '../../vendor/three.module.min.js';
import { lookOf, outlineColor } from './looks.js';
import { outline } from './ink.js';
import { download } from './download.js';

const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const read = (text, Type) => new Type(bytes(text).buffer);

function geometryOf(part) {
  const geometry = new THREE.BufferGeometry();
  const packed = read(part.position, Uint16Array);
  const position = new Float32Array(packed.length);
  for (let i = 0; i < packed.length; i++) position[i] = part.min[i % 3] + (packed[i] / 65535) * part.span[i % 3];
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(read(part.normal, Int8Array), 3, true));
  if (part.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(read(part.uv, Float32Array), 2));
  if (part.field) geometry.setAttribute('field', new THREE.BufferAttribute(read(part.field, Float32Array), 2));
  geometry.setIndex(new THREE.BufferAttribute(read(part.index, part.wide ? Uint32Array : Uint16Array), 1));
  attachSkin(geometry, part);
  attachMorphs(geometry, part);
  return geometry;
}

function attachSkin(geometry, part) {
  if (part.skinIndex) {
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(read(part.skinIndex, Uint8Array), 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(read(part.skinWeight, Uint8Array), 4, true));
    return;
  }
  const index = new Uint8Array(part.count * 4);
  const weight = new Uint8Array(part.count * 4);
  for (let i = 0; i < part.count; i++) {
    index[i * 4] = part.bone;
    weight[i * 4] = 255;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
}

function attachMorphs(geometry, part) {
  if (!part.morphs) return;
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = Object.entries(part.morphs).map(([name, { index, delta, scale }]) => {
    const full = new Float32Array(part.count * 3);
    const at = read(index, Uint16Array);
    const move = read(delta, Int16Array);
    at.forEach((v, k) => { for (let a = 0; a < 3; a++) full[v * 3 + a] = (move[k * 3 + a] / 32767) * scale; });
    const attribute = new THREE.BufferAttribute(full, 3);
    attribute.name = name;
    return attribute;
  });
}

function buildBones(list) {
  const bones = list.map((b) => Object.assign(new THREE.Bone(), { name: b.name }));
  list.forEach((b, i) => {
    const parent = list.findIndex((p) => p.name === b.parent);
    const from = parent < 0 ? [0, 0, 0] : list[parent].at;
    bones[i].position.set(b.at[0] - from[0], b.at[1] - from[1], b.at[2] - from[2]);
    if (parent >= 0) bones[parent].add(bones[i]);
  });
  return bones;
}

// Devolve { root, bones, meshes, data }. bones e meshes são indexados pelo nome.
export function buildModel(data, { line = 2 } = {}) {
  const root = new THREE.Group();
  const bones = buildBones(data.bones);
  root.add(bones[0]);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const meshes = {};
  for (const part of data.meshes) {
    const geometry = geometryOf(part);
    const mesh = new THREE.SkinnedMesh(geometry, lookOf(part.look));
    mesh.name = part.name;
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    const quiet = part.look === 'line' || part.look === 'eye';
    mesh.castShadow = !quiet;
    mesh.receiveShadow = !quiet;
    if (part.double) mesh.material.side = THREE.DoubleSide;
    root.add(mesh);
    meshes[part.name] = mesh;
    if (!part.outline) continue;
    const hull = new THREE.SkinnedMesh(geometry, outline({ width: part.outline * line, color: outlineColor[part.look] ?? 0x000000 }));
    hull.bind(skeleton, new THREE.Matrix4());
    hull.frustumCulled = false;
    hull.morphTargetInfluences = mesh.morphTargetInfluences;
    root.add(hull);
    mesh.userData.hull = hull;
  }
  return { root, bones: Object.fromEntries(bones.map((b) => [b.name, b])), meshes, data };
}

export const loadModel = async (url, options) => buildModel(JSON.parse(await download(url)), options);
