# 跨会话切片交接文档：`S0 (GAP-01)` → `S1 (GAP-02)`

> **用途说明**：本文件为「一会话对应一切片」协作模式下的接续摘要，供人类审查与下一实现会话快速入场。**项目唯一权威进度与缺口状态仍以 [reasoning/process.md](../reasoning/process.md) §1 为准**；`handoff/` 目录专用于 macOS → Windows Axure RP 9 机器契约包，严禁将自然语言交接文档写入 `handoff/`。

---

## 1. 交接元信息与基线快照

| 项目 | 当前值 |
| --- | --- |
| **上一切片** | `S0` / `GAP-01`（`VERIFIED`，放行，建议人机确认 S0 截图视觉基调后推进 `S1`） |
| **下一认领** | `S1` / `GAP-02`（刻度：`L2` — 打通“发活动 → 后台审核 → 报名电子票 → 现场核销加青春值”核心业务闭环） |
| **绑定构建摘要** | `build_id`: `build-78b41c272a42` |
| **绑定契约摘要** | `spec_rev`: `dbad6540ea87c82c`（对应 `specs/{ia-routes,design-tokens,flows}.json`） |
| **本机环境快照** | macOS、Node `v22.22.3`、`pnpm 11.5.1`（[app/pnpm-workspace.yaml](../app/pnpm-workspace.yaml) 已配置 `allowBuilds: { esbuild: true }`）、`playwright-core 1.65.2` 调用 `/Applications/Google Chrome.app` |
| **Git 仓库状态** | 仓库当前尚未建立初始 commit（所有文件处于工作区未提交状态） |

---

## 2. S0 已落地资产与入口地图（按 `M1–M7`）

- **`M1`（SSOT 只读桥接）**：
  - [specs/ia-routes.json](../specs/ia-routes.json)（25 页 / 54 态 / 72 项声明交互）、[specs/design-tokens.json](../specs/design-tokens.json)、[specs/flows.json](../specs/flows.json)
  - [scripts/sync-tokens.mjs](../scripts/sync-tokens.mjs) → 在 `predev` / `prebuild` 自动生成 [app/src/styles/tokens.css](../app/src/styles/tokens.css)
  - [app/src/specs/index.ts](../app/src/specs/index.ts) 提供类型化访问器 `iaRoutes`、`designTokens`、`flows`、`getPageSpec`、`getRouteByPageId` 与运行时 `applyDesignTokens()`
- **`M2`（共享领域状态引擎）**：
  - [app/src/store/types.ts](../app/src/store/types.ts)：领域模型定义（`User`、`Activity`、`TicketTier`、`Ticket`、`WaitlistEntry`、`NotificationItem`）
  - [app/src/store/domain.ts](../app/src/store/domain.ts)：Fail-Fast 迁移边校验（`assertActivityTransition`、`assertTicketTransition`）、余票占用统计（`getTierOccupiedCount`、`isActivityFull`）、候补排序（`sortWaitlistEntries`）
  - [app/src/store/seed.ts](../app/src/store/seed.ts)：消费 `flows.seed_personas`（含 `u-student-unverified`、`u-student-a`、`u-student-b`、`u-student-lowcredit`、`u-org-photo`、`u-admin`）与 5 个种子活动（含满员可候补 `act-photo`、待审 `act-pending-hackathon`）
  - [app/src/store/usePlatformStore.ts](../app/src/store/usePlatformStore.ts)：Zustand + `localStorage`（持久化键名：`xiaoju-platform-store-v1`）
- **`M3 / M4 / M7`（前端壳层、原语与 4 个 S0 页面）**：
  - 壳层：[AppShell.tsx](../app/src/components/shell/AppShell.tsx)（`<640px` 底栏 / `640-1023px` 72px 侧轨 / `>=1024px` 顶栏）、[AdminShell.tsx](../app/src/components/shell/AdminShell.tsx)（`>=1024px` 228px 固定侧栏 / `<1024px` 原生抽屉）、[SpecShell.tsx](../app/src/components/shell/SpecShell.tsx)、外置 [DemoHarnessBar.tsx](../app/src/components/shell/DemoHarnessBar.tsx)（`?capture=1` 返回 `null`）
  - 原语：[Button.tsx](../app/src/components/primitives/Button.tsx)、[Badge.tsx](../app/src/components/primitives/Badge.tsx)、[StatusTag.tsx](../app/src/components/primitives/StatusTag.tsx)、[ModalDialog.tsx](../app/src/components/primitives/ModalDialog.tsx)、[PopoverPanel.tsx](../app/src/components/primitives/PopoverPanel.tsx)、[ResponsiveTable.tsx](../app/src/components/primitives/ResponsiveTable.tsx)、[Toast.tsx](../app/src/components/primitives/Toast.tsx)
  - 样式：[layers.css](../app/src/styles/layers.css)、[tokens.css](../app/src/styles/tokens.css)、[base.css](../app/src/styles/base.css)、[primitives.css](../app/src/styles/primitives.css)、[layout.css](../app/src/styles/layout.css)、[responsive.css](../app/src/styles/responsive.css)、[pages.css](../app/src/styles/pages.css)
  - 4 个 S0 页面：[HomePage.tsx](../app/src/mobile/HomePage.tsx)（`m-home`）、[ActivityDetailPage.tsx](../app/src/mobile/ActivityDetailPage.tsx)（`m-activity-detail`）、[AdminActivitiesPage.tsx](../app/src/admin/AdminActivitiesPage.tsx)（`admin-activities`）、[DesignTokensPage.tsx](../app/src/spec-views/DesignTokensPage.tsx)（`spec-design-tokens`）
  - 路由与占位：[App.tsx](../app/src/App.tsx)（从 `iaRoutes.pages` 映射全 25 路由，未到切片页暂由 [SliceDeferredPage.tsx](../app/src/components/SliceDeferredPage.tsx) 承接）
  - 本地静态 SVG 资源：[app/public/assets/](../app/public/assets/)（`brand-logo.svg` 与 5 张 `covers/*.svg`，无外链 URL）
- **`M5`（确定性采集器）**：
  - [scripts/capture.mjs](../scripts/capture.mjs) → 产出 [handoff/manifest.json](../handoff/manifest.json)、[handoff/acceptance-checklist.json](../handoff/acceptance-checklist.json)、8 张 `handoff/screenshots/{mobile,admin,spec}/*.png` 与 `handoff/assets/`
- **`M6`（四退出码边界校验器）**：
  - [checks/run.mjs](../checks/run.mjs) 与 [checks/lib/{meta,pr01,pr06,pr07}.mjs](../checks/lib/meta.mjs)（`PR-02..05` 当前按规则返回 `exit: 3` 占位）

---

## 3. S0 实测验收证据与标准单行交接

- `pnpm --dir app typecheck && pnpm --dir app build`：通过
- `node scripts/capture.mjs --slice=S0`：退出码 `0`，产出 8 态截图，S0 交互验证 `14/14`（全量 `14/72`，`overall_coverage: 0.1944`）
- `node checks/run.mjs PR-01@1 manifest-integrity`：`exit: 0`（`severe_count: 0`，`demo_shell_count: 0`）
- `node checks/run.mjs PR-06@1 evidence-binding`：`exit: 0`（`build_id`、`spec_rev`、`total_declared_interactions=72` 全匹配）
- `node checks/run.mjs PR-07@1 responsive-layout`：`exit: 0`（`390×844` / `768×1024` / `1440×900` × 4 页 = 12 项矩阵零横向溢出、壳层与表格折叠切换正常）
- `ACP-01` 扰动 ①（双端联动）：`/admin/activities` 审核通过 `act-pending-hackathon` 后，`/m/home?capture=1` 实时可见（`beforeVisible: 0 → afterVisible: 1`，`demoCount: 0`）
- `ACP-01` 扰动 ②（陈旧 Spec 拦截）：临时改 `specs/ia-routes.json` 标题不重采时，`PR-06@1` 稳定返回 `exit: 1`；还原后恢复 `exit: 0`

**标准单行交接（S0 基线）**：
- **实现行**：`build-78b41c272a42 / S0` · `app/src/{specs,store,styles,components,mobile/HomePage,mobile/ActivityDetailPage,admin/AdminActivitiesPage,spec-views/DesignTokensPage}` + `scripts/{sync-tokens,capture}.mjs` + `checks/run.mjs` · `REQ-10@v1 / DES-01,02,06@v1 / DES-FE-01..05@v1 / specs/*.json (spec_rev: dbad6540ea87c82c)` · `handoff/manifest.json`、`handoff/acceptance-checklist.json` · `其余 21 页当前由 SliceDeferredPage 承接路由占位；回退至 S0 构建通过点`
- **测试行**：`build-78b41c272a42 / S0` · `ACP-01`（`?capture=1` 跨 `390×844` / `768×1024` / `1440×900` 访问 4 页、后台审核同步扰动、陈旧 Spec 扰动） · 预期与实测一致：`PR-01@1=0`、`PR-06@1=0`（扰动后 `1`，还原后 `0`）、`PR-07@1=0`（12/12 通过），双端同步 `0→1` · 证据：`handoff/screenshots/` 8 张截图、`checks/run.mjs` 单行 JSON · `未覆 S1-S4 业务流（PR-02..05 当前返回 exit: 3）及 Windows 端 RP9 打开精度`

---

## 4. 已解决坑点与 S1 必守约束

1. **弹窗与抽屉必须留在 `[data-capture-root]` 内部**：严禁将 `<dialog>` 通过 React Portal 挂载到 `document.body`；否则 `scripts/capture.mjs` 无法提取弹窗元素相对坐标。统一复用 [ModalDialog.tsx](../app/src/components/primitives/ModalDialog.tsx)（原生 `showModal()`、无手写 `role="dialog"` / `aria-modal` / `body` 锁滚、`close` 时重置 `dialog.returnValue = ''`、破坏性确认将 `autoFocus` 放在“取消”按钮上）。
2. **外置演示壳隔离**：[DemoHarnessBar.tsx](../app/src/components/shell/DemoHarnessBar.tsx) 必须保持在 `[data-capture-root]` 外部，且 `?capture=1` 返回 `null`。
3. **pnpm v11 构建脚本白名单**：保留 [app/pnpm-workspace.yaml](../app/pnpm-workspace.yaml) 的 `allowBuilds: { esbuild: true }`，不要写已被 pnpm 11 忽略的 `package.json` `pnpm.onlyBuiltDependencies` 字段。
4. **Playwright 无痕上下文下的角色持久化**：新开 `browser.newContext()` 时 `localStorage` 为空，Zustand `persist` 在首次写操作前不会落盘。切换角色请沿用 `scripts/capture.mjs` 的合并写入方式（构造/更新 `{ state: { ...existing, currentUserId: uid }, version: 0 }` 后 `page.reload()`）。
5. **移动端浮层遮挡与滚动安全区**：交互验证打开 `popover="auto"`（如 `#detail-share-popover`）后必须先点击关闭按钮再操作页面下方元素；保留 [base.css](../app/src/styles/base.css) 中 `html` 的 `scroll-padding-block-start/end`，防止 Playwright 滚动定位时被粘性底栏/行动条遮挡。
6. **`activity-card` 容器查询防溢出**：[responsive.css](../app/src/styles/responsive.css) 中 `@container activity-card (inline-size >= 320px)` 的 `.xj-activity-card__media` 必须使用 `inline-size: 100%; aspect-ratio: 4 / 3;`，**禁止加 `block-size: 100%`**（会导致图片宽度反推超出 `120px` 网格列并遮挡右侧文字）。
7. **未提交 Git 保护**：当前 `specs/*.json` 未进 Git commit，运行 `PR-06` 篡改扰动测试时务必先将原文件内容读入内存并在 `finally` 中原样写回，严禁使用 `git checkout`。

---

## 5. 下一会话（`S1` / `GAP-02`）启动清单

### 5.1 本切片范围与 1+3 划界（详见 [reasoning/process.md](../reasoning/process.md#L45-L56)）
- **目标页面（10 页，读取自 `specs/ia-routes.json` `slice: "S1"`）**：
  - 移动端 9 页：`m-login`、`m-auth-verify`、`m-interests`、`m-checkout`、`m-tickets`、`m-ticket-detail`、`m-org-dashboard`、`m-org-publish`、`m-org-checkin`
  - 后台端 1 页：`admin-users`
- **基本流（1）**：组织者发布多票种活动并提交审核 → 管理员在 `/admin/users` 审过学生实名、在 `/admin/activities` 审过活动 → 已认证学生选择早鸟票模拟支付生成电子票二维码 → 组织者在 `/m/organizer/activity/:id/checkin` 输码/扫码核销签到，票券转为 `checked_in` 且学生青春值按 `specs/flows.json` 自动入账。
- **关键备用流（3）**：
  1. `u-student-unverified` 或被封禁账号点击报名/发布被全局守卫明确拦截且零出票（`PR-04`）；
  2. 同一张电子票连续核销两次，第二次拒绝且青春值与流水只记一次（`PR-03`）；
  3. 报名超单人限购或库存为 `0` 时拒绝出票，且已核销票券不可再退票（`PR-02`）。
- **留白**：候补递补事务、活动取消批量退款、青春值商城兑换、爽约扣分留在 `S2`；搜索/消息私信/评价相册/看板留在 `S3`。

### 5.2 S1 须同步升级的检查与采集边界
- **`M6` 升级真实校验**：在 `checks/run.mjs` 将 `PR-02@1`、`PR-03@1`（核销部分）、`PR-04@1`（认证/封禁/审核联动）从 `exit: 3` 占位替换为真实可运行检验（并保留已有 `PR-01@1`、`PR-06@1`、`PR-07@1` 通过）。
- **`M5` / `M6` 累计切片口径**：将 `scripts/capture.mjs` 与 `checks/lib/{pr01,pr07}.mjs` 扩展为支持累计切片（如 `--slice=S1` 自动覆盖 `S0 + S1` 全部 14 页及其 `capture_states`，避免覆盖丢弃 `S0` 截图与清单），并确保 `S1` 通过 [acceptance-plan.md](../reasoning/acceptance-plan.md#L30-L47) 的 `ACP-02`。

---

### 5.3 可直接复制到下一会话的启动 Prompt

```text
请进入仓库 /Users/artechphy/Documents/原型/推理框架/project/school-platform，你负责本项目的【实现层（实现 + 测试）】，接续上一切片 S0 继续推进。

1. 先按顺序阅读：handoff-notes/S0-to-S1.md、reasoning/requirements.md、reasoning/design.md、reasoning/frontend-design.md、reasoning/process.md、reasoning/acceptance-plan.md，以及 specs/*.json。
2. 认领 reasoning/process.md 中的 GAP-02（切片 S1，共 10 页：m-login、m-auth-verify、m-interests、m-checkout、m-tickets、m-ticket-detail、m-org-dashboard、m-org-publish、m-org-checkin、admin-users），严格遵守「1 条基本流 + 3 条关键备用流」划界，不提前铺开 S2/S3 页面。
3. 严守约定：
   - 路由、Design Tokens、状态机、分值与覆盖率分母（72）只从 specs/*.json 读取；
   - 遵守 S0-to-S1.md §4 中列出的全部原生浮层（<dialog> 留在 [data-capture-root] 内）、演示壳隔离（?capture=1 隐藏）与响应式容器查询约定；
   - 在 checks/run.mjs 激活 PR-02@1、PR-03@1、PR-04@1 真实校验，并将 capture.mjs 与 PR-01/PR-07 升级为累计覆盖 S0+S1（14 页）；
   - 发现设计证伪严禁静默 hack，按 process.md §3 固定四字段反例回报。
4. 先给出 S1 的实现计划，完成后跑通 ACP-02 与 PR-01/02/03/04/06/07@1（全部 exit: 0），更新 reasoning/process.md §1 缺口状态，并输出标准单行实现/测试交接及 S1-to-S2 交接文档。
```
