#!/usr/bin/env node
/**
 * 编译产物的验收入口（macOS / Linux 可跑，不依赖 Axure）：
 *   1) 每个包做本地静态门禁与摘要核对
 *   2) 给出 --zee-rp 时，用锁定版本的 proto.mjs 做类型、引用与版面检查
 *   3) 在参考运行时里跑交互回归，并把规范画面逐个走到、画出来
 *   4) 与网页原型截图并排，产出 preview/index.html
 *
 *   node preview-rp-ir.mjs --zee-rp <dir> [--slice=S0] [--rp1-dir=<dir>] [--no-shots]
 */
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT_DIR, launchChrome, loadSpecs } from '../../../../checks/lib/meta.mjs';
import { rp1Dir } from './build-inputs.mjs';
import { auditBundle } from './validate-rp1.mjs';

const scripts = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const opts = { rp1Dir: null, zeeRpDir: null, slice: 'ALL', shots: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--rp1-dir=')) opts.rp1Dir = path.resolve(a.slice('--rp1-dir='.length));
    else if (a.startsWith('--zee-rp=')) opts.zeeRpDir = path.resolve(a.slice('--zee-rp='.length));
    else if (a === '--zee-rp' && argv[i + 1]) opts.zeeRpDir = path.resolve(argv[++i]);
    else if (a.startsWith('--slice=')) opts.slice = a.slice('--slice='.length).toUpperCase();
    else if (a === '--no-shots') opts.shots = false;
    else throw new Error(`Unknown or incomplete argument: ${a}`);
  }
  opts.rp1Dir ||= opts.slice === 'ALL' ? rp1Dir : path.join(rp1Dir, 'slices', opts.slice);
  return opts;
}

const python = () => process.env.ZEE_PYTHON || 'python3';
const exec = (cmd, args) => new Promise((done) => {
  const child = spawn(cmd, args, { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  let stdout = ''; let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('error', (error) => done({ status: -1, stdout, stderr: error.message }));
  child.on('close', (status) => done({ status, stdout, stderr }));
});

async function zeeCheck(zeeRpDir, specPath) {
  const proto = path.join(zeeRpDir, 'scripts', 'proto.mjs');
  if (!fs.existsSync(proto)) return { ran: false, ok: false, reason: `proto.mjs not found at ${proto}` };
  const run = await exec(process.execPath, [proto, 'check', '--spec', specPath]);
  let parsed;
  try { parsed = JSON.parse(run.stdout); } catch { parsed = { error: (run.stderr || run.stdout).slice(0, 600) }; }
  return {
    ran: true, exitCode: run.status, ok: run.status === 0 && parsed.ok === true && parsed.diagnostics?.length === 0,
    pages: parsed.pages ?? null, symbols: parsed.symbols ?? null, semanticHash: parsed.semanticHash ?? null,
    diagnosticsCount: parsed.diagnostics?.length ?? null, diagnosticsSample: parsed.diagnostics?.slice(0, 5) ?? parsed,
  };
}

/** 参考运行时回归 + 规范画面。 */
async function regress(zeeRpDir, specPath, outDir) {
  const report = path.join(outDir, 'regression.json');
  const screens = path.join(outDir, 'screens.json');
  const run = await exec(python(), [path.join(scripts, 'rp_regress.py'), '--spec', specPath, '--zee-rp', zeeRpDir, '--json', report, '--screens', screens]);
  if (!fs.existsSync(report)) return { ran: false, ok: false, reason: (run.stderr || run.stdout).slice(-800) };
  return { ran: true, screensFile: screens, ...JSON.parse(fs.readFileSync(report, 'utf8')) };
}

async function shoot(screens, outDir) {
  const browser = await launchChrome();
  const dir = path.join(outDir, 'shots');
  fs.mkdirSync(dir, { recursive: true });
  const queue = screens.filter((s) => s.ok);
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await (await browser.newContext()).newPage();
    for (let s = queue.shift(); s; s = queue.shift()) {
      const file = path.join(dir, `${s.page}__${s.state}`);
      fs.writeFileSync(`${file}.html`, s.html.replace(/src="(\/[^"]+)"/g, (_, p) => `src="${pathToFileURL(p).href}"`));
      await page.setViewportSize({ width: s.w, height: s.h });
      await page.goto(pathToFileURL(`${file}.html`).href, { waitUntil: 'load' });
      await page.screenshot({ path: `${file}.png` });
      fs.rmSync(`${file}.html`);
    }
  }));
  await browser.close();
  return dir;
}

function writeIndex(results, screens, meta, outDir, iaRoutes) {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const main = results.at(-1);
  const cards = screens.map((s) => {
    const route = iaRoutes.pages.find((p) => p.page_id === s.page);
    const web = path.relative(outDir, path.join(ROOT_DIR, 'handoff', 'screenshots', route.end, `${s.page}__${s.state}.png`));
    const width = route.end === 'mobile' ? 300 : 640;
    return `<section><h2>${esc(route.title || s.page)} <code>${s.page} / ${s.state}</code></h2>${s.ok ? `<div class="pair"><figure><img width="${width}" src="${esc(web)}"><figcaption>网页原型</figcaption></figure><figure><img height="auto" style="width:${Math.round(width * s.w / (route.end === 'mobile' ? 390 : 1440))}px" src="shots/${s.page}__${s.state}.png"><figcaption>编译后（真实点击走到）</figcaption></figure></div>` : `<p class="bad">${esc(s.why)}</p>`}</section>`;
  }).join('\n');
  const cases = main.regression?.results?.map((r) => `<tr><td>${r.id}</td><td>${esc(r.title)}</td><td class="${r.ok ? 'good' : 'bad'}">${r.ok ? '通过' : esc(r.why)}</td></tr>`).join('') || '';
  fs.writeFileSync(path.join(outDir, 'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>校聚 RP/1 编译预览</title>
<style>body{margin:0;padding:24px;background:#F1F5F9;color:#0F172A;font:14px/1.6 -apple-system,"Microsoft YaHei",sans-serif}section{background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin-top:16px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:0 0 12px}code{color:#1D4ED8;font-size:12px}.pair{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start}figure{margin:0}figure img{border:1px solid #CBD5E1;border-radius:8px;display:block}figcaption{color:#64748B;font-size:12px;margin-top:4px}table{border-collapse:collapse}td{border-bottom:1px solid #E2E8F0;padding:4px 12px 4px 0}.good{color:#047857}.bad{color:#B91C1C}</style>
<h1>校聚 RP/1 编译预览</h1><p>构建 ${esc(meta?.build_id)} · 切片 ${esc(meta?.slice)} · 右图由参考运行时绘制，字体与控件外观以 Windows Axure RP 9 为准</p>
<section><h2>交互回归 ${main.regression?.passed ?? 0}/${main.regression?.total ?? 0}</h2><table>${cases}</table></section>${cards}</html>`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { iaRoutes } = loadSpecs();
  const names = opts.slice === 'ALL' ? ['s0-probe', 'xiaoju-mobile', 'xiaoju-admin', 'xiaoju-all'] : [opts.slice === 'S0' ? 's0-probe' : `slice-${opts.slice.toLowerCase()}`];
  const metaPath = path.join(opts.rp1Dir, 'build-meta.json');
  const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : null;
  const outDir = path.join(opts.rp1Dir, 'preview');
  const results = await Promise.all(names.map(async (name) => {
    const file = path.join(opts.rp1Dir, `${name}.rp1.json`);
    if (!fs.existsSync(file)) return { file, local: { ok: false, errors: [`missing_bundle:${name}`] } };
    const bytes = fs.readFileSync(file);
    const local = auditBundle(JSON.parse(bytes), file, iaRoutes);
    const expected = meta?.bundles?.find((b) => b.file === `${name}.rp1.json`)?.sha256;
    if (expected !== crypto.createHash('sha256').update(bytes).digest('hex')) { local.errors.push(`bundle_hash_mismatch:${name}`); local.ok = false; }
    return { file, local };
  }));
  if (opts.zeeRpDir) {
    // 两路检查与一路回归同时跑（回归自身最多 6 个进程），总量不超过常见 8 核机器。
    const queue = results.filter((r) => r.local.ok);
    const last = results.at(-1);
    const runnable = last.local.ok && fs.existsSync(path.join(opts.zeeRpDir, 'scripts', 'proto.mjs'));
    if (runnable) fs.mkdirSync(outDir, { recursive: true });
    const [regression] = await Promise.all([
      runnable ? regress(opts.zeeRpDir, last.file, outDir) : null,
      ...[0, 1].map(async () => { for (let r = queue.shift(); r; r = queue.shift()) r.zeeRpCheck = await zeeCheck(opts.zeeRpDir, r.file); }),
    ]);
    if (regression) {
      const { screensFile, ...report } = regression;
      last.regression = report;
      if (screensFile) {
        const screens = JSON.parse(fs.readFileSync(screensFile, 'utf8'));
        fs.rmSync(screensFile);
        if (opts.shots) { await shoot(screens, outDir); writeIndex(results, screens, meta, outDir, iaRoutes); }
      }
    }
  }
  const ok = results.every((r) => r.local.ok && (!opts.zeeRpDir || r.zeeRpCheck?.ok)) && (!opts.zeeRpDir || Boolean(results.at(-1).regression?.ok));
  const index = path.join(outDir, 'index.html');
  console.log(JSON.stringify({
    ok, preview_html: opts.zeeRpDir && opts.shots && fs.existsSync(index) ? path.relative(ROOT_DIR, index) : null,
    bundles: results.map((r) => ({ ...r, file: path.relative(ROOT_DIR, r.file), regression: r.regression && { ...r.regression, results: r.regression.results?.filter((x) => !x.ok) } })),
  }, null, 2));
  if (!ok) process.exitCode = 1;
}

await main();
