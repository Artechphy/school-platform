# 跨会话切片交接文档：`S1 (GAP-02)` → `S2 (GAP-03)`

> **用途说明**：本文件为「一会话对应一切片」协作模式下的接续摘要，供人类审查与下一实现会话快速入场。**项目唯一权威进度与缺口状态仍以 [reasoning/process.md](../reasoning/process.md) §1 为准**；`handoff/` 目录专用于 macOS → Windows Axure RP 9 机器契约包，严禁将自然语言交接文档写入 `handoff/`。

---

## 1. 交接元信息与基线快照

| 项目 | 当前值 |
| --- | --- |
| **上一切片** | `S1` / `GAP-02`（`VERIFIED`，已放行进入 `GAP-03`） |
| **下一认领** | `S2` / `GAP-03`（刻度：`L2` — 落地“候补按信用优先自动递补 + 活动取消批量退款 + 青春值与防爽约”特色闭环） |
| **绑定构建摘要** | `build_id`: `build-5f1a1dd4bdae` |
| **绑定契约摘要** | `spec_rev`: `dbad6540ea87c82c`（对应 `specs/{ia-routes,design-tokens,flows}.json`） |
| **累计覆盖率快照** | 已实现 `14 / 25` 页（56%）、`32 / 54` 采集态（59.3%）、`43 / 72` 声明交互（`0.5972`）、`6 / 7` 边界规则激活通过 |
| **本机环境快照** | macOS、Node `v22.22.3`、`pnpm 11.5.1`（`app/pnpm-workspace.yaml` 已配置 `allowBuilds: { esbuild: true }`）、`playwright-core` 调用 `/Applications/Google Chrome.app` |
| **Git 仓库状态** | 仓库当前尚未建立初始 commit（所有文件处于工作区未提交状态） |

---

## 2. 当前实建 UML 架构图与 S1 核心业务时序

> **图例**：实线蓝/绿框 = 截至 `S1` 已真实落地并跑通；虚线灰框 = 路由已注册但当前由 `SliceDeferredPage` 占位，留待 `S2–S4` 切片补全。

### 2.1 当前实建系统架构图（As-Built Snapshot · 截至 `S1`）

```mermaid
flowchart LR
    subgraph SSOT["单一事实源（已生效）"]
        Specs["specs/*.json\n25页路由 · 色板断点 · 状态机与青春值规则"]
    end

    subgraph App["前端响应式应用 app/（React + Vite + Zustand）"]
        Store["共享状态引擎 (M2)\n已通：认证封禁 · 兴趣推荐 · 发活动 · 选票支付 · 退票 · 核销发分 · 爽约结算\n待扩：候补自动递补事务 · 积分商城兑换 · 私信评价"]

        subgraph Front["前台响应式壳 AppShell（390/768/1440 自适应）"]
            F_Done["已落地 11 页（S0+S1）\n首页 · 详情 · 登录 · 认证 · 兴趣\n结算支付 · 我的票券 · 电子票二维码\n组织工作台 · 发布多票种 · 扫码核销"]
            F_Todo["占位 6 页（S2-S3）\n青春值商城 · 个人中心\n搜索筛选 · 消息通知 · 私信 · 评价相册"]
        end

        subgraph Admin["后台响应式壳 AdminShell（1440/768/390 自适应）"]
            A_Done["已落地 2 页（S0+S1）\n活动图文审核监管\n用户与组织资质审核/封禁"]
            A_Todo["占位 4 页（S2-S3）\n订单退款纠纷 · 青春值规则\n数据统计看板 · 平台系统公告"]
        end

        subgraph SpecView["规范视图 SpecShell"]
            S_Done["已落地 1 页（S0）\n视觉设计规范页"]
            S_Todo["占位 1 页（S4）\n全局交互规范页"]
        end
    end

    subgraph Pipeline["采集与质量防线（累计覆盖 S0+S1）"]
        Cap["Playwright 累计采集\nscripts/capture.mjs --slice=S1"]
        Pkg["handoff/ 交接包\n32 张纯净截图 + manifest + checklist"]
        Chk["边界校验 checks/run.mjs\n已激活：PR-01 · PR-02 · PR-03 · PR-04 · PR-06 · PR-07\n待激活：PR-05（全站覆盖率收口）"]
    end

    Specs --> Store
    Specs --> Front
    Specs --> Admin
    Specs --> SpecView
    Store <--> F_Done
    Store <--> A_Done
    F_Done & A_Done & S_Done --> Cap
    Cap --> Pkg
    Pkg --> Chk
    App --> Chk

    style F_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style A_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style S_Done fill:#EFF6FF,stroke:#2563EB,stroke-width:2px
    style Store fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Pkg fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style Chk fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style F_Todo fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
    style A_Todo fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
    style S_Todo fill:#F8FAFC,stroke:#94A3B8,stroke-dasharray: 5 5
```

### 2.2 S1 核心业务闭环交互时序图（发活动 → 后台审核 → 支付出票 → 核销防重）

```mermaid
sequenceDiagram
    participant Org as "组织者 (u-org-photo)"
    participant Store as "共享状态引擎 (M2)"
    participant Admin as "管理员 (u-admin)"
    participant Stu as "学生 (u-student-a / unverified)"

    Org->>Store: "发布多票种活动 (status=pending_review)"
    Note over Store: "未审核活动不出现在学生端首页"
    Stu->>Store: "未认证学生尝试报名/发布"
    Store-->>Stu: "守卫拦截 (UNVERIFIED/BANNED), 零出票"

    Admin->>Store: "后台审过实名 (/admin/users) 与活动 (/admin/activities)"
    Store-->>Org: "活动状态 -> published"
    Store-->>Stu: "移动端首页实时可见并解锁报名"

    Stu->>Store: "选早鸟票 + 优惠券 + 模拟收银台确认支付"
    Note over Store: "校验限购(limitPerUser)与库存(quota)"
    Store-->>Stu: "生成 active 电子票与唯一核销二维码"

    Org->>Store: "第 1 次扫码核销电子票"
    Store-->>Stu: "ticket -> checked_in, 青春值 +20 (读自 flows.json)"
    Org->>Store: "第 2 次重复扫码同一票码"
    Store-->>Org: "拒绝重复核销 (ALREADY_CHECKED_IN), 青春值不重复发放"
    Stu->>Store: "尝试对 checked_in 票申请退票"
    Store-->>Stu: "互斥终态拦截 (禁退票)"
```

---

## 3. 截至 S1 已落地资产与入口地图（按 `M1–M7`）

- **`M1`（SSOT 只读桥接）**：
  - [specs/ia-routes.json](../specs/ia-routes.json)（25 页 / 54 态 / 72 项声明交互）、[specs/design-tokens.json](../specs/design-tokens.json)、[specs/flows.json](../specs/flows.json)
  - [app/src/specs/index.ts](../app/src/specs/index.ts) 提供类型化访问器与运行时 Token 映射
- **`M2`（共享领域状态引擎）**：
  - [app/src/store/types.ts](../app/src/store/types.ts)：已扩充 `VerificationSubmission`、`PointsLedgerEntry`、`UserCoupon`、`PointsRules`
  - [app/src/store/domain.ts](../app/src/store/domain.ts)：`assertActivityTransition`、`assertTicketTransition`、`isTerminalTicketStatus`、`canUserPurchaseTier`（含封禁/未认证/活动未上架/库存为 0/单人限购守卫）、`sortWaitlistEntries`
  - [app/src/store/seed.ts](../app/src/store/seed.ts)：含 `flows.seed_personas` 6 人（附确定性手机号 `13800001001`–`1006`）+ 待审组织 `u-org-music`、5 个活动、含 `tkt-seed-1` / `tkt-seed-checkedin` / `tkt-seed-refunded` / `tkt-seed-pending-1` 的种子票券、`pointsRules`、`pointsLedger` 与 1 张可用优惠券 `cpn-seed-1`
  - [app/src/store/usePlatformStore.ts](../app/src/store/usePlatformStore.ts)：已落地登录、认证提交与后台审批/封禁、兴趣保存、发布草稿/提审、上下架/取消、购票出票、退票、取消候补、报名审批、单次核销发分、爽约结算，以及 `onRehydrateStorage` 初始落盘同步
- **`M3 / M4 / M7`（前端壳层、原语与 14 个已落地页面）**：
  - 新增原语与素材：[QrCard.tsx](../app/src/components/primitives/QrCard.tsx)（纯 inline SVG 确定性二维码）、[proof-student-card.svg](../app/public/assets/proof-student-card.svg)、[proof-org-cert.svg](../app/public/assets/proof-org-cert.svg)
  - S0 页面（4 页）：[HomePage.tsx](../app/src/mobile/HomePage.tsx)、[ActivityDetailPage.tsx](../app/src/mobile/ActivityDetailPage.tsx)、[AdminActivitiesPage.tsx](../app/src/admin/AdminActivitiesPage.tsx)、[DesignTokensPage.tsx](../app/src/spec-views/DesignTokensPage.tsx)
  - S1 移动端页面（9 页）：[LoginPage.tsx](../app/src/mobile/LoginPage.tsx)、[AuthVerifyPage.tsx](../app/src/mobile/AuthVerifyPage.tsx)、[InterestsPage.tsx](../app/src/mobile/InterestsPage.tsx)、[CheckoutPage.tsx](../app/src/mobile/CheckoutPage.tsx)、[TicketsPage.tsx](../app/src/mobile/TicketsPage.tsx)、[TicketDetailPage.tsx](../app/src/mobile/TicketDetailPage.tsx)、[OrgDashboardPage.tsx](../app/src/mobile/OrgDashboardPage.tsx)、[OrgPublishPage.tsx](../app/src/mobile/OrgPublishPage.tsx)、[OrgCheckinPage.tsx](../app/src/mobile/OrgCheckinPage.tsx)
  - S1 后台页面（1 页）：[AdminUsersPage.tsx](../app/src/admin/AdminUsersPage.tsx)
  - 路由与占位：[App.tsx](../app/src/App.tsx)（14 页已接入，其余 11 页由 [SliceDeferredPage.tsx](../app/src/components/SliceDeferredPage.tsx) 承接）
- **`M5`（确定性累计采集器）**：
  - [scripts/capture.mjs](../scripts/capture.mjs) 已升级 `getCumulativePages()`，`--slice=S1` 自动覆盖 `S0 + S1` 全部 14 页 / 32 态 / 43 项交互
- **`M6`（四退出码边界校验器）**：
  - [checks/run.mjs](../checks/run.mjs) 已激活 `PR-01`、`PR-02`、`PR-03`、`PR-04`、`PR-06`、`PR-07`（仅 `PR-05` 仍返回 `exit: 3` 待全站收口）

---

## 4. S1 实测验收证据与标准单行交接

- `pnpm --dir app typecheck && pnpm --dir app build`：通过
- `node scripts/capture.mjs --slice=S1`：`exit: 0`，产出 32 态截图，累计验证 `43 / 43`（全量 `43 / 72`，`overall_coverage: 0.5972`）
- `node checks/run.mjs PR-01@1 manifest-integrity`：`exit: 0`（32/32 态齐备，`severe_count: 0, minor_count: 0`）
- `node checks/run.mjs PR-02@1 state-invariants`：`exit: 0`（`seed_invariants_ok`、`limit_exceeded_blocked`、`zero_stock_blocked`、`terminal_mutex_ok`、`cancel_zero_residual` 全通过）
- `node checks/run.mjs PR-03@1 waitlist-and-checkin`：`exit: 0`（核销青春值 `65 → 85`、二次核销拒绝保持 `85`、爽约结算不误伤已签到）
- `node checks/run.mjs PR-04@1 dual-end-sync`：`exit: 0`（未认证拦截、审过解锁、发活动未审不曝光→审过可见、封禁实时阻断移动端）
- `node checks/run.mjs PR-06@1 evidence-binding`：`exit: 0`（`build-5f1a1dd4bdae` / `spec_rev:dbad6540ea87c82c` / 72 项分母全匹配）
- `node checks/run.mjs PR-07@1 responsive-layout`：`exit: 0`（3 视口 × 14 页 = 42 项矩阵零横向溢出）
- `ACP-02` 端到端全链路扰动：全项通过（双票种发布审核同步 + 电子票 `XJ-179629-316` 两次核销 `65→85→85` + 签后禁退 + 封禁阻断）

**标准单行交接（S1 基线）**：
- **实现行**：`build-5f1a1dd4bdae / S1` · `app/src/{store/*,components/primitives/QrCard,mobile/{LoginPage,AuthVerifyPage,InterestsPage,CheckoutPage,TicketsPage,TicketDetailPage,OrgDashboardPage,OrgPublishPage,OrgCheckinPage},admin/AdminUsersPage,App,components/shell/DemoHarnessBar,styles/*}` + `app/public/assets/proof-*.svg` + `scripts/capture.mjs` + `checks/{run,lib/{meta,pr01,pr02,pr03,pr04,pr07}}.mjs` · `REQ-01,02,03,05@v1 / DES-03@v1 / DES-FE-01..05@v1 / specs/*.json (spec_rev: dbad6540ea87c82c)` · `handoff/manifest.json`（32 态）、`handoff/acceptance-checklist.json`（`43/72`, `0.5972`） · `其余 11 页由 SliceDeferredPage 占位；回退至 S0 放行点`
- **测试行**：`build-5f1a1dd4bdae / S1` · `ACP-02`（4 角色双端全链路扰动）+ 累计 14 页 × 3 视口（42 项） · 预期与实测一致：`PR-01@1=0`、`PR-02@1=0`、`PR-03@1=0`、`PR-04@1=0`、`PR-06@1=0`、`PR-07@1=0`，`43/43` 切片交互通过 · 证据：`handoff/screenshots/` 32 张截图、`checks/run.mjs` 单行 JSON · `未覆 S2-S4 候补自动递补/积分商城/私信评价看板（PR-05 返回 exit: 3）及多 Tab 并发抢票`

---

## 5. 新增坑点与 S2 必守约束

1. **继承 S0 §4 全部约束**：`<dialog>` 留在 `[data-capture-root]` 内部、`DemoHarnessBar` 位于外部且 `?capture=1` 返回 `null`、`allowBuilds: { esbuild: true }` 保留、`.xj-activity-card__media` 容器查询不加 `block-size: 100%`、禁止 `git checkout`。
2. **多控件右侧栏勿套用 `.xj-detail-sticky-bar`**：`.xj-detail-sticky-bar` 在 `< 820px` 下是横向 `flex` 吸底行动条（仅适合单行摘要+主按钮）。若卡片包含输入框、表单、提示框等纵向多元素，请使用 `.xj-card.xj-detail-sticky-panel` 配合 `.xj-detail-grid.xj-detail-grid--stack-mobile`，防止窄屏横向挤压溢出。
3. **截图前等待瞬时 Toast 自动消失**：`specs/flows.json` 定义 `toast_duration_ms = 2200`。若 `scripts/capture.mjs` 采集的页面状态在操作后会弹顶部 Toast 且业务内容已在行内 Alert 中表达，请等待 `2350ms` 待 Toast 自动收起后再截图，避免遮挡页面顶栏。
4. **S2 核心扩展切点提示**：
   - `refundTicket`（在 `usePlatformStore.ts`）目前只做退票与返还优惠券；在 **S2 必须就地升级为 `DES-04` 原子递补事务**：若该 `activityId + tierId` 存在 `waitlisted` 候补，按 `sortWaitlistEntries`（`creditScore DESC, enqueuedAt ASC`）只递补队首 1 人，为其创建 `active` 电子票（或切换状态）并向退票者与递补者写入通知，保证已占座总数严格守恒。
   - **S2 严禁硬编码青春值分值**：签到/评价/发布分值与兑换商品目录必须读取 `state.pointsRules` 与 `specs/flows.json`，管理员在 `/admin/points` 修改 `pointsRules` 后，下一笔签到或评价立即按新值入账。

---

## 6. 下一会话（`S2` / `GAP-03`）启动清单

### 6.1 本切片范围与 1+3 划界（详见 [reasoning/process.md](../reasoning/process.md#L60-L71)）
- **目标页面（4 页，读取自 `specs/ia-routes.json` `slice: "S2"`）**：
  - 移动端 2 页：`m-youth-points`（`/m/points`）、`m-profile`（`/m/profile`）
  - 后台端 2 页：`admin-orders`（`/admin/orders`）、`admin-points`（`/admin/points`）
- **基本流（1）**：满员活动由低信用学生（`u-student-lowcredit`，72 分）先入候补、高信用学生（`u-student-b`，96 分）后入候补 → 原持票学生退票退款 → 系统原子递补高信用学生为 `active` 电子票并发双方通知，占用总数守恒；学生使用青春值在 `/m/points` 兑换 10 元优惠券并在 `/m/activity/:id/checkout` 抵扣。
- **关键备用流（3）**：
  1. 组织者或管理员取消已有人报名的活动 → 所有 `active` 票券批量转为 `refunded`（生成退款流水、退回优惠券）、`waitlisted`/`pending_approval` 转为 `cancelled`，零有效票残留且全员收到通知（`PR-02`）；
  2. 管理员在 `/admin/points` 将签到奖励从 `+20` 改为 `+35` → 新一次扫码核销按 `+35` 入账；青春值余额不足时兑换被明确拒绝，绝不扣成负数（`PR-04`）；
  3. 组织者触发活动结束爽约结算 → 未签到 `active` 票转为 `no_show` 并扣信用分 `-15`，已签到 `checked_in` 票不受影响（`PR-03`）。
- **留白**：多笔优惠券叠加、部分退款阶梯手续费留白；搜索/消息私信/评价相册/看板留在 `S3`。

### 6.2 S2 须同步升级的检查与采集边界
- **`M5` / `M6` 累计切片口径**：将 `scripts/capture.mjs --slice=S2` 扩展覆盖 `S0 + S1 + S2`（18 页 / 43 态 / 56 项交互）。
- **`PR-02@1` / `PR-03@1` / `PR-04@1` 扩展**：
  - `PR-03@1` 补齐 `DES-04` 候补递补守恒校验（退票后仅高信用 `u-student-b` 递补成功，占用数恒定为 20）；
  - `PR-04@1` 补齐 `/admin/points` 修改签到分值后新核销实时按新分值入账 + 余额不足兑换拒绝校验；
  - `PR-01@1` 与 `PR-07@1` 自动随 `manifest.target_slice = "S2"` 覆盖 18 页 × 3 视口（54 项矩阵）。

---

### 6.3 可直接复制到下一会话的启动 Prompt

```text
请进入仓库 /Users/artechphy/Documents/原型/推理框架/project/school-platform，你负责本项目的【实现层（实现 + 测试）】，接续上一切片 S1 继续推进。

1. 先按顺序阅读：handoff-notes/S1-to-S2.md、reasoning/requirements.md、reasoning/design.md、reasoning/frontend-design.md、reasoning/process.md、reasoning/acceptance-plan.md，以及 specs/*.json。
2. 认领 reasoning/process.md 中的 GAP-03（切片 S2，共 4 页：m-youth-points、m-profile、admin-orders、admin-points，并升级 refundTicket 原子候补递补事务），严格遵守「1 条基本流 + 3 条关键备用流」划界，不提前铺开 S3/S4 页面。
3. 严守约定：
   - 路由、Design Tokens、状态机、分值与覆盖率分母（72）只从 specs/*.json 读取；
   - 遵守 S1-to-S2.md §5 中列出的全部原生浮层（<dialog> 留在 [data-capture-root] 内）、演示壳隔离（?capture=1 隐藏）与响应式容器查询约定；
   - 将 scripts/capture.mjs --slice=S2 与 PR-01/PR-07 升级为累计覆盖 S0+S1+S2（18 页 / 43 态），并在 checks/lib/pr03.mjs 与 pr04.mjs 补齐候补按信用优先自动递补与后台改青春值规则联动校验；
   - 发现设计证伪严禁静默 hack，按 process.md §3 固定四字段反例回报。
4. 先给出 S2 的实现计划，完成后跑通 ACP-03 与 PR-01/02/03/04/06/07@1（全部 exit: 0），更新 reasoning/process.md §1 缺口状态与 reasoning/progress-log.md，并输出标准单行实现/测试交接及 S2-to-S3 交接文档。
```
