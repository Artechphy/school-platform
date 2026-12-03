# 标准层 · 响应式前端专项设计（Frontend Design）

> **层属**：推理框架 · 标准层（Design · Frontend Specialization）  
> **版本**：`v1`  
> **关联权威**：承接 [requirements.md](./requirements.md) 与 [design.md](./design.md)，锚定机器契约 [design-tokens.json](../specs/design-tokens.json) 与 [ia-routes.json](../specs/ia-routes.json)。  
> **设计原则**：前端应用本身是 **100% 流体响应式 Web 应用**（Mobile-First + Container Queries + CSS Grid/Subgrid + 原生语义浮层），绝不为迁就原型采集而写死固定像素画布；Axure RP 9 所需的 `390×844` 与 `1440×900` 蓝图由 Playwright 切换真实视口触发响应式重排后采集。

---

## 1. 前端职责边界与工程约束（`DES-FE-01 v1`）

### 1.1 渲染与领域写权严格解耦
- **技术栈**：React + Vite + TypeScript（`pnpm`）+ `lucide-react` 图标库 + 原生现代 CSS（`@layer` 级联分层 + CSS Custom Properties 映射 `specs/design-tokens.json`）。
- **单向数据边界**：`M3`（前台页面 `/m/*`）与 `M4`（后台页面 `/admin/*`）**只通过 `M2: store-domain` 的选择器读状态、通过原子 Action 提交变更**。
  - **禁止**：在任何 React 组件内直接操作 `localStorage`、在 UI 层手写候补排序/限购校验/青春值分值/爽约扣分逻辑，或绕过 `M2` 拼装伪造成功提示。
  - **内部 Fail-Fast**：组件信任 `M2` 与 `specs/*.json` 提供的类型化契约，内部不做层层 `try/catch` 静默吞错或写冗余防御代码。
- **浏览器支持策略**：默认面向现代 Chromium（Chrome 演示与 Playwright 采集主目标）及现代 Safari/Firefox；Baseline Widely Available 特性（Grid/Subgrid、`@container`、`dvh`/`dvw`、`clamp()`、`<dialog>`）直接使用；Newly Available / 有限支持特性（`popover`、`closedby`、Anchor Positioning、`overscroll-behavior`）遵循渐进增强与轻回退，不引入重型 UI 框架遮蔽原生语义。

---

## 2. 响应式断点、容器查询与流体排版体系（`DES-FE-02 v1`）

遵循“**视口媒体查询管全局应用壳，容器查询 `@container` 管组件自身形态**”的分工模型（数值全部收口于 `specs/design-tokens.json`）：

### 2.1 三档视口断点（Global Layout Shell）

| 档位 | 视口宽度范围 | 代表与采集视口 | 全局壳层形态 |
| --- | --- | --- | --- |
| `compact`（移动端） | `< 640px` | `390 × 844`（Axure 移动端基准） | 前台：顶栏 + 底部 5-Tab 栏；后台：顶栏 + 抽屉导航 |
| `medium`（平板/窄桌） | `640px – 1023px` | `768 × 1024`（响应式验证态） | 前台：左侧 `72px` 紧凑导航轨；后台：可折叠侧滑抽屉 + 2 列内容区 |
| `expanded`（桌面端） | `≥ 1024px` | `1440 × 900`（Axure Web 后台/宽屏基准） | 前台：顶部宽屏导航栏 + `max-inline-size: 1200px` 居中网格；后台：左侧 `228px` 固定侧边栏 |

### 2.2 命名容器查询（Component-Driven Adaptation）

组件不猜外部视口宽度，而是响应其直接父容器 `inline-size`：

| 容器名 | 声明规则 | 触发阈值与组件变形行为 |
| --- | --- | --- |
| `activity-card` | `container: activity-card / inline-size` | `< 320px` 纵向封面在顶；`≥ 320px`（如搜索结果宽卡）横向左图右文 |
| `detail-layout` | `container: detail-layout / inline-size` | `< 820px` 单栏流 + 底部吸底行动栏；`≥ 820px` 双栏（左详情 `minmax(0, 2fr)` + 右粘性报名/候补卡 `minmax(320px, 1fr)`） |
| `data-table` | `container: data-table / inline-size` | `≥ 600px` 标准语义 `<table>`（粘性表头 + 粘性首列）；`< 600px` 折叠为垂直信息卡片，隐藏 `<thead>` 并通过 `td::before` + CSS 变量注入字段标签 |
| `kpi-strip` | `container: kpi-strip / inline-size` | 使用 `grid-template-columns: repeat(auto-fit, minmax(180px, 1fr))` 自动从 1 列 → 2 列 → 4 列平滑伸缩 |

### 2.3 现代 CSS 布局与稳定性铁律
1. **动态视口单位**：全屏与抽屉高度统一用 `100dvh` / `min-block-size: 100dvh`；**禁止使用 `100vw`**（会因桌面滚动条导致横向溢出），宽幅容器统一用 `100%` 或 `100dvw`。
2. **逻辑属性与防撑爆**：间距与尺寸统一使用逻辑属性（`inline-size`、`block-size`、`padding-inline`、`margin-block`、`inset-inline-start`）；所有含长文本/URL/票码的 Flex 与 Grid 子项必须设 `min-inline-size: 0` 防止撑破容器。
3. **媒体比例与零布局抖动（CLS）**：所有活动封面、相册图、二维码容器均声明 `aspect-ratio`（如 `16 / 9`、`4 / 3`、`1 / 1`）并设 `display: block`，**禁止用 `overflow: hidden` 掩盖布局错位**（纯裁切使用 `overflow: clip`）。
4. **流体字号与无障碍缩放**：展示标题与一级标题采用 `clamp(minRem, calc, maxRem)` 且严守 `max ≤ 2.5 × min`（确保 WCAG 200% 文本缩放不截断）；正文不低于 `14px`（`0.875rem`）；移动端可点击热区不小于 `44 × 44px`；全部交互元素保留清晰 `:focus-visible` 焦点环。
5. **网格与子网格对齐**：首页活动卡片网格与积分商城网格采用 `repeat(auto-fill, minmax(280px, 1fr))` + 行向 `subgrid`（配显式 `grid-template-rows` 同级回退），保证多列卡片的标题、时间地点、报名进度条与行动按钮横向齐平。

---

## 3. 双端响应式壳层与页面自适应蓝图（`DES-FE-03 v1`）

### 3.1 响应式壳层与组件复用拓扑

```mermaid
flowchart TD
    Viewport["真实浏览器视口 (390 / 768 / 1440)"] --> ShellSwitch{"路由前缀分流"}

    ShellSwitch -- "/m/*" --> FrontShell["AppShell (前台响应式壳)"]
    ShellSwitch -- "/admin/*" --> AdminShell["AdminShell (后台响应式壳)"]
    ShellSwitch -- "/spec/*" --> SpecShell["SpecShell (规范展示壳)"]

    FrontShell --> FCompact["compact (<640px): 顶部紧凑栏 + 底部 5-Tab"]
    FrontShell --> FMedium["medium (640-1023px): 左侧 72px 导航轨"]
    FrontShell --> FExpanded["expanded (>=1024px): 顶部宽屏 nav + 1200px 居中多列"]

    AdminShell --> AExpanded["expanded (>=1024px): 228px 固定侧栏 + 粘性数据表"]
    AdminShell --> ANarrow["<1024px: 顶栏触发抽屉导航 + 容器查询折叠卡片表"]

    FCompact & FMedium & FExpanded & AExpanded & ANarrow --> Primitives["共享原语层 (Dialog / Popover / ResponsiveTable / Card / Badge)"]
    Primitives --> Store["M2: 共享领域状态引擎 (Zustand)"]
```

### 3.2 关键页面的三档响应行为矩阵

| 页面分组 | `compact (< 640px)` 移动端 | `medium (640 – 1023px)` 平板 | `expanded (≥ 1024px)` 桌面端 |
| --- | --- | --- | --- |
| **前台导航壳** | 顶部标题/搜索栏 + 底部 5-Tab（首页/发现/发布/消息/我的，带未读红点） | 左侧 `72px` 图标+短字导航轨，主内容单/双列混排 | 单语义 `<header><nav>` 顶栏（`aria-current="page"`）+ 右侧头像/青春值胶囊 |
| **首页发现 (`m-home`) & 搜索 (`m-search`)** | 横向可滚分类胶囊 + 单列活动卡片流；筛选区收起为抽屉按钮 | 顶部筛选条 + 2 列 `subgrid` 活动卡片网格 | 左侧或顶部全展开多维筛选条 + 3 列 `subgrid` 活动卡片网格 |
| **活动详情 (`m-activity-detail`)** | 单栏图文 + 底部固定操作条（收藏/私信 + 立即报名或加入候补主按钮） | 单栏居中（`max-inline-size: 720px`）+ 底部操作条 | 双栏布局：左图文/往届回顾/评价标签（`2fr`），右粘性票种/进度/报名候补卡片（`1fr`） |
| **票种结算 (`m-checkout`) & 电子票 (`m-ticket-detail`)** | 单列票种卡 + 底部结算条；二维码居中大卡片 | 居中卡片容器（`max-inline-size: 640px`） | 左票种与优惠券明细 + 右粘性费用汇总；电子票居中票根 + 右侧退票/状态轨迹 |
| **消息与私信 (`m-messages` / `m-chat`)** | 两级页面跳转：列表页 → 独立对话页 | 两级跳转或窄分栏 | 左会话列表（`320px`）+ 右实时私信对话窗（URL 路由保持同步，支持直达 `/m/messages/chat/:threadId`） |
| **组织者工作台与核销 (`m-org-*`)** | 卡片式活动管理 + 全屏核销码输入框与扫描模拟区 | 2 列数据概览 + 列表 | 左待核销名单/报名审核表 + 右粘性扫码核销台与一键爽约结算操作区 |
| **Web 后台管理 (`admin-*`)** | 顶栏菜单触发原生抽屉；数据表经 `@container` 自动转为带标签卡片；详情审核用全屏 `<dialog>` | 可折叠抽屉 + 2 列 KPI + 紧凑粘性表格 | `228px` 固定侧栏 + 4 列 KPI + 2 列图表 + 全功能粘性表头表格 + 右侧审核抽屉 |

---

## 4. 原生浮层、交互原语与前端目录骨架（`DES-FE-04 v1`）

### 4.1 原生 HTML 浮层与交互规范（零造轮子、完整无障碍）

| 浮层/控件场景 | 强制采用原生原语 | 关键实现约束 |
| --- | --- | --- |
| 阻断性确认/表单（未认证拦截、模拟支付、退票/取消活动确认、后台审核驳回理由） | `<dialog>` + `.showModal()` | 禁止手写 `role="dialog"` / `aria-modal` / JS focus trap；破坏性确认弹窗将 `autofocus` 放在“取消”安全按钮上；用 `dialog:modal` 与 `dialog::backdrop` 的 `overscroll-behavior: contain`（backdrop 加 `overflow: hidden`）防穿透滚动，**禁止锁 `body` 滚动**；监听 `close` 读取 `dialog.returnValue` 后立刻重置为 `""`；不无条件设置 `dialog { display: ... }`，须限定 `dialog[open]` |
| 非阻断轻量浮层（模拟分享面板、排序/筛选下拉、移动端汉堡菜单、Toast 提示） | 原生 `popover="auto"`（Toast 用 `popover="manual"`） | 按钮用 `popovertarget` 关联；样式用 `[popover]:is(:popover-open, .\:popover-open)` 兼容回退；不与 `.showModal()` 混用于同一节点 |
| 数据表格（后台 4 个监管页 + 组织者报名名单） | 语义 `<table>` + `<thead>` + `tbody th` + `.table-wrapper`（`tabindex="0"` `role="region"` `aria-labelledby`） | 宽屏粘性表头与粘性首列；`@container data-table (inline-size < 600px)` 折叠为卡片流并 `thead { display: none }` + `td::before { content: var(--col-label) ": " }` |
| 导航与标签页（前台主导航、票券分组、消息 Tab） | 导航用单语义 `<nav>` + `aria-current="page"`（禁用 `<details>/<summary>` 充当导航菜单）；页内分组用语义 Tab | 禁止仅靠颜色区分激活态（配下划线/字重/图标填充且对比度 ≥ `3:1`） |

### 4.2 推荐前端目录骨架（归属 `M3` / `M4` / `M7`）

```text
app/src/
├── styles/
│   ├── layers.css              # @layer reset, tokens, base, primitives, layout, pages, utilities
│   ├── tokens.css              # 从 specs/design-tokens.json 生成/同步的 CSS 变量与 clamp() 字号
│   └── responsive.css          # 命名 @container 规则、响应式表格卡片化与安全区规则
├── store/                      # [M2] 领域状态引擎、原子事务、种子数据（UI 只消费）
├── components/
│   ├── primitives/             # Button, Badge, Card, ModalDialog, PopoverPanel, ResponsiveTable, EmptyState, QrCard, StatusTag
│   └── shell/                  # AppShell(前台响应式), AdminShell(后台响应式), DemoHarnessBar(?capture=1 隐藏)
├── mobile/                     # [M3] 17 个前台响应式页面（对应 specs/ia-routes.json end="mobile"）
├── admin/                      # [M4] 6 个后台响应式页面（对应 specs/ia-routes.json end="admin"）
└── spec-views/                 # [M7] 设计规范页与全局交互规范页（实时读取 specs/*.json 渲染）
```

---

## 5. 响应式前端与 Axure RP 9 采集的桥接协议（`DES-FE-05 v1`）

1. **视口驱动采集，取消固定外框**：
   - 应用根节点 `[data-capture-root="mobile|admin|spec"]` 始终占满浏览器可用视口（`inline-size: 100%; min-block-size: 100dvh;`），不做写死的 `390px` 手机边框包裹。
   - 日常在桌面浏览器演示移动端 `/m/*` 时，页面自然展现漂亮的响应式桌面版；如需预览手机视口，由外置 `DemoHarnessBar`（`?capture=1` 不可见）或浏览器 DevTools 切换，**绝不污染业务 DOM 结构**。
   - `M5: capture-scripts` 采集 `handoff/` 时，通过 Playwright `page.setViewportSize` 分别在 `390×844`（采集 `end="mobile"` 全部 17 页）与 `1440×900`（采集 `end="admin"` 6 页与 `end="spec"` 2 页）触发真实响应式重排，并携带 `?capture=1` 截取纯净视口与相对坐标。
2. **确定性交互标注协议（反脆弱选择器）**：
   - 对应 `specs/ia-routes.json` 中全部 **72 项声明动态交互** 的主触发控件，必须在 DOM 上标注 `data-interaction-id="<interaction.id>"`（例如 `data-interaction-id="m-detail-waitlist"`）；
   - 复杂非标准控件可附 `data-widget-type="qrcode|chart|table|modal|card"` 供 `scripts/capture.mjs` 精确映射到 `handoff/manifest.json`。
3. **响应式总体防御规则（`PR-07 v1`）**：
   - 接入 [design.md](./design.md) §4.2 规则体系，运行 `node checks/run.mjs PR-07@1 responsive-layout`，在 `390×844`、`768×1024`、`1440×900` 三档视口遍历页面验证：
     - 零意外横向溢出（`scrollWidth <= clientWidth`）；
     - 移动端导航/后台抽屉与容器查询表格正确切换（`< 600px` 表格不横向撑破）；
     - 主交互按钮在 `compact` 视口下触控热区高度 ≥ `40px`（推荐 `44px`）且不互相重叠。

---

## 6. 标准单行交接表（Frontend Design）

| 前端设计交接单行（格式：`[设计号/版本] · [所承需求/不变量] · [写权归属/允许的变化] · [契约或图引用] · [前提/失效条件]`） |
| --- |
| `DES-FE-01/v1` · 承 `REQ-01..10`，守前端渲染与 `M2` 领域写权单向解耦不变量 · `M3/M4` 仅消费 `M2` 选择器与 Action，允许内部组件拆合 · 见 §1.1 与 `specs/design-tokens.json` · 前提：不引入跨组件隐式状态写口 |
| `DES-FE-02/v1` · 承 `REQ-10`，守三档视口与 `@container` 流体自适应、零 `100vw` 溢出与 200% 可缩放不变量 · 断点与流体字号收口于 `specs/design-tokens.json`，允许微调卡片最小列宽 · 见 §2.1–§2.3 与 `PR-07` · 前提：全站使用逻辑属性与动态视口单位 |
| `DES-FE-03/v1` · 承 `REQ-01..09`，守前后台三档壳层切换与语义导航唯一性不变量 · `AppShell` 与 `AdminShell` 负责壳层适配，允许增减非主干快捷入口 · 见 §3.1 拓扑图与 §3.2 矩阵 · 前提：消息宽屏分栏须保持与 `/m/messages/chat/:threadId` 路由一致 |
| `DES-FE-04/v1` · 承 `REQ-03/05/09`，守原生 `<dialog>`/`popover`/语义 `<table>` 无障碍与防穿透滚动不变量 · `components/primitives/` 唯一封装原生浮层，允许定制视觉样式 · 见 §4.1 规范表 · 前提：禁用 `body { overflow: hidden }` 锁滚与手写 focus trap |
| `DES-FE-05/v1` · 承 `REQ-10`，守真响应式布局与 Axure 确定性视口采集零冲突不变量 · Playwright 驱动视口重排，`data-interaction-id` 锚定 72 项声明交互 · 见 §5 与 `PR-01/05/07` · 前提：采集统一携带 `?capture=1` 且不写死固定像素画布壳 |
