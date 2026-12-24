import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Layers, ShieldAlert, Sparkles } from 'lucide-react';
import { flows, getPageSpec, getRouteByPageId, iaRoutes } from '../specs';
import type { ActivityStatus, TicketStatus } from '../store/types';
import { SpecShell } from '../components/shell/SpecShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { PopoverPanel } from '../components/primitives/PopoverPanel';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { ActivityStatusTag, TicketStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';
import { rpOption, rpState, rpToggle } from '../components/rp';

type SpecTabKey = 'nav' | 'guards' | 'feedback' | 'states';
type PlatformKey = 'mobile' | 'admin';

const PREVIEW_TABS: Array<{ key: SpecTabKey; label: string }> = [
  { key: 'nav', label: '导航与页面框架' },
  { key: 'guards', label: '认证与封禁拦截' },
  { key: 'feedback', label: '加载、空态与提示' },
  { key: 'states', label: '候补、信用与积分规则' },
];

const PLATFORM_COPY: Record<PlatformKey, { label: string; size: string; nav: string; navNote: string; layout: string; layoutNote: string }> = {
  mobile: {
    label: '移动端',
    size: '390 × 844',
    nav: '底部五个主入口，消息带未读角标',
    navNote: '当前页高亮；详情与结算页改为底部操作栏',
    layout: '状态栏与底部栏固定，中间内容上下滚动',
    layoutNote: '列表单列排布，卡片间距 12',
  },
  admin: {
    label: '管理后台',
    size: '1440 × 900',
    nav: '左侧固定导航，按业务分组',
    navNote: '当前菜单高亮，顶栏显示页面标题与账号',
    layout: '关键指标在上，数据表在下，一屏内完成处理',
    layoutNote: '表格每页 5 条，超出部分翻页查看',
  },
};

const REQUIRE_LABELS: Record<string, string> = {
  student_verified: '已通过学生身份认证',
  org_or_student_verified: '已通过学生或组织认证',
  not_banned: '账号未被封禁',
};

const BLOCKED_COPY: Record<string, string> = {
  register_or_buy: '弹窗引导去认证，认证后可继续报名',
  publish_activity: '弹窗提示需先完成资质认证',
  any_write_action: '操作不生效，并提示账号已被封禁',
};

const ACTIVITY_STATE_NAMES: Record<string, string> = {
  draft: '草稿', pending_review: '待审核', rejected: '已驳回', published: '已上架',
  unpublished: '已下架', ongoing: '进行中', ended: '已结束', cancelled: '已取消',
};

const TICKET_STATE_NAMES: Record<string, string> = {
  pending_approval: '待审批', waitlisted: '候补中', active: '待核销', checked_in: '已签到',
  refunded: '已退票', cancelled: '已取消', no_show: '已爽约',
};

const ACTION_LABELS: Record<string, string> = {
  register_or_buy: '报名活动 / 选票结算',
  publish_activity: '发布校园活动',
  any_write_action: '报名、评价、私信、兑换等操作',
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
  draft: '仅创建者可见，尚未提交审核',
  pending_review: '等待管理员审核图文与票种',
  rejected: '审核退回，修改后可重新提交',
  published: '已上架向学生端推荐与开放报名',
  unpublished: '组织者主动下架暂停曝光',
  ongoing: '活动进行中，开放现场扫码核销',
  ended: '活动结束，可结算爽约并开放回顾评价',
  cancelled: '最终状态：自动批量退款并清零有效票与候补',
};

const TICKET_STATE_NOTES: Record<TicketStatus, string> = {
  pending_approval: '需审核活动等待组织者审批',
  waitlisted: '满员排队中，按信用分与入队时间递补',
  active: '已占座有效电子票，可出示二维码核销',
  checked_in: '最终状态：已核销签到并发放青春值',
  refunded: '最终状态：已退票或活动取消批量退款',
  cancelled: '最终状态：候补撤回或活动取消作废',
  no_show: '最终状态：活动结束未签到并扣减信用分',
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
  const [selectedBp, setSelectedBp] = useState<PlatformKey>('mobile');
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

  const bpCopy = PLATFORM_COPY[selectedBp];

  const guardRows: GuardRow[] = [
    ...flows.global_interactions.auth_guards.map((g) => ({
      id: `auth-${g.action}`,
      scope: ACTION_LABELS[g.action] ?? g.action,
      condition: REQUIRE_LABELS[g.requires] ?? g.requires,
      behavior: BLOCKED_COPY[g.action] ?? g.blocked_behavior,
      category: 'auth' as const,
    })),
    ...flows.global_interactions.feedback_patterns.destructive_confirm_required.map((action) => ({
      id: `confirm-${action}`,
      scope: ACTION_LABELS[action] ?? action,
      condition: '执行前弹窗二次确认',
      behavior: '默认停留在「取消」，确认后才真正执行',
      category: 'confirm' as const,
    })),
  ];

  const guardColumns: TableColumn<GuardRow>[] = [
    {
      key: 'category',
      label: '规则类别',
      render: (row) => (
        <Badge tone={row.category === 'auth' ? 'blue' : 'orange'}>
          {row.category === 'auth' ? '权限限制' : '二次确认'}
        </Badge>
      ),
    },
    {
      key: 'condition',
      label: '前置条件',
      render: (row) => <span>{row.condition}</span>,
    },
    {
      key: 'behavior',
      label: '不满足时的反馈',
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
      label: '是否最终状态',
      render: (row) => (
        <Badge tone={row.isTerminal ? 'danger' : 'neutral'}>
          {row.isTerminal ? '最终状态' : '可继续流转'}
        </Badge>
      ),
    },
    {
      key: 'transitions',
      label: '下一步可变为',
      render: (row) =>
        row.transitions.length > 0 ? (
          <div className="xj-spec-flow-chips">
            {row.transitions.map((next) => (
              <Badge key={next} tone="blue">
                {ACTIVITY_STATE_NAMES[next] ?? next}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="xj-micro">不再变化</span>
        ),
    },
    {
      key: 'note',
      label: '说明',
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
      label: '名额',
      render: (row) => (
        <Badge tone={row.occupiesQuota ? 'success' : 'neutral'}>
          {row.occupiesQuota ? '占用名额' : '不占名额'}
        </Badge>
      ),
    },
    {
      key: 'transitions',
      label: '下一步可变为',
      render: (row) =>
        row.transitions.length > 0 ? (
          <div className="xj-spec-flow-chips">
            {row.transitions.map((next) => (
              <Badge key={next} tone="orange">
                {TICKET_STATE_NAMES[next] ?? next}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="xj-micro">不再变化</span>
        ),
    },
    {
      key: 'note',
      label: '说明',
      render: (row) => <span className="xj-caption">{row.note}</span>,
    },
  ];

  return (
    <SpecShell
      title={spec.title}
      subtitle="全站共用的导航、拦截、反馈与状态规则，供评审与开发对照"
    >
      {/* Section 1: Interactive Spec Sandbox */}
      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="xj-toolbar-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Layers size={18} strokeWidth={1.75} />
            <h2 className="xj-heading-2">1. 通用交互示例</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <Badge tone="blue">适用于全部 {totalPages} 个页面</Badge>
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
              <div className="xj-pill-row" role="group" aria-label="端侧切换">
                {(Object.keys(PLATFORM_COPY) as PlatformKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="xj-pill"
                    aria-pressed={selectedBp === key}
                    data-spec-bp={key}
                    {...rpOption('spec_platform', key)}
                    onClick={() => setSelectedBp(key)}
                  >
                    {PLATFORM_COPY[key].label}
                  </button>
                ))}
              </div>
              <div className="xj-spec-demo-grid" {...rpState('spec_platform', selectedBp)}>
                <div className="xj-kpi-card">
                  <span className="xj-caption">设计画板</span>
                  <strong className="xj-heading-2">{bpCopy.size}</strong>
                  <span className="xj-micro">按此尺寸设计与评审</span>
                </div>
                <div className="xj-kpi-card">
                  <span className="xj-caption">导航</span>
                  <strong className="xj-heading-3">{bpCopy.nav}</strong>
                  <span className="xj-micro">{bpCopy.navNote}</span>
                </div>
                <div className="xj-kpi-card">
                  <span className="xj-caption">页面框架</span>
                  <strong className="xj-heading-3">{bpCopy.layout}</strong>
                  <span className="xj-micro">{bpCopy.layoutNote}</span>
                </div>
              </div>
            </>
          ) : null}

          {activeTab === 'guards' ? (
            <>
              <div className="xj-spec-demo-grid">
                <div className="xj-kpi-card" style={{ gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShieldAlert size={16} strokeWidth={1.75} />
                    <strong className="xj-heading-3">未认证学生报名拦截</strong>
                  </div>
                  <p className="xj-caption">
                    {BLOCKED_COPY.register_or_buy}
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    data-primary-action="true"
                    data-spec-demo="open-auth-modal"
                    onClick={() => setAuthModalOpen(true)}
                  >
                    查看认证引导弹窗
                  </Button>
                </div>

                <div className="xj-kpi-card" style={{ gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertTriangle size={16} strokeWidth={1.75} />
                    <strong className="xj-heading-3">封禁账号操作限制</strong>
                  </div>
                  <p className="xj-caption">
                    {BLOCKED_COPY.any_write_action}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    data-spec-demo="toggle-ban-banner"
                    {...rpToggle('spec_ban', banBannerVisible)}
                    onClick={() => setBanBannerVisible((prev) => !prev)}
                  >
                    {banBannerVisible ? '收起封禁提示' : '查看封禁提示'}
                  </Button>
                </div>

                <div className="xj-kpi-card" style={{ gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle2 size={16} strokeWidth={1.75} />
                    <strong className="xj-heading-3">高风险操作二次确认</strong>
                  </div>
                  <p className="xj-caption">
                    覆盖 {flows.global_interactions.feedback_patterns.destructive_confirm_required.length} 类不可撤销操作，默认停留在「取消」。
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    data-spec-demo="open-destructive-modal"
                    onClick={() => setDestructiveModalOpen(true)}
                  >
                    查看二次确认弹窗
                  </Button>
                </div>
              </div>

              <div {...rpState('spec_ban', banBannerVisible ? 1 : 0)}>
              {banBannerVisible ? (
                <div className="xj-alert xj-alert--danger" role="alert" data-spec-ban-banner="true">
                  <AlertTriangle size={18} strokeWidth={1.75} />
                  <div>
                    <strong>账号已被封禁</strong>
                    <p className="xj-caption">
                      报名、私信、评价与兑换均不可用，仍可浏览活动；如有疑问可联系校团委申诉。
                    </p>
                  </div>
                </div>
              ) : null}
              </div>
            </>
          ) : null}

          {activeTab === 'feedback' ? (
            <div className="xj-spec-demo-grid">
              <div className="xj-kpi-card" style={{ gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <strong className="xj-heading-3">加载状态</strong>
                  <Button
                    variant="secondary"
                    size="sm"
                    data-spec-demo="toggle-loading"
                    {...rpToggle('spec_loading', loadingDemo)}
                    onClick={() => setLoadingDemo((prev) => !prev)}
                  >
                    {loadingDemo ? '查看加载完成' : '查看加载中'}
                  </Button>
                </div>
                <div {...rpState('spec_loading', loadingDemo ? 1 : 0)}>
                {loadingDemo ? (
                  <div className="xj-skeleton-card" aria-busy="true" aria-label="加载中占位骨架">
                    <span className="xj-skeleton-line" style={{ inlineSize: '68%' }} />
                    <span className="xj-skeleton-line" style={{ inlineSize: '92%' }} />
                    <span className="xj-skeleton-line" style={{ inlineSize: '45%' }} />
                  </div>
                ) : (
                  <div className="xj-alert xj-alert--success">
                    <CheckCircle2 size={16} strokeWidth={1.75} />
                    <span className="xj-caption">内容加载完成，卡片位置保持不变。</span>
                  </div>
                )}
                </div>
              </div>

              <div className="xj-kpi-card" style={{ gap: '10px' }}>
                <strong className="xj-heading-3">空状态必须给出下一步</strong>
                <p className="xj-caption">
                  列表为空时说明原因，并提供一个可以继续的按钮
                </p>
                <div className="xj-empty-state" style={{ padding: '14px' }}>
                  <p className="xj-caption">暂无符合筛选条件的校园活动</p>
                  <Button
                    variant="primary"
                    size="sm"
                    data-primary-action="true"
                    data-spec-demo="empty-cta"
                    onClick={() => setToastMsg('已重置筛选条件')}
                  >
                    重置筛选条件
                  </Button>
                </div>
              </div>

              <div className="xj-kpi-card" style={{ gap: '10px' }}>
                <strong className="xj-heading-3">轻提示与浮层</strong>
                <p className="xj-caption">
                  操作结果用底部轻提示，约 2 秒后消失；分享等轻量选择用浮层。
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <Button
                    variant="accent"
                    size="sm"
                    data-spec-demo="trigger-toast"
                    onClick={() =>
                      setToastMsg('操作成功，约 2 秒后自动消失')
                    }
                  >
                    查看轻提示
                  </Button>
                  <button
                    type="button"
                    className="xj-btn xj-btn--secondary xj-btn--sm"
                    popoverTarget="spec-demo-popover"
                    data-spec-demo="trigger-popover"
                  >
                    打开浮层
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'states' ? (
            <div className="xj-spec-demo-grid">
              <div className="xj-kpi-card" style={{ gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={16} strokeWidth={1.75} />
                  <strong className="xj-heading-3">候补与信用规则</strong>
                </div>
                <span className="xj-caption">
                  排序：信用分高者优先，信用分相同则先排队者优先
                </span>
                <span className="xj-caption">
                  每退出 1 张票，自动递补队首 1 人
                </span>
                <span className="xj-caption">
                  信用分范围：{flows.credit_policy.min_score}–{flows.credit_policy.max_score}（初始 {flows.credit_policy.initial_score}，优先候补需 ≥ {flows.credit_policy.priority_threshold}，爽约 -{flows.credit_policy.no_show_penalty}，签到 +{flows.credit_policy.checkin_bonus}）
                </span>
              </div>

              <div className="xj-kpi-card" style={{ gap: '8px' }}>
                <strong className="xj-heading-3">青春值规则</strong>
                <span className="xj-caption">
                  有效期：{flows.youth_points_defaults.validity_days} 天，余额不足时不能兑换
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
                <strong className="xj-heading-3">积分商城兑换目录</strong>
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
        <h2 className="xj-heading-2">2. 权限限制与二次确认</h2>
        <p className="xj-caption">
          所有页面遵循同一套规则：先检查账号与认证状态，再确认高风险操作，最后更新页面数据。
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
        <h2 className="xj-heading-2">3. 活动与票券状态</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h3 className="xj-heading-3">3.1 活动状态</h3>
          <ResponsiveTable
            caption="活动生命周期状态迁移表"
            captionId="spec-act-states-caption"
            rows={activityStateRows}
            rowKey={(row) => row.id}
            rowHeaderLabel="状态"
            rowHeader={(row) => <span>{ACTIVITY_STATE_NAMES[row.state]}</span>}
            columns={activityColumns}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h3 className="xj-heading-3">3.2 票券与候补状态</h3>
          <ResponsiveTable
            caption="票券与候补生命周期状态迁移表"
            captionId="spec-tkt-states-caption"
            rows={ticketStateRows}
            rowKey={(row) => row.id}
            rowHeaderLabel="状态"
            rowHeader={(row) => <span>{TICKET_STATE_NAMES[row.state]}</span>}
            columns={ticketColumns}
          />
        </div>
      </section>

      {/* Native <dialog> & popover strictly inside [data-capture-root="spec"] */}
      <ModalDialog
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="完成学生认证后即可报名"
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
          {BLOCKED_COPY.register_or_buy}
        </p>
      </ModalDialog>

      <ModalDialog
        open={destructiveModalOpen}
        onClose={() => setDestructiveModalOpen(false)}
        title="确认执行该操作？"
        footer={
          <>
            <Button variant="secondary" autoFocus onClick={() => setDestructiveModalOpen(false)}>
              取消
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDestructiveModalOpen(false);
                setToastMsg('示例操作已确认');
              }}
            >
              确认执行
            </Button>
          </>
        }
      >
        <p className="xj-caption">
          以下操作不可撤销，执行前都需要二次确认：
        </p>
        <div className="xj-spec-flow-chips">
          {flows.global_interactions.feedback_patterns.destructive_confirm_required.map((act) => (
            <Badge key={act} tone="danger">
              {ACTION_LABELS[act] ?? act}
            </Badge>
          ))}
        </div>
      </ModalDialog>

      <PopoverPanel id="spec-demo-popover" title="分享到">
        <p className="xj-caption">
          用于分享、筛选等轻量选择，点击浮层外部即可关闭。
        </p>
      </PopoverPanel>

      <Toast id="spec-global-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </SpecShell>
  );
}
