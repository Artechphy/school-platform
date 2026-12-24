import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Briefcase,
  ChevronRight,
  Coins,
  Heart,
  HeartOff,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket as TicketIcon,
} from 'lucide-react';
import { flows, getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ActivityStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';
import { rpArg, rpBind, rpKey, rpLedgerKey, rpList, rpListItem, rpState } from '../components/rp';

type ProfileTab = 'verified-student' | 'favorites' | 'credit-log';

export function ProfilePage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<ProfileTab>('verified-student');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const favoritesByUser = usePlatformStore((s) => s.favoritesByUser);
  const creditLedger = usePlatformStore((s) => s.creditLedger);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);

  const favoriteActivities = useMemo(() => {
    const ids = favoritesByUser[currentUser.id] ?? [];
    return activities.filter((a) => ids.includes(a.id));
  }, [activities, favoritesByUser, currentUser.id]);

  const userCreditLedger = useMemo(
    () => creditLedger.filter((c) => c.userId === currentUser.id),
    [creditLedger, currentUser.id],
  );

  const noShowTicketsCount = useMemo(() => {
    const ticketCount = tickets.filter((t) => t.userId === currentUser.id && t.status === 'no_show').length;
    const ledgerPenaltyCount = userCreditLedger.filter((c) => c.type === 'no_show_penalty').length;
    return Math.max(ticketCount, ledgerPenaltyCount);
  }, [tickets, userCreditLedger, currentUser.id]);

  const hasPriorityCredit = currentUser.creditScore >= flows.credit_policy.priority_threshold;
  const creditTierLabel =
    currentUser.creditScore >= 100
      ? '校园守约极佳'
      : hasPriorityCredit
        ? '候补高优通道'
        : '信用警示（候补排后）';

  const creditTier = currentUser.creditScore >= 100 ? 'top' : hasPriorityCredit ? 'priority' : 'low';

  const quickEntries = [
    {
      key: 'verify',
      label: '学生身份与组织认证',
      desc: currentUser.verified ? '已通过校园实名核验' : '上传学生证解锁报名/发布',
      route: getRouteByPageId('m-auth-verify'),
      Icon: ShieldCheck,
    },
    {
      key: 'interests',
      label: '校园兴趣标签配置',
      desc: currentUser.interests.length > 0 ? `已选 ${currentUser.interests.length} 个兴趣，首页优先推荐` : '配置兴趣驱动首页推荐',
      route: getRouteByPageId('m-interests'),
      Icon: Tag,
    },
    {
      key: 'points',
      label: '青春值积分与兑换中心',
      desc: `可用 ${currentUser.youthPoints} 分 · 兑换优惠券与周边`,
      route: getRouteByPageId('m-youth-points'),
      Icon: Coins,
    },
    {
      key: 'tickets',
      label: '我的票券与候补队列',
      desc: '查看电子票二维码、退票或取消候补',
      route: getRouteByPageId('m-tickets'),
      Icon: TicketIcon,
    },
    {
      key: 'organizer',
      label: '组织者活动工作台',
      desc: '发布多票种活动、现场扫码核销与爽约结算',
      route: getRouteByPageId('m-org-dashboard'),
      Icon: Briefcase,
    },
  ];

  return (
    <AppShell>
      <div className="xj-page-stack" data-profile-state={activeTab}>
        <section className="xj-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <h1 className="xj-heading-1" {...rpBind('user_name', currentUser.name)}>{currentUser.name}</h1>
              <p className="xj-caption">
                {currentUser.phone ? currentUser.phone.replace(/^(\d{3})\d{4}/, '$1****') : '校园统一认证账号'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <Badge tone={currentUser.verified ? 'success' : 'warning'}>
                {currentUser.verified ? '已实名认证' : '未认证'}
              </Badge>
              <span style={{ display: 'inline-flex' }} {...rpState('user_banned', currentUser.banned ? 1 : 0)}>
                {currentUser.banned ? <Badge tone="danger">已封禁</Badge> : null}
              </span>
              <span style={{ display: 'inline-flex' }} {...rpState('credit_tier', creditTier)}>
                <Badge tone={hasPriorityCredit ? 'blue' : 'danger'}>{creditTierLabel}</Badge>
              </span>
            </div>
          </div>

          <div className="xj-kpi-strip" aria-label="个人资产与信用指标">
            <div className="xj-kpi-card">
              <span className="xj-caption">信用分（满 {flows.credit_policy.max_score}）</span>
              <strong className="xj-kpi-card__value" {...rpBind('credit_score', currentUser.creditScore)}>{currentUser.creditScore}</strong>
              <span className="xj-micro" {...rpState('credit_tier', creditTier)}>
                {hasPriorityCredit
                  ? `≥ ${flows.credit_policy.priority_threshold} 分享候补高优递补`
                  : `低于 ${flows.credit_policy.priority_threshold} 分，候补排序后移`}
              </span>
            </div>
            <div className="xj-kpi-card">
              <span className="xj-caption">可用青春值</span>
              <strong className="xj-kpi-card__value" {...rpBind('points_balance', currentUser.youthPoints)}>{currentUser.youthPoints}</strong>
              <span className="xj-micro">签到/评价均可累计兑换</span>
            </div>
            <div className="xj-kpi-card">
              <span className="xj-caption">优先抢票资格</span>
              <strong className="xj-kpi-card__value" {...rpBind('priority_count', currentUser.priorityPassCount ?? 0)}>{currentUser.priorityPassCount ?? 0}</strong>
              <span className="xj-micro" {...rpBind('fav_count', favoriteActivities.length)}>已收藏活动 {favoriteActivities.length} 场</span>
            </div>
          </div>
        </section>

        <div className="xj-tab-bar" role="tablist" aria-label="个人中心维度切换">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'verified-student'}
            className="xj-tab"
            data-profile-tab="verified-student"
            onClick={() => setActiveTab('verified-student')}
          >
            常用服务入口
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'favorites'}
            className="xj-tab"
            data-interaction-id="m-prof-favorites"
            data-profile-tab="favorites"
            onClick={() => setActiveTab('favorites')}
          >
            <span {...rpBind('fav_count', favoriteActivities.length)}>我的收藏（{favoriteActivities.length}）</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'credit-log'}
            className="xj-tab"
            data-interaction-id="m-prof-credit"
            data-profile-tab="credit-log"
            onClick={() => setActiveTab('credit-log')}
          >
            信用档案
          </button>
        </div>

        {activeTab === 'verified-student' ? (
          <section className="xj-page-stack" role="tabpanel" aria-label="常用服务入口">
            <div className="xj-tier-list">
              {quickEntries.map((item) => {
                const EntryIcon = item.Icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className="xj-tier-select-card"
                    data-interaction-id="m-prof-entries"
                    data-profile-entry={item.key}
                    onClick={() => navigate(item.route)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minInlineSize: 0 }}>
                      <span className={`xj-icon-tile ${item.key === 'points' || item.key === 'organizer' ? 'xj-icon-tile--accent' : ''}`}>
                        <EntryIcon size={18} strokeWidth={1.75} />
                      </span>
                      <div style={{ minInlineSize: 0 }}>
                        <div className="xj-heading-3">{item.label}</div>
                        <div className="xj-caption" {...(item.key === 'points' ? rpBind('points_balance', currentUser.youthPoints) : item.key === 'interests' ? rpBind('interest_count', currentUser.interests.length) : {})}>{item.desc}</div>
                      </div>
                    </div>
                    <ChevronRight size={18} strokeWidth={1.75} color="var(--color-text-muted)" style={{ flexShrink: 0 }} />
                  </button>
                );
              })}
            </div>
          </section>
        ) : activeTab === 'favorites' ? (
          <section className="xj-page-stack" role="tabpanel" aria-label="我的收藏列表">
            {favoriteActivities.length === 0 ? (
              <div data-rp-empty="favorites" className="xj-card" style={{ padding: '24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
                <Heart size={28} strokeWidth={1.75} color="var(--color-text-muted)" />
                <p className="xj-heading-3">暂无收藏的校园活动</p>
                <Button variant="primary" size="sm" onClick={() => navigate(getRouteByPageId('m-home'))}>
                  去首页逛逛
                </Button>
              </div>
            ) : (
              <div className="xj-tier-list" {...rpList('favorites')}>
                {favoriteActivities.map((act) => (
                  <article key={act.id} {...rpListItem(rpKey(act.id))} className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <Badge tone="blue">{act.category}</Badge>
                      <ActivityStatusTag status={act.status} />
                    </div>
                    <h2 className="xj-heading-3">{act.title}</h2>
                    <p className="xj-caption">{act.startTime} · {act.location}</p>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        data-rp-action="unfavorite"
                        {...rpArg(rpKey(act.id))}
                        onClick={() => {
                          const res = toggleFavorite(act.id);
                          setToastMsg(res.message);
                        }}
                      >
                        <HeartOff size={15} strokeWidth={1.75} />
                        <span>取消收藏</span>
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        data-rp-action="open-activity"
                        {...rpArg(rpKey(act.id))}
                        onClick={() => navigate(`/m/activity/${act.id}`)}
                      >
                        <span>查看活动详情</span>
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="xj-page-stack" role="tabpanel" aria-label="信用档案与爽约记录">
            <div className={`xj-alert ${hasPriorityCredit ? 'xj-alert--info' : 'xj-alert--warning'}`}>
              <Award size={19} strokeWidth={1.75} style={{ flexShrink: 0 }} />
              <span>
                信用规则：初始 {flows.credit_policy.initial_score} 分（上限 {flows.credit_policy.max_score}），按时核销 +{flows.credit_policy.checkin_bonus} 分，未签到爽约 -{flows.credit_policy.no_show_penalty} 分；满员候补按「信用分高优先、同分按入队早优先」自动递补。
              </span>
            </div>

            <div className="xj-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="xj-heading-3" {...rpBind('noshow_count', noShowTicketsCount)}>累计爽约场次：{noShowTicketsCount} 次</span>
              <Badge tone={hasPriorityCredit ? 'success' : 'danger'}>
                <Sparkles size={14} strokeWidth={1.75} />
                <span {...rpBind('credit_score', currentUser.creditScore)}>当前候补优先级：{currentUser.creditScore} 分</span>
              </Badge>
            </div>

            {userCreditLedger.length === 0 ? (
              <p className="xj-caption">暂无信用分变动记录。</p>
            ) : (
              <div className="xj-tier-list" {...rpList('credit_log')}>
                {userCreditLedger.map((entry) => (
                  <article key={entry.id} {...rpListItem(rpLedgerKey(entry))} className="xj-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <div style={{ minInlineSize: 0 }}>
                      <div className="xj-heading-3">{entry.reason}</div>
                      <div className="xj-caption">{entry.createdAt.slice(0, 16).replace('T', ' ')}</div>
                    </div>
                    <Badge tone={entry.delta >= 0 ? 'success' : 'danger'}>
                      {entry.delta >= 0 ? `+${entry.delta} 信用分` : `${entry.delta} 信用分`}
                    </Badge>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        <Toast id="profile-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
