// Capture Upfall's four screenshots from real headless Chrome.
// Node 22+, standard library only (it speaks the Chrome DevTools Protocol over
// the built-in WebSocket). Usage:
//   node tools/shoot.mjs [--base http://127.0.0.1:8080] [--out screenshots]
// It starts game/ on a local port when --base is not given, stages each scene
// from shots.json, waits for window.__shotReady, and fails on any console error
// or on any JPEG over 256 KiB.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '..');
const args = process.argv.slice(2);
const argOf = (name, fallback = null) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};

const outDir = resolve(root, argOf('--out', 'screenshots'));
const shotsFile = resolve(root, argOf('--shots', 'shots.json'));
const seed = argOf('--seed', '7');
const baseArg = argOf('--base', null);
const MAX_BYTES = 256 * 1024;
const WIDTH = 1280;
const HEIGHT = 800;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function startStaticServer(port) {
  const gameRoot = resolve(root, 'game');
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = resolve(join(gameRoot, pathname));
      if (file !== gameRoot && !file.startsWith(gameRoot + sep)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      const body = readFileSync(file);
      res.writeHead(200, {
        'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'content-length': body.length,
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolvePromise(server));
  });
}

function findChrome() {
  const fromEnv = process.env.CHROME_PATH || process.env.CHROME_BIN;
  const candidates = [
    fromEnv,
    join(process.env.HOME || '', '.cache/ms-playwright/chromium-1148/chrome-linux/chrome'),
    join(process.env.HOME || '', '.cache/ms-playwright/chromium-1255/chrome-linux/chrome'),
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

async function waitForPortFile(profileDir, timeoutMs = 15000) {
  const file = join(profileDir, 'DevToolsActivePort');
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (existsSync(file)) {
      const [port] = readFileSync(file, 'utf8').trim().split('\n');
      if (port) return Number(port);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Chrome did not open a DevTools port');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(typeof event.data === 'string' ? event.data : event.data.toString());
      if (msg.id) {
        const pending = this.pending.get(msg.id);
        if (!pending) return;
        this.pending.delete(msg.id);
        if (msg.error) pending.reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else pending.resolve(msg.result);
        return;
      }
      const list = this.listeners.get(msg.method);
      if (list) for (const fn of list) fn(msg.params);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(payload);
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
}

function jpegSize(buffer) {
  let i = 2;
  while (i + 9 < buffer.length) {
    if (buffer[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buffer[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: buffer.readUInt16BE(i + 5), width: buffer.readUInt16BE(i + 7) };
    }
    const length = buffer.readUInt16BE(i + 2);
    i += 2 + length;
  }
  return null;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const chromePath = findChrome();
  if (!chromePath) throw new Error('no Chrome/Chromium found; set CHROME_PATH');
  const shots = JSON.parse(readFileSync(shotsFile, 'utf8'));
  if (!Array.isArray(shots) || shots.length < 3 || shots.length > 4) {
    throw new Error(`shots.json must name 3 or 4 screenshots, got ${shots?.length}`);
  }
  mkdirSync(outDir, { recursive: true });

  let server = null;
  let base = baseArg;
  const port = 8137;
  if (!base) {
    server = await startStaticServer(port);
    base = `http://127.0.0.1:${port}`;
  }

  const profileDir = join(tmpdir(), `upfall-shoot-${process.pid}-${Date.now()}`);
  mkdirSync(profileDir, { recursive: true });
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-extensions',
    '--disable-sync',
    '--hide-scrollbars',
    '--mute-audio',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--window-size=1280,800',
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-port=0',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let chromeErr = '';
  chrome.stderr.on('data', (d) => {
    chromeErr += d.toString();
    if (chromeErr.length > 20000) chromeErr = chromeErr.slice(-20000);
  });

  let ws = null;
  try {
    const debugPort = await waitForPortFile(profileDir);
    const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    let page = list.find((t) => t.type === 'page');
    if (!page) {
      page = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json();
    }
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    const cdp = new Cdp(ws);

    const errors = [];
    cdp.on('Runtime.exceptionThrown', (p) => {
      errors.push(p?.exceptionDetails?.exception?.description || p?.exceptionDetails?.text || 'page exception');
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p?.type === 'error' || p?.type === 'assert') {
        const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        errors.push(text || `console.${p.type}`);
      }
    });
    cdp.on('Log.entryAdded', (p) => {
      if (p?.entry?.level === 'error') errors.push(p.entry.text || 'log error');
    });

    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false,
    });

    for (const shot of shots) {
      errors.length = 0;
      const query = shot.query ?? `?shot=${shot.name}&seed=${seed}`;
      const url = `${base}/${query.startsWith('?') ? query : `?${query}`}`;
      await cdp.send('Page.navigate', { url });
      const start = Date.now();
      let ready = false;
      while (Date.now() - start < 30000) {
        await sleep(150);
        const result = await cdp.send('Runtime.evaluate', {
          expression: 'window.__shotReady === true',
          returnByValue: true,
        }).catch(() => null);
        if (result?.result?.value === true) {
          ready = true;
          break;
        }
      }
      if (!ready) {
        const stateDump = await cdp.send('Runtime.evaluate', {
          expression: 'JSON.stringify({ready: window.__shotReady, url: location.href, canvases: document.querySelectorAll("canvas").length, title: document.title})',
          returnByValue: true,
        }).catch(() => null);
        throw new Error(`${shot.name}: window.__shotReady never became true\nstate: ${stateDump?.result?.value}\nconsole: ${errors.join('\n') || '(none)'}`);
      }
      await cdp.send('Runtime.evaluate', {
        expression: 'document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true',
        awaitPromise: true,
        returnByValue: true,
      }).catch(() => null);
      await sleep(500);

      const shotErrors = errors.slice();
      if (shotErrors.length) {
        throw new Error(`${shot.name}: console errors:\n${shotErrors.join('\n')}`);
      }

      let data = null;
      let quality = 86;
      for (const q of [86, 80, 72, 64]) {
        quality = q;
        const result = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: q,
          fromSurface: true,
          captureBeyondViewport: false,
        });
        data = Buffer.from(result.data, 'base64');
        if (data.length <= MAX_BYTES) break;
      }
      if (data.length > MAX_BYTES) {
        throw new Error(`${shot.name}: JPEG is ${(data.length / 1024).toFixed(1)} KiB, over 256 KiB at quality ${quality}`);
      }
      if (data.length < 8000) throw new Error(`${shot.name}: JPEG is only ${data.length} bytes; the render is probably blank`);
      const size = jpegSize(data);
      if (!size || size.width < 640 || size.height < 480) {
        throw new Error(`${shot.name}: unexpected JPEG dimensions ${size ? `${size.width}x${size.height}` : 'unknown'}`);
      }
      const file = join(outDir, shot.name);
      writeFileSync(file, data);
      console.log(`${shot.name}: ${size.width}x${size.height}, ${(data.length / 1024).toFixed(1)} KiB, quality ${quality}`);
    }

    if (errors.length) throw new Error(`console errors:\n${errors.join('\n')}`);
  } finally {
    try { ws?.close(); } catch { /* ignore */ }
    chrome.kill('SIGTERM');
    await sleep(300);
    try { chrome.kill('SIGKILL'); } catch { /* ignore */ }
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
    if (server) await new Promise((r) => server.close(r));
  }
}

main().catch((err) => {
  console.error(`shoot failed: ${err.message}`);
  process.exit(1);
});
