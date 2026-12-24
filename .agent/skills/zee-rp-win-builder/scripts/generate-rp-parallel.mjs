#!/usr/bin/env node
/**
 * 生成原生 .rp。结果与 `proto.mjs generate` 走同一套上游函数，区别只在各页分进程同时组装。
 *
 * 上游每填一个面板状态就重写一遍整页，全量 25 页有一千八百多个状态，逐页串行很慢。
 * 这里利用上游自带的按页缓存：先让每一页各自组装并存入本轮新建的缓存，
 * 再由上游合并全部页面、绑定交互。缓存默认用完即删。
 *
 *   node generate-rp-parallel.mjs --zee-rp <dir> --spec x.rp1.json --out-dir <bundle> --out-rp x.rp [--jobs n] [--cache 目录]
 *
 * --cache 会保留页面缓存，内容没变的页面下次直接复用。
 */
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

/**
 * 上游每改一处都会把整个工程里的记录重新解压一遍，绝大多数字节与上次完全相同。
 * 只在本进程内记住解压结果：字节逐一比对相同才复用，否则照常解压。
 */
const LIMIT = Math.min(1024 ** 3, os.totalmem() / 10);
const known = new Map();
let held = 0;
const inflate = zlib.gunzipSync;
zlib.gunzipSync = (input, options) => {
  if (options || !Buffer.isBuffer(input) || input.length < 18) return inflate(input, options);
  const key = `${input.length}:${input.toString('latin1', input.length - 8)}`;
  const hit = known.get(key);
  if (hit?.input.equals(input)) { known.delete(key); known.set(key, hit); return hit.output; }
  const output = inflate(input);
  if (hit) held -= hit.input.length + hit.output.length;
  known.delete(key);
  known.set(key, { input: Buffer.from(input), output });
  held += input.length + output.length;
  for (const [old, entry] of known) {
    if (held <= LIMIT) break;
    known.delete(old);
    held -= entry.input.length + entry.output.length;
  }
  return output;
};
syncBuiltinESMExports();

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].slice(2)] = process.argv[i + 1];
const proto = path.resolve(args['zee-rp'], 'scripts', 'proto.mjs');
const upstream = () => import(pathToFileURL(proto).href);
/** 页面缓存键：页面定义（去掉本轮目录）加上它引用的场景文件内容。 */
function keysOf(plan) {
  return Object.fromEntries(plan.pages.map((p) => {
    const hash = createHash('sha256');
    const visit = (value) => {
      if (typeof value === 'string' && path.isAbsolute(value) && fs.statSync(value, { throwIfNoEntry: false })?.isFile()) hash.update(path.basename(value)).update(fs.readFileSync(value));
      else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) { hash.update(`${k}:`); visit(v); }
      else hash.update(`${JSON.stringify(value)};`);
    };
    visit(p);
    return [p.slug, hash.digest('hex')];
  }));
}

if (args.page) {
  // 子进程：只组装一页，写入缓存。
  const plan = JSON.parse(fs.readFileSync(args.plan, 'utf8'));
  const keys = keysOf(plan);
  plan.pages = plan.pages.filter((p) => p.slug === args.page);
  const { buildInteractiveRp } = await upstream();
  buildInteractiveRp(args.plan, path.join(args.cache, `${args.page}.rp`), {
    backend: 'native', noInteractions: true, skipBaseline: true, compiledPlan: plan, buildCacheRoot: args.cache, pageCompileKeys: keys,
  });
  process.exit(0);
}

const seconds = (t) => Math.round((Date.now() - t) / 100) / 10;
const outRp = path.resolve(args['out-rp']);
if (fs.existsSync(outRp)) throw new Error(`输出文件已存在：${outRp}`);
const start = Date.now();
const compiled = spawnSync(process.execPath, [proto, 'compile', '--spec', path.resolve(args.spec), '--out-dir', path.resolve(args['out-dir'])], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
if (compiled.status !== 0) { process.stderr.write(compiled.stderr || compiled.stdout); process.exit(1); }
const report = JSON.parse(compiled.stdout);
const compileSeconds = seconds(start);
const plan = JSON.parse(fs.readFileSync(report.planPath, 'utf8'));
const weight = (stage) => (stage.dynamicPanels || []).reduce((n, d) => n + d.states.reduce((m, s) => m + 1 + weight(s), 0), 1);

/**
 * 上游会拿整页的控件名逐个去替换每条用例描述里的内部编号，三万多条描述要做上千万次正则。
 * 这里按上游 humanizeCaseDescription 的同一顺序、同一规则先算好并标为定稿，
 * 只是跳过描述里没出现的编号，并且只查本页控件（上游缺页面 id 时会查遍全工程）。
 * 全量 35535 条描述已与上游规则比对，结果逐字相同。
 */
export function settleDescriptions({ pages, sourceMap = [] }) {
  if (!sourceMap.length) return;
  const named = sourceMap.filter((s) => s.display && s.display !== s.name);
  for (const page of pages) {
    const pageId = page.id ?? page.slug;
    const seen = new Set();
    const pairs = [];
    for (const s of named) {
      if (s.pageId && s.pageId !== pageId) continue;
      const relative = s.pageId && s.id?.startsWith(`${s.pageId}/`) ? s.id.slice(s.pageId.length + 1) : null;
      for (const key of [s.nativeName, s.name, relative, s.id?.split('/').pop()]) {
        if (key && key !== s.display && !seen.has(key)) { seen.add(key); pairs.push([key, s.display]); }
      }
    }
    pairs.sort((a, b) => b[0].length - a[0].length);
    const done = new Map();
    const readable = (text) => {
      let out = text;
      for (const [key, display] of pairs) {
        if (!out.includes(key)) continue;
        const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        out = out.replace(new RegExp(`(?<=^|[\\s(·]|触发|调用|显示|隐藏|切换|启用|禁用|设置|更新)@?(${escaped})(?=$|[\\s.)\\],]|长度|数值|文本|状态|宽度|高度)`, 'g'), display);
        out = out.replace(new RegExp(`@(${escaped})`, 'g'), display);
      }
      return out;
    };
    for (const { events = [] } of page.interactions || []) for (const { cases = [] } of events) for (const c of cases) {
      if (!c.description || c.literalLabel) continue;
      if (!done.has(c.description)) done.set(c.description, readable(c.description));
      c.description = done.get(c.description);
      c.literalLabel = true;
    }
  }
}

const cache = args.cache ? path.resolve(args.cache) : fs.mkdtempSync(path.join(os.tmpdir(), 'xiaoju-rp-pages-'));
if (args.cache) fs.mkdirSync(cache, { recursive: true });
try {
  const pagesStart = Date.now();
  const queue = [...plan.pages].sort((a, b) => weight(b) - weight(a)).map((p) => p.slug);
  const byMemory = Math.floor(os.totalmem() / 2 ** 30 / 2);
  const jobs = Math.max(1, Number(args.jobs) || Math.min(6, os.cpus().length - 2, byMemory));
  const pageSeconds = {};
  const worker = async () => {
    for (let slug = queue.shift(); slug; slug = queue.shift()) {
      const t = Date.now();
      const code = await new Promise((done, fail) => {
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--zee-rp', args['zee-rp'], '--plan', report.planPath, '--cache', cache, '--page', slug], { stdio: ['ignore', 'ignore', 'inherit'] });
        child.on('error', fail).on('exit', done);
      });
      if (code !== 0) throw new Error(`页面组装失败：${slug}`);
      pageSeconds[slug] = seconds(t);
      fs.rmSync(path.join(cache, `${slug}.rp`), { force: true });
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  const pagesSeconds = seconds(pagesStart);

  const mergeStart = Date.now();
  const { buildInteractiveRp } = await upstream();
  const pageCompileKeys = keysOf(plan);
  settleDescriptions(plan);
  const built = buildInteractiveRp(report.planPath, outRp, { backend: 'native', compiledPlan: plan, buildCacheRoot: cache, pageCompileKeys });
  console.log(JSON.stringify({
    ok: Boolean(report.ok && built.ok), out: outRp, bytes: fs.statSync(outRp).size, pages: plan.pages.length, jobs,
    seconds: { compile: compileSeconds, pages: pagesSeconds, merge_and_bind: seconds(mergeStart), total: seconds(start) }, pageSeconds,
  }, null, 2));
  if (!report.ok || !built.ok) process.exitCode = 1;
} finally {
  if (!args.cache) fs.rmSync(cache, { recursive: true, force: true });
}
