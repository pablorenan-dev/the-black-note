// O tabuleiro em 3D: placas brancas com números, peças pretas por cima, marcas
// e destaques. Desenha o estado que recebe e nunca decide regra nenhuma.
import * as THREE from '../../vendor/three.module.min.js';
import { LANTERN, RED, ink, shared } from './ink.js';
import { approach, ease } from './tween.js';
import { glyphTexture, FEATHER, GLYPHS } from './glyphs.js';
import { createReach } from './reach.js';

const TILE = 0.92; // lado da peça dentro da casa
const THICK = 0.21; // altura da peça, em relação ao lado da casa
const PLATE = 0.05;

// Peça com quinas chanfradas: cada chanfro pega a luz de um jeito.
function tileGeometry(side, height, bevel) {
  const a = side / 2;
  const b = a - bevel;
  const rings = [[a, 0], [a, height - bevel], [b, height]];
  const corners = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]];
  const position = [];
  const quad = (p, q, r, s) => position.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let k = 0; k < rings.length - 1; k++) {
    const low = corners(rings[k][0]).map(([x, z]) => [x, rings[k][1], z]);
    const high = corners(rings[k + 1][0]).map(([x, z]) => [x, rings[k + 1][1], z]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(low[j], low[i], high[i], high[j]);
    }
  }
  const top = corners(b).map(([x, z]) => [x, height, z]);
  quad(top[0], top[3], top[2], top[1]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Xis em relevo, com traços que afinam nas pontas, como feito a pincel.
function crossGeometry(size, height, swell = 0) {
  const shape = (angle, k) => {
    const outline = [[-1, -0.02], [-0.74, -0.12], [0, -0.145], [0.66, -0.115], [1.03, 0.015], [0.72, 0.1], [0, 0.14], [-0.7, 0.13]];
    const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x * size * (k + swell * 0.09), y * size * (1 + swell))));
    const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.rotateY(angle);
    return g.index ? g.toNonIndexed() : g;
  };
  const parts = [shape(Math.PI / 4 + 0.08, 1), shape(-Math.PI / 4 - 0.03, 0.94)];
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const arrays = parts.map((p) => p.getAttribute(name).array);
    const data = new Float32Array(arrays[0].length + arrays[1].length);
    data.set(arrays[0]);
    data.set(arrays[1], arrays[0].length);
    merged.setAttribute(name, new THREE.BufferAttribute(data, name === 'uv' ? 2 : 3));
  }
  return merged;
}

// Riscos de caneta, tortos: um para a pergunta que ela deixou na casa, três quando
// a prova falhou de vez.
const STROKES = [[0, 0.06, 1], [-0.36, -0.1, 0.86], [0.35, -0.04, 0.78]];
function scratchGeometry(size, strokes) {
  const shapes = STROKES.slice(0, strokes).map(([x, y, k]) => {
    const line = [[-0.05, -0.62], [0.045, -0.5], [0.075, 0.55], [0.01, 0.7], [-0.035, 0.2]];
    return new THREE.Shape(line.map(([u, v]) => new THREE.Vector2((x + (u + v * 0.42) * k) * size, (y + v * k) * size)));
  });
  return new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2);
}

// Quadrado branco de borda preta: o sinal de "segura" na versão dela.
function squareGeometry(size) {
  const [rim, face] = [size * 1.42, size].map((s) => new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2).toNonIndexed().getAttribute('position').array);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...rim, ...face], 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute([...rim.map(() => 0), ...face.map(() => 1)], 3));
  return geometry;
}

// Contorno quadrado, um pouco maior que a peça.
function frameGeometry(cell) {
  const [a, b] = [cell * 0.55, cell * 0.46];
  const square = (r) => [new THREE.Vector2(-r, -r), new THREE.Vector2(r, -r), new THREE.Vector2(r, r), new THREE.Vector2(-r, r)];
  const shape = new THREE.Shape(square(a));
  shape.holes.push(new THREE.Path(square(b)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

// "look" por peça: x = brilho do destaque, y = vermelho, z = apagado
const LOOK = {
  VERTEX_HEAD: 'attribute vec3 look; varying vec3 vLook;',
  VERTEX_BODY: 'vLook = look;',
  FRAGMENT_HEAD: 'varying vec3 vLook; uniform vec3 uRed;',
};
const lookUniforms = () => ({ uRed: { value: new THREE.Color(RED) } });

const TILE_INK = {
  ...LOOK,
  FRAGMENT_TONES: /* glsl */ `
    lit = mix(lit, vec3(0.16), vLook.x);
    mid = mix(mid, vec3(0.42), vLook.x);
    lit = mix(lit, uRed, vLook.y);
    mid = mix(mid, uRed * 1.5 + 0.1, vLook.y);
    shade = mix(shade, uRed * 0.35, vLook.y);`,
};

export function createBoardView({ tweens }) {
  const group = new THREE.Group();
  const hand = new THREE.Object3D();
  const reach = createReach({ tweens });
  group.add(reach.mesh);
  let view = null;

  // ---- montagem ----
  function build(board, cell, turned = false) {
    dispose();
    const count = board.cells.length;
    const slot = new Int32Array(board.size).fill(-1);
    board.cells.forEach((i, k) => { slot[i] = k; });
    // deitado (celular em pé): linhas viram colunas
    const cols = turned ? board.rows : board.cols;
    const rows = turned ? board.cols : board.rows;
    const spot = (i) => (turned ? [Math.floor(i / board.cols), i % board.cols] : [i % board.cols, Math.floor(i / board.cols)]);
    const center = (i) => { const [c, r] = spot(i); return new THREE.Vector3((c - (cols - 1) / 2) * cell, 0, (r - (rows - 1) / 2) * cell); };
    const at = board.cells.map(center);
    const thick = cell * THICK;
    const lively = Math.min(1, cell); // peça pequena pula menos

    const plates = new THREE.InstancedMesh(tileGeometry(cell * 0.965, PLATE, 0.012), ink({ lit: 0xffffff, mid: 0xc9c9c9, shade: 0xa9a9a9, cut: [-0.5, 0.25], defines: { CLEAR: '' }, uniforms: lookUniforms(), chunks: { ...LOOK, FRAGMENT_BODY: 'color = mix(color, uRed, vLook.y);' } }), count);
    const tiles = new THREE.InstancedMesh(tileGeometry(cell * TILE, thick, cell * 0.075), ink({ lit: 0x060606, mid: 0x8a8a8a, shade: 0x000000, cut: [0.12, 0.62], defines: { CLEAR: '' }, uniforms: lookUniforms(), chunks: TILE_INK }), count);
    const crosses = new THREE.InstancedMesh(crossGeometry(cell * 0.43, 0.07), ink({ lit: RED, mid: 0x9c0d1f, shade: 0x5a0712, cut: [-0.2, 0.3], defines: { CLEAR: '' }, uniforms: lookUniforms(), chunks: { ...LOOK, FRAGMENT_BODY: 'color = mix(color, vec3(0.0), vLook.y); color = mix(color, vec3(1.0), vLook.x); color = mix(color, vec3(0.07), vLook.z);' } }), count);
    const numbers = new THREE.InstancedMesh(new THREE.PlaneGeometry(cell * 0.92, cell * 0.92).rotateX(-Math.PI / 2), numberMaterial(board.reach === 'cross'), count);
    const scratches = new THREE.InstancedMesh(scratchGeometry(cell * 0.4, 3), new THREE.MeshBasicMaterial({ color: 0xbdbdbd, side: THREE.DoubleSide }), count);
    const nicks = new THREE.InstancedMesh(scratchGeometry(cell * 0.4, 1), new THREE.MeshBasicMaterial({ color: 0xbdbdbd, side: THREE.DoubleSide }), count);
    // o arranjo que ela imagina: xis brancos, como os do duelo, pairando sobre as
    // peças em vez de carimbados. O contorno preto segura a leitura em qualquer casa,
    // e os fios passam por baixo
    const ghosts = new THREE.InstancedMesh(crossGeometry(cell * 0.5, 0.03), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }), count);
    const rims = new THREE.InstancedMesh(crossGeometry(cell * 0.5, 0.01, 0.8), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false }), count);
    rims.renderOrder = 5;
    ghosts.renderOrder = 6;
    for (const mesh of [plates, tiles, crosses]) mesh.geometry.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    numbers.geometry.setAttribute('glyph', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    plates.receiveShadow = true;
    tiles.castShadow = tiles.receiveShadow = true;
    crosses.castShadow = true;
    numbers.renderOrder = 2;
    const layers = [plates, tiles, crosses, numbers, rims, ghosts, scratches, nicks];
    group.add(...layers);
    for (const mesh of layers) mesh.frustumCulled = false;

    // molduras vermelhas: cursor do teclado e casa apontada pelo corvo
    const frames = Object.fromEntries(['cursor', 'hint'].map((name) => [name, new THREE.Mesh(frameGeometry(cell), new THREE.MeshBasicMaterial({ color: RED }))]));
    // no duelo, o xis que a pessoa está prestes a pôr
    frames.aim = new THREE.Mesh(crossGeometry(cell * 0.4, 0.02), new THREE.MeshBasicMaterial({ color: RED }));
    // a resposta do corvo: os mesmos sinais de "ameaça" e "segura" da prova
    frames.threat = new THREE.Mesh(crossGeometry(cell * 0.36, 0.03), new THREE.MeshBasicMaterial({ color: RED }));
    frames.safe = new THREE.Mesh(new THREE.BoxGeometry(cell * 0.36, 0.03, cell * 0.36), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    // se a pessoa disse "ameaça", na versão dela a casa está livre
    frames.free = new THREE.Mesh(squareGeometry(cell * 0.4), new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false }));
    frames.free.renderOrder = 6;
    for (const frame of Object.values(frames)) {
      frame.visible = false;
      group.add(frame);
    }

    const items = board.cells.map((i, k) => ({
      i, k, at: at[k],
      tile: { up: 0, scale: 1, spinX: 0, spinZ: 0, gone: false },
      glow: 0, glowTo: 0, red: 0, lift: 0, liftTo: 0,
      mark: 0, proven: 0, pale: 0, number: 0, ghost: 0, ghostTo: 0, shake: 0, off: 0, offTo: 0, scratch: 0, scratched: false, nick: 0, nicked: false, plate: 0, rise: 0, wave: 0, tone: 0, turn: ((i * 7919) % 13) / 13 - 0.5,
    }));
    view = { board, cell, cols, rows, turned, spot, slot, items, layers, plates, tiles, crosses, numbers, ghosts, rims, scratches, nicks, frames, free: null, thick, lively, top: PLATE + thick, dirty: new Set(items.map((x) => x.k)), size: new THREE.Vector2(cols * cell, rows * cell) };
    refresh(true);
  }

  function dispose() {
    reach.hide();
    if (!view) return;
    for (const mesh of [...view.layers, ...Object.values(view.frames)]) {
      group.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose?.();
    }
    view = null;
  }

  const touch = (item) => view?.dirty.add(item.k);
  const item = (i) => view.items[view.slot[i]];

  // ---- desenho: só recalcula as peças que mudaram ----
  function refresh() {
    if (!view || !view.dirty.size) return;
    const { layers, plates, tiles, crosses, numbers, ghosts, rims, scratches, nicks, items } = view;
    const looks = [plates, tiles, crosses].map((m) => m.geometry.getAttribute('look'));
    for (const k of view.dirty) {
      const x = items[k];
      const { tile } = x;
      const up = x.rise * (view.top + 0.07); // pista que emerge da tinta
      place(plates, k, x.at.x, up, x.at.z, 1);
      hand.rotation.set(tile.spinX, 0, tile.spinZ);
      place(tiles, k, x.at.x, PLATE + tile.up + x.lift, x.at.z, tile.scale, false);
      place(scratches, k, x.at.x, view.top + 0.008 + tile.up + x.lift, x.at.z, tile.gone || x.proven ? 0 : x.scratch, false);
      place(nicks, k, x.at.x, view.top + 0.008 + tile.up + x.lift, x.at.z, tile.gone || x.proven ? 0 : x.nick, false);
      hand.rotation.set(0, x.turn * 0.35, 0);
      const drop = (1 - Math.min(1, x.mark)) * 1.6 * view.lively;
      place(crosses, k, x.at.x, view.top + x.lift + tile.up + drop, x.at.z, x.mark > 0 ? 0.6 + 0.4 * x.mark : 0, false);
      hand.rotation.set(0, 0, 0);
      place(numbers, k, x.at.x, PLATE + 0.012 + up, x.at.z, x.number);
      hand.rotation.set(0, -x.turn * 0.35 + (1 - x.ghost) * 1.4 + x.shake, 0);
      const hover = view.top + x.lift + (0.05 + bob(x) + (1 - x.ghost) * 0.9) * view.lively;
      place(ghosts, k, x.at.x, hover, x.at.z, x.ghost, false);
      place(rims, k, x.at.x, hover - 0.012, x.at.z, x.ghost, false);
      looks[0].setXYZ(k, 0, x.plate, 0);
      looks[1].setXYZ(k, x.glow, x.red, 0);
      looks[2].setXYZ(k, x.pale, x.proven, x.off);
    }
    for (const mesh of layers) mesh.instanceMatrix.needsUpdate = true;
    for (const look of looks) look.needsUpdate = true;
    view.dirty.clear();
  }

  function place(mesh, k, x, y, z, scale, straight = true) {
    if (straight) hand.rotation.set(0, 0, 0);
    hand.position.set(x, y, z);
    hand.scale.setScalar(Math.max(scale, 0.0001));
    hand.updateMatrix();
    mesh.setMatrixAt(k, hand.matrix);
  }

  let age = 0;
  const bob = (x) => (tweens.isCalm() ? 0 : (1 + Math.sin(age * 3.4 + x.k)) * 0.022);
  function update(dt) {
    if (!view) return;
    age += dt;
    for (const name of ['hint', 'threat', 'safe']) view.frames[name].scale.setScalar(1.04 + Math.sin(age * 5) * 0.05);
    for (const x of view.items) {
      if (x.ghost > 0) touch(x);
      if (Math.abs(x.glow - x.glowTo) > 0.004 || Math.abs(x.lift - x.liftTo) > 0.002) {
        x.glow = approach(x.glow, x.glowTo, 18, dt);
        x.lift = approach(x.lift, x.liftTo, 18, dt);
        touch(x);
      }
      if (Math.abs(x.off - x.offTo) > 0.004) {
        x.off = approach(x.off, x.offTo, 14, dt);
        touch(x);
      }
    }
    refresh();
  }

  // ---- jogadas ----
  // Uma animação só vale para o tabuleiro em que nasceu: se a mesa mudar no
  // meio, ela termina em silêncio.
  function animate(x, options, set) {
    const mine = view;
    return tweens.run({ ...options, step: (t) => { if (view === mine) { set(t); touch(x); } } });
  }

  function setNumber(i, glyph, delay = 0) {
    const x = item(i);
    view.numbers.geometry.getAttribute('glyph').setX(x.k, glyph);
    view.numbers.geometry.getAttribute('glyph').needsUpdate = true;
    if (glyph === 0) return;
    animate(x, { time: 0.26, delay, curve: ease.back }, (t) => { x.number = t; });
  }

  // Tira a peça da casa. A onda parte do clique; "from" dá a direção do giro.
  function open(i, { delay = 0, glyph = 0, from = i, still = false } = {}) {
    const x = item(i);
    if (x.tile.gone) return;
    x.tile.gone = true;
    x.glowTo = x.liftTo = 0;
    if (x.mark) x.mark = 0;
    const away = new THREE.Vector2(x.at.x - item(from).at.x, x.at.z - item(from).at.z);
    if (away.lengthSq() === 0) away.set(0.3, -1);
    away.normalize();
    const wild = 0.75 + (((i * 31) % 17) / 17) * 0.5;
    animate(x, { time: still ? 0 : 0.46, delay, curve: ease.linear }, (t) => {
      x.tile.up = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) * 1.25 * wild * view.lively;
      x.tile.spinX = away.y * t * 3.4 * wild;
      x.tile.spinZ = -away.x * t * 3.4 * wild;
      x.tile.scale = 1 - ease.in(t);
    });
    setNumber(i, glyph, still ? 0 : delay + 0.12);
  }

  function mark(i, on, { proven = false, delay = 0 } = {}) {
    const x = item(i);
    if (on) {
      animate(x, { time: proven ? 0.3 : 0.2, delay, curve: ease.slam }, (t) => { x.mark = Math.max(t, 0.001); });
    } else animate(x, { from: x.mark, to: 0, time: 0.12 }, (t) => { x.mark = t; });
    if (proven) animate(x, { time: 0.22, delay: delay + 0.18 }, (t) => { x.red = t; x.proven = t; });
  }

  // Duelo: vermelha de quem joga, preta com xis branco dela. A peça dá uma
  // volta no ar e cai marcada.
  function capture(i, mine, { still = false } = {}) {
    const x = item(i);
    x.glowTo = x.liftTo = 0;
    if (still) {
      Object.assign(x, { mark: 1, red: mine ? 1 : 0, proven: mine ? 1 : 0, pale: mine ? 0 : 1 });
      return touch(x);
    }
    animate(x, { time: 0.42, curve: ease.linear }, (t) => { x.tile.up = Math.sin(t * Math.PI) * 0.9 * view.lively; x.tile.spinX = ease.out(t) * Math.PI * 2; });
    if (mine) animate(x, { time: 0.12, delay: 0.1 }, (t) => { x.red = t; });
    animate(x, { time: 0.16, delay: 0.26, curve: ease.slam }, (t) => { x.mark = Math.max(t, 0.001); x[mine ? 'proven' : 'pale'] = 1; });
    return undefined;
  }

  // Xis de mira sobre a casa sob o ponteiro.
  function aim(i) {
    frameOn('aim', i);
    if (i !== null) view.frames.aim.position.y += view.cell * 0.12;
  }

  const highlight = (list, { glow = 0, lift = 0 } = {}) => list.forEach((i) => {
    const x = item(i);
    if (x.tile.gone) return;
    x.glowTo = glow;
    x.liftTo = lift * view.lively;
    touch(x);
  });

  // Contorna tudo o que o número desta casa conta, até "within" casas de distância.
  function outline(i, { within = Infinity, ...options } = {}) {
    if (i === null || !view) return reach.hide();
    const [col, row] = view.spot(i);
    const spots = [i, ...view.board.neighbors[i]].map(view.spot).filter(([c, r]) => Math.max(Math.abs(c - col), Math.abs(r - row)) <= within);
    return reach.show(spots, { at: item(i).at.clone().setY(view.top + 0.03), cell: view.cell, ...options });
  }

  // Só a última cor pedida vale, mesmo que a anterior ainda esteja a caminho.
  function tint(i, amount, { from = item(i).plate, time = 0.18 } = {}) {
    const x = item(i);
    const tone = ++x.tone;
    animate(x, { from, to: amount, time }, (t) => { if (x.tone === tone) x.plate = t; });
  }

  // Soco na mesa: as peças pulam em onda, a partir do lado dela.
  function quake(height) {
    for (const x of view.items) {
      if (x.tile.gone || x.tile.up > 0) continue;
      const far = (x.at.z + view.size.y / 2) / view.size.y;
      animate(x, { time: 0.3, delay: far * 0.13, curve: ease.linear }, (t) => { x.tile.up = Math.sin(t * Math.PI) * height * (1 - far * 0.55) * view.lively; });
    }
  }

  // A casa sacode e fica onde estava: não vale prova.
  function nudge(i) {
    const x = item(i);
    if (!x.tile.gone) animate(x, { time: 0.36, curve: ease.linear }, (t) => { x.tile.spinZ = Math.sin(t * Math.PI * 5) * 0.2 * (1 - t); });
  }

  // E o risco de quem assinou sem provar: um enquanto ela espera a resposta, três
  // quando a casa se perde.
  const draw = (key, goal) => (i, on = true) => {
    const x = item(i);
    x[goal] = on;
    animate(x, { from: x[key], to: Number(on), time: on ? 0.14 : 0.3, delay: on ? 0.12 : 0.4, curve: on ? ease.slam : ease.in }, (t) => { if (x[goal] === on) x[key] = t; });
  };
  const scratch = draw('scratch', 'scratched');
  const nick = draw('nick', 'nicked');

  const raise = (i) => { const x = item(i); animate(x, { time: 0.35, curve: ease.back }, (t) => { x.rise = t; }); };

  // O arranjo dela: os xis pousam um de cada vez, na ordem em que ela os põe, e a
  // casa que ela diz estar livre ("free") ganha o quadrado. Quando um número não
  // aceita o arranjo ("clash"), os xis em volta dele tremem e tudo se solta junto.
  function ghost(list, { free = null, clash = null } = {}) {
    if (!view) return;
    const near = clash === null ? [] : view.board.neighbors[clash];
    const hold = clash === null ? 0 : 0.5;
    square(free, hold);
    for (const x of view.items) {
      const turn = list.indexOf(x.i);
      const to = turn < 0 || x.proven ? 0 : 1; // o que já foi provado não precisa do xis dela
      if (to === x.ghostTo) continue;
      x.ghostTo = to;
      const wave = ++x.wave;
      const still = (step) => (t) => { if (x.wave === wave) step(t); };
      if (!to && near.includes(x.i)) animate(x, { time: hold, curve: ease.linear }, still((t) => { x.shake = Math.sin(t * Math.PI * 7) * 0.3; }));
      animate(x, { from: x.ghost, to, time: 0.24, delay: to ? 0.12 + turn * 0.16 : hold, curve: to ? ease.slam : ease.in }, still((t) => { x.ghost = t; x.shake = 0; }));
    }
  }

  function square(i, hold) {
    if (i === view.free) return;
    view.free = i;
    const { free: mesh } = view.frames;
    const mine = view;
    if (i !== null) frameOn('free', i);
    tweens.run({ from: mesh.scale.x, to: i === null ? 0 : 1, time: 0.24, delay: i === null ? hold : 0.12, curve: i === null ? ease.in : ease.slam, step: (t) => { if (view === mine && view.free === i) mesh.scale.setScalar(Math.max(t, 0.0001)); }, done: () => { if (view === mine && view.free === null) mesh.visible = false; } });
  }

  // Marcas de caneta que a versão dela não conta: apagam enquanto o furo estiver aberto.
  function fade(list) {
    if (view) for (const x of view.items) x.offTo = list.includes(x.i) ? 1 : 0;
  }

  function frameOn(name, i) {
    const frame = view?.frames[name];
    if (!frame) return;
    frame.visible = i !== null;
    if (i !== null) frame.position.copy(item(i).at).setY(item(i).tile.gone ? PLATE + 0.03 : view.top + 0.05 + item(i).lift);
  }

  // Dica: moldura e sinal no meio da casa. Branca é segura, vermelha é ameaça.
  function hintOn(i, claim) {
    frameOn('hint', i);
    frameOn('threat', claim === 'threat' ? i : null);
    frameOn('safe', claim === 'safe' ? i : null);
    if (view) view.frames.hint.material.color.set(claim === 'safe' ? 0xffffff : RED);
  }

  // ---- leitura da posição ----
  const world = new THREE.Vector3();
  function cellAt(ray, isClosed) {
    if (!view) return null;
    for (const height of [view.top, PLATE]) {
      const t = (group.position.y + height - ray.origin.y) / ray.direction.y;
      if (!(t > 0)) return null;
      world.copy(ray.direction).multiplyScalar(t).add(ray.origin);
      group.worldToLocal(world);
      const col = Math.floor(world.x / view.cell + view.cols / 2);
      const row = Math.floor(world.z / view.cell + view.rows / 2);
      if (col < 0 || row < 0 || col >= view.cols || row >= view.rows) continue;
      const i = at(col, row);
      if (view.board.solid[i] && (height === PLATE || isClosed(i))) return i;
    }
    return null;
  }

  const at = (col, row) => (view.turned ? col * view.board.cols + row : row * view.board.cols + col);

  // Vizinha na direção da tela, pulando vazios (setas do teclado).
  function step(i, dx, dy) {
    let [col, row] = view.spot(i);
    for (;;) {
      col += dx;
      row += dy;
      if (col < 0 || row < 0 || col >= view.cols || row >= view.rows) return i;
      if (view.board.solid[at(col, row)]) return at(col, row);
    }
  }

  // Ponto do mundo sobre uma casa, na altura pedida.
  const pointOn = (i, height = 0) => group.localToWorld(item(i).at.clone().setY(height));
  const pointAbove = (i, extra = 0) => pointOn(i, view.top + extra * view.lively);

  // Repõe tudo de uma vez, sem animação (retomar, refazer).
  function show(state) {
    for (const x of view.items) {
      Object.assign(x, { glow: 0, glowTo: 0, red: 0, lift: 0, liftTo: 0, mark: 0, proven: 0, pale: 0, number: 0, ghost: 0, ghostTo: 0, shake: 0, off: 0, offTo: 0, scratch: 0, scratched: null, nick: 0, nicked: null, plate: 0, rise: 0, wave: x.wave + 1, tone: x.tone + 1 });
      Object.assign(x.tile, { up: 0, scale: 1, spinX: 0, spinZ: 0, gone: false });
      state?.(x.i, { open: (glyph) => { x.tile.gone = true; x.tile.scale = 0; view.numbers.geometry.getAttribute('glyph').setX(x.k, glyph); x.number = glyph ? 1 : 0; }, mark: (proven) => { x.mark = 1; x.red = x.proven = proven ? 1 : 0; }, scratch: () => { x.scratch = 1; }, nick: () => { x.nick = 1; } });
      touch(x);
    }
    view.numbers.geometry.getAttribute('glyph').needsUpdate = true;
    refresh();
  }

  // Entrada: as peças caem na mesa em diagonal.
  function deal() {
    for (const x of view.items) {
      if (x.tile.gone) continue;
      const [col, row] = view.spot(x.i);
      const wait = (col + row) * (0.5 / (view.cols + view.rows)) + Math.abs(x.turn) * 0.08;
      x.tile.up = 6;
      x.tile.scale = 0;
      animate(x, { time: 0.38, delay: wait, curve: ease.slam }, (t) => { x.tile.up = (1 - t) * 5; x.tile.scale = Math.min(1, t * 3); });
    }
  }

  return { group, build, dispose, update, open, mark, capture, aim, highlight, outline, tint, raise, nudge, quake, scratch, nick, ghost, fade, cellAt, step, pointOn, pointAbove, show, deal, setNumber, frameOn, hintOn, get size() { return view?.size; }, get top() { return view?.top; }, get cell() { return view?.cell; }, get board() { return view?.board; } };
}

// ---- Números ----

// cross: na torre o número olha em linha, e quatro setas em volta dele dizem para onde.
function numberMaterial(cross) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    defines: cross ? { CROSS: '' } : {},
    uniforms: { uMap: { value: glyphTexture() }, uLantern: shared.uLantern, uLanternOn: shared.uLanternOn, uHide: shared.uHide },
    vertexShader: /* glsl */ `
      attribute float glyph;
      varying vec2 vUv;
      varying vec2 vPlate;
      varying float vDigit;
      varying vec3 vWorld;
      void main() {
        vUv = vec2((uv.x + glyph) / ${GLYPHS.toFixed(1)}, uv.y);
        vPlate = uv - 0.5;
        vDigit = step(0.5, glyph) * step(glyph, 8.5);
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uHide;
      ${LANTERN}
      varying vec2 vUv;
      varying vec2 vPlate;
      varying float vDigit;
      varying vec3 vWorld;
      void main() {
        vec4 c = texture2D(uMap, vUv);
        #ifdef CROSS
          vec2 q = abs(vPlate);
          float along = max(q.x, q.y);
          float arrow = min(along - 0.41, 0.495 - along - min(q.x, q.y) * 0.8);
          float soft = fwidth(along) * 0.6;
          c = mix(c, vec4(vec3(0.12), 1.0), smoothstep(-soft, soft, arrow) * vDigit);
        #endif
        float dark = unlit(vWorld);
        c.a *= 1.0 - dark * uHide;
        c.rgb *= 1.0 - dark * 0.85; // onde o escuro não esconde, a tinta escurece junto com a casa
        if (c.a < 0.01) discard;
        gl_FragColor = vec4(c.rgb, c.a);
        #include <colorspace_fragment>
      }`,
  });
}

export { FEATHER };
