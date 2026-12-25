// Controla o jogo num navegador real, lendo o estado pela própria página.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { PORT, serve } from './serve.mjs';

// Usa o servidor que já estiver no ar; se não houver, sobe um só para os testes.
let online = null;
const goOnline = () => (online ??= serve().then((server) => server.unref(), (error) => { if (error.code !== 'EADDRINUSE') throw error; }));

export async function openGame({ width = 1280, height = 720, scale = 1, touch = false, motion = 'no-preference', storage = null, seed = 7, clock = false, noWebGL = false, late = 0, probe = '', url = `http://127.0.0.1:${PORT}/site/` } = {}) {
  await goOnline();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, reducedMotion: motion });
  await context.addInitScript((s) => {
    let a = s >>> 0;
    Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, seed);
  if (storage) await context.addInitScript((data) => { if (!sessionStorage.getItem('semeado')) { sessionStorage.setItem('semeado', '1'); for (const [k, v] of Object.entries(data)) localStorage.setItem(k, JSON.stringify(v)); } }, storage);
  if (noWebGL) await context.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); }; });
  // late: o primeiro quadro chega com hora anterior ao início, como quando a placa de vídeo segura a página
  if (late) await context.addInitScript((ms) => {
    const real = window.requestAnimationFrame.bind(window);
    let first = true;
    window.requestAnimationFrame = (cb) => real((t) => { const old = first && cb.name === 'frame'; if (old) first = false; cb(old ? t - ms : t); });
  }, late);
  const page = await context.newPage();
  if (clock) await page.clock.install();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text())) problems.push(`[console.${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[erro] ${e.stack}`));
  // só nos testes: deixa a partida e o mundo ao alcance do roteiro
  await page.route('**/js/main.js', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace('const app = createApp(world);', 'const app = createApp(world); globalThis.jogo = { app, world }; ' + probe);
    await route.fulfill({ response, body });
  });
  await page.goto(url);
  await page.waitForSelector('.title, #capa[data-state="erro"]', { timeout: 60000 });
  return {
    browser, context, page, problems,
    // avança o mundo sem esperar o relógio real (o desenho por software é lento)
    run: (seconds) => page.evaluate((s) => { for (let t = 0; t < s; t += 1 / 30) jogo.world.advance(1 / 30); jogo.world.draw(); }, seconds),
    spot: (i) => page.evaluate((k) => { jogo.world.advance(0); return jogo.world.project(k, 0.25); }, i),
    async click(i, options) { const p = await page.evaluate((k) => jogo.world.project(k, 0.25), i); await page.mouse.click(p.x, p.y, options); },
    ui: () => page.evaluate(() => { const { run, ...rest } = jogo.app.ui.get(); return { ...rest, status: run?.state.game?.status ?? run?.state.status, kind: run?.kind, ended: run?.ended ?? null }; }),
    shot: (name, options = {}) => page.screenshot({ path: join(tmpdir(), `${name}.png`), ...options }),
    wait: (ms) => page.waitForTimeout(ms),
    close: () => browser.close(),
  };
}
