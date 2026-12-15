#!/usr/bin/env node
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, loadSpecs } from '../../../../checks/lib/meta.mjs';
import { assertBinding, rp1Dir } from './build-inputs.mjs';
import { auditBundle } from './validate-rp1.mjs';

function parseArgs(argv) {
  const opts = {
    rp1Dir,
    zeeRpDir: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--rp1-dir=')) opts.rp1Dir = path.resolve(a.slice('--rp1-dir='.length));
    else if (a.startsWith('--zee-rp=')) opts.zeeRpDir = path.resolve(a.slice('--zee-rp='.length));
    else if (a === '--zee-rp' && argv[i + 1]) opts.zeeRpDir = path.resolve(argv[++i]);
    else throw new Error(`Unknown or incomplete argument: ${a}`);
  }
  return opts;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderRpNodeHtml(node, assetRelPrefix, specVars = null) {
  if (!node) return '';
  const x = node.x ?? 0;
  const y = node.y ?? 0;
  const w = node.w ?? 0;
  const h = node.h ?? 0;
  const bg = node.fill ? `background:${node.fill};` : '';
  const border = node.stroke
    ? Object.keys({ left: 1, top: 2, right: 4, bottom: 8 })
      .filter((_, index) => (node.borderSides ?? 15) & (1 << index))
      .map((side) => `border-${side}:${node.strokeWidth || 1}px solid ${node.stroke};`).join('')
    : '';
  const radius = node.radius ? `border-radius:${node.radius}px;` : '';
  const opacity = node.opacity !== undefined ? `opacity:${node.opacity};` : '';
  const hasClick = Boolean(node.on && Object.keys(node.on).length);
  const interactiveOutline = hasClick ? 'outline:1px dashed rgba(37,99,235,0.45);' : '';
  const baseStyle = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;box-sizing:border-box;${bg}${border}${radius}${opacity}${interactiveOutline}`;

  if (node.type === 'divider') {
    return `<div style="${baseStyle}background:${node.color || '#CBD5E1'};"></div>`;
  }

  if (node.type === 'image') {
    const src = `${assetRelPrefix}/${node.src}`;
    return `<img src="${escapeHtml(src)}" alt="${escapeHtml(node.name)}" style="${baseStyle}object-fit:contain;" />`;
  }

  if (node.type === 'input' || node.type === 'textarea') {
    const val = node.value || node.placeholder || '';
    const fsPx = node.fontSize || 14;
    return `<div style="${baseStyle}display:flex;align-items:center;padding:0 8px;font-size:${fsPx}px;color:${node.color || '#475569'};overflow:hidden;">${escapeHtml(val)}</div>`;
  }

  if (node.type === 'combobox') {
    const val = (node.options && node.options[node.selectedIndex || 0]) || '选项';
    return `<div style="${baseStyle}display:flex;align-items:center;justify-content:space-between;padding:0 8px;background:#fff;border:1px solid #CBD5E1;border-radius:6px;font-size:${node.fontSize || 13}px;color:${node.color || '#0F172A'};"><span>${escapeHtml(val)}</span><span>▾</span></div>`;
  }

  if (node.type === 'checkbox' || node.type === 'radio') {
    const mark = node.type === 'checkbox' ? (node.checked ? '☑' : '☐') : node.checked ? '◉' : '○';
    return `<div style="${baseStyle}display:flex;align-items:center;gap:4px;font-size:${node.fontSize || 13}px;color:${node.color || '#0F172A'};">${mark} ${escapeHtml(node.text)}</div>`;
  }

  if (node.type === 'button' || node.type === 'label' || node.type === 'paragraph') {
    const align = node.align || (node.type === 'button' ? 'center' : 'left');
    const justify = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
    const isPara = node.type === 'paragraph';
    const textStyle = isPara
      ? `display:block;text-align:${align};line-height:${node.lineHeight ? `${node.lineHeight}px` : '1.4'};overflow:hidden;`
      : `display:flex;align-items:center;justify-content:${justify};text-align:${align};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
    const displayText = typeof node.text === 'object' && node.text?.variable
      ? (specVars?.[node.text.variable]?.value ?? '')
      : node.text;
    return `<div title="${escapeHtml(node.name)}" style="${baseStyle}${textStyle}font-size:${node.fontSize || 14}px;font-weight:${node.fontWeight || 400};color:${node.color || '#0F172A'};font-family:'Microsoft YaHei','PingFang SC',sans-serif;">${escapeHtml(displayText)}</div>`;
  }

  const inner = (node.children || []).map((ch) => renderRpNodeHtml(ch, assetRelPrefix, specVars)).join('');
  return `<div style="${baseStyle}overflow:hidden;">${inner}</div>`;
}

function buildReverseHtmlPreview(allSpec, rpIr, bundleDir, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const assetRelPrefix = path.relative(outDir, bundleDir).split(path.sep).join('/');
  const handoffRelPrefix = path.relative(outDir, path.join(ROOT_DIR, 'handoff')).split(path.sep).join('/');

  const irMap = new Map(rpIr.pages.map((p) => [p.page_id.replace(/[^A-Za-z0-9_]+/g, '_'), p]));
  const cards = [];

  for (const page of allSpec.pages || []) {
    const irPage = irMap.get(page.id);
    const panel = (page.root?.children || []).find((c) => c.type === 'dynamic-panel');
    const states = panel
      ? panel.states.map((st) => ({
          name: st.name,
          root: { ...page.root, children: page.root.children.map((child) => child === panel
            ? { ...st.root, y: panel.y } : child) },
          screenshot: irPage?.states?.find((capture) => capture.state === st.name)?.screenshot || null,
        }))
      : [
          {
            name: irPage?.states?.[0]?.state || 'default',
            root: page.root,
            screenshot: irPage?.states?.[0]?.screenshot || null,
          },
        ];

    const scale = page.canvas.w > 600 ? 0.42 : 0.72;
    const scaledW = Math.round(page.canvas.w * scale);
    const viewH = Math.min(page.canvas.h, page.canvas.w > 600 ? 900 : 844);
    const scaledH = Math.round(viewH * scale);

    for (const st of states) {
      const renderedHtml = renderRpNodeHtml(st.root, assetRelPrefix, allSpec.variables || null);
      const shotHtml = st.screenshot
        ? `<img src="${escapeHtml(`${handoffRelPrefix}/${st.screenshot}`)}" style="width:${scaledW}px;height:${scaledH}px;object-fit:cover;object-position:top;border:1px solid #CBD5E1;border-radius:8px;" />`
        : '<div style="color:#94A3B8">无截图</div>';

      cards.push(`
      <section class="card">
        <header>
          <strong>${escapeHtml(page.name)}</strong>
          <code>${escapeHtml(page.id)} :: ${escapeHtml(st.name)}</code>
          <span>${page.canvas.w}×${page.canvas.h}</span>
        </header>
        <div class="compare">
          <div>
            <div class="cap">Web 原版基准截图（handoff/screenshots）</div>
            ${shotHtml}
          </div>
          <div>
            <div class="cap">RP/1 逆向预览（虚线框 = 已接交互）</div>
            <div class="viewport" style="width:${scaledW}px;height:${scaledH}px;overflow:auto;border:1px solid #CBD5E1;border-radius:8px;background:#F8FAFC;">
              <div style="position:relative;width:${page.canvas.w}px;height:${page.canvas.h}px;transform:scale(${scale});transform-origin:top left;">
                ${renderedHtml}
              </div>
            </div>
          </div>
        </div>
      </section>`);
    }
  }

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>校聚 RP/1 逆向预览对比报告（macOS 前置视觉校验）</title>
<style>
  body { margin: 0; padding: 24px; background: #F1F5F9; font-family: -apple-system, 'Microsoft YaHei', sans-serif; color: #0F172A; }
  h1 { margin: 0 0 8px; font-size: 20px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
  .grid { display: flex; flex-direction: column; gap: 20px; }
  .card { background: #fff; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px; }
  .card header { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; flex-wrap: wrap; }
  .card code { background: #EFF6FF; color: #1D4ED8; padding: 2px 8px; border-radius: 6px; font-size: 12px; }
  .compare { display: flex; gap: 20px; flex-wrap: wrap; }
  .cap { font-size: 12px; color: #64748B; margin-bottom: 6px; }
</style>
</head>
<body>
  <h1>校聚（XiaoJu）RP/1 逆向预览对比报告</h1>
  <div class="meta">绑定构建：${escapeHtml(rpIr.build_id)} · spec_rev：${escapeHtml(rpIr.spec_rev)} · 共 ${cards.length} 个页面态 · 目标：Windows Axure RP 9（target=9）</div>
  <div class="grid">${cards.join('\n')}</div>
</body>
</html>`;

  const indexPath = path.join(outDir, 'index.html');
  fs.writeFileSync(indexPath, html, 'utf8');
  return indexPath;
}

function runZeeRpCheck(zeeRpDir, specPath) {
  const protoMjs = path.join(zeeRpDir, 'scripts', 'proto.mjs');
  if (!fs.existsSync(protoMjs)) {
    return { ran: false, reason: `proto.mjs not found at ${protoMjs}` };
  }
  const proc = spawnSync(process.execPath, [protoMjs, 'check', '--spec', specPath], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  let parsed = null;
  try {
    parsed = JSON.parse(proc.stdout);
  } catch {
    parsed = { rawStdout: proc.stdout?.slice(0, 600), rawStderr: proc.stderr?.slice(0, 600), error: proc.error?.message };
  }
  return {
    ran: true,
    exitCode: proc.status,
    ok: proc.status === 0 && parsed?.ok === true && parsed?.diagnostics?.length === 0,
    pages: parsed?.pages ?? null,
    symbols: parsed?.symbols ?? null,
    semanticHash: parsed?.semanticHash ?? null,
    diagnosticsCount: Array.isArray(parsed?.diagnostics) ? parsed.diagnostics.length : null,
    diagnosticsSample: Array.isArray(parsed?.diagnostics) ? parsed.diagnostics.slice(0, 5) : parsed,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { iaRoutes } = loadSpecs();
  const bundles = [
    ['s0-probe', iaRoutes.pages.filter((p) => p.slice === 'S0')],
    ['xiaoju-mobile', iaRoutes.pages.filter((p) => p.end === 'mobile')],
    ['xiaoju-admin', iaRoutes.pages.filter((p) => p.end !== 'mobile')],
    ['xiaoju-all', iaRoutes.pages],
  ];
  const metaPath = path.join(opts.rp1Dir, 'build-meta.json');
  const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : null;
  const results = [];
  let allSpec;
  for (const [name, expected] of bundles) {
    const file = path.join(opts.rp1Dir, `${name}.rp1.json`);
    if (!fs.existsSync(file)) {
      results.push({ file, local: { ok: false, errors: [`missing_bundle:${name}`] } });
      continue;
    }
    const bytes = fs.readFileSync(file);
    const spec = JSON.parse(bytes);
    const local = auditBundle(spec, file, iaRoutes, expected);
    const zeeRpCheck = opts.zeeRpDir && local.ok ? runZeeRpCheck(opts.zeeRpDir, file) : { ran: false };
    const expectedHash = meta?.bundles?.find((bundle) => bundle.file === `${name}.rp1.json`)?.sha256;
    const actualHash = crypto.createHash('sha256').update(bytes).digest('hex');
    if (expectedHash !== actualHash) {
      local.errors.push(`bundle_hash_mismatch:${name}`);
      local.ok = false;
    }
    if (name === 'xiaoju-all') allSpec = spec;
    results.push({ file: path.relative(ROOT_DIR, file), local, zeeRpCheck });
  }

  const ok = results.every((result) => result.local.ok
    && (!opts.zeeRpDir || (result.zeeRpCheck?.ran && result.zeeRpCheck.ok)));
  let previewPath = null;
  if (ok) {
    const rpIr = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'handoff', 'rp-ir.json'), 'utf8'));
    assertBinding(rpIr);
    assertBinding(meta);
    previewPath = path.relative(ROOT_DIR, buildReverseHtmlPreview(allSpec, rpIr, opts.rp1Dir, path.join(opts.rp1Dir, 'preview')));
  }
  console.log(JSON.stringify({ ok, preview_html: previewPath, bundles: results }, null, 2));
  if (!ok) process.exitCode = 1;
}

main();
