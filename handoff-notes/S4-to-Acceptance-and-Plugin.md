# 跨会话总交接文档：`S4 (GAP-05)` → 整项目独立验收签认 & 可复用插件化封装

> **用途说明**：本文件用于接续启动新会话，同时承载两项收口工作：**（A）对「校聚 (XiaoJu)」全量项目执行独立验收、视觉抽检与 GitHub 推送签认**；**（B）将本项目验证过的《Agent Engineering 工程设计框架》与双端蓝图采集流水线抽离封装为可复用的 Antigravity 插件**。  
> **权威与目录铁律**：项目唯一权威进度与缺口状态仍以 [reasoning/process.md](../reasoning/process.md) §1 为准；`handoff/` 目录专用于 macOS → Windows Axure RP 9 机器契约包，严禁将自然语言交接文档写入 `handoff/`。

---

## 1. 交接元信息与全量基线快照

| 项目 | 当前值 |
| --- | --- |
| **当前切片与缺口** | `S0`–`S4`（`GAP-01`–`GAP-05`）已全部达到技术 `VERIFIED`；当前停留在**最终人机视觉抽检与签认前** |
| **下一会话核心任务** | ① 独立整项目验收（绑定对象 → 业务与视觉核查 → 签认后推送 GitHub）；② 将可复用方法论与工程流水线封装为 Antigravity 插件 |
| **绑定构建摘要** | `build_id`: `build-a4dbc1e5d323` |
| **绑定契约摘要** | `spec_rev`: `dbad6540ea87c82c`（对应 `specs/{ia-routes,design-tokens,flows}.json`） |
| **全量覆盖率快照** | 已实现 `25 / 25` 页（`100%`）、`54 / 54` 采集态（`100%`）、`72 / 72` 声明动态交互（`100%` ≥ `90%` 底线）、`7 / 7` 边界规则全绿 |
| **报告同源产物** | [report/ia-mindmap.md](../report/ia-mindmap.md)（25 页 / 72 交互一一对齐）、[report/screenshots-index.md](../report/screenshots-index.md)（54 态全量索引） |
| **本机环境快照** | macOS、Node `v22.22.3`、`pnpm 11.5.1`（`app/pnpm-workspace.yaml` 已配置 `allowBuilds: { esbuild: true }`）、`playwright-core` 调用 `/Applications/Google Chrome.app` |
| **Git 仓库状态** | 仓库当前尚未建立初始 commit（所有文件处于工作区未提交状态；**验收签认前严禁擅自提交或推送**） |

---

## 2. 全局资产地图与全量实建 UML 架构图（As-Built Snapshot）

### 2.1 全量实建系统架构图（截至 `S4` 收口）

```mermaid
flowchart LR
    subgraph SSOT["单一事实源（已生效）"]
        Specs["specs/*.json\n25页路由 · 色板断点 · 状态机与青春值规则"]
    end

    subgraph App["前端响应式应用 app/（React + Vite + Zustand）"]
        Store["共享状态引擎 (M2)\n全量闭环已通：认证封禁 · 兴趣推荐 · 多票种发布 · 模拟支付\n原子候补递补 · 取消批量退款 · 扫码核销发分 · 爽约扣信用\n青春值商城/改分同步 · 公告/私信双视角 · 首评防刷分相册 · 聚合看板"]

        subgraph Front["前台响应式壳 AppShell（390/768/1440 自适应）"]
            F_Done["已落地 17 / 17 页（41 态）"]
        end

        subgraph Admin["后台响应式壳 AdminShell（1440/768/390 自适应）"]
            A_Done["已落地 6 / 6 页（11 态）"]
        end

        subgraph SpecView["规范视图 SpecShell"]
            S_Done["已落地 2 / 2 页（2 态）\n视觉设计规范页 · 全局交互规范页"]
        end
    end

    subgraph Pipeline["采集、校验与报告同源导出（S4 全量收口）"]
        Cap["Playwright 全量采集\nscripts/capture.mjs --slice=ALL"]
        Pkg["handoff/ 交接包\n54 张纯净截图 + manifest + checklist (100%)"]
        Chk["边界校验 checks/run.mjs\nPR-01 · PR-02 · PR-03 · PR-04 · PR-05 · PR-06 · PR-07 (全 0)"]
        Report["report/ 同源导出\nia-mindmap.md (25页) · screenshots-index.md (54态)"]
    end

    Specs --> Store & Front & Admin & SpecView & Report
    Store <--> F_Done & A_Done
    F_Done & A_Done & S_Done --> Cap --> Pkg --> Chk
    Pkg --> Report
    App --> Chk

    style F_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style A_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style S_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style Store fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Pkg fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Chk fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Report fill:#ECFDF5,stroke:#10B981,stroke-width:2px
```

### 2.2 双目录权威资产索引

#### A. 上级方法论母仓（`/Users/artechphy/Documents/原型/推理框架/`）
| 资产路径 | 角色与主要内容 | 插件化参考价值 |
| --- | --- | --- |
| [agent_engineering_framework.md](../../agent_engineering_framework.md) | 《Agent Engineering 工程设计框架（v0.3.1）》唯一权威定稿：三层六环节、1+3 边界、四退出码 JSON、A/B/C/D 证伪处置与周期末审计对齐协议 | **方法论母本**（对应插件核心工作流与审计协议） |
| [优化项.md](../../优化项.md) | 基于本项目实跑提炼的演进项：`OPT-01`（Orchestrator + KV 前缀缓存友好切片策略）、`OPT-02`（人读进度日志 + 实建 UML + 折叠机器单行双轨汇报） | **v0.4 升级输入**（建议一并固化到插件或反哺框架定稿） |
| [handoff.md](../../handoff.md) | v0.3.1 原始定稿交接记录（含框架 7 条不可回退架构决策） | 背景追溯参考 |

#### B. 目标实践项目仓（`/Users/artechphy/Documents/原型/推理框架/project/school-platform/`）
| 资产域 | 关键文件 / 目录 | 职责与当前状态 |
| --- | --- | --- |
| **推理层文档** | [reasoning/requirements.md](../reasoning/requirements.md)、[design.md](../reasoning/design.md)、[frontend-design.md](../reasoning/frontend-design.md)、[process.md](../reasoning/process.md)、[acceptance-plan.md](../reasoning/acceptance-plan.md)、[progress-log.md](../reasoning/progress-log.md) | 标准层（`REQ-01..10`, `DES-01..06`, `DES-FE-01..05`）+ 计划层（`GAP-01..05`, `ACP-01..05`）+ 人读进度日志与实建 UML |
| **机器契约 SSOT (`M1`)** | [specs/ia-routes.json](../specs/ia-routes.json)、[specs/design-tokens.json](../specs/design-tokens.json)、[specs/flows.json](../specs/flows.json) | 25 页路由 / 54 态 / 72 项声明交互、双端色板断点与状态机唯一事实源（`spec_rev: dbad6540ea87c82c`） |
| **共享状态引擎 (`M2`)** | [app/src/store/](../app/src/store)（`types.ts`, `domain.ts`, `seed.ts`, `usePlatformStore.ts`） | Zustand + `localStorage` 原子事务、候补信用排序递补、批量退款、青春值规则同步、私信与防刷分评价 |
| **前端视图 (`M3/M4/M7`)** | [app/src/mobile/](../app/src/mobile)（17 页）、[app/src/admin/](../app/src/admin)（6 页）、[app/src/spec-views/](../app/src/spec-views)（2 页）、[components/](../app/src/components)、[styles/](../app/src/styles) | 100% 流体响应式应用（`<dialog>` / `popover` / `@container` / `DemoHarnessBar` `?capture=1` 隔离） |
| **采集与报告脚本 (`M5/M7`)** | [scripts/sync-tokens.mjs](../scripts/sync-tokens.mjs)、[scripts/capture.mjs](../scripts/capture.mjs)、[scripts/export-report-assets.mjs](../scripts/export-report-assets.mjs) | Tokens 同步、Playwright 25 页 / 54 态 / 72 交互采集、XMind 大纲与截图索引同源导出 |
| **边界校验 (`M6`)** | [checks/run.mjs](../checks/run.mjs)、[checks/lib/](../checks/lib)（`meta.mjs`, `pr01.mjs`..`pr07.mjs`） | 7 条总体防御规则四退出码 JSON 校验器（全部激活并通过） |
| **交付产物 (`handoff/` & `report/`)** | [handoff/manifest.json](../handoff/manifest.json)、[handoff/acceptance-checklist.json](../handoff/acceptance-checklist.json)、`handoff/screenshots/`（54 PNG）、`handoff/assets/`、[report/ia-mindmap.md](../report/ia-mindmap.md)、[report/screenshots-index.md](../report/screenshots-index.md) | 供 Windows 端还原 `.rp` 的确定性契约包及课程设计报告素材 |
| **切片交接留痕** | [S0-to-S1.md](./S0-to-S1.md)、[S1-to-S2.md](./S1-to-S2.md)、[S2-to-S3.md](./S2-to-S3.md)、[S3-to-S4.md](./S3-to-S4.md)、本文件 | 跨切片与跨会话接力摘要 |

---

## 3. `S0`–`S4` 累计实测证据、标准单行交接与实战避坑清单

### 3.1 `PR-01`–`PR-07` 与 `ACP-01`–`ACP-05` 累计实测总览

| 校验项 / 场景 | 验证范围与关键观测 | 当前结果 |
| --- | --- | --- |
| `pnpm --dir app typecheck && pnpm --dir app build` | TypeScript 编译检查 + `sync-tokens.mjs` + Vite 生产打包 | `exit: 0` |
| `node scripts/capture.mjs --slice=ALL` | 全量 25 页 / 54 态截图 + DOM 相对坐标提取 + 72/72 真浏览器交互验证 | `exit: 0`（`overall_coverage: 1`） |
| `node scripts/export-report-assets.mjs` | `build_id` / `spec_rev` 强校验 + 54 张 PNG 尺寸核验 + 导出 `report/` 两份文档 | `exit: 0`（`25 页 / 54 态 / 72/72`） |
| `PR-01@1 manifest-integrity-full` | 54/54 态 PNG 物理存在、尺寸严格匹配 `390×844` / `1440×900`、零调试壳污染、全 POSIX 相对路径 | `exit: 0`（`severe: 0, minor: 0`） |
| `PR-02@1 state-invariants` | 状态机合法迁移、限购与零库存拦截、互斥终态、取消活动零有效票残留 | `exit: 0` |
| `PR-03@1 waitlist-and-checkin` | 单次核销发分守恒、重复核销拒绝、已签到爽约免疫、满员按 `(creditScore DESC, enqueuedAt ASC)` 递补 | `exit: 0` |
| `PR-04@1 dual-end-sync` | 10 项双端联动（未认证/封禁拦截、审人审活动、改积分规则、公告未读角标、私信互通、首评防刷分相册、实时看板） | `exit: 0` |
| `PR-05@1 coverage-and-routes` | 25 条路由零 404 / 零控制台与 HTTP 错误、动态交互覆盖率 `72 / 72 = 1.0 >= 0.90` | `exit: 0` |
| `PR-06@1 evidence-binding` | `manifest.json` 与 `acceptance-checklist.json` 的 `build_id`、`spec_rev`、72 分母全一致 | `exit: 0`（`mismatches: []`） |
| `PR-07@1 responsive-layout` | `390×844` / `768×1024` / `1440×900` × 25 页 = `75` 项响应式矩阵零横向溢出、壳层切换与按钮热区达标 | `exit: 0`（`failures: []`） |
| `ACP-05` 独立核验 | `ia-mindmap.md` 精确含 25 个 `####` 页与 72 项交互；`screenshots-index.md` 索引 54 态均物理存在且零外链 | `exit: 0` |

### 3.2 `S4` 基线标准单行交接

- **实现行**：`build-a4dbc1e5d323 / S4` · `app/src/{spec-views/GlobalInteractionsPage,components/shell/{SpecShell,DemoHarnessBar},App,styles/pages}` + `scripts/{capture,export-report-assets}.mjs` + `checks/lib/{pr05,pr07}.mjs` + `package.json` + `reasoning/{process,progress-log}.md` · `REQ-10@v1 / DES-06@v1 / DES-FE-01..05@v1 / specs/*.json (spec_rev: dbad6540ea87c82c)` · `handoff/{manifest,acceptance-checklist}.json`（25 页 / 54 态 / `72/72`, `1.0`）+ `report/{ia-mindmap,screenshots-index}.md` · `全量 25 页收口完成；回退至 S3 放行点`
- **测试行**：`build-a4dbc1e5d323 / S4` · `ACP-05`（全量 25 页 / 54 态 / 72 交互采集、同源报告一致性核验与 25 页 × 3 视口 75 项矩阵） · 预期与实测一致：`PR-01@1=0`、`PR-02@1=0`、`PR-03@1=0`、`PR-04@1=0`、`PR-05@1=0`、`PR-06@1=0`、`PR-07@1=0`，`72/72` 交互实测通过 · 证据：`handoff/screenshots/` 54 张截图、`report/{ia-mindmap,screenshots-index}.md`、`checks/run.mjs` 单行 JSON · `未覆 Windows 端 Axure RP 9 原生 .rp 编译与课程设计报告正文排版；待人机签认后推 GitHub`

### 3.3 `S0`–`S4` 实战避坑清单（建议沉淀进插件约束模板）

1. **纯净视口与演示壳物理隔离**：`<dialog>`、`popover` 与 `<Toast>` 必须留在 `[data-capture-root]` 内部；`DemoHarnessBar` 必须留在外部且在 `?capture=1` 时返回 `null`。
2. **现代响应式 CSS 铁律**：禁用 `100vw`（改用 `100%` / `100dvw` + `100dvh`）；横向卡片封面避免 `block-size: 100%` 与 `aspect-ratio` 冲突挤占右侧文字；多组筛选胶囊包进 `.xj-pill-row` 横向内滚，防止 `390×844` 折行把空态主按钮挤出首屏。
3. **表单与粘性面板布局**：操作控制台使用纵排 `.xj-detail-sticky-panel`（`< 820px` 垂直流、`>= 820px` 右侧粘性停靠），勿复用底部横排行动栏；后台默认态含 `<ResponsiveTable>`，窄屏下靠 `@container data-table` 自动卡片化。
4. **状态落盘与跨视角测序**：Zustand 首屏无痕打开需通过 `onRehydrateStorage` 确保种子同步落盘；涉及“进入即自动标已读”的页面（如 `ChatPage`），切换角色前先跳回列表路由再重载，避免误消红点。
5. **异步 Toast 与严格类型索引**：含 Toast 截图前等待 `2350ms` 超过驻留期避免遮挡页面内容；TS 读取 JSON 常量对象索引需显式标注 `Record<UnionKey, ...>`，禁止隐式 `any`。
6. **禁止外链与 `data:` URL**：静态资源一律收口本地 `app/public/assets/` 并由采集脚本复制至 `handoff/assets/`，保证离线还原可用。

---

## 4. 下一会话任务 A：整项目独立验收、视觉抽检与 GitHub 推送签认指引

新会话作为**独立整项目验收视角**，须严格遵守 `agent_engineering_framework.md` §4.3 周期末三步对齐协议（**先判整体业务与视觉，再核对局部脚本**，禁止未核实就口头放行）：

1. **绑定当前仓态对象**：确认 `computeBuildId()`、`computeSpecRev()` 与 `handoff/{manifest,acceptance-checklist}.json`、`report/*` 一致。
2. **整体业务与交互实测复核（`ACP-01`–`ACP-05`）**：
   - 可启动本地服务 `pnpm --dir app dev`（或预览 `app/dist`）抽检真实浏览器交互；
   - 核对是否存在“空按钮凑数”“双端状态割裂”“`?capture=1` 演示条泄漏”或“硬编码覆盖 `specs/*.json`”等 Goodhart 行为。
3. **重点视觉截图与报告抽检清单**：
   - **移动端代表态（`390×844`）**：`m-home__default.png`、`m-search__empty.png`、`m-activity-detail__full-waitlist.png`、`m-checkout__payment-modal.png`、`m-ticket-detail__active-qr.png`、`m-org-checkin__duplicate-rejected.png`、`m-messages__notifications.png`、`m-review__highlight-album.png`、`m-youth-points__insufficient-blocked.png`、`m-profile__credit-log.png`
   - **Web 后台代表态（`1440×900`）**：`admin-dashboard__default.png`、`admin-users__student-audit.png`、`admin-activities__detail-drawer.png`、`admin-orders__refunds.png`、`admin-points__rules-config.png`、`admin-announcements__default.png`
   - **规范页与报告导出**：`spec-design-tokens__default.png`、`spec-global-interactions__default.png`、[report/ia-mindmap.md](../report/ia-mindmap.md)、[report/screenshots-index.md](../report/screenshots-index.md)
4. **本地规则脚本复验**：全套运行 `PR-01@1 manifest-integrity-full` 与 `PR-02..07@1` 确认全 `0`。
5. **人机签认与 GitHub 推送（仅在用户明确签认后执行）**：
   - 核查 `.gitignore`（确保忽略 `node_modules/`、`app/dist/`、`.DS_Store` 等构建缓存，同时**保留** `handoff/`、`report/`、`specs/`、`reasoning/` 供 Windows 端拉取）；
   - 创建干净 commit 并推送至 GitHub 远程仓库。

---

## 5. 下一会话任务 B：封装为可复用 Antigravity 插件的蓝图与待决策点

### 5.1 复用边界切分（严防把“校聚业务”写死进插件）

| 归属分类 | 应沉淀进插件的通用能力 | 必须留在具体项目中的内容（不进插件） |
| --- | --- | --- |
| **方法论与流程工作流** | 《Agent Engineering 工程设计框架（v0.3.1 + `OPT-01`/`OPT-02`）》：三层六环节、1+3 划界、A/B/C/D 证伪处置、四段式人读汇报 + As-Built UML、`process.md` / `progress-log.md` / `acceptance-plan.md` 模板 | 校聚具体需求（`REQ-01..10`）、校园活动业务规则与时序图 |
| **契约与脚本骨架** | SSOT 三文件 Schema 模板（`ia-routes` / `design-tokens` / `flows`）、`checks/run.mjs` 四退出码 JSON 协议（`0/1/2/3`）框架、通用 `PR-01`（交接包完整性）/ `PR-06`（构建与契约绑定）/ `PR-07`（三档响应式零溢出）通用检查器、Playwright 采集与 `export-report-assets` 导出骨架 | 校聚 25 页具体路由、特定页面采集脚本步骤、校聚领域 Store（候补/青春值/爽约具体断言 `PR-02`/`PR-03`/`PR-04`） |
| **前端工程规范** | `DES-FE-01..05` 响应式断点/`@container`/原生 `<dialog>`/`popover`/流体排版与 `?capture=1` 演示壳隔离约定及 CSS 基础层模板 | 校聚页面 TSX 与校园种子人物数据 |

### 5.2 建议插件架构（须按系统内置 `plugin` 技能规范落地）

> **执行前置**：下一会话动手封装插件前，务必先读取内置技能 `plugin`（`/Users/artechphy/.gemini/antigravity/builtin/skills/plugin/SKILL.md`）与 `agy-customizations`，并先执行 Step 0 插件清点（`lsrpc GetAllPlugins`），核对命名冲突与已装插件边界。

建议插件结构（示例命名暂定 `agent-engineering` 或 `blueprint-harness`，待与用户对齐）：
```text
<plugin-root>/
├── plugin.json                        # 插件元数据（name/version/description）
├── rules/
│   └── AGENTS.md                      # 轻量触发规则：仅对含 reasoning/process.md 或显式启用的项目生效，非目标仓零干扰
├── skills/
│   ├── ae-bootstrap/SKILL.md          # 初始化推理框架（requirements/design/process/acceptance-plan）+ specs/ SSOT 骨架 + 切片规划（含 OPT-01 策略）
│   ├── ae-slice-delivery/SKILL.md     # 单切片 1+3 执行、四字段反例止损、OPT-02 四段式汇报与 As-Built UML 更新
│   ├── ae-blueprint-handoff/SKILL.md  # [可选扩展] 响应式纯净采集（?capture=1）、四退出码校验器与 report/ 同源导出脚手架
│   └── ae-independent-audit/SKILL.md  # 周期末独立整项目验收（先整体业务/视觉、后局部规则、防 Goodhart 裁决）
├── templates/                         # reasoning/*.md、specs/*.schema.json、checks/run.mjs、export-report-assets 模板
└── assets/logo.svg                    # 插件图标（按需）
```

### 5.3 与本机已装插件的职责边界（防规则冲突）

| 本机已装相关插件 | 职责边界划分（新插件不可越界冲突） |
| --- | --- |
| **`project-harness`** | 管仓库通用 `docs/` 八大地图 + `script/` 紧凑日志 Runner + RTM；新插件聚焦 **“v0.3.1 推理框架三层六环节 + V 型纵向切片 + 四退出码边界校验 + 可选蓝图/报告采集”**，规则激活条件明确隔离（仅在采用 `reasoning/process.md` 或用户显式触发时生效） |
| **`agy-coder`** | 管后端 `impl` / `audit` 双 Codex CLI 会话隔离与路由；新插件不介入 Codex 双会话调度，保持纯方法论与蓝图交付职责 |
| **`modern-web-guidance`** | 管现代 HTML/CSS/DOM 原生 API 实时查证；新插件前端模板在执行 UI 实现时显式提示调用它而非重复造轮子 |
| **`test-mode`** | 管本地测试命令与浏览器动作授权；新插件脚本保持单入口命令习惯与之兼容 |

### 5.4 新会话开场必须与用户对齐的 3 个设计决策

1. **插件复用粒度**：做成**纯方法论与通用工程插件**（推理框架 v0.3.1 + 四退出码规则 + 独立审计 + 进度/UML 模板），还是做成**双层/全套蓝图插件**（额外内置 `specs/*.json` + Playwright 纯净视口采集 + XMind/截图索引同源导出脚手架）？
2. **插件名称、存放位置与发布方式**：仅落地本机 `~/.gemini/config/plugins/<name>` 私人复用，还是同时保留源码仓库用于版本管理与分发？
3. **框架文档是否同步升版 `v0.4`**：是否将上级目录 [优化项.md](../../优化项.md) 中的 `OPT-01`、`OPT-02` 及本次 `school-platform`（`25 页 / 54 态 / 72 交互`、7 条边界规则、S0–S4 踩坑经验）正式合入 `agent_engineering_framework.md` 升级为 `v0.4` 并写入插件？

---

## 6. 可直接复制到新会话的启动 Prompt

```text
请进入目录 /Users/artechphy/Documents/原型/推理框架/project/school-platform，先按顺序阅读以下文件：
1. /Users/artechphy/Documents/原型/推理框架/project/school-platform/handoff-notes/S4-to-Acceptance-and-Plugin.md
2. /Users/artechphy/Documents/原型/推理框架/agent_engineering_framework.md
3. /Users/artechphy/Documents/原型/推理框架/优化项.md
4. /Users/artechphy/Documents/原型/推理框架/project/school-platform/reasoning/acceptance-plan.md 与 reasoning/progress-log.md

本次新会话有两个按顺序推进的目标：
【任务 A：整项目独立验收与签认前核查】
- 严格按周期末三步对齐协议（先整体业务流与视觉产物抽检，再核对 PR-01..07@1 与 ACP-01..05），独立复验当前 25 页 / 54 态 / 72 交互与 report/{ia-mindmap,screenshots-index}.md 是否满足全量交付标准；
- 列出需要我人类抽检签认的关键项；在获得我明确签认前，不要执行 git commit 或 git push。

【任务 B：把本项目方法论与可复用流水线封装为 Antigravity 插件】
- 必须先读取内置技能 `plugin`（~/.gemini/antigravity/builtin/skills/plugin/SKILL.md）并按其 Step 0 清点本机已装插件（注意与 project-harness、agy-coder、modern-web-guidance、test-mode 的职责隔离）；
- 完成任务 A 核验汇报的同时，与我对齐 S4-to-Acceptance-and-Plugin.md §5.4 的 3 个设计决策（插件粒度、命名与仓库归属、是否将 OPT-01/OPT-02 合入框架 v0.4），确认后再开始编写并安装插件。
```
