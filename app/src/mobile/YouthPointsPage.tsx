import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Coins,
  Gift,
  History,
  ShieldAlert,
  Sparkles,
  Ticket as TicketIcon,
} from 'lucide-react';
import { flows, getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpLedgerKey, rpList, rpListItem, rpRedemptionKey, rpState } from '../components/rp';

type PointsTab = 'mall' | 'ledger';

const CATALOG_INTERACTION_IDS: Record<string, string> = {
  'item-coupon-10': 'm-pts-redeem-coupon',
  'item-priority-pass': 'm-pts-redeem-priority',
  'item-canvas-bag': 'm-pts-redeem-merch',
};

const REDEMPTION_STATUS_LABELS: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  completed: { label: '已发放生效', tone: 'success' },
  pending_audit: { label: '待后台审核', tone: 'warning' },
  approved: { label: '审核通过待领取', tone: 'success' },
  rejected: { label: '已驳回退分', tone: 'danger' },
};

export function YouthPointsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<PointsTab>('mall');
  const [errorBanner, setErrorBanner] = useState<{ code?: string; message: string } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const pointsRules = usePlatformStore((s) => s.pointsRules);
  const pointsLedger = usePlatformStore((s) => s.pointsLedger);
  const coupons = usePlatformStore((s) => s.coupons);
  const redemptions = usePlatformStore((s) => s.redemptions);
  const redeemPointsItem = usePlatformStore((s) => s.redeemPointsItem);

  const userLedger = useMemo(
    () => pointsLedger.filter((entry) => entry.userId === currentUser.id),
    [pointsLedger, currentUser.id],
  );
  const userCoupons = useMemo(
    () => coupons.filter((c) => c.userId === currentUser.id && !c.used),
    [coupons, currentUser.id],
  );
  const userRedemptions = useMemo(
    () => redemptions.filter((r) => r.userId === currentUser.id),
    [redemptions, currentUser.id],
  );

  const handleRedeem = (itemId: string) => {
    setErrorBanner(null);
    const res = redeemPointsItem(itemId);
    if (!res.ok) {
      setErrorBanner({ code: res.code, message: res.message });
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setToastMsg(res.message);
  };

  return (
    <AppShell>
      <div className="xj-page-stack" data-points-state={errorBanner ? 'insufficient-blocked' : activeTab}>
        <section className="xj-hero-banner" aria-label="青春值资产概览">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Coins size={22} strokeWidth={1.75} />
              <h1 className="xj-heading-1" style={{ color: 'var(--color-text-inverse)' }}>
                青春值积分与兑换中心
              </h1>
            </div>
            <Badge tone="gold"><span {...rpBind('rule_validity', pointsRules.validityDays)}>有效期 {pointsRules.validityDays} 天</span></Badge>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <div className="xj-caption" style={{ color: 'rgba(255,255,255,0.88)' }}>
                {currentUser.name} · 当前可用青春值
              </div>
              <div
                style={{ fontSize: 'var(--text-display-fluid)', fontWeight: 800, lineHeight: 1.2 }}
                data-points-balance={currentUser.youthPoints}
                {...rpBind('points_balance', currentUser.youthPoints)}
              >
                {currentUser.youthPoints} 分
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Badge tone="blue"><span {...rpBind('coupon_count', userCoupons.length)}>可用券 {userCoupons.length} 张</span></Badge>
              <Badge tone="orange"><span {...rpBind('priority_count', currentUser.priorityPassCount ?? 0)}>优先抢票权 {currentUser.priorityPassCount ?? 0} 次</span></Badge>
            </div>
          </div>
          <p className="xj-caption" style={{ color: 'rgba(255,255,255,0.92)' }}>
            <span {...rpBind('rule_checkin', pointsRules.checkin)}>赚取规则：签到 +{pointsRules.checkin}</span><span {...rpBind('rule_review', pointsRules.review)}> · 评价 +{pointsRules.review}</span> · 邀友 +{pointsRules.invite_friend} · 优质发布 +{pointsRules.publish_quality_activity}
          </p>
        </section>

        {errorBanner ? (
          <div className="xj-alert xj-alert--danger" role="alert" data-points-error={errorBanner.code}>
            <ShieldAlert size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <span {...rpBind('redeem_error', errorBanner.message)}>{errorBanner.message}</span>
          </div>
        ) : null}

        <div className="xj-tab-bar" role="tablist" aria-label="青春值商城与收支明细切换">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mall'}
            className="xj-tab"
            data-points-tab="mall"
            onClick={() => setActiveTab('mall')}
          >
            积分兑换商城（{flows.youth_points_defaults.redeem_catalog.length}）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ledger'}
            className="xj-tab"
            data-interaction-id="m-pts-ledger"
            data-points-tab="ledger"
            onClick={() => setActiveTab('ledger')}
          >
            <span {...rpBind('ledger_count', userLedger.length)}>青春值收支明细（{userLedger.length}）</span>
          </button>
        </div>

        {activeTab === 'mall' ? (
          <div className="xj-page-stack" role="tabpanel" aria-label="积分兑换商城">
            <div className="xj-points-grid">
              {flows.youth_points_defaults.redeem_catalog.map((item) => {
                const interactionId = CATALOG_INTERACTION_IDS[item.id] ?? 'm-pts-redeem-coupon';
                const canAfford = currentUser.youthPoints >= item.cost;
                return (
                  <article key={item.id} className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <Badge tone={item.requires_admin_audit ? 'orange' : 'blue'}>
                          {item.type === 'coupon' ? '活动优惠券' : item.type === 'priority_pass' ? '抢票特权' : '限量周边'}
                        </Badge>
                        <Badge tone="gold">需要 {item.cost} 分</Badge>
                      </div>
                      <h2 className="xj-heading-3" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {item.type === 'coupon' ? (
                          <TicketIcon size={17} strokeWidth={1.75} color="var(--color-brand-primary)" />
                        ) : item.type === 'priority_pass' ? (
                          <Sparkles size={17} strokeWidth={1.75} color="var(--color-brand-accent)" />
                        ) : (
                          <Gift size={17} strokeWidth={1.75} color="var(--color-youth-gold)" />
                        )}
                        <span>{item.title}</span>
                      </h2>
                      <p className="xj-caption">
                        {item.type === 'coupon'
                          ? `兑换后存入我的优惠券，购票结算时可抵扣 ¥${'discount' in item ? item.discount : 10}。`
                          : item.type === 'priority_pass'
                            ? '兑换后获得一次优先资格，热门活动释放名额时优先递补。'
                            : '提交后由平台审核，通过后到学生活动中心领取；未通过会退回青春值。'}
                      </p>
                    </div>
                    <Button
                      variant={item.id === 'item-coupon-10' ? 'primary' : 'secondary'}
                      primaryAction={item.id === 'item-coupon-10'}
                      data-interaction-id={interactionId}
                      data-redeem-item={item.id}
                      {...rpState(`afford_${item.type}`, canAfford ? 1 : 0)}
                      onClick={() => handleRedeem(item.id)}
                    >
                      <span>{canAfford ? `消耗 ${item.cost} 青春值兑换` : '青春值不足'}</span>
                    </Button>
                  </article>
                );
              })}
            </div>

            <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="xj-heading-2"><span {...rpBind('coupon_count', userCoupons.length)}>我的可用优惠券（{userCoupons.length}）</span></h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate(getRouteByPageId('m-checkout'))}
                >
                  <span>去结算页抵扣使用</span>
                  <ArrowRight size={15} strokeWidth={1.75} />
                </Button>
              </div>
              <div {...rpState('has_coupon', userCoupons.length > 0 ? 1 : 0)}>
              {userCoupons.length === 0 ? (
                <p className="xj-caption">暂无可用优惠券，可使用 30 青春值在上方兑换 10 元活动满减券。</p>
              ) : (
                <div className="xj-tier-card">
                  <div>
                    <div className="xj-heading-3">{userCoupons[0].title}</div>
                    <div className="xj-caption">购票结算时可立减 ¥{userCoupons[0].discount}，每单限用 1 张</div>
                  </div>
                  <Badge tone="success"><span {...rpBind('coupon_count', userCoupons.length)}>可用 × {userCoupons.length}</span></Badge>
                </div>
              )}
              </div>
            </section>

            <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h2 className="xj-heading-2"><span {...rpBind('redemption_count', userRedemptions.length)}>我的兑换记录（{userRedemptions.length}）</span></h2>
              {userRedemptions.length === 0 ? (
                <p className="xj-caption">尚未产生青春值兑换记录。</p>
              ) : (
                <div className="xj-tier-list" {...rpList('redemptions')}>
                  {userRedemptions.map((rdm) => {
                    const meta = REDEMPTION_STATUS_LABELS[rdm.status] ?? { label: rdm.status, tone: 'neutral' as const };
                    return (
                      <div key={rdm.id} {...rpListItem(rpRedemptionKey(rdm))} {...rpState(`rdm_${rpRedemptionKey(rdm)}`, rdm.status)} className="xj-tier-card" style={{ flexWrap: 'wrap' }}>
                        <div>
                          <div className="xj-heading-3">{rdm.itemTitle}</div>
                          <div className="xj-caption">
                            消耗 {rdm.cost} 青春值 · {rdm.createdAt.slice(0, 16).replace('T', ' ')}
                            {rdm.rejectReason ? ` · 驳回原因：${rdm.rejectReason}` : ''}
                          </div>
                        </div>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="xj-page-stack" role="tabpanel" aria-label="青春值收支明细">
            <div className="xj-alert xj-alert--info">
              <Clock size={18} strokeWidth={1.75} style={{ flexShrink: 0 }} />
              <span>
                每笔青春值自发放之日起 {pointsRules.validityDays} 天内有效，到期未使用将自动清零。
              </span>
            </div>

            {userLedger.length === 0 ? (
              <div className="xj-card" style={{ padding: '24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
                <History size={28} strokeWidth={1.75} color="var(--color-text-muted)" />
                <p className="xj-heading-3">暂无青春值收支明细</p>
                <Button variant="primary" size="sm" onClick={() => navigate(getRouteByPageId('m-home'))}>
                  去报名活动签到赚分
                </Button>
              </div>
            ) : (
              <div className="xj-tier-list" {...rpList('ledger')}>
                {userLedger.map((entry) => (
                  <article key={entry.id} {...rpListItem(rpLedgerKey(entry))} className="xj-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <div style={{ minInlineSize: 0 }}>
                      <div className="xj-heading-3">{entry.reason}</div>
                      <div className="xj-caption">
                        发生时间：{entry.createdAt.slice(0, 16).replace('T', ' ')} · 有效期至：{entry.expiresAt.slice(0, 10)}
                      </div>
                    </div>
                    <Badge tone={entry.delta >= 0 ? 'success' : 'orange'}>
                      <span {...rpBind(`award_${rpLedgerKey(entry)}`, Math.abs(entry.delta))}>{entry.delta >= 0 ? `+${entry.delta}` : entry.delta}</span>
                    </Badge>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        <Toast id="youth-points-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
