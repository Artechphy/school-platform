import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Layers, ShieldAlert, Sparkles } from 'lucide-react';
import { designTokens, flows, getPageSpec, getRouteByPageId, iaRoutes } from '../specs';
import type { ActivityStatus, TicketStatus } from '../store/types';
import { SpecShell } from '../components/shell/SpecShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { PopoverPanel } from '../components/primitives/PopoverPanel';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { ActivityStatusTag, TicketStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';

type SpecTabKey = 'nav' | 'guards' | 'feedback' | 'states';
type BreakpointKey = keyof typeof designTokens.breakpoints;

const PREVIEW_TABS: Array<{ key: SpecTabKey; label: string }> = [
  { key: 'nav', label: '导航与响应式壳层' },
  { key: 'guards', label: '登录/认证/封禁拦截' },
  { key: 'feedback', label: '加载/空态/Toast 反馈' },
  { key: 'states', label: '状态机与积分信用规则' },
];

const BREAKPOINT_SHELL_COPY: Record<
  BreakpointKey,
  { label: string; frontShell: string; adminShell: string; gridRule: string }
> = {
  compact: {
    label: '移动端（compact）',
    frontShell: '顶部紧凑栏 + 底部 5-Tab 栏（含未读消息角标）',
    adminShell: '顶部标题栏 + 原生 <dialog> 侧滑抽屉导航',
    gridRule: '活动卡片单列流，@container data-table < 600px 自动折叠为字段卡片',
  },
  medium: {
    label: '平板/窄桌（medium）',
    frontShell: `左侧 ${designTokens.layout.front_nav_rail_width}px 紧凑图标导航轨`,
    adminShell: '顶栏触发抽屉导航 + 2 列 KPI 与紧凑粘性数据表',
    gridRule: '活动网格自动切 2 列，详情页单栏居中排布',
  },
  expanded: {
    label: '桌面宽屏（expanded）',
    frontShell: `顶部宽屏导航栏 + max-inline-size ${designTokens.layout.front_max_content_inline_size}px 居中网格`,
    adminShell: `左侧 ${designTokens.layout.admin.sidebar_width}px 固定侧边栏 + 粘性表头与首列`,
    gridRule: '详情页 >= 820px 切双栏（2fr 左文 + 1fr 右粘性报名卡）',
  },
};

const ACTION_LABELS: Record<string, string> = {
  register_or_buy: '报名活动 / 选票结算',
  publish_activity: '发布校园活动',
  any_write_action: '任意写操作（报名/评论/私信/兑换）',
  cancel_activity: '取消已发布活动（批量退款）',
  refund_ticket: '申请退票退款（触发候补递补）',
  ban_user: '封禁违规账号',
  settle_noshow: '活动结束结算未签到爽约',
};

const REDEEM_TYPE_LABELS: Record<string, string> = {
  coupon: '活动优惠券（立减抵扣）',
  priority_pass: '热门活动优先抢票资格',
  merch: '限量校园周边（需后台审核）',
};

const EARN_RULE_LABELS: Record<string, string> = {
  checkin: '现场扫码核销签到',
  review: '签到后首次提交评价',
  invite_friend: '邀请校园好友参与',
  publish_quality_activity: '组织优质校园活动',
};

const ACTIVITY_STATE_NOTES: Record<ActivityStatus, string> = {
  draft: '仅创建者可见，未提交后台审核',
  pending_review: '已提交管理员审图与票种合规',
  rejected: '审核退回，修改后可重新提交',
  published: '已上架向学生端推荐与开放报名',
  unpublished: '组织者主动下架暂停曝光',
  ongoing: '活动进行中，开放现场扫码核销',
  ended: '活动结束，可结算爽约并开放回顾评价',
  cancelled: '终态：自动批量退款并清零有效票与候补',
};

const TICKET_STATE_NOTES: Record<TicketStatus, string> = {
  pending_approval: '需审核活动等待组织者审批',
  waitlisted: '满员排队中，按信用分与入队时间递补',
  active: '已占座有效电子票，可出示二维码核销',
  checked_in: '终态：已核销签到并发放青春值',
  refunded: '终态：已退票或活动取消批量退款',
  cancelled: '终态：候补撤回或活动取消作废',
  no_show: '终态：活动结束未签到并扣减信用分',
};

interface GuardRow {
  id: string;
  scope: string;
  condition: string;
  behavior: string;
  category: 'auth' | 'confirm';
}

interface StateRow {
  id: string;
  state: string;
  isTerminal: boolean;
  occupiesQuota?: boolean;
  transitions: string[];
  note: string;
}

export function GlobalInteractionsPage() {
  const spec = getPageSpec('spec-global-interactions');
  const [activeTab, setActiveTab] = useState<SpecTabKey>('nav');
  const [selectedBp, setSelectedBp] = useState<BreakpointKey>('compact');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [destructiveModalOpen, setDestructiveModalOpen] = useState(false);
  const [banBannerVisible, setBanBannerVisible] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const tabRefs = useRef<Record<SpecTabKey, HTMLButtonElement | null>>({
    nav: null,
    guards: null,
    feedback: null,
    states: null,
  });

  const totalPages = iaRoutes.pages.length;
  const totalStates = iaRoutes.pages.reduce((sum, p) => sum + p.capture_states.length, 0);
  const totalInteractions = iaRoutes.pages.reduce((sum, p) => sum + p.interactions.length, 0);

  const selectTab = (key: SpecTabKey, focusTab = false) => {
    setActiveTab(key);
    if (focusTab) {
      tabRefs.current[key]?.focus();
    }
    tabRefs.current[key]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % PREVIEW_TABS.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = PREVIEW_TABS.length - 1;
    if (nextIdx !== null) {
      event.preventDefault();
      selectTab(PREVIEW_TABS[nextIdx].key, true);
    }
  };

  const bpMeta = designTokens.breakpoints[selectedBp];
  const bpCopy = BREAKPOINT_SHELL_COPY[selectedBp];

  const guardRows: GuardRow[] = [
    ...flows.global_interactions.auth_guards.map((g) => ({
      id: `auth-${g.action}`,
      scope: ACTION_LABELS[g.action] ?? g.action,
      condition: g.requires,
      behavior: g.blocked_behavior,
      category: 'auth' as const,
    })),
    ...flows.global_interactions.feedback_patterns.destructive_confirm_required.map((action) => ({
      id: `confirm-${action}`,
      scope: ACTION_LABELS[action] ?? action,
      condition: 'native <dialog>.showModal()',
      behavior: '弹出二次确认模态框，安全“取消”按钮默认 autofocus 防止误触',
      category: 'confirm' as const,
    })),
  ];

  const guardColumns: TableColumn<GuardRow>[] = [
    {
      key: 'category',
      label: '规则类别',
      render: (row) => (
        <Badge tone={row.category === 'auth' ? 'blue' : 'orange'}>
          {row.category === 'auth' ? '权限守卫' : '破坏性二次确认'}
        </Badge>
      ),
    },
    {
      key: 'condition',
      label: '前置条件 / 机制',
      render: (row) => <span className="xj-mono">{row.condition}</span>,
    },
    {
      key: 'behavior',
      label: '阻断与提示反馈',
      render: (row) => <span className="xj-caption">{row.behavior}</span>,
    },
  ];

  const activityTransitions = flows.activity_lifecycle.transitions as Record<ActivityStatus, string[]>;
  const activityStateRows: StateRow[] = flows.activity_lifecycle.states.map((st) => {
    const state = st as ActivityStatus;
    const transitions = activityTransitions[state] ?? [];
    return {
      id: `act-${state}`,
      state,
      isTerminal: flows.activity_lifecycle.terminal_states.includes(state),
      transitions,
      note: ACTIVITY_STATE_NOTES[state],
    };
  });

  const ticketTransitions = flows.ticket_lifecycle.transitions as Record<TicketStatus, string[]>;
  const ticketStateRows: StateRow[] = flows.ticket_lifecycle.states.map((st) => {
    const state = st as TicketStatus;
    const transitions = ticketTransitions[state] ?? [];
    return {
      id: `tkt-${state}`,
      state,
      isTerminal: flows.ticket_lifecycle.terminal_states.includes(state),
      occupiesQuota: flows.ticket_lifecycle.quota_occupying_states.includes(state),
      transitions,
      note: TICKET_STATE_NOTES[state],
    };
  });

  const activityColumns: TableColumn<StateRow>[] = [
    {
      key: 'tag',
      label: '状态标签',
      render: (row) => <ActivityStatusTag status={row.state as ActivityStatus} />,
    },
    {
      key: 'terminal',
      label: '终态属性',
      render: (row) => (
        <Badge tone={row.isTerminal ? 'danger' : 'neutral'}>
          {row.isTerminal ? '互斥终态' : '流转态'}
        </Badge>
      ),
    },
    {
      key: 'transitions',
      label: '允许迁移目标',
      render: (row) =>
        row.transitions.length > 0 ? (
          <div className="xj-spec-flow-chips">
            {row.transitions.map((next) => (
              <Badge key={next} tone="blue">
                {next}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="xj-micro">不可迁移（终态封口）</span>
        ),
    },
    {
      key: 'note',
      label: '业务语义',
      render: (row) => <span className="xj-caption">{row.note}</span>,
    },
  ];

  const ticketColumns: TableColumn<StateRow>[] = [
    {
      key: 'tag',
      label: '状态标签',
      render: (row) => <TicketStatusTag status={row.state as TicketStatus} />,
    },
    {
      key: 'quota',
      label: '占用库存',
      render: (row) => (
        <Badge tone={row.occupiesQuota ? 'success' : 'neutral'}>
          {row.occupiesQuota ? '占座计入库存' : '不占座'}
        </Badge>
      ),
    },
    {
      key: 'transitions',
      label: '允许迁移目标',
      render: (row) =>
        row.transitions.length > 0 ? (
          <div className="xj-spec-flow-chips">
            {row.transitions.map((next) => (
              <Badge key={next} tone="orange">
                {next}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="xj-micro">不可迁移（互斥终态）</span>
        ),
    },
    {
      key: 'note',
      label: '业务语义',
      render: (row) => <span className="xj-caption">{row.note}</span>,
    },
  ];

  return (
    <SpecShell
      title={spec.title}
      subtitle="基于 specs/flows.json · specs/design-tokens.json · specs/ia-routes.json 实时生成的全局交互契约与状态说明"
      ssotLabel={`specs/flows.json + ia-routes.json v${iaRoutes.schema_version}`}
    >
      {/* Section 1: Interactive Spec Sandbox */}
      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="xj-toolbar-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Layers size={18} />
            <h2 className="xj-heading-2">1. 全局交互规范可交互样板台</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <Badge tone="blue">{totalPages} 个页面</Badge>
            <Badge tone="orange">{totalStates} 个采集态</Badge>
            <Badge tone="success">{totalInteractions} 项声明交互</Badge>
            <Badge tone="gold">覆盖率底线 ≥ {Math.round(iaRoutes.coverage_threshold * 100)}%</Badge>
          </div>
        </div>

        <div className="xj-tab-bar" role="tablist" aria-label="全局交互规范样板切换">
          {PREVIEW_TABS.map((tab, idx) => (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              id={`spec-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              tabIndex={activeTab === tab.key ? 0 : -1}
              className="xj-tab"
              data-interaction-id="spec-int-preview"
              data-spec-tab={tab.key}
              onClick={() => selectTab(tab.key)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`spec-tab-${activeTab}`}
          data-spec-preview-panel={activeTab}
          style={{ display: 'flex', flexDirection: 'column', gap: '14px', minInlineSize: 0 }}
        >
          {activeTab === 'nav' ? (
            <>
              <div className="xj-pill-row" role="group" aria-label="响应式断点预览切换">
                {(Object.keys(designTokens.breakpoints) as BreakpointKey[]).map((bpKey) => (
                  <button
                    key={bpKey}
                    type="button"
                    className="xj-pill"
                    aria-pressed={selectedBp === bpKey}
                    data-spec-bp={bpKey}
                    onClick={() => setSelectedBp(bpKey)}
                  >
                    {BREAKPOINT_SHELL_COPY[bpKey].label}
                  </button>
                ))}
              </div>
              <div className="xj-spec-demo-grid">
                <div className="xj-kpi-card">
                  <span className="xj-caption">当前选定断点视口</span>
                  <strong className="xj-heading-2">
                    {bpMeta.capture_viewport.width} × {bpMeta.capture_viewport.height}
                  </strong>
                  <span className="xj-mono">
                    {'min_width' in bpMeta && 'max_width' in bpMeta
                      ? `${bpMeta.min_width}px – ${bpMeta.max_width}px`
                      : 'min_width' in bpMeta
                        ? `≥ ${bpMeta.min_width}px`
                        : `≤ ${bpMeta.max_width}px`}
                  </span>
                </div>
                <div className="xj-kpi-card">
                  <span className="xj-caption">前台导航壳（AppShell）</span>
                  <strong className="xj-heading-3">{bpCopy.frontShell}</strong>
                  <span className="xj-micro">单语义 &lt;nav&gt; + aria-current=&quot;page&quot;</span>
                </div>
                <div className="xj-kpi-card">
                  <span className="xj-caption">后台导航壳（AdminShell）</span>
                  <strong className="xj-heading-3">{bpCopy.adminShell}</strong>
                  <span className="xj-micro">{bpCopy.gridRule}</span>
                </div>
              </div>
              <div className="xj-kpi-strip">
                {Object.entries(designTokens.container_queries).map(([cname, rule]) => (
                  <div key={cname} className="xj-kpi-card">
                    <span className="xj-micro">@container {cname}</span>
                    <strong className="xj-mono">{JSON.stringify(rule)}</strong>
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {activeTab === 'guards' ? (
            <>
              <div className="xj-spec-demo-grid">
                <div className="xj-kpi-card" style={{ gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShieldAlert size={16} />
                    <strong className="xj-heading-3">未认证学生报名拦截</strong>
                  </div>
                  <p className="xj-caption">
                    {flows.global_interactions.auth_guards[0]?.blocked_behavior}
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    data-primary-action="true"
                    data-spec-demo="open-auth-modal"
                    onClick={() => setAuthModalOpen(true)}
                  >
                    触发认证拦截弹窗
                  </Button>
                </div>

                <div className="xj-kpi-card" style={{ gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertTriangle size={16} />
                    <strong className="xj-heading-3">封禁账号写入阻断</strong>
                  </div>
                  <p className="xj-caption">
                    {flows.global_interactions.auth_guards[2]?.blocked_behavior}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    data-spec-demo="toggle-ban-banner"
                    onClick={() => setBanBannerVisible((prev) => !prev)}
                  >
                    {banBannerVisible ? '收起封禁横幅示例' : '演示封禁拦截横幅'}
                  </Button>
                </div>

                <div className="xj-kpi-card" style={{ gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle2 size={16} />
                    <strong className="xj-heading-3">高风险破坏性二次确认</strong>
                  </div>
                  <p className="xj-caption">
                    覆盖 {flows.global_interactions.feedback_patterns.destructive_confirm_required.length} 类高风险动作，取消按钮默认聚焦。
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    data-spec-demo="open-destructive-modal"
                    onClick={() => setDestructiveModalOpen(true)}
                  >
                    预览安全确认弹窗
                  </Button>
                </div>
              </div>

              {banBannerVisible ? (
                <div className="xj-alert xj-alert--danger" role="alert" data-spec-ban-banner="true">
                  <AlertTriangle size={18} />
                  <div>
                    <strong>账号写入已阻断（BANNED）</strong>
                    <p className="xj-caption">
                      该账号已被管理员封禁：报名、发私信、评价及青春值兑换写入口统一拒绝，仅允许只读浏览与申诉指引。
                    </p>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {activeTab === 'feedback' ? (
            <div className="xj-spec-demo-grid">
              <div className="xj-kpi-card" style={{ gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <strong className="xj-heading-3">骨架加载态规范</strong>
                  <Button
                    variant="secondary"
                    size="sm"
                    data-spec-demo="toggle-loading"
                    onClick={() => setLoadingDemo((prev) => !prev)}
                  >
                    {loadingDemo ? '切换已加载态' : '切回骨架加载态'}
                  </Button>
                </div>
                {loadingDemo ? (
                  <div className="xj-skeleton-card" aria-busy="true" aria-label="加载中占位骨架">
                    <span className="xj-skeleton-line" style={{ inlineSize: '68%' }} />
                    <span className="xj-skeleton-line" style={{ inlineSize: '92%' }} />
                    <span className="xj-skeleton-line" style={{ inlineSize: '45%' }} />
                  </div>
                ) : (
                  <div className="xj-alert xj-alert--success">
                    <CheckCircle2 size={16} />
                    <span className="xj-caption">活动卡片与报名进度加载完成（aspect-ratio 锁定零 CLS 抖动）。</span>
                  </div>
                )}
              </div>

              <div className="xj-kpi-card" style={{ gap: '10px' }}>
                <strong className="xj-heading-3">空态必配行动按钮（CTA）</strong>
                <p className="xj-caption">
                  契约要求 empty_state_requires_cta = {String(flows.global_interactions.feedback_patterns.empty_state_requires_cta)}
                </p>
                <div className="xj-empty-state" style={{ padding: '14px' }}>
                  <p className="xj-caption">暂无符合筛选条件的校园活动</p>
                  <Button
                    variant="primary"
                    size="sm"
                    data-primary-action="true"
                    data-spec-demo="empty-cta"
                    onClick={() => setToastMsg('已执行空态一键重置 CTA 动作')}
                  >
                    一键重置筛选条件
                  </Button>
                </div>
              </div>

              <div className="xj-kpi-card" style={{ gap: '10px' }}>
                <strong className="xj-heading-3">轻量反馈：原生 Toast 与 Popover</strong>
                <p className="xj-caption">
                  Toast 驻留 {flows.global_interactions.feedback_patterns.toast_duration_ms}ms（popover=&quot;manual&quot;），分享/轻菜单使用 popover=&quot;auto&quot;。
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <Button
                    variant="accent"
                    size="sm"
                    data-spec-demo="trigger-toast"
                    onClick={() =>
                      setToastMsg(
                        `全局规范 Toast 提示（自动驻留 ${flows.global_interactions.feedback_patterns.toast_duration_ms}ms）`,
                      )
                    }
                  >
                    触发原生 Toast
                  </Button>
                  <button
                    type="button"
                    className="xj-btn xj-btn--secondary xj-btn--sm"
                    popoverTarget="spec-demo-popover"
                    data-spec-demo="trigger-popover"
                  >
                    打开原生 Popover
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'states' ? (
            <div className="xj-spec-demo-grid">
              <div className="xj-kpi-card" style={{ gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={16} />
                  <strong className="xj-heading-3">候补递补与信用防爽约策略</strong>
                </div>
                <span className="xj-caption">
                  排序优先级：{flows.waitlist_policy.priority_sort.map((s) => `${s.field}(${s.order})`).join(' → ')}
                </span>
                <span className="xj-caption">
                  单次退票递补上限：{flows.waitlist_policy.promote_count_per_release} 人（自动递补：{String(flows.waitlist_policy.auto_promote_on_refund)}）
                </span>
                <span className="xj-caption">
                  信用分范围：{flows.credit_policy.min_score}–{flows.credit_policy.max_score}（初始 {flows.credit_policy.initial_score}，高优线 ≥ {flows.credit_policy.priority_threshold}，爽约 -{flows.credit_policy.no_show_penalty}，签到 +{flows.credit_policy.checkin_bonus}）
                </span>
              </div>

              <div className="xj-kpi-card" style={{ gap: '8px' }}>
                <strong className="xj-heading-3">青春值默认规则与有效期</strong>
                <span className="xj-caption">
                  有效期：{flows.youth_points_defaults.validity_days} 天 · 允许负余额：{String(flows.youth_points_defaults.allow_negative_balance)}
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {Object.entries(flows.youth_points_defaults.earn_rules).map(([k, val]) => (
                    <span key={k} className="xj-caption">
                      · {EARN_RULE_LABELS[k] ?? k}：<strong>+{val} 分</strong>
                    </span>
                  ))}
                </div>
              </div>

              <div className="xj-kpi-card" style={{ gap: '8px' }}>
                <strong className="xj-heading-3">积分商城标准兑换目录</strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {flows.youth_points_defaults.redeem_catalog.map((item) => (
                    <div
                      key={item.id}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
                    >
                      <span className="xj-caption">
                        {item.title}（{REDEEM_TYPE_LABELS[item.type] ?? item.type}）
                      </span>
                      <Badge tone={item.requires_admin_audit ? 'orange' : 'blue'}>{item.cost} 分</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Section 2: Global Auth Guards & Confirmations Table */}
      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h2 className="xj-heading-2">2. 全局权限守卫与高风险二次确认矩阵</h2>
        <p className="xj-caption">
          所有写操作由共享领域状态引擎 M2 统一守卫，页面组件禁止绕过 Store 直接写 localStorage。
        </p>
        <ResponsiveTable
          caption="全局权限守卫与破坏性二次确认规则"
          captionId="spec-guards-table-caption"
          rows={guardRows}
          rowKey={(row) => row.id}
          rowHeaderLabel="触发场景"
          rowHeader={(row) => <span>{row.scope}</span>}
          columns={guardColumns}
        />
      </section>

      {/* Section 3: Activity & Ticket Lifecycle State Machines */}
      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h2 className="xj-heading-2">3. 核心双状态机合法迁移表（specs/flows.json）</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h3 className="xj-heading-3">3.1 活动生命周期（{activityStateRows.length} 态）</h3>
          <ResponsiveTable
            caption="活动生命周期状态迁移表"
            captionId="spec-act-states-caption"
            rows={activityStateRows}
            rowKey={(row) => row.id}
            rowHeaderLabel="状态枚举"
            rowHeader={(row) => <span className="xj-mono">{row.state}</span>}
            columns={activityColumns}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h3 className="xj-heading-3">3.2 票券与候补生命周期（{ticketStateRows.length} 态）</h3>
          <ResponsiveTable
            caption="票券与候补生命周期状态迁移表"
            captionId="spec-tkt-states-caption"
            rows={ticketStateRows}
            rowKey={(row) => row.id}
            rowHeaderLabel="状态枚举"
            rowHeader={(row) => <span className="xj-mono">{row.state}</span>}
            columns={ticketColumns}
          />
        </div>
      </section>

      {/* Native <dialog> & popover strictly inside [data-capture-root="spec"] */}
      <ModalDialog
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="身份认证拦截提示（规范演示）"
        footer={
          <>
            <Button variant="secondary" autoFocus onClick={() => setAuthModalOpen(false)}>
              暂不认证
            </Button>
            <Link
              to={getRouteByPageId('m-auth-verify')}
              className="xj-btn xj-btn--primary"
              onClick={() => setAuthModalOpen(false)}
            >
              前往学生认证
            </Link>
          </>
        }
      >
        <p className="xj-caption">
          当前规则：<span className="xj-mono">register_or_buy</span>（要求 <span className="xj-mono">student_verified</span>）。
        </p>
        <p className="xj-caption">
          {flows.global_interactions.auth_guards[0]?.blocked_behavior}
        </p>
      </ModalDialog>

      <ModalDialog
        open={destructiveModalOpen}
        onClose={() => setDestructiveModalOpen(false)}
        title="高风险操作二次确认（规范演示）"
        footer={
          <>
            <Button variant="secondary" autoFocus onClick={() => setDestructiveModalOpen(false)}>
              取消（安全默认焦点）
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDestructiveModalOpen(false);
                setToastMsg('已演示二次确认提交（规范沙盒未改动真实数据）');
              }}
            >
              确认执行
            </Button>
          </>
        }
      >
        <p className="xj-caption">
          以下高风险动作必须经原生 <span className="xj-mono">&lt;dialog&gt;.showModal()</span> 确认后方可执行：
        </p>
        <div className="xj-spec-flow-chips">
          {flows.global_interactions.feedback_patterns.destructive_confirm_required.map((act) => (
            <Badge key={act} tone="danger">
              {ACTION_LABELS[act] ?? act}
            </Badge>
          ))}
        </div>
      </ModalDialog>

      <PopoverPanel id="spec-demo-popover" title="原生 Popover 轻量浮层样板">
        <p className="xj-caption">
          非阻断性浮层（分享面板、筛选下拉）采用原生 <span className="xj-mono">popover=&quot;auto&quot;</span>，支持点击外部或按 Esc 轻关闭，与阻断型 <span className="xj-mono">&lt;dialog&gt;</span> 严格分离。
        </p>
      </PopoverPanel>

      <Toast id="spec-global-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </SpecShell>
  );
}
