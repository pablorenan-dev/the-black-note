// Objetos de cena feitos em código: mesa, caderno, caneta, maçã, luminária.
import * as THREE from '../../vendor/three.module.min.js';
import { RED, ink, outline } from './ink.js';

export function solid(geometry, look, { line = 0, cast = true, receive = true } = {}) {
  const mesh = new THREE.Mesh(geometry, look instanceof THREE.Material ? look : ink(look));
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  if (line) mesh.add(new THREE.Mesh(geometry, outline({ width: line })));
  return mesh;
}

export const box = (w, h, d, look, options) => solid(new THREE.BoxGeometry(w, h, d), look, options);

// Tampo claro com corpo escuro. O canto onde o investigador senta é cortado,
// de frente para ele; o resto do contorno acompanha o tabuleiro.
export function createTable() {
  const group = new THREE.Group();
  const looks = {
    top: ink({ lit: 0xdedede, mid: 0xc6c6c6, shade: 0x858585, cut: [-0.2, 0.3] }),
    edge: ink({ lit: 0xffffff, mid: 0x8a8a8a, shade: 0x3a3a3a, cut: [-0.1, 0.4] }),
    body: ink({ lit: 0x141414, mid: 0x000000, shade: 0x000000 }),
  };
  const parts = [];

  // outline: pontos [x, z] no sentido horário, vistos de cima
  function fit(outlinePoints) {
    parts.splice(0).forEach((mesh) => { mesh.geometry.dispose(); mesh.removeFromParent(); });
    const middle = outlinePoints.reduce((sum, [x, z]) => [sum[0] + x / outlinePoints.length, sum[1] + z / outlinePoints.length], [0, 0]);
    const layer = (scale, depth, y, materials, cast) => {
      const shape = new THREE.Shape(outlinePoints.map(([x, z]) => new THREE.Vector2(middle[0] + (x - middle[0]) * scale, -(middle[1] + (z - middle[1]) * scale))));
      const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2), materials);
      mesh.position.y = y;
      mesh.receiveShadow = true;
      mesh.castShadow = cast;
      group.add(mesh);
      parts.push(mesh);
    };
    layer(1, 0.36, -0.36, [looks.top, looks.edge], true);
    layer(0.93, 7, -7.36, [looks.body, looks.body], false);
  }
  return { group, fit, looks };
}

// Caderno aberto. A página é uma tela onde a pena escreve de verdade.
const PAGE = { w: 1.62, h: 2.3, px: 340 };

export function createNotebook() {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = PAGE.px * 2;
  canvas.height = Math.round((PAGE.px * PAGE.h) / PAGE.w);
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const sheet = new THREE.PlaneGeometry(PAGE.w * 2, PAGE.h, 24, 1).rotateX(-Math.PI / 2);
  const p = sheet.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)) / PAGE.w;
    p.setY(i, 0.09 + 0.09 * Math.sin(Math.min(1, x * 1.5) * Math.PI * 0.62) * (1 - x * 0.55));
  }
  sheet.computeVertexNormals();
  const page = solid(sheet, ink({
    lit: 0xffffff, mid: 0xdedede, shade: 0x9d9d9d, cut: [0.0, 0.4], uniforms: { uMap: { value: texture } },
    chunks: { FRAGMENT_HEAD: 'uniform sampler2D uMap;', FRAGMENT_BODY: 'color *= texture2D(uMap, vUv).rgb;' },
  }), { cast: false });
  const cover = box(PAGE.w * 2 + 0.14, 0.05, PAGE.h + 0.14, { lit: 0x1c1c1c, mid: 0x000000, shade: 0x000000 });
  cover.position.y = 0.025;
  const block = box(PAGE.w * 2, 0.07, PAGE.h, { lit: 0xffffff, mid: 0xbdbdbd, shade: 0x8d8d8d });
  block.position.y = 0.07;
  const ribbon = box(0.07, 0.012, PAGE.h + 0.7, { lit: RED, mid: RED, shade: 0x6d0714 }, { cast: false });
  ribbon.position.set(0.02, 0.1, 0.3);
  group.add(cover, block, page, ribbon);

  const LINES = 11;
  let line = 0;
  let side = 0;

  function clear() {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    line = 0;
    texture.needsUpdate = true;
  }
  clear();

  const origin = () => ({ x: side * PAGE.px + PAGE.px * 0.11, y: canvas.height * (0.12 + (line / LINES) * 0.84) });

  // Prepara uma linha de texto e devolve quem a escreve aos poucos.
  function writeLine(text, { mark = null } = {}) {
    if (line >= LINES) {
      side = 1 - side;
      line = 0;
      g.fillStyle = '#fff';
      g.fillRect(side * PAGE.px, 0, PAGE.px, canvas.height);
    }
    const from = origin();
    line++;
    g.font = '30px "La Belle Aurore", cursive';
    const width = Math.min(PAGE.px * 0.8, g.measureText(text).width);
    let done = 0;
    return {
      width,
      // t de 0 a 1: revela o texto e diz onde a ponta da pena está (na página)
      step(t) {
        const until = width * t;
        g.save();
        g.beginPath();
        g.rect(from.x + done - 1, from.y - 34, until - done + 2, 50);
        g.clip();
        g.fillStyle = mark === 'red' ? '#d3122a' : '#111';
        g.font = '30px "La Belle Aurore", cursive';
        g.fillText(text, from.x, from.y, PAGE.px * 0.8);
        g.restore();
        done = until;
        texture.needsUpdate = true;
        return local(from.x + until, from.y - 6);
      },
    };
  }

  const local = (px, py) => new THREE.Vector3((px / canvas.width - 0.5) * PAGE.w * 2, 0.17, (py / canvas.height - 0.5) * PAGE.h);
  return { group, clear, writeLine, rest: () => { const o = origin(); return local(o.x, Math.min(o.y, canvas.height * 0.94)); }, size: PAGE };
}

export function createPen() {
  const points = [[0, 0], [0.018, 0.05], [0.05, 0.3], [0.066, 0.36], [0.07, 1.0], [0.078, 1.02], [0.078, 1.1], [0.07, 1.12], [0.064, 2.0], [0.045, 2.12], [0, 2.14]];
  const pen = solid(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 10), { lit: 0x4a4a4a, mid: 0x000000, shade: 0x000000, cut: [0.3, 0.7], rimSize: 0.3 }, { line: 1 });
  const band = solid(new THREE.CylinderGeometry(0.081, 0.081, 0.05, 10), { lit: RED, mid: RED, shade: 0x6d0714 }, { cast: false });
  band.position.y = 1.06;
  pen.add(band);
  return pen;
}

export function createApple() {
  const group = new THREE.Group();
  const profile = [[0, 0.1], [0.12, 0.04], [0.26, 0.05], [0.42, 0.2], [0.5, 0.42], [0.5, 0.6], [0.42, 0.8], [0.27, 0.88], [0.12, 0.84], [0, 0.72]];
  const curve = new THREE.CatmullRomCurve3(profile.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const geometry = new THREE.LatheGeometry(curve.getPoints(26).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 28);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const a = Math.atan2(position.getZ(i), position.getX(i));
    const k = 1 + 0.035 * Math.cos(a * 5) * (0.9 - position.getY(i));
    position.setX(i, position.getX(i) * k);
    position.setZ(i, position.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  const shine = 'float d = distance(normalize(vNormal).xy, vec2(0.42, 0.5)); color = mix(color, vec3(1.0), (1.0 - edge(0.17, d)) * edge(0.1, light));';
  const body = solid(geometry, ink({ lit: RED, mid: RED, shade: 0x46040d, cut: [-0.05, 0.1], chunks: { FRAGMENT_BODY: shine } }), { line: 2 });
  const stem = solid(new THREE.CylinderGeometry(0.02, 0.03, 0.34, 6), { lit: 0x000000, mid: 0x000000, shade: 0x000000 });
  stem.position.set(0.03, 0.9, 0);
  stem.rotation.z = -0.25;
  const leaf = solid(new THREE.SphereGeometry(0.17, 10, 6).scale(1, 0.12, 0.45), { lit: 0x2a2a2a, mid: 0x000000, shade: 0x000000 });
  leaf.position.set(0.2, 1.0, 0);
  leaf.rotation.set(0.3, 0.4, 0.35);
  group.add(body, stem, leaf);
  return group;
}

