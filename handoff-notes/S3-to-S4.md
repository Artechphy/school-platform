# 跨会话切片交接文档：`S3 (GAP-04)` → `S4 (GAP-05)`

> **用途说明**：本文件为「一会话对应一切片」协作模式下的接续摘要，供人类审查与下一实现会话快速入场。**项目唯一权威进度与缺口状态仍以 [reasoning/process.md](../reasoning/process.md) §1 为准**；`handoff/` 目录专用于 macOS → Windows Axure RP 9 机器契约包，严禁将自然语言交接文档写入 `handoff/`。

---

## 1. 交接元信息与基线快照

| 项目 | 当前值 |
| --- | --- |
| **上一切片** | `S3` / `GAP-04`（`VERIFIED`，已放行进入 `GAP-05`） |
| **下一认领** | `S4` / `GAP-05`（刻度：`L3` — 全局交互规范页、全站 25 页 / 54 态全量蓝图采集与 XMind/报告同源导出收口） |
| **绑定构建摘要** | `build_id`: `build-46c3a312e627` |
| **绑定契约摘要** | `spec_rev`: `dbad6540ea87c82c`（对应 `specs/{ia-routes,design-tokens,flows}.json`） |
| **累计覆盖率快照** | 已实现 `24 / 25` 页（96%）、`53 / 54` 采集态（98.1%）、`71 / 72` 声明交互（`0.9861`）、`7 / 7` 边界规则全部激活通过 |
| **本机环境快照** | macOS、Node `v22.22.3`、`pnpm 11.5.1`（`app/pnpm-workspace.yaml` 已配置 `allowBuilds: { esbuild: true }`）、`playwright-core` 调用 `/Applications/Google Chrome.app` |
| **Git 仓库状态** | 仓库当前尚未建立初始 commit（所有文件处于工作区未提交状态；推送 GitHub 前需完成 `S4` 验收与人机签认） |

---

## 2. 当前实建 UML 架构图与 S3 核心业务时序

> **图例**：实线蓝/绿框 = 截至 `S3` 已真实落地并跑通；虚线灰框 = 仅剩 `spec-global-interactions` 1 页留待 `S4` 切片收口。

### 2.1 当前实建系统架构图（As-Built Snapshot · 截至 `S3`）

```mermaid
flowchart LR
    subgraph SSOT["单一事实源（已生效）"]
        Specs["specs/*.json\n25页路由 · 色板断点 · 状态机与青春值规则"]
    end

    subgraph App["前端响应式应用 app/（React + Vite + Zustand）"]
        Store["共享状态引擎 (M2)\n已通：认证封禁 · 兴趣推荐 · 发活动 · 选票支付 · 原子候补递补 · 取消批量退款\n已通：核销发分 · 爽约扣信用 · 青春值兑换/退分 · 后台改分同步 · 退款/投诉裁决\n已通：公告广播 · 私信已读/未读 · 首评防刷分与相册聚合 · 看板实时聚合"]

        subgraph Front["前台响应式壳 AppShell（390/768/1440 自适应 · 含实时未读角标）"]
            F_Done["已落地 17 / 17 页（S0+S1+S2+S3 全部完成）\n首页 · 搜索筛选 · 详情 · 登录 · 认证 · 兴趣 · 结算支付\n我的票券 · 电子票二维码 · 消息通知 · 私信 · 评价相册 · 青春值商城 · 个人中心\n组织工作台 · 发布多票种 · 扫码核销"]
        end

        subgraph Admin["后台响应式壳 AdminShell（1440/768/390 自适应）"]
            A_Done["已落地 6 / 6 页（S0+S1+S2+S3 全部完成）\n数据统计看板 · 用户资质审核/封禁 · 活动图文审核监管\n订单退款纠纷监管 · 青春值规则与兑换审核 · 平台系统公告"]
        end

        subgraph SpecView["规范视图 SpecShell"]
            S_Done["已落地 1 页（S0）\n视觉设计规范页"]
            S_Todo["占位 1 页（S4）\n全局交互规范页"]
        end
    end

    subgraph Pipeline["采集与质量防线（累计覆盖 S0+S1+S2+S3）"]
        Cap["Playwright 累计采集\nscripts/capture.mjs --slice=S3"]
        Pkg["handoff/ 交接包\n53 张纯净截图 + manifest + checklist (98.61%)"]
        Chk["边界校验 checks/run.mjs\n全部 7 条已激活并通过：PR-01 · PR-02 · PR-03 · PR-04 · PR-05 · PR-06 · PR-07"]
        Report["report/ 同源报告导出 (M7 · S4 待建)\nia-mindmap.md · screenshots-index.md"]
    end

    Specs --> Store
    Specs --> Front
    Specs --> Admin
    Specs --> SpecView
    Specs --> Report
    Store <--> F_Done
    Store <--> A_Done
    F_Done & A_Done & S_Done --> Cap
    Cap --> Pkg
    Pkg --> Chk
    Pkg --> Report
    App --> Chk

    style F_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style A_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style S_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style Store fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Pkg fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Chk fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style S_Todo fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
    style Report fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
```

### 2.2 S3 核心业务闭环交互时序图（公告未读联动 + 私信双视角互通 + 评价防刷分与相册聚合）

```mermaid
sequenceDiagram
    participant Admin as "管理员 (u-admin)"
    participant Store as "共享状态引擎 (M2)"
    participant Stu as "已签到学生 (u-student-a)"
    participant Org as "组织者 (u-org-photo)"

    Admin->>Store: "在 /admin/announcements 发布系统公告"
    Store-->>Stu: "写入 announcement 通知 + AppShell 红色未读角标实时 +1"
    Stu->>Store: "在 /m/messages 点击标为已读"
    Store-->>Stu: "未读角标即时归零"

    Stu->>Store: "在活动详情页发起私信并发送咨询"
    Store-->>Org: "在 /m/messages/chat/:threadId 看到消息并回复"
    Store-->>Stu: "切回学生视角可见未读 +1，打开会话自动标为已读"

    Stu->>Store: "对已签到活动 act-ai-talk 提交首评 (submitReview)"
    Store->>Store: "校验 checked_in 且无历史 review"
    Store-->>Stu: "按 pointsRules.review (+10) 入账 + 标签/照片写入精彩回顾相册"
    Stu->>Store: "尝试重复提交第二次评价"
    Store-->>Stu: "拦截 DUPLICATE_REVIEW（青春值与流水不变）"
    Org->>Store: "在评价页回复参与者 (replyReview)"
    Store-->>Stu: "写入组织者回复与通知（零重复发分）"
```

---

## 3. 截至 S3 已落地资产与入口地图（按 `M1–M7`）

- **`M1`（SSOT 只读桥接）**：
  - [specs/ia-routes.json](../specs/ia-routes.json)（25 页 / 54 态 / 72 项声明交互）、[specs/design-tokens.json](../specs/design-tokens.json)、[specs/flows.json](../specs/flows.json)
  - [app/src/specs/index.ts](../app/src/specs/index.ts)
- **`M2`（共享领域状态引擎）**：
  - [app/src/store/types.ts](../app/src/store/types.ts)：新增 `ChatThread`、`ChatMessage`、`ReviewItem`、`ReviewPhoto`、`AnnouncementItem` 及 `NotificationItem.announcementId`
  - [app/src/store/seed.ts](../app/src/store/seed.ts)：新增 `chatThreads`（`thread-photo-1`、`thread-singer-1`）、`reviews`（`rev-seed-1`、`rev-seed-2`）、`announcements`（`ann-seed-1`、`ann-seed-2`）及对应未读通知
  - [app/src/store/usePlatformStore.ts](../app/src/store/usePlatformStore.ts)：新增 `markNotificationRead`、`markAllNotificationsRead`、`ensureChatThread`、`sendChatMessage`、`markThreadRead`、`submitReview`（未签到与重复提交防刷分守卫 + 回顾相册自动聚合）、`replyReview`、`publishAnnouncement`、`archiveAnnouncement`
- **`M3 / M4 / M7`（前端壳层、原语与 24 个已落地页面）**：
  - 壳层与原语：[AppShell.tsx](../app/src/components/shell/AppShell.tsx)（实时未读红点角标）、[AdminShell.tsx](../app/src/components/shell/AdminShell.tsx)、[SpecShell.tsx](../app/src/components/shell/SpecShell.tsx)、[DemoHarnessBar.tsx](../app/src/components/shell/DemoHarnessBar.tsx)、[primitives/](../app/src/components/primitives)（`ModalDialog`、`PopoverPanel`、`ResponsiveTable`、`QrCard`、`StatusTag`、`Toast`、`Badge`、`Button`）、[layout.css](../app/src/styles/layout.css)、[pages.css](../app/src/styles/pages.css)
  - S0 页面（4 页）：[HomePage.tsx](../app/src/mobile/HomePage.tsx)、[ActivityDetailPage.tsx](../app/src/mobile/ActivityDetailPage.tsx)、[AdminActivitiesPage.tsx](../app/src/admin/AdminActivitiesPage.tsx)、[DesignTokensPage.tsx](../app/src/spec-views/DesignTokensPage.tsx)
  - S1 页面（10 页）：[LoginPage.tsx](../app/src/mobile/LoginPage.tsx)、[AuthVerifyPage.tsx](../app/src/mobile/AuthVerifyPage.tsx)、[InterestsPage.tsx](../app/src/mobile/InterestsPage.tsx)、[CheckoutPage.tsx](../app/src/mobile/CheckoutPage.tsx)、[TicketsPage.tsx](../app/src/mobile/TicketsPage.tsx)、[TicketDetailPage.tsx](../app/src/mobile/TicketDetailPage.tsx)、[OrgDashboardPage.tsx](../app/src/mobile/OrgDashboardPage.tsx)、[OrgPublishPage.tsx](../app/src/mobile/OrgPublishPage.tsx)、[OrgCheckinPage.tsx](../app/src/mobile/OrgCheckinPage.tsx)、[AdminUsersPage.tsx](../app/src/admin/AdminUsersPage.tsx)
  - S2 页面（4 页）：[YouthPointsPage.tsx](../app/src/mobile/YouthPointsPage.tsx)、[ProfilePage.tsx](../app/src/mobile/ProfilePage.tsx)、[AdminOrdersPage.tsx](../app/src/admin/AdminOrdersPage.tsx)、[AdminPointsPage.tsx](../app/src/admin/AdminPointsPage.tsx)
  - S3 移动端页面（4 页）：[SearchPage.tsx](../app/src/mobile/SearchPage.tsx)、[MessagesPage.tsx](../app/src/mobile/MessagesPage.tsx)、[ChatPage.tsx](../app/src/mobile/ChatPage.tsx)、[ReviewPage.tsx](../app/src/mobile/ReviewPage.tsx)
  - S3 后台页面（2 页）：[AdminDashboardPage.tsx](../app/src/admin/AdminDashboardPage.tsx)、[AdminAnnouncementsPage.tsx](../app/src/admin/AdminAnnouncementsPage.tsx)
  - 路由与最后 1 页占位：[App.tsx](../app/src/App.tsx)（24 页已接入，仅剩 `spec-global-interactions` 由 [SliceDeferredPage.tsx](../app/src/components/SliceDeferredPage.tsx) 承接）
- **`M5`（确定性累计采集器）**：
  - [scripts/capture.mjs](../scripts/capture.mjs)：`--slice=S3` 累计覆盖 `S0 + S1 + S2 + S3` 全部 24 页 / 53 态 / 71 项交互
- **`M6`（四退出码边界校验器）**：
  - [checks/run.mjs](../checks/run.mjs) 已全部激活 `PR-01`–`PR-07`（新增 [checks/lib/pr05.mjs](../checks/lib/pr05.mjs)，扩展 [checks/lib/pr04.mjs](../checks/lib/pr04.mjs) 与 [checks/lib/pr07.mjs](../checks/lib/pr07.mjs)）

---

## 4. S3 实测验收证据与标准单行交接

- `pnpm --dir app typecheck && pnpm --dir app build`：`exit: 0`
- `node scripts/capture.mjs --slice=S3`：`exit: 0`，产出 53 态截图，累计验证 `71 / 71`（全量 `71 / 72`，`overall_coverage: 0.9861`）
- `node checks/run.mjs PR-01@1 manifest-integrity`：`exit: 0`（53/53 态齐备，`severe_count: 0, minor_count: 0`）
- `node checks/run.mjs PR-02@1 state-invariants`：`exit: 0`
- `node checks/run.mjs PR-03@1 waitlist-and-checkin`：`exit: 0`
- `node checks/run.mjs PR-04@1 dual-end-sync`：`exit: 0`（全部 10 项双端联动通过：含后台公告→移动端未读角标 `+1`、私信双视角互通消红点、评价防刷分与回顾相册同步、看板实时聚合）
- `node checks/run.mjs PR-05@1 coverage-and-routes`：`exit: 0`（24 路由零 404/零控制台异常，覆盖率 `71/72 = 0.9861 >= 0.90`）
- `node checks/run.mjs PR-06@1 evidence-binding`：`exit: 0`（`build-46c3a312e627` / `spec_rev:dbad6540ea87c82c` / 72 项分母全匹配）
- `node checks/run.mjs PR-07@1 responsive-layout`：`exit: 0`（3 视口 × 24 页 = 72 项矩阵零横向溢出）
- `ACP-04` 端到端全链路扰动：全项通过（`emptyCount: 0`, `resetCount: 4`, `orgSawMsg: true`, `stuSawReply: true`, `unreadBeforeRead: 4`, `unreadAfterAllRead: 0`, `ptsProgression: [65,75,75,75]`, `albumPhotos: [1,2]`, `dupCode: "DUPLICATE_REVIEW"`, `unregCode: "NOT_CHECKED_IN"`, `unreadAfterAnn: 2`, `annVisible: true`, `dashRangeActive: "semester"`, `dashActivities: [5,6]`）

**标准单行交接（S3 基线）**：
- **实现行**：`build-46c3a312e627 / S3` · `app/src/{store/{types,seed,usePlatformStore},components/shell/{AppShell,DemoHarnessBar},mobile/{SearchPage,MessagesPage,ChatPage,ReviewPage,ActivityDetailPage},admin/{AdminDashboardPage,AdminAnnouncementsPage},App,styles/{layout,pages}}` + `scripts/capture.mjs` + `checks/lib/{pr04,pr05,pr07}.mjs` + `checks/run.mjs` · `REQ-06,08,09@v1 / DES-FE-01..05@v1 / specs/*.json (spec_rev: dbad6540ea87c82c)` · `handoff/manifest.json`（53 态）、`handoff/acceptance-checklist.json`（`71/72`, `0.9861`） · `spec-global-interactions 留待 S4 由 SliceDeferredPage 占位；回退至 S2 放行点`
- **测试行**：`build-46c3a312e627 / S3` · `ACP-04`（4 项辅助与看板联动扰动）+ 累计 24 页 × 3 视口（72 项） · 预期与实测一致：`PR-01@1=0`、`PR-02@1=0`、`PR-03@1=0`、`PR-04@1=0`、`PR-05@1=0`、`PR-06@1=0`、`PR-07@1=0`，`71/71` 切片交互通过 · 证据：`handoff/screenshots/` 53 张截图、`checks/run.mjs` 单行 JSON、`ACP-04` 实测 JSON · `未覆 S4 全局交互规范页及 report/ XMind/截图索引导出脚本`

---

## 5. 新增坑点与 S4 必守约束

1. **继承 S0–S2 全部约束**：`<dialog>` 留在 `[data-capture-root]` 内部、`DemoHarnessBar` 位于外部且 `?capture=1` 返回 `null`、禁止 `100vw`、后台页面默认态含 `<ResponsiveTable>`、操作弹 Toast 截图前等待 `2350ms`、禁止外链图片或 `data:` URL。
2. **私信页自动标已读的副作用注意**：`ChatPage` 进入即调用 `markThreadRead(threadId)`；后续任何测试若要验证“切回学生视角后有未读角标”，**必须先跳转到 `/m/messages?capture=1` 再重载切换账号**，避免在 `/m/messages/chat/:threadId` 重载时直接消掉未读。
3. **搜索与多胶囊行防溢出约定**：多组筛选胶囊在移动端必须包在 `.xj-pill-row` 内做横向内滚，避免在 `390×844` 折行撑高首屏、把空态重置主按钮挤出可视区。
4. **S4 收口目标**：
   - 最后 1 页 `spec-global-interactions`（`/spec/global-interactions`，`end: "spec"`）使用 `SpecShell`，与 `DesignTokensPage.tsx` 保持一致视觉规范，提供可交互的导航规则、登录/认证/封禁拦截演示、加载/空态/Toast 反馈样板，标注 `data-interaction-id="spec-int-preview"`；
   - `scripts/capture.mjs` 默认 `--slice=ALL`（或 `--slice=S4`）产出全量 **25 页 / 54 态 / 72 项声明交互**（目标 `72/72 = 1.0`）；
   - `scripts/export-report-assets.mjs` 从 `specs/*.json` 与 `handoff/manifest.json` 同源生成 `report/ia-mindmap.md`（供 XMind 导入，25 页一一对应）与 `report/screenshots-index.md`（供课程设计报告引用，含完整相对路径截图索引）。

---

## 6. 下一会话（`S4` / `GAP-05`）启动清单

### 6.1 本切片范围与 1+3 划界（详见 [reasoning/process.md](../reasoning/process.md#L90-L101)）
- **目标页面（1 页，读取自 `specs/ia-routes.json` `slice: "S4"`）**：
  - 规范端：`spec-global-interactions`（`/spec/global-interactions`）
- **基本流（1）**：实现 `spec-global-interactions`，运行全量 `scripts/capture.mjs` 产出完整 `handoff/`（25 页 / 54 态 / `manifest.json` / `acceptance-checklist.json`），运行 `scripts/export-report-assets.mjs` 生成 `report/ia-mindmap.md` 与 `report/screenshots-index.md`；全部 `PR-01`–`PR-07` 返回 `exit: 0` 且动态交互覆盖率 ≥ 90%（实达 100%）。
- **关键备用流（3）**：
  1. 校验 25 页全量路由在浏览器实测下零 404、零未捕获控制台异常且三档视口零横向溢出（`PR-05`、`PR-07`）；
  2. 校验 `handoff/screenshots/` 所有 54 张图片像素尺寸严格匹配 `390×844` 或 `1440×900` 且零调试壳元素（`PR-01`）；
  3. 校验 `handoff/manifest.json` 与 `acceptance-checklist.json` 的 `build_id`、`spec_rev` 与当前仓态一致（`PR-06`）。
- **留白**：Windows 端 `.rp` 编译脚本及课程设计报告正文润色不在本切片代码范围内。

---

### 6.2 S4 须同步升级的采集、校验与报告导出边界
- **`M5` 全量切片口径**：将 `scripts/capture.mjs` 默认 `--slice=ALL`（及 `--slice=S4`）扩展覆盖全部 **25 页 / 54 态 / 72 项声明交互**（`72 / 72 = 1.0`），同步清理 `spec-global-interactions` 的交互与截图状态验证。
- **`M7` 报告同源导出脚本**：新增 `scripts/export-report-assets.mjs`，从 `specs/*.json` 与 `handoff/manifest.json` 同源导出 `report/ia-mindmap.md`（供 XMind 导入，25 页树形结构与交互数一一对齐）和 `report/screenshots-index.md`（供课程设计报告引用，含全部 54 张截图相对路径与所属页面/状态）。
- **`PR-01@1` 全量校验与 `PR-05@1` 最终收口**：执行 `node checks/run.mjs PR-01@1 manifest-integrity-full` 与全套 `PR-01`–`PR-07@1`（含 25 页 × 3 视口 = 75 项 `PR-07` 矩阵），全部返回 `exit: 0`，在推送 GitHub 前交人类视觉抽检与签认。

---

### 6.3 可直接复制到下一会话的启动 Prompt

```text
请进入仓库 /Users/artechphy/Documents/原型/推理框架/project/school-platform，你负责本项目的【实现层（实现 + 测试）】，接续上一切片 S3 继续收口。

1. 先按顺序阅读：handoff-notes/S3-to-S4.md、reasoning/requirements.md、reasoning/design.md、reasoning/frontend-design.md、reasoning/process.md、reasoning/acceptance-plan.md，以及 specs/*.json。
2. 认领 reasoning/process.md 中的 GAP-05（切片 S4：实现 spec-global-interactions 全局交互规范页、全量 25 页 / 54 态 handoff/ 采集与 report/ 同源导出），严格遵守「1 条基本流 + 3 条关键备用流」划界。
3. 严守约定：
   - 路由、Design Tokens、状态机、分值与覆盖率分母（72）只从 specs/*.json 读取；
   - 遵守 S3-to-S4.md §5 中列出的全部原生浮层、演示壳隔离与响应式约束；
   - 将 scripts/capture.mjs（全量 S4/ALL：25 页 / 54 态 / 72 交互）与 scripts/export-report-assets.mjs（导出 report/ia-mindmap.md 与 report/screenshots-index.md）跑通，并抽检 spec-global-interactions 与关键报告产物；
   - 发现设计证伪严禁静默 hack，按 process.md §3 固定四字段反例回报。
4. 先给出 S4 的实现计划，完成后跑通 ACP-05 与 PR-01..07@1（全部 exit: 0），更新 reasoning/process.md §1 缺口状态与 reasoning/progress-log.md，并输出标准单行实现/测试交接及最终交付清单（推送 GitHub 前先停下来请人类视觉抽检与签认）。
```
