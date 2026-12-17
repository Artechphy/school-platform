#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rp1Dir } from './build-inputs.mjs';

const zeeDir = process.argv[2];
if (!zeeDir) throw new Error('Usage: node test-font-measurement.mjs <zee-rp>');
const scripts = path.resolve(zeeDir, 'scripts');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'zee-font-check-'));
const python = process.env.ZEE_PYTHON || 'python3';
const proto = path.join(scripts, 'proto.mjs');
const probe = [
  'import PIL',
  'from proto_engine.fonts import load_font',
  'from PIL import ImageFont',
  'font = load_font(14)',
  'face = getattr(font, "path", None)',
  'print("Pillow", PIL.__version__, "font:", face if isinstance(face, str) else "<Pillow bundled default>")',
  'if getattr(font, "path", None) and not isinstance(font.path, str): assert type(font) is type(ImageFont.load_default())',
].join('\n');

try {
  fs.writeFileSync(path.join(temp, 'sitecustomize.py'), `import os
original_exists = os.path.exists
def exists(filename):
    if isinstance(filename, (str, bytes, os.PathLike)) and os.fsdecode(filename).startswith('/System/Library/'):
        return False
    return original_exists(filename)
os.path.exists = exists
`);
  for (const fallback of [false, true]) {
    const env = {
      ...process.env,
      PYTHONDONTWRITEBYTECODE: '1',
      ZEE_PYTHON: python,
      PYTHONPATH: [fallback && temp, scripts, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
    };
    const font = spawnSync(python, ['-c', probe], { env, encoding: 'utf8' });
    if (font.status !== 0 || !font.stdout.includes(fallback ? 'Pillow bundled default' : '/System/Library/')) {
      throw new Error(`Font probe did not exercise the requested measurement path: ${font.stdout} ${font.stderr}`);
    }
    console.log(`${fallback ? 'fallback' : 'macOS'}: ${font.stdout.trim()}`);
    for (const bundle of ['s0-probe', 'xiaoju-all']) {
      const spec = path.join(rp1Dir, `${bundle}.rp1.json`);
      const result = spawnSync(process.execPath, [proto, 'check', '--spec', spec], {
        env, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
      });
      const checked = JSON.parse(result.stdout);
      console.log(JSON.stringify({ bundle, exit: result.status, diagnostics: checked.diagnostics }));
      if (result.status !== 0 || !checked.ok || checked.diagnostics?.length !== 0) process.exitCode = 1;
    }
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
