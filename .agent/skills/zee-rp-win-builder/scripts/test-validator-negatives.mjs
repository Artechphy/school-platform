#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT_DIR, loadSpecs } from '../../../../checks/lib/meta.mjs';
import { rp1Dir } from './build-inputs.mjs';
import { auditBundle } from './validate-rp1.mjs';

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

const { iaRoutes } = loadSpecs();
function walk(node, fn) {
  fn(node);
  node.children?.forEach((child) => walk(child, fn));
  node.states?.forEach((state) => walk(state.root, fn));
  if (node.template) walk(node.template, fn);
}
const pageOf = (spec, id) => spec.pages.find((p) => p.id === id);
const casesOf = (event) => (Array.isArray(event) ? [{ actions: event }] : event?.cases || []);
/** 某页（含页面载入）的全部事件。 */
function eventsOf(page) {
  const out = Object.keys(page.on || {}).map((k) => ({ owner: page, key: k }));
  walk(page.root, (n) => Object.keys(n.on || {}).forEach((k) => out.push({ owner: n, key: k })));
  return out;
}
const byInteraction = (spec, id) => spec.pages.flatMap(eventsOf).filter((e) => e.owner.name?.split(' | ')[0] === id);
const nodeOf = (page, id) => { let hit; walk(page.root, (n) => { if (n.id === id) hit ||= n; }); return hit; };

/** 改坏一处 → 门禁必须指出这一处。直接调用门禁函数，一份规格约 0.1 秒。 */
function expectAudit(name, reason, change) {
  const spec = JSON.parse(fullOriginal);
  change(spec);
  const report = auditBundle(spec, fullFile, iaRoutes);
  // 覆盖率阈值允许个别缺口，所以单个交互失效时查清单，不看总结论。
  const single = reason.startsWith('not_observable:');
  const hit = single ? (report.not_observable.includes(reason.slice(15)) && reason) : report.errors.find((e) => e.includes(reason));
  assert(hit && (single || !report.ok), `${name}: 期望 ${reason}，实际 ${report.errors.slice(0, 5).join('; ')}`);
  console.log(`PASS ${name} — ${hit}`);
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

  // ---- 真交互
  expectAudit('删掉全部事件', 'observable_coverage:', (spec) => spec.pages.forEach((p) => eventsOf(p).forEach((e) => delete e.owner.on)));
  const toastOnly = [{ type: 'set-text', target: { ref: 'rp_feedback' }, text: '操作成功' }, { type: 'show', target: { ref: 'rp_feedback' } }];
  for (const id of ['m-pts-redeem-coupon', 'm-org-cancel-activity', 'adm-ann-publish', 'm-msg-read']) {
    expectAudit(`${id} 只剩轻提示`, `not_observable:${id}`, (spec) => byInteraction(spec, id).forEach((e) => { e.owner.on[e.key] = toastOnly; }));
  }
  expectAudit('私信发送漏查封禁', 'missing_ban_guard:m-chat-send', (spec) => byInteraction(spec, 'm-chat-send').forEach((e) => {
    e.owner.on[e.key] = { cases: casesOf(e.owner.on[e.key]).filter((c) => !JSON.stringify(c.when || '').includes('user_banned')) };
  }));
  for (const id of ['m-ticket-refund', 'adm-usr-ban']) {
    expectAudit(`${id} 不弹确认直接执行`, `missing_confirm:${id}`, (spec) => byInteraction(spec, id).forEach((e) => {
      casesOf(e.owner.on[e.key]).forEach((c) => { const keep = c.actions.filter((a) => !(a.type === 'show' && a.target.ref === 'page_overlay')); c.actions.splice(0, c.actions.length, ...keep); });
    }));
  }
  expectAudit('四个封禁按钮里有一个直接执行', 'missing_confirm:adm-usr-ban', (spec) => {
    const e = byInteraction(spec, 'adm-usr-ban').find((x) => x.owner.name.includes('封禁账号'));
    e.owner.on[e.key] = [{ type: 'set-variable', variable: 'ban_a', value: 1 }];
  });

  // ---- 中继器
  for (const [page, id] of [['m_home', 'home_activities'], ['admin_activities', 'admin_activities'], ['admin_orders', 'admin_orders'], ['admin_announcements', 'admin_announcements']]) {
    expectAudit(`${page} 的中继器换成普通容器`, `missing_native_repeater:${page}`, (spec) => { const n = nodeOf(pageOf(spec, page), id); n.type = 'box'; n.children = [n.template]; delete n.template; });
  }
  expectAudit('订单表每页行数不对', 'wrong_page_size:admin_orders', (spec) => { nodeOf(pageOf(spec, 'admin_orders'), 'admin_orders').pageSize = 10; });
  expectAudit('首页列表丢了排序动作', 'repeater_action_missing:m_home:data-sort', (spec) => eventsOf(pageOf(spec, 'm_home')).forEach((e) => casesOf(e.owner.on[e.key]).forEach((c) => { const keep = c.actions.filter((a) => a.type !== 'data-sort'); c.actions.splice(0, c.actions.length, ...keep); })));

  // ---- 结构
  expectAudit('规范画面走不到', 'unreachable_state:m_auth_verify:page_states:st_verified', (spec) => eventsOf(pageOf(spec, 'm_auth_verify')).forEach((e) => casesOf(e.owner.on[e.key]).forEach((c) => { const keep = c.actions.filter((a) => a.state !== 'st_verified'); c.actions.splice(0, c.actions.length, ...keep); })));
  for (const [type, reason, action] of [
    ['link', 'broken_link:', { type: 'link', page: 'missing_page' }],
    ['set-text', 'missing_text_target:', { type: 'set-text', target: { ref: 'missing_widget' }, text: '测试' }],
    ['set-variable', 'missing_variable:', { type: 'set-variable', variable: 'no_such_variable', value: 1 }],
  ]) expectAudit(`页面载入里悬空的 ${type}`, reason, (spec) => casesOf(pageOf(spec, 'm_login').on.load)[0].actions.push(action));

  expectAudit('给多行文本框写文字（原生写入器不支持）', 'missing_text_target:', (spec) => casesOf(pageOf(spec, 'admin_announcements').on.load)[0].actions.push({ type: 'set-text', target: { ref: 'inp_3' }, text: '测试' }));

  // ---- 主画面干净
  expectAudit('主画面露出交互编号', 'debug_code_visible:m_home', (spec) => { const root = pageOf(spec, 'm_home').root; root.children.push({ ...nodeOf(pageOf(spec, 'm_home'), 'rp_feedback'), id: 'leak', visible: true, text: 'm-home-open-detail' }); });
  expectAudit('轻提示回到顶部', 'toast_not_floating:m_home', (spec) => { nodeOf(pageOf(spec, 'm_home'), 'rp_feedback').y = 8; });
  expectAudit('评审说明压进主画面', 'note_inside_viewport:m_login', (spec) => { nodeOf(pageOf(spec, 'm_login'), 'review_note').x = 300; });
  expectAudit('画布又变成长页', 'wrong_canvas_height:m_home', (spec) => { pageOf(spec, 'm_home').canvas.h = 1545; });

  // ---- 产物完整性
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
