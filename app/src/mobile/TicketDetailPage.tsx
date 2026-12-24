import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, MapPin, MessageSquarePlus, RotateCcw } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { QrCard } from '../components/primitives/QrCard';
import { TicketStatusTag } from '../components/primitives/StatusTag';
import { displayUserName } from '../store/display';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpTicketKey } from '../components/rp';

export function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const tickets = usePlatformStore((s) => s.tickets);
  const activities = usePlatformStore((s) => s.activities);
  const users = usePlatformStore((s) => s.users);
  const refundTicket = usePlatformStore((s) => s.refundTicket);

  const [refundOpen, setRefundOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const ticket = tickets.find((t) => t.id === id) ?? tickets[0];
  const activity = activities.find((a) => a.id === ticket.activityId) ?? activities[0];
  const tier = activity.tiers.find((t) => t.id === ticket.tierId);
  const holder = users.find((u) => u.id === ticket.userId);

  const canRefund = ticket.status === 'active';
  const isCheckedIn = ticket.status === 'checked_in';
  const isDimmed = ticket.status !== 'active';

  const handleConfirmRefund = () => {
    const res = refundTicket(ticket.id);
    setRefundOpen(false);
    setToastMsg(res.message);
  };

  return (
    <AppShell>
      <div className="xj-page-stack" style={{ maxInlineSize: '680px', marginInline: 'auto', inlineSize: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <Button variant="ghost" size="sm" onClick={() => navigate(getRouteByPageId('m-tickets'))}>
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>返回我的票券</span>
          </Button>
          <TicketStatusTag status={ticket.status} />
        </div>

        <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Badge tone="blue">{activity.category}</Badge>
            <Badge tone="neutral">{tier?.name ?? '标准票'}</Badge>
            <Badge tone="gold"><span {...rpBind(`paid_${rpTicketKey(ticket)}`, ticket.paidAmount)}>实付 ¥{ticket.paidAmount}</span></Badge>
          </div>
          <h1 className="xj-heading-1">{activity.title}</h1>
          <div className="xj-meta-list">
            <div className="xj-meta-item">
              <Calendar size={14} strokeWidth={1.75} className="xj-meta-icon" />
              <span>{activity.startTime} — {activity.endTime}</span>
            </div>
            <div className="xj-meta-item">
              <MapPin size={14} strokeWidth={1.75} className="xj-meta-icon" />
              <span>{activity.location}</span>
            </div>
          </div>
          <div className="xj-caption">
            持票人：{holder?.name ?? displayUserName(users, ticket.userId)}
            {ticket.checkedInAt ? ` · 核销时间：${ticket.checkedInAt.slice(0, 16).replace('T', ' ')}` : ''}
            {ticket.refundedAt ? ` · 退票时间：${ticket.refundedAt.slice(0, 16).replace('T', ' ')}` : ''}
          </div>
        </section>

        <QrCard
          code={ticket.qrCode}
          label={
            isCheckedIn
              ? '已完成核销签到（不可重复核销或退票）'
              : ticket.status === 'refunded'
                ? '票券已退票作废'
                : '请向现场工作人员出示本核销二维码'
          }
          interactionId="m-ticket-qr"
          dimmed={isDimmed}
        />

        <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h2 className="xj-heading-3">票券状态与操作</h2>
          {!canRefund ? (
            <div className="xj-alert xj-alert--info">
              <span>
                {isCheckedIn
                  ? '该票券已核销签到，不能再申请退票。'
                  : ticket.status === 'refunded'
                    ? '该票券已完成退票退款，费用与优惠券已原路返还。'
                    : '该票券已失效，不能再申请退票。'}
              </span>
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              disabled={!canRefund}
              data-interaction-id="m-ticket-refund"
              onClick={() => setRefundOpen(true)}
            >
              <RotateCcw size={16} strokeWidth={1.75} />
              <span>{canRefund ? '申请退票退款' : '不可退票'}</span>
            </Button>

            <Button
              variant={isCheckedIn ? 'primary' : 'secondary'}
              primaryAction={isCheckedIn}
              data-interaction-id="m-ticket-goto-review"
              onClick={() => navigate(`/m/activity/${activity.id}/review`)}
            >
              <MessageSquarePlus size={16} strokeWidth={1.75} />
              <span>{isCheckedIn ? '去评价与看回顾相册' : '查看活动回顾相册'}</span>
            </Button>
          </div>
        </section>

        <ModalDialog
          open={refundOpen}
          onClose={() => setRefundOpen(false)}
          title="确认申请退票退款？"
          footer={
            <>
              <Button variant="secondary" autoFocus onClick={() => setRefundOpen(false)}>
                暂不退票
              </Button>
              <Button variant="danger" onClick={handleConfirmRefund}>
                确认退票并返还费用
              </Button>
            </>
          }
        >
          <p>
            确认退掉「<strong>{activity.title}</strong> · {tier?.name}」（核销码 <strong>{ticket.qrCode}</strong>）？退票后不可恢复，实付 ¥<span {...rpBind(`paid_${rpTicketKey(ticket)}`, ticket.paidAmount)}>{ticket.paidAmount}</span> 及已用优惠券将原路返还；若当前票种存在候补排队，系统将按信用优先自动递补队首 1 人。
          </p>
        </ModalDialog>

        <Toast id="ticket-detail-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
