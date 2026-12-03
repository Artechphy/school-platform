import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '../..');

export const SLICE_ORDER = ['S0', 'S1', 'S2', 'S3', 'S4'];

export function getCumulativePages(iaRoutes, targetSlice = 'ALL') {
  if (!targetSlice || targetSlice === 'ALL') {
    return iaRoutes.pages;
  }
  const idx = SLICE_ORDER.indexOf(targetSlice);
  if (idx === -1) {
    throw new Error(`Unknown slice "${targetSlice}"; expected one of ${SLICE_ORDER.join(', ')} or ALL`);
  }
  const allowed = new Set(SLICE_ORDER.slice(0, idx + 1));
  return iaRoutes.pages.filter((p) => allowed.has(p.slice));
}

export function loadSpecs() {
  const iaRoutes = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'specs', 'ia-routes.json'), 'utf8'),
  );
  const designTokens = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'specs', 'design-tokens.json'), 'utf8'),
  );
  const flows = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'specs', 'flows.json'), 'utf8'),
  );
  return { iaRoutes, designTokens, flows };
}

function collectFiles(targetPath) {
  if (!fs.existsSync(targetPath)) return [];
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) return [targetPath];
  const entries = fs.readdirSync(targetPath, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.DS_Store') {
      continue;
    }
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

export function computeSpecRev() {
  const specFiles = collectFiles(path.join(ROOT_DIR, 'specs'))
    .filter((f) => f.endsWith('.json'))
    .sort();
  const hash = crypto.createHash('sha256');
  for (const file of specFiles) {
    hash.update(path.relative(ROOT_DIR, file).split(path.sep).join('/'));
    hash.update('\0');
    hash.update(fs.readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

export function computeBuildId() {
  const targets = [
    path.join(ROOT_DIR, 'app', 'src'),
    path.join(ROOT_DIR, 'app', 'public'),
    path.join(ROOT_DIR, 'app', 'index.html'),
    path.join(ROOT_DIR, 'app', 'package.json'),
    path.join(ROOT_DIR, 'app', 'vite.config.ts'),
    path.join(ROOT_DIR, 'specs'),
    path.join(ROOT_DIR, 'scripts', 'sync-tokens.mjs'),
  ];

  const allFiles = targets.flatMap((t) => collectFiles(t)).sort();
  const hash = crypto.createHash('sha256');
  for (const file of allFiles) {
    hash.update(path.relative(ROOT_DIR, file).split(path.sep).join('/'));
    hash.update('\0');
    hash.update(fs.readFileSync(file));
    hash.update('\0');
  }
  const digest = hash.digest('hex').slice(0, 12);
  return `build-${digest}`;
}

export function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24) {
    throw new Error(`Invalid PNG file (too small): ${filePath}`);
  }
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') {
    throw new Error(`Invalid PNG signature in ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

export function isSafeRelativePosixPath(p) {
  if (!p || typeof p !== 'string') return false;
  if (p.startsWith('/')) return false;
  if (p.includes('\\')) return false;
  if (/^(https?:|file:|data:)/i.test(p)) return false;
  const parts = p.split('/');
  if (parts.some((seg) => seg === '..' || seg === '')) return false;
  return true;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
};

export async function startDistServer(distDir) {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`Missing built app at ${distDir}; run pnpm --dir app build first.`);
  }
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
    let filePath = path.join(distDir, relPath);

    if (!relPath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export async function launchChrome() {
  const chromeApp = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  try {
    return await chromium.launch({ channel: 'chrome', headless: true });
  } catch {
    if (fs.existsSync(chromeApp)) {
      return await chromium.launch({ executablePath: chromeApp, headless: true });
    }
    return await chromium.launch({ headless: true });
  }
}
