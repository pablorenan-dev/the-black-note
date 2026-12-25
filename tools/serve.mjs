// Servidor local do jogo, sem dependências: node tools/serve.mjs [porta]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PORT = 4174;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

// O arquivo de um endereço, só se estiver dentro da pasta do projeto.
function fileOf(url) {
  const { pathname } = new URL(url, 'http://localhost');
  const file = join(ROOT, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : '');
  if (!file.startsWith(ROOT)) throw new Error('fora da pasta');
  return file;
}

export function serve(port = PORT) {
  const server = createServer(async (req, res) => {
    if (req.url === '/') return res.writeHead(302, { location: '/site/' }).end();
    try {
      const file = fileOf(req.url);
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      return res.end(body);
    } catch {
      return res.writeHead(404).end();
    }
  });
  return new Promise((done, fail) => { server.once('error', fail).listen(port, '127.0.0.1', () => done(server)); });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || PORT;
  try {
    await serve(port);
    console.log(`The Black Note em http://127.0.0.1:${port}/site/ (Ctrl+C para parar)`);
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`A porta ${port} já está em uso. Escolha outra: node tools/serve.mjs ${port + 1}`);
    process.exitCode = 1;
  }
}
