import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT_DIR,
  computeBuildId,
  computeSpecRev,
  isSafeRelativePosixPath,
  loadSpecs,
  readPngDimensions,
} from '../checks/lib/meta.mjs';

function assertFailFast(condition, message) {
  if (!condition) {
    throw new Error(`Export Fail-Fast: ${message}`);
  }
}

function main() {
  const { iaRoutes, designTokens, flows } = loadSpecs();
  const buildId = computeBuildId();
  const specRev = computeSpecRev();

  const manifestPath = path.join(ROOT_DIR, 'handoff', 'manifest.json');
  const checklistPath = path.join(ROOT_DIR, 'handoff', 'acceptance-checklist.json');

  assertFailFast(fs.existsSync(manifestPath), `Missing ${manifestPath}`);
  assertFailFast(fs.existsSync(checklistPath), `Missing ${checklistPath}`);

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const checklist = JSON.parse(fs.readFileSync(checklistPath, 'utf8'));

  assertFailFast(
    manifest.build_id === buildId,
    `manifest.build_id (${manifest.build_id}) !== current build (${buildId})`,
  );
  assertFailFast(
    checklist.build_id === buildId,
    `checklist.build_id (${checklist.build_id}) !== current build (${buildId})`,
  );
  assertFailFast(
    manifest.spec_rev === specRev,
    `manifest.spec_rev (${manifest.spec_rev}) !== current spec_rev (${specRev})`,
  );
  assertFailFast(
    checklist.spec_rev === specRev,
    `checklist.spec_rev (${checklist.spec_rev}) !== current spec_rev (${specRev})`,
  );

  const manifestMap = new Map();
  for (const entry of manifest.pages || []) {
    manifestMap.set(`${entry.page_id}::${entry.state}`, entry);
  }

  const verifiedSet = new Set();
  for (const mod of checklist.modules || []) {
    for (const item of mod.items || []) {
      if (item.verified) verifiedSet.add(item.id);
    }
  }

  const verifiedScreenshots = [];
  for (const pageSpec of iaRoutes.pages) {
    const expectedVp = iaRoutes.viewports[pageSpec.end];
    for (const state of pageSpec.capture_states) {
      const entry = manifestMap.get(`${pageSpec.page_id}::${state}`);
      assertFailFast(
        Boolean(entry),
        `Missing manifest entry for ${pageSpec.page_id}__${state}`,
      );
      assertFailFast(
        isSafeRelativePosixPath(entry.screenshot),
        `Unsafe screenshot path: ${entry.screenshot}`,
      );
      const absShot = path.join(ROOT_DIR, 'handoff', entry.screenshot);
      assertFailFast(fs.existsSync(absShot), `Missing screenshot file: ${absShot}`);
      const dims = readPngDimensions(absShot);
      assertFailFast(
        dims.width === expectedVp.width && dims.height === expectedVp.height,
        `Dimension mismatch on ${entry.screenshot}: ${dims.width}x${dims.height} !== ${expectedVp.width}x${expectedVp.height}`,
      );
      verifiedScreenshots.push({
        pageSpec,
        state,
        entry,
        dims,
      });
    }
  }

  const totalPages = iaRoutes.pages.length;
  const totalStates = verifiedScreenshots.length;
  const totalDeclared = iaRoutes.pages.reduce((sum, p) => sum + p.interactions.length, 0);
  const totalVerified = iaRoutes.pages.reduce(
    (sum, p) => sum + p.interactions.filter((i) => verifiedSet.has(i.id)).length,
    0,
  );
  const coveragePct = ((totalVerified / totalDeclared) * 100).toFixed(2);

  // 1. Build report/ia-mindmap.md (XMind importable Markdown outline)
  const endGroups = [
    {
      end: 'mobile',
      heading: `移动端 APP（/m/* · ${iaRoutes.pages.filter((p) => p.end === 'mobile').length} 页）`,
    },
    {
      end: 'admin',
      heading: `Web 后台管理端（/admin/* · ${iaRoutes.pages.filter((p) => p.end === 'admin').length} 页）`,
    },
    {
      end: 'spec',
      heading: `设计与交互规范视图（/spec/* · ${iaRoutes.pages.filter((p) => p.end === 'spec').length} 页）`,
    },
  ];

  const mindmapLines = [
    `# ${iaRoutes.project}`,
    '',
    `> 同源导出元数据：\`build_id=${buildId}\` · \`spec_rev=${specRev}\` · 页面 ${totalPages} · 采集态 ${totalStates} · 动态交互 ${totalVerified}/${totalDeclared}（${coveragePct}%）`,
    '',
  ];

  for (const group of endGroups) {
    mindmapLines.push(`## ${group.heading}`);
    mindmapLines.push('');
    const mods = iaRoutes.modules.filter((m) => m.end === group.end);
    for (const mod of mods) {
      mindmapLines.push(`### ${mod.id} ${mod.name}（${mod.req_ref}）`);
      mindmapLines.push('');
      const modPages = iaRoutes.pages.filter((p) => p.module_id === mod.id);
      for (const page of modPages) {
        mindmapLines.push(`#### ${page.title}（${page.page_id}）`);
        mindmapLines.push(
          `- 路由：\`${page.route}\`${page.sample_route ? `（采集示例：\`${page.sample_route}\`）` : ''} · 切片：\`${page.slice}\``,
        );
        mindmapLines.push(
          `- 采集状态（${page.capture_states.length} 态）：${page.capture_states.map((s) => `\`${s}\``).join(' / ')}`,
        );
        for (const inter of page.interactions) {
          const statusText = verifiedSet.has(inter.id) ? '已验证' : '待验证';
          mindmapLines.push(`- [${inter.id}] ${inter.label} · ${statusText}`);
        }
        mindmapLines.push('');
      }
    }
  }

  mindmapLines.push('## 项目基线与规则摘要');
  mindmapLines.push('');
  mindmapLines.push(`- 构建与契约绑定：\`build_id=${buildId}\` · \`spec_rev=${specRev}\` · \`schema_version=${iaRoutes.schema_version}\``);
  mindmapLines.push(`- 覆盖率统计：${totalPages} 页 · ${totalStates} 采集态 · ${totalVerified}/${totalDeclared} 动态交互（${coveragePct}% ≥ ${Math.round(iaRoutes.coverage_threshold * 100)}%）`);
  mindmapLines.push(`- 品牌与视口：${designTokens.brand.name}（${designTokens.brand.theme_concept}）· mobile ${iaRoutes.viewports.mobile.width}×${iaRoutes.viewports.mobile.height} · admin/spec ${iaRoutes.viewports.admin.width}×${iaRoutes.viewports.admin.height}`);
  mindmapLines.push(`- 核心规则参数：活动状态 ${flows.activity_lifecycle.states.length} 态 · 票券状态 ${flows.ticket_lifecycle.states.length} 态 · 候补排序 ${flows.waitlist_policy.priority_sort.map((s) => `${s.field} ${s.order}`).join(', ')} · 默认签到 +${flows.youth_points_defaults.earn_rules.checkin} / 评价 +${flows.youth_points_defaults.earn_rules.review} · 爽约 -${flows.credit_policy.no_show_penalty}`);
  mindmapLines.push('');

  // 2. Build report/screenshots-index.md
  const indexLines = [
    '# 校聚平台 · 全量多状态截图与模块覆盖索引',
    '',
    `- **构建摘要 (\`build_id\`)**：\`${buildId}\``,
    `- **契约摘要 (\`spec_rev\`)**：\`${specRev}\``,
    `- **生成时间**：\`${manifest.generated_at}\``,
    `- **全量规模**：\`${totalPages} / ${totalPages}\` 页面 · \`${totalStates} / ${totalStates}\` 采集态 · \`${totalVerified} / ${totalDeclared}\` 动态交互（\`${coveragePct}%\`）`,
    `- **视口基准**：mobile \`${iaRoutes.viewports.mobile.width}×${iaRoutes.viewports.mobile.height}\` · admin \`${iaRoutes.viewports.admin.width}×${iaRoutes.viewports.admin.height}\` · spec \`${iaRoutes.viewports.spec.width}×${iaRoutes.viewports.spec.height}\``,
    '',
    '## 1. 分模块动态交互覆盖汇总',
    '',
    '| 模块编号 | 模块名称 | 端属 | 关联需求 | 已验证 / 声明交互 | 覆盖率 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const mod of checklist.modules || []) {
    const specMod = iaRoutes.modules.find((m) => m.id === mod.module_id);
    const modPct = mod.declared > 0 ? ((mod.verified / mod.declared) * 100).toFixed(1) : '100.0';
    indexLines.push(
      `| \`${mod.module_id}\` | ${mod.name} | \`${specMod?.end ?? '-'}\` | \`${specMod?.req_ref ?? '-'}\` | \`${mod.verified} / ${mod.declared}\` | ${modPct}% |`,
    );
  }

  indexLines.push('');
  indexLines.push('## 2. 全量 54 态截图明细索引');
  indexLines.push('');

  const sectionMeta = [
    { end: 'mobile', title: '2.1 移动端 APP 截图（390×844）' },
    { end: 'admin', title: '2.2 Web 后台管理端截图（1440×900）' },
    { end: 'spec', title: '2.3 规范视图截图（1440×900）' },
  ];

  let seq = 1;
  for (const sec of sectionMeta) {
    const items = verifiedScreenshots.filter((item) => item.pageSpec.end === sec.end);
    indexLines.push(`### ${sec.title}（共 ${items.length} 态）`);
    indexLines.push('');
    indexLines.push('| 序号 | 页面 ID | 页面标题 | 模块 | 切片 | 状态 | 采集路由 | 实测像素 | DOM 元素数 | 截图相对路径 |');
    indexLines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const item of items) {
      const { pageSpec, state, entry, dims } = item;
      const relLink = `../handoff/${entry.screenshot}`;
      indexLines.push(
        `| ${seq} | \`${pageSpec.page_id}\` | ${pageSpec.title} | \`${pageSpec.module_id}\` | \`${pageSpec.slice}\` | \`${state}\` | \`${entry.route}\` | \`${dims.width}×${dims.height}\` | ${(entry.elements || []).length} | [${entry.screenshot}](${relLink}) |`,
      );
      seq += 1;
    }
    indexLines.push('');
  }

  const reportDir = path.join(ROOT_DIR, 'report');
  fs.mkdirSync(reportDir, { recursive: true });
  const mindmapOut = path.join(reportDir, 'ia-mindmap.md');
  const screenshotsIndexOut = path.join(reportDir, 'screenshots-index.md');
  fs.writeFileSync(mindmapOut, mindmapLines.join('\n'), 'utf8');
  fs.writeFileSync(screenshotsIndexOut, indexLines.join('\n'), 'utf8');

  console.log(
    JSON.stringify({
      ok: true,
      build_id: buildId,
      spec_rev: specRev,
      pages: totalPages,
      states: totalStates,
      interactions_verified: `${totalVerified}/${totalDeclared}`,
      outputs: ['report/ia-mindmap.md', 'report/screenshots-index.md'],
    }),
  );
}

main();
