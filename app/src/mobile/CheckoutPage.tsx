import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CreditCard, ShieldAlert, Ticket as TicketIcon } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import {
  canUserPurchaseTier,
  getTierOccupiedCount,
  getUserTierOccupiedCount,
} from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { QrCard } from '../components/primitives/QrCard';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpOption, rpState, rpTierKey } from '../components/rp';

export function CheckoutPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const coupons = usePlatformStore((s) => s.coupons);
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const purchaseTicket = usePlatformStore((s) => s.purchaseTicket);

  const activity = activities.find((a) => a.id === id) ?? activities[0];

  const defaultTierId = useMemo(() => {
    const available = activity.tiers.find(
      (tier) => canUserPurchaseTier(currentUser, activity, tier, tickets).ok,
    );
    return available?.id ?? activity.tiers[0]?.id ?? '';
  }, [activity, currentUser, tickets]);

  const [selectedTierId, setSelectedTierId] = useState(defaultTierId);
  const [selectedCouponId, setSelectedCouponId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'wechat' | 'alipay'>('wechat');
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{ code?: string; message: string } | null>(null);
  const [createdTicketId, setCreatedTicketId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const selectedTier =
    activity.tiers.find((t) => t.id === selectedTierId) ?? activity.tiers[0];
  const userCoupons = coupons.filter((c) => c.userId === currentUser.id && !c.used);
  const appliedCoupon = userCoupons.find((c) => c.id === selectedCouponId) ?? null;

  const discount = appliedCoupon ? Math.min(selectedTier.price, appliedCoupon.discount) : 0;
  const finalPrice = Math.max(0, selectedTier.price - discount);
  const createdTicket = tickets.find((t) => t.id === createdTicketId) ?? null;

  const handleTriggerPay = () => {
    setErrorBanner(null);
    const guard = canUserPurchaseTier(currentUser, activity, selectedTier, tickets);
    if (!guard.ok) {
      setErrorBanner({ code: guard.code, message: guard.message });
      setToastMsg(guard.message);
      return;
    }
    if (finalPrice > 0) {
      setPayModalOpen(true);
      return;
    }
    const res = purchaseTicket({
      activityId: activity.id,
      tierId: selectedTier.id,
      couponId: appliedCoupon?.id ?? null,
      paymentMethod,
      paymentConfirmed: true,
    });
    if (!res.ok) {
      setErrorBanner({ code: res.code, message: res.message });
      setToastMsg(res.message);
      return;
    }
    setCreatedTicketId(res.ticketId ?? null);
    setToastMsg(res.message);
  };

  const handleConfirmModalPay = () => {
    const res = purchaseTicket({
      activityId: activity.id,
      tierId: selectedTier.id,
      couponId: appliedCoupon?.id ?? null,
      paymentMethod,
      paymentConfirmed: true,
    });
    setPayModalOpen(false);
    if (!res.ok) {
      setErrorBanner({ code: res.code, message: res.message });
      setToastMsg(res.message);
      return;
    }
    setCreatedTicketId(res.ticketId ?? null);
    setToastMsg(res.message);
  };

  return (
    <AppShell>
      <div
        className="xj-page-stack"
        data-checkout-state={createdTicket ? 'success' : payModalOpen ? 'payment-modal' : 'ticket-select'}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/m/activity/${activity.id}`)}
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>返回活动详情</span>
          </Button>
          <Badge tone={currentUser.verified && !currentUser.banned ? 'blue' : 'danger'}>
            {currentUser.banned
              ? `${currentUser.name} · 已封禁`
              : currentUser.verified
                ? `${currentUser.name} · 已认证`
                : `${currentUser.name} · 未认证`}
          </Badge>
        </div>

        {!currentUser.verified || currentUser.banned ? (
          <div className="xj-alert xj-alert--danger" role="alert">
            <ShieldAlert size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <strong>
                {currentUser.banned
                  ? '当前账号已被封禁，无法报名与出票'
                  : '当前账号未完成校园身份认证，暂时无法报名出票'}
              </strong>
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(getRouteByPageId('m-auth-verify'))}
                >
                  前往学生身份认证
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {errorBanner ? (
          <div className="xj-alert xj-alert--danger" role="alert" data-checkout-error={errorBanner.code}>
            <ShieldAlert size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <span>{errorBanner.message}</span>
          </div>
        ) : null}

        {createdTicket ? (
          <section className="xj-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center', textAlign: 'center' }}>
            <Badge tone="success">
              <CheckCircle2 size={15} strokeWidth={1.75} />
              {createdTicket.status === 'pending_approval' ? '报名待审批' : '支付成功 · 电子票已生成'}
            </Badge>
            <h1 className="xj-heading-1">{activity.title}</h1>
            <p className="xj-caption">
              <span {...rpBind('checkout_tier_name', selectedTier.name)}>票种：{selectedTier.name}</span>
              <span {...rpBind('checkout_total', createdTicket.paidAmount)}> · 实付 ¥{createdTicket.paidAmount}</span>
              <span {...rpBind('checkout_discount', createdTicket.discountAmount ?? 0)}>（优惠抵扣 ¥{createdTicket.discountAmount ?? 0}）</span>
            </p>
            <QrCard code={createdTicket.qrCode} label="入场核销二维码（已存入我的票券）" />
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <Button
                variant="primary"
                primaryAction
                onClick={() => navigate(`/m/tickets/${createdTicket.id}`)}
              >
                <TicketIcon size={16} strokeWidth={1.75} />
                <span>查看电子票详情</span>
              </Button>
              <Button variant="secondary" onClick={() => navigate(getRouteByPageId('m-tickets'))}>
                进入我的票券
              </Button>
            </div>
          </section>
        ) : (
          <div className="xj-detail-container">
            <div className="xj-detail-grid">
              <div className="xj-page-stack">
                <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span className="xj-caption">{activity.organizerName}</span>
                  <h1 className="xj-heading-1">{activity.title}</h1>
                  <span className="xj-caption">
                    {activity.startTime} · {activity.location}
                  </span>
                </section>

                <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h2 className="xj-heading-2">选择活动票种</h2>
                  <div className="xj-tier-list" role="radiogroup" aria-label="活动票种选择">
                    {activity.tiers.map((tier) => {
                      const occupied = getTierOccupiedCount(tickets, activity.id, tier.id);
                      const remaining = Math.max(0, tier.quota - occupied);
                      const userUsed = getUserTierOccupiedCount(
                        tickets,
                        activity.id,
                        tier.id,
                        currentUser.id,
                      );
                      const limitReached = userUsed >= tier.limitPerUser;
                      const isSelected = selectedTier.id === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          className="xj-tier-select-card"
                          aria-pressed={isSelected}
                          data-interaction-id="m-checkout-tier"
                          data-tier-id={tier.id}
                          {...rpOption('checkout_tier', rpTierKey(tier.id))}
                          onClick={() => {
                            setSelectedTierId(tier.id);
                            setErrorBanner(null);
                          }}
                        >
                          <div style={{ minInlineSize: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span className="xj-heading-3">{tier.name}</span>
                              {remaining === 0 ? <Badge tone="danger">已售罄</Badge> : null}
                              <span style={{ display: 'inline-flex' }} {...rpState(`limit_${rpTierKey(tier.id)}`, limitReached ? 1 : 0)}>
                                {limitReached ? <Badge tone="warning">已达单人限购 {userUsed}/{tier.limitPerUser}</Badge> : null}
                              </span>
                            </div>
                            <div className="xj-caption">
                              剩余 <span {...rpBind(`tier_left_${rpTierKey(tier.id)}`, remaining)}>{remaining}</span>/{tier.quota} 张 · 每人限购 {tier.limitPerUser} 张
                            </div>
                          </div>
                          <Badge tone={tier.price === 0 ? 'success' : 'gold'}>
                            {tier.price === 0 ? '免费' : `¥${tier.price}`}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h2 className="xj-heading-2">青春值兑换优惠券</h2>
                  <div {...rpState('has_coupon', userCoupons.length > 0 ? 1 : 0)}>
                  {userCoupons.length === 0 ? (
                    <p className="xj-caption">暂无可用活动优惠券（可在青春值积分商城兑换）</p>
                  ) : (
                    <div className="xj-tier-list">
                      {userCoupons.map((coupon) => {
                        const active = selectedCouponId === coupon.id;
                        return (
                          <button
                            key={coupon.id}
                            type="button"
                            className="xj-tier-select-card"
                            aria-pressed={active}
                            data-interaction-id="m-checkout-coupon"
                            {...rpState('coupon_applied', active ? 1 : 0)}
                            onClick={() =>
                              setSelectedCouponId((prev) => (prev === coupon.id ? null : coupon.id))
                            }
                          >
                            <div>
                              <div className="xj-heading-3">{coupon.title}</div>
                              <div className="xj-caption">
                                {selectedTier.price === 0
                                  ? '免费票无需抵扣'
                                  : `本单可立减 ¥${Math.min(selectedTier.price, coupon.discount)}`}
                              </div>
                            </div>
                            <Badge tone={active ? 'blue' : 'gold'}>
                              {active ? '已选用' : `-¥${coupon.discount}`}
                            </Badge>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  </div>
                </section>
              </div>

              <aside className="xj-detail-sticky-bar" aria-label="费用汇总与支付确认">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minInlineSize: 0 }}>
                  <span className="xj-caption">
                    <span {...rpBind('checkout_tier_name', selectedTier.name)}>{selectedTier.name}</span>
                    <span {...rpBind('checkout_price', selectedTier.price)}> · 原价 ¥{selectedTier.price}</span>
                    <span {...rpBind('checkout_discount', discount)}> · 优惠 ¥{discount}</span>
                  </span>
                  <span className="xj-heading-2" style={{ color: 'var(--color-brand-primary)' }} {...rpBind('checkout_total', finalPrice)}>
                    应付总额：¥{finalPrice}
                  </span>
                </div>
                <Button
                  variant="primary"
                  primaryAction
                  data-interaction-id="m-checkout-pay"
                  onClick={handleTriggerPay}
                >
                  <CreditCard size={18} strokeWidth={1.75} />
                  <span {...rpBind('checkout_total', finalPrice)}>{finalPrice > 0 ? `立即支付 ¥${finalPrice}` : '确认免费报名'}</span>
                </Button>
              </aside>
            </div>
          </div>
        )}

        <ModalDialog
          open={payModalOpen}
          onClose={() => setPayModalOpen(false)}
          title="确认支付"
          footer={
            <>
              <Button variant="secondary" onClick={() => setPayModalOpen(false)}>
                取消支付
              </Button>
              <Button
                variant="primary"
                data-checkout-confirm-pay="true"
                onClick={handleConfirmModalPay}
              >
                <span {...rpBind('checkout_total', finalPrice)}>确认支付 ¥{finalPrice}</span>
              </Button>
            </>
          }
        >
          <p>
            活动：<strong {...rpBind('checkout_title', activity.title)}>{activity.title}</strong> · 票种：<strong {...rpBind('checkout_tier_name', selectedTier.name)}>{selectedTier.name}</strong>
          </p>
          <fieldset className="xj-fieldset">
            <legend>选择支付方式</legend>
            <div className="xj-radio-group">
              <label className="xj-radio-card">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="wechat"
                  checked={paymentMethod === 'wechat'}
                  onChange={() => setPaymentMethod('wechat')}
                />
                <span>微信支付</span>
              </label>
              <label className="xj-radio-card">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="alipay"
                  checked={paymentMethod === 'alipay'}
                  onChange={() => setPaymentMethod('alipay')}
                />
                <span>支付宝</span>
              </label>
            </div>
          </fieldset>
          <div className="xj-alert xj-alert--info">
            <span {...rpBind('checkout_total', finalPrice)}>实付金额 ¥{finalPrice}，确认后立即生成电子票。</span>
          </div>
        </ModalDialog>

        <Toast id="checkout-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
