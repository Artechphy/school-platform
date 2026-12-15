import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, computeBuildId, computeSpecRev } from '../../../../checks/lib/meta.mjs';

export const distDir = path.join(ROOT_DIR, 'app', 'dist');
export const rp1Dir = path.join(ROOT_DIR, 'handoff', 'rp1');
export const zeeCommit = '2065bd043074af9d1311327c80197f13ccaa8911';

export function currentBinding() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) throw new Error('Missing app/dist/index.html');
  const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(file);
    if (!entry.isFile()) throw new Error(`Unsupported dist entry: ${file}`);
    return [file];
  });
  const hash = crypto.createHash('sha256');
  for (const file of files(distDir).sort()) {
    const bytes = fs.readFileSync(file);
    hash.update(`${path.relative(distDir, file).split(path.sep).join('/')}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return {
    build_id: computeBuildId(),
    spec_rev: computeSpecRev(),
    dist_hash: hash.digest('hex'),
  };
}

export function assertBinding(ir) {
  for (const [key, expected] of Object.entries(currentBinding())) {
    if (ir[key] !== expected) {
      throw new Error(`Stale IR: ${key} expected ${expected}, got ${ir[key]}. Run extract-rp-ir.mjs.`);
    }
  }
}

export function matchesIds(actual, expected) {
  return actual.length === expected.length && new Set(actual).size === actual.length
    && expected.every((id) => actual.includes(id));
}
