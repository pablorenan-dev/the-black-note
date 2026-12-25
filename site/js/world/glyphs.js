// Números do tabuleiro desenhados numa textura só. O peso cresce com o valor:
// dá para distinguir 1, 2 e 3 de longe, sem depender de cor.
import * as THREE from '../../vendor/three.module.min.js';

export const FEATHER = 9; // no lugar do número que o corvo levou
export const GLYPHS = 10;
const SIZE = 192;

const STYLE = [
  null,
  { color: '#6c6c6c', weight: 640 },
  { color: '#2e2e2e', weight: 760 },
  { color: '#000000', weight: 900 },
  { color: '#000000', weight: 900, bar: 1 },
  { color: '#000000', weight: 900, bar: 2 },
  { color: '#000000', weight: 900, bar: 3 },
  { color: '#000000', weight: 900, bar: 3 },
  { color: '#000000', weight: 900, bar: 3 },
];

let texture = null;

export function glyphTexture() {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * GLYPHS;
  canvas.height = SIZE;
  const g = canvas.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  STYLE.forEach((style, n) => {
    if (!style) return;
    const x = SIZE * (n + 0.5);
    g.fillStyle = style.color;
    g.font = `${style.weight} ${SIZE * 0.72}px Archivo, "Arial Black", sans-serif`;
    // a mesa é vista de lado: o algarismo nasce mais alto e estreito
    g.save();
    g.translate(x, SIZE * 0.77);
    g.scale(0.84, 1.18);
    g.fillText(String(n), 0, 0);
    g.restore();
    for (let k = 0; k < (style.bar ?? 0); k++) g.fillRect(x - SIZE * 0.17 + (k - (style.bar - 1) / 2) * SIZE * 0.13 + SIZE * 0.125, SIZE * 0.85, SIZE * 0.09, SIZE * 0.055);
  });
  drawFeather(g, SIZE * (FEATHER + 0.5), SIZE / 2, SIZE * 0.36);
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

function drawFeather(g, x, y, r) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.75);
  g.fillStyle = '#000';
  g.beginPath();
  g.moveTo(r * 1.12, 0);
  g.bezierCurveTo(r * 0.7, -r * 0.42, -r * 0.35, -r * 0.4, -r * 0.7, -r * 0.05);
  g.lineTo(-r * 1.15, r * 0.05);
  g.lineTo(-r * 0.7, r * 0.08);
  g.bezierCurveTo(-r * 0.3, r * 0.38, r * 0.6, r * 0.36, r * 1.12, 0);
  g.fill();
  g.strokeStyle = '#fff';
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.moveTo(-r * 0.9, r * 0.02);
  g.quadraticCurveTo(0, -r * 0.05, r * 0.95, 0);
  for (const [a, b, c, d] of [[-0.2, 0.03, -0.42, 0.36], [0.35, 0, 0.2, -0.38], [0.5, 0.02, 0.36, 0.32]]) {
    g.moveTo(r * a, r * b);
    g.lineTo(r * c, r * d);
  }
  g.stroke();
  g.restore();
}
