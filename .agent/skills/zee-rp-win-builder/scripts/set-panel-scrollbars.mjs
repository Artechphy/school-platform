#!/usr/bin/env node
/**
 * 给原生 .rp 里的内容面板打开滚动条。
 * RP/1 没有滚动条属性，zee-rp 生成的动态面板一律是 0（不滚动），超出画框的内容会看不到。
 * 这里只改名称以「（上下滚动）」结尾的面板，写完重新读回核对，其余字节不动。
 *
 *   node set-panel-scrollbars.mjs --zee-rp <dir> --in a.rp --out b.rp [--value 2]
 *   node set-panel-scrollbars.mjs --zee-rp <dir> --in b.rp --list
 *
 * value 对应 Axure「滚动条」菜单的次序：0 从不 / 1 自动 / 2 垂直 / 3 水平。
 * 次序取自菜单，需用 scrollbar-probe 在 Windows Axure RP 9 里核对一次。
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1]; };
const zee = opt('zee-rp'); const source = opt('in'); const output = opt('out'); const listOnly = args.includes('--list');
const fixed = opt('value') === null ? null : Number(opt('value'));
if (!zee || !source || (!output && !listOnly)) throw new Error('用法：--zee-rp <dir> --in <a.rp> (--out <b.rp> [--value 0-3] | --list)');
if (fixed !== null && ![0, 1, 2, 3].includes(fixed)) throw new Error('--value 只能是 0、1、2、3');
if (output && fs.existsSync(output)) throw new Error(`输出文件已存在：${output}`);

const load = (file) => import(pathToFileURL(path.resolve(zee, 'scripts', file)).href);
const { readRecords, encodeRecord, replaceRecords } = await load('rp-records.mjs');
const { parsePayload, encodePayload, field } = await load('parse-payload.mjs');

/** 面板名称存在 name-block.text 里；「滚动值 n」用于探针，直接取名称里的数字。 */
const wanted = (name) => {
  const probe = /^滚动值 ([0-3])/.exec(name);
  if (probe) return Number(probe[1]);
  return name.endsWith('（上下滚动）') ? fixed ?? 2 : null;
};
function panelsOf(buffer) {
  const out = [];
  for (const record of readRecords(buffer)) {
    if (!['Axure:Page', 'Axure:PanelState', 'Axure:Master'].includes(record.className)) continue;
    const graph = parsePayload(record);
    const hits = [];
    for (const [id, o] of graph.objects) {
      if (o.className !== 'Axure:DiagramObject:DynamicPanel') continue;
      const name = field(field(o.body, 'name-block') ?? {}, 'text')?.text ?? '';
      const target = wanted(name);
      if (target === null) continue;
      const bar = field(o.body, 'scrollbars');
      if (bar?.tag !== 5) throw new Error(`面板「${name}」没有整数型 scrollbars 字段`);
      hits.push({ id, name, bar, target });
    }
    if (hits.length) out.push({ record, graph, hits });
  }
  return out;
}

let buffer = fs.readFileSync(source);
const found = panelsOf(buffer);
if (!found.length) throw new Error('没有找到名称以「（上下滚动）」结尾的面板');
if (!listOnly) {
  buffer = replaceRecords(buffer, found.map(({ record, graph, hits }) => {
    hits.forEach((h) => { h.bar.value = h.target; });
    return { record, raw: encodeRecord(record, record.strings, encodePayload(graph.roots)) };
  }));
  const bad = panelsOf(buffer).flatMap((r) => r.hits).filter((h) => h.bar.value !== h.target);
  if (bad.length) throw new Error(`读回核对失败：${bad.map((h) => h.name).join('、')}`);
  fs.writeFileSync(output, buffer, { flag: 'wx' });
}
const report = panelsOf(buffer).flatMap((r) => r.hits.map((h) => ({ name: h.name, scrollbars: h.bar.value })));
console.log(JSON.stringify({ ok: true, output: output ?? null, panels: report.length, report }, null, 1));
