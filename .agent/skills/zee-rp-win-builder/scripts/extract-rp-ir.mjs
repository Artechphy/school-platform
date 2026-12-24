#!/usr/bin/env node
/**
 * RP-IR 采集：在已构建的 app/dist 上按 rp-scenes.mjs 的剧本真实操作，
 * 按「标题栏 / 滚动内容 / 底部固定区 / 浮层」分区输出，并把随状态变化的局部合并成变体。
 *
 *   node extract-rp-ir.mjs --slice=S0 [--pages=m-home,m-tickets] [--out=…]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { currentBinding, distDir } from './build-inputs.mjs';
import { captureRegions, FRAME_CSS, MOBILE_FRAME_CSS } from './rp-dom.mjs';
import { OVERLAY_STATES, PLANS, RUNTIME_STATES } from './rp-scenes.mjs';
import { collectEmpties, mergeCaptures, toRelative } from './rp-variants.mjs';
import { ROOT_DIR, getCumulativePages, launchChrome, loadSpecs, startDistServer } from '../../../../checks/lib/meta.mjs';

const STORE_KEY = 'xiaoju-platform-store-v1';
// 手机画框 390×844：顶部 44px 留给状态栏，界面本身占 800px。
const PHONE = { w: 390, h: 844, statusBar: 44 };
const POOL = 5;

function parseArgs(argv) {
  const opts = { slice: 'ALL', out: null, pages: null, rasterDir: path.join(ROOT_DIR, 'handoff', 'assets-raster') };
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].split(/=(.*)/s);
    const value = inline ?? argv[++i];
    if (flag === '--slice') opts.slice = value;
    else if (flag === '--out') opts.out = path.resolve(value);
    else if (flag === '--pages') opts.pages = value.split(',');
    else if (flag === '--raster-dir') opts.rasterDir = path.resolve(value);
    else throw new Error(`未知参数 ${flag}`);
  }
  opts.out ||= opts.slice === 'ALL' ? path.join(ROOT_DIR, 'handoff', 'rp-ir.json')
    : path.join(ROOT_DIR, 'handoff', 'rp1', 'slices', opts.slice, 'rp-ir.json');
  return opts;
}

/** 剧本操作台：只包一层浏览器动作，业务步骤都写在 rp-scenes.mjs。 */
class Driver {
  constructor(page, baseUrl, pageSpec, saveRaster) {
    Object.assign(this, { page, baseUrl, pageSpec, saveRaster });
    this.mobile = pageSpec.end === 'mobile';
    this.frames = new Map();
    this.overlays = new Map();
    this.facts = {};
    this.rasters = new Map();
  }

  async settle() {
    await this.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }

  async go(route, userId) {
    await this.page.evaluate(([key, uid]) => {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      if (parsed) { parsed.state.currentUserId = uid; localStorage.setItem(key, JSON.stringify(parsed)); }
    }, [STORE_KEY, userId]);
    await this.page.goto(`${this.baseUrl}${route}?capture=1`, { waitUntil: 'load' });
    await this.page.waitForSelector('[data-capture-root] main');
    const current = await this.read((s) => s.currentUserId);
    if (current !== userId) return this.go(route, userId);
    await this.page.addStyleTag({ content: FRAME_CSS + (this.mobile ? MOBILE_FRAME_CSS : '') });
    await this.page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    });
    await this.settle();
    return undefined;
  }

  read(fn, arg) {
    return this.page.evaluate(([key, src, a]) => {
      const state = JSON.parse(localStorage.getItem(key) || '{"state":{}}').state;
      return (0, eval)(`(${src})`)(state, a);
    }, [STORE_KEY, String(fn), arg]);
  }

  snapshot() { return this.page.evaluate((key) => localStorage.getItem(key), STORE_KEY); }
  restore(raw) { return this.page.evaluate(([key, v]) => localStorage.setItem(key, v), [STORE_KEY, raw]); }
  async reset() { await this.restore(this.seed); }

  async click(selector, opts = {}) {
    await this.page.locator(selector).first().click({ timeout: 4000, ...opts });
    await this.settle();
  }
  /** 评审用入口在画面里是隐藏的，直接触发它的点击。 */
  async clickHidden(selector) { await this.page.locator(selector).first().evaluate((el) => el.click()); await this.settle(); }
  async clickAll(selector) {
    const n = await this.page.locator(selector).count();
    for (let i = 0; i < n; i++) await this.page.locator(selector).nth(i).click({ timeout: 4000 });
    await this.settle();
  }
  async clickIn(scope, text, selector) {
    await this.page.locator(scope, { hasText: text }).locator(selector).first().click({ timeout: 4000 });
    await this.settle();
  }
  async has(selector, scope, text) {
    const root = scope ? this.page.locator(scope, { hasText: text }).locator(selector) : this.page.locator(selector);
    return (await root.filter({ visible: true }).count()) > 0;
  }
  async fill(selector, text) { await this.page.locator(selector).first().fill(text, { timeout: 4000 }); await this.settle(); }
  async select(selector, value) { await this.page.locator(selector).first().selectOption(value); await this.settle(); }
  args(selector) { return this.page.locator(selector).evaluateAll((els) => [...new Set(els.map((e) => e.dataset.rpArg))]); }
  keys(selector) { return this.page.locator(selector).evaluateAll((els) => els.map((e) => e.dataset.rpRepeaterItem)); }

  /** 逐一点遍全部筛选与排序组合，记录每种组合的结果顺序。 */
  searchTable() {
    return this.page.evaluate(async () => {
      const options = {};
      for (const el of document.querySelectorAll('[data-rp-option^="search_"]')) {
        const [variable, value] = el.dataset.rpOption.split(':');
        (options[variable] ||= []).push(value);
      }
      const names = Object.keys(options);
      const rows = [];
      const step = async (i, picked) => {
        if (i === names.length) {
          await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
          rows.push({ ...picked, order: [...document.querySelectorAll('[data-rp-list="search_results"] [data-rp-list-item]')].map((e) => e.dataset.rpListItem) });
          return;
        }
        for (const value of options[names[i]]) {
          document.querySelector(`[data-rp-option="${names[i]}:${value}"]`).click();
          await step(i + 1, { ...picked, [names[i]]: value });
        }
      };
      await step(0, {});
      const { state } = JSON.parse(localStorage.getItem('xiaoju-platform-store-v1'));
      const haystack = Object.fromEntries(state.activities.map((a) => [a.id, `${a.title} ${a.category} ${a.organizerName} ${a.location} ${a.summary}`.toLowerCase()]));
      return { options, rows, haystack };
    });
  }

  fact(name, value) { this.facts[name] = value; }

  async capture() {
    const got = await this.page.evaluate(captureRegions, { mobile: this.mobile, seenRasters: [...this.rasters.keys()] });
    if (got.missingRoot) throw new Error('缺少 [data-capture-root]');
    if (got.demoShellCount) throw new Error('演示控制条进入了采集画面');
    for (const [key, dataUrl] of Object.entries(got.rasters)) this.rasters.set(key, this.saveRaster(key, dataUrl));
    delete got.rasters;
    for (const name of ['header', 'body', 'footer', 'chrome', 'overlay']) {
      if (got[name]) { got[name].root = this.useRasters(toRelative(got[name].root)); }
    }
    return got;
  }
  useRasters(node) {
    if (node.raster) node.raster = this.rasters.get(node.raster);
    (node.children || []).forEach((c) => this.useRasters(c));
    return node;
  }

  async frame(id) {
    if (this.frames.has(id)) throw new Error(`重复的画面 ${id}`);
    const captured = await this.capture();
    const route = new URL(this.page.url()).pathname;
    this.frames.set(id, { route, captures: [captured] });
  }
  async scene(id, opts = {}) {
    const captured = await this.capture();
    if (opts.only) tagListItems(captured.body.root, opts);
    this.frames.get(id).captures.push(captured);
  }
  async overlay(id) {
    const { overlay } = await this.capture();
    if (!overlay) throw new Error(`没有打开的浮层：${id}`);
    this.overlays.set(id, { route: new URL(this.page.url()).pathname, captures: [overlay] });
  }
  async overlayScene(id) {
    const { overlay } = await this.capture();
    this.overlays.get(id).captures.push(overlay);
  }
}

/** 固定演示日期，重复采集时单号、时间都一致。 */
function freezeClock() {
  const Real = Date;
  const key = 'xj-capture-clock';
  const offset = Number(sessionStorage.getItem(key)) || Real.parse('2026-12-08T10:00:00+08:00') - Real.now();
  sessionStorage.setItem(key, String(offset));
  window.Date = class extends Real {
    constructor(...args) { if (args.length) super(...args); else super(Real.now() + offset); }
    static now() { return Real.now() + offset; }
  };
}

function tagListItems(node, { only, tag }) {
  if (node.rp?.list) {
    node.children = node.children.filter((c) => !c.rp?.listItem || only.includes(c.rp.listItem));
    for (const c of node.children) if (c.rp?.listItem) c.rp.listItem += `_${tag}`;
  }
  (node.children || []).forEach((c) => tagListItems(c, { only, tag }));
}

// 剧本里为了录制而输入的占位文案，以及按当前时间生成的记录编号，不是需要绑定的业务数据。
const IGNORED_DRIFT = /^示例|^(RD|PT)\d+$/;

const countNodes = (n) => 1 + [...(n.children || []), ...(n.header || []), ...(n.cases || []).map((c) => c.node),
  ...(n.items || []).map((c) => c.node), ...(n.template ? [n.template] : []), ...(n.empty ? [n.empty] : [])].reduce((s, c) => s + countNodes(c), 0);

function assemblePage(driver, pageSpec, iaRoutes, warnings) {
  const empties = new Map();
  for (const { captures } of driver.frames.values()) for (const c of captures) if (c.body) collectEmpties(c.body.root, empties);
  const context = (where) => ({
    empty: empties,
    drift: (a, b) => IGNORED_DRIFT.test(b.text) || warnings.add(`${where} 文字有变化但没有标记：「${a.text}」→「${b.text}」`),
    extra: (parent, c) => warnings.add(`${where} 出现未对应的节点 ${c.tag} ${JSON.stringify(c.rp || {})} 「${(c.text || c.children?.map((x) => x.text || '').join(' ') || '').slice(0, 40)}」 于 ${parent.tag}`),
  });
  const mergeRegion = (name, captures, where) => {
    const present = captures.map((c) => c[name]).filter(Boolean);
    if (!present.length) return null;
    const [first, ...rest] = present;
    const root = mergeCaptures(first.root, rest.map((r) => r.root), context(`${where}/${name}`));
    return { x: first.x, y: first.y, w: first.w, h: Math.max(first.h, root.h), root };
  };
  const vp = iaRoutes.viewports[pageSpec.end];
  const frames = [...driver.frames].map(([id, { route, captures }]) => {
    const where = `${pageSpec.page_id}/${id}`;
    const local = new Map();
    for (const c of captures) if (c.body) collectEmpties(c.body.root, local);
    const out = { id, route, empties: Object.fromEntries(local), background: captures[0].background, footer_kind: captures[0].footerKind };
    for (const name of ['header', 'body', 'footer', 'chrome']) { const r = mergeRegion(name, captures, where); if (r) out[name] = r; }
    return out;
  });
  const overlays = [...driver.overlays].map(([id, { route, captures: [first, ...rest] }]) => ({
    id, route, kind: first.kind, x: first.x, y: first.y, w: first.w, h: first.h,
    root: mergeCaptures(first.root, rest.map((r) => r.root), context(`${pageSpec.page_id}/浮层 ${id}`)),
  }));

  const routeOf = (id) => (driver.frames.get(id) || driver.overlays.get(id) || [...driver.frames.values()][0]).route;
  const states = pageSpec.capture_states.map((state) => {
    const realization = driver.frames.has(state) ? { kind: 'frame', id: state }
      : OVERLAY_STATES[pageSpec.page_id]?.includes(state) && driver.overlays.has(state) ? { kind: 'overlay', id: state }
        : RUNTIME_STATES[pageSpec.page_id]?.[state];
    if (!realization) throw new Error(`${pageSpec.page_id} 缺少规范画面 ${state}`);
    return { state, route: routeOf(state), screenshot: `screenshots/${pageSpec.end}/${pageSpec.page_id}__${state}.png`, realization };
  });
  return {
    page_id: pageSpec.page_id, end: pageSpec.end, module_id: pageSpec.module_id, slice: pageSpec.slice, route: pageSpec.route,
    title: pageSpec.title, viewport: vp, declared_interactions: pageSpec.interactions, states, frames, overlays, facts: driver.facts,
    node_count: [...frames.flatMap((f) => [f.header, f.body, f.footer, f.chrome]), ...overlays].filter(Boolean).reduce((n, r) => n + countNodes(r.root), 0),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { iaRoutes, designTokens } = loadSpecs();
  const binding = currentBinding();
  const targets = getCumulativePages(iaRoutes, opts.slice).filter((p) => !opts.pages || opts.pages.includes(p.page_id));
  fs.mkdirSync(opts.rasterDir, { recursive: true });
  const assets = new Set();
  const saveRaster = (key, dataUrl) => {
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    const name = `${key.slice(0, 3)}-${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 12)}.png`;
    if (!assets.has(name)) fs.writeFileSync(path.join(opts.rasterDir, name), bytes);
    assets.add(name);
    return `assets-raster/${name}`;
  };

  const warnings = new Set();
  const failures = [];
  const results = new Map();
  const browser = await launchChrome();
  const server = await startDistServer(distDir);
  try {
    const queue = [...targets];
    const worker = async () => {
      for (let spec = queue.shift(); spec; spec = queue.shift()) {
        const mobile = spec.end === 'mobile';
        const vp = iaRoutes.viewports[spec.end];
        const context = await browser.newContext({ viewport: mobile ? { width: PHONE.w, height: PHONE.h - PHONE.statusBar } : vp, deviceScaleFactor: 1, reducedMotion: 'reduce' });
        await context.addInitScript(freezeClock);
        const page = await context.newPage();
        const driver = new Driver(page, server.baseUrl, spec, saveRaster);
        const started = Date.now();
        try {
          // 先进入一次，拿到干净的初始数据作为重置点。
          await page.goto(`${server.baseUrl}/m/login?capture=1`, { waitUntil: 'load' });
          await page.waitForSelector('[data-capture-root]');
          driver.seed = await page.evaluate((key) => localStorage.getItem(key), STORE_KEY);
          if (!driver.seed) {
            await page.locator('[data-interaction-id]').first().click();
            driver.seed = await driver.snapshot();
          }
          await PLANS[spec.page_id](driver);
          results.set(spec.page_id, assemblePage(driver, spec, iaRoutes, warnings));
          if (process.env.RP_VERBOSE) console.error(`${spec.page_id} ${((Date.now() - started) / 1000).toFixed(1)}s`);
        } catch (error) {
          failures.push(`${spec.page_id}（${page.url()}）：${String(error.stack || error).split('\n').filter((l) => !l.includes('node_modules')).slice(0, 9).join('\n  ')}`);
        } finally {
          await context.close();
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(POOL, queue.length) }, worker));
  } finally {
    await browser.close();
    await server.close();
  }
  if (failures.length) throw new Error(`采集失败 ${failures.length} 页\n${failures.join('\n')}`);
  if (JSON.stringify(binding) !== JSON.stringify(currentBinding())) throw new Error('采集期间构建输入发生变化，请重新采集。');

  const pages = targets.map((p) => results.get(p.page_id));
  const ir = {
    schema_version: '2.0-rp-ir',
    target_axure_version: 9,
    target_os: 'windows',
    target_font: 'Microsoft YaHei',
    ...binding,
    capture_provenance: { method: 'chrome-dist' },
    slice: opts.slice,
    ...(opts.pages ? { partial: opts.pages } : {}),
    generated_at: new Date().toISOString(),
    phone: PHONE,
    design_tokens_summary: { colors: designTokens.colors || {}, viewports: iaRoutes.viewports },
    stats: {
      pages: pages.length,
      states: pages.reduce((n, p) => n + p.states.length, 0),
      frames: pages.reduce((n, p) => n + p.frames.length, 0),
      overlays: pages.reduce((n, p) => n + p.overlays.length, 0),
      total_dom_nodes: pages.reduce((n, p) => n + p.node_count, 0),
      raster_assets: assets.size,
      declared_interactions: targets.reduce((n, p) => n + p.interactions.length, 0),
    },
    warnings: [...warnings],
    pages,
  };
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, JSON.stringify(ir, null, 1), 'utf8');
  console.log(JSON.stringify({ ok: true, out: path.relative(ROOT_DIR, opts.out), ...binding, ...ir.stats, warnings: warnings.size }));
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err?.message || err) }).replace(/\\n/g, '\n'));
  process.exit(1);
});
