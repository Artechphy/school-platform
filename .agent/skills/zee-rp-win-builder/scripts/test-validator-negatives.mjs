#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT_DIR } from '../../../../checks/lib/meta.mjs';
import { rp1Dir } from './build-inputs.mjs';

const scripts = path.dirname(fileURLToPath(import.meta.url));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'zee-validator-'));
const bundleNames = ['s0-probe', 'xiaoju-mobile', 'xiaoju-admin', 'xiaoju-all'];
const fullFile = path.join(temp, 'xiaoju-all.rp1.json');
const fullOriginal = fs.readFileSync(path.join(rp1Dir, 'xiaoju-all.rp1.json'), 'utf8');

function run(script, args) {
  const result = spawnSync(process.execPath, [path.join(scripts, script), ...args], {
    encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  return result;
}

function walk(node, fn) {
  fn(node);
  node.children?.forEach((child) => walk(child, fn));
  node.states?.forEach((state) => walk(state.root, fn));
}

function mutate(change) {
  const spec = JSON.parse(fullOriginal);
  change(spec);
  fs.writeFileSync(fullFile, JSON.stringify(spec));
}

function expectReject(name, reason, extra = []) {
  const result = run('preview-rp-ir.mjs', [`--rp1-dir=${temp}`, ...extra]);
  assert.notEqual(result.status, 0, name);
  const report = JSON.parse(result.stdout);
  const messages = report.bundles.flatMap(({ local, zeeRpCheck }) => [
    ...local.errors, ...(zeeRpCheck?.reason ? [zeeRpCheck.reason] : []),
  ]);
  assert(messages.some((message) => message.includes(reason)), `${name}: ${messages.join('; ')}`);
  console.log(`PASS ${name} — rejected (exit ${result.status}) with ${messages.find((message) => message.includes(reason))}`);
}

try {
  for (const name of bundleNames) fs.copyFileSync(path.join(rp1Dir, `${name}.rp1.json`), path.join(temp, `${name}.rp1.json`));
  fs.copyFileSync(path.join(rp1Dir, 'build-meta.json'), path.join(temp, 'build-meta.json'));
  fs.symlinkSync(path.join(rp1Dir, 'assets'), path.join(temp, 'assets'), 'junction');
  const base = run('preview-rp-ir.mjs', [`--rp1-dir=${temp}`]);
  assert.equal(base.status, 0, base.stderr || base.stdout);
  console.log('PASS baseline — unmodified full bundle accepted');

  mutate((spec) => {
    for (const page of spec.pages) {
      delete page.on;
      walk(page.root, (node) => delete node.on);
    }
  });
  expectReject('remove all events', 'observable_coverage:0/72');

  mutate((spec) => {
    const page = spec.pages.find(({ id }) => id === 'm_auth_verify');
    delete page.on;
    for (const widget of page.root.children) {
      if (widget.name === '查看已审核身份') delete widget.on;
    }
  });
  expectReject('one canonical state loses its incoming edges', 'unreachable_state:m_auth_verify:page_states:st_verified');

  for (const [type, reason] of [['link', 'broken_link:'], ['set-text', 'missing_text_target:']]) {
    mutate((spec) => {
      const page = spec.pages.find(({ id }) => id === 'm_login');
      page.on.load.cases[0].actions.push(type === 'link'
        ? { type, page: 'missing_page' }
        : { type, target: { ref: 'missing_widget' }, text: '测试' });
    });
    expectReject(`dangling ${type} in page load case`, reason);
  }

  fs.writeFileSync(fullFile, fullOriginal);
  const probe = path.join(temp, 's0-probe.rp1.json');
  fs.renameSync(probe, `${probe}.hidden`);
  expectReject('missing mandatory bundle', 'missing_bundle:s0-probe');
  fs.renameSync(`${probe}.hidden`, probe);
  expectReject('invalid zee-rp path fails closed', 'proto.mjs not found', ['--zee-rp', path.join(temp, 'missing')]);

  const ir = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'handoff', 'rp-ir.json'), 'utf8'));
  const stale = path.join(temp, 'stale.json');
  fs.writeFileSync(stale, JSON.stringify({ ...ir, dist_hash: '0'.repeat(64) }));
  const invalid = run('compile-rp1.mjs', [`--ir=${stale}`, `--out-dir=${temp}`]);
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /Stale IR: dist_hash/);
  console.log('PASS stale dist_hash — rejected (nonzero exit)');

  ir.slice = 'S0';
  ir.pages = ir.pages.filter((page) => page.slice === 'S0');
  const slice = path.join(temp, 'slice.json');
  fs.writeFileSync(slice, JSON.stringify(ir));
  const sliceDir = path.join(temp, 'slice-output');
  const standalone = run('compile-rp1.mjs', [`--ir=${slice}`, `--out-dir=${sliceDir}`]);
  assert.equal(standalone.status, 0, standalone.stderr);
  assert.deepEqual(fs.readdirSync(sliceDir).filter((name) => name.endsWith('.rp1.json')), ['s0-probe.rp1.json']);
  const sliceMeta = JSON.parse(fs.readFileSync(path.join(sliceDir, 'build-meta.json')));
  assert.equal(sliceMeta.slice, 'S0');
  assert.equal(sliceMeta.full_denominator, 72);
  const forged = run('compile-rp1.mjs', [`--ir=${slice}`, `--out-dir=${temp}`, '--bundle=xiaoju-all']);
  assert.notEqual(forged.status, 0);
  assert.match(forged.stderr, /Slice S0 cannot produce xiaoju-all/);
  assert.equal(fs.readFileSync(fullFile, 'utf8'), fullOriginal);
  console.log('PASS slice requests full bundle — rejected (nonzero exit), full bytes unchanged');

  ir.slice = 'ALL';
  fs.writeFileSync(slice, JSON.stringify(ir));
  const mislabeled = run('compile-rp1.mjs', [`--ir=${slice}`, `--out-dir=${temp}`]);
  assert.notEqual(mislabeled.status, 0);
  assert.match(mislabeled.stderr, /page set does not match/);
  assert.equal(fs.readFileSync(fullFile, 'utf8'), fullOriginal);
  console.log('PASS mislabeled partial IR — rejected (nonzero exit), full bytes unchanged');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
