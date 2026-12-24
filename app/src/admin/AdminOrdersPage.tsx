import { useMemo, useState } from 'react';
import { CheckCircle2, Gavel, XCircle } from 'lucide-react';
import { usePlatformStore } from '../store/usePlatformStore';
import type { ComplaintRecord, RefundRecord, Ticket } from '../store/types';
import { AdminShell } from '../components/shell/AdminShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { TicketStatusTag } from '../components/primitives/StatusTag';
import { TablePager, pageRows } from '../components/primitives/TablePager';
import { Toast } from '../components/primitives/Toast';
import { rpArg, rpBind, rpCol, rpKey, rpOption, rpState, rpSwitch, rpTicketKey } from '../components/rp';
import { displayRecordNo, displayUserName } from '../store/display';

type OrdersTab = 'orders' | 'refunds' | 'complaints';
type OrderStatusFilter = 'all' | 'active' | 'checked_in' | 'refunded' | 'cancelled' | 'no_show';
type RefundSourceFilter = 'all' | 'user_refund' | 'activity_cancel' | 'abnormal_dispute';

const REFUND_SOURCE_LABELS: Record<RefundRecord['source'], string> = {
  user_refund: '用户退票',
  activity_cancel: '取消批量退款',
  abnormal_dispute: '异常退票申诉',
};

const REFUND_STATUS_META: Record<
  RefundRecord['status'],
  { label: string; tone: 'success' | 'warning' | 'danger' }
> = {
  completed: { label: '已退款完成', tone: 'success' },
  pending_review: { label: '待审核裁决', tone: 'warning' },
  rejected: { label: '已驳回', tone: 'danger' },
};

const COMPLAINT_STATUS_META: Record<
  ComplaintRecord['status'],
  { label: string; tone: 'warning' | 'success' | 'neutral' }
> = {
  open: { label: '待受理', tone: 'warning' },
  resolved: { label: '已裁决解决', tone: 'success' },
  rejected: { label: '已核查关闭', tone: 'neutral' },
};

const refundMark = (row: { ticketId: string; activityId: string }) =>
  rpTicketKey({ id: row.ticketId, activityId: row.activityId });

export function AdminOrdersPage() {
  const tickets = usePlatformStore((s) => s.tickets);
  const activities = usePlatformStore((s) => s.activities);
  const users = usePlatformStore((s) => s.users);
  const refunds = usePlatformStore((s) => s.refunds);
  const complaints = usePlatformStore((s) => s.complaints);
  const resolveAbnormalRefund = usePlatformStore((s) => s.resolveAbnormalRefund);
  const resolveComplaint = usePlatformStore((s) => s.resolveComplaint);

  const [activeTab, setActiveTab] = useState<OrdersTab>('orders');
  const [orderFilter, setOrderFilter] = useState<OrderStatusFilter>('all');
  const [orderPage, setOrderPage] = useState(1);
  const [refundFilter, setRefundFilter] = useState<RefundSourceFilter>('all');
  const [activeComplaintId, setActiveComplaintId] = useState<string | null>(null);
  const [resolutionText, setResolutionText] = useState('已核实情况并督促主办方优化现场导流与规则公示。');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const activityTitle = (activityId: string) =>
    activities.find((a) => a.id === activityId)?.title ?? '活动已删除';
  const userName = (userId: string) => displayUserName(users, userId);
  const filteredTickets = useMemo(() => {
    const base = orderFilter === 'all' ? tickets : tickets.filter((t) => t.status === orderFilter);
    return [...base]
      .sort((a, b) => {
        const aReal = a.userId.startsWith('u-') ? 0 : 1;
        const bReal = b.userId.startsWith('u-') ? 0 : 1;
        if (aReal !== bReal) return aReal - bReal;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .slice(0, 30);
  }, [tickets, orderFilter]);

  const filteredRefunds = useMemo(() => {
    const base =
      refundFilter === 'all' ? refunds : refunds.filter((r) => r.source === refundFilter);
    return base.slice(0, 30);
  }, [refunds, refundFilter]);

  const counts = useMemo(
    () => ({
      totalTickets: tickets.length,
      completedRefunds: refunds.filter((r) => r.status === 'completed').length,
      batchCancelRefunds: refunds.filter((r) => r.source === 'activity_cancel').length,
      pendingRefunds: refunds.filter((r) => r.status === 'pending_review').length,
      openComplaints: complaints.filter((c) => c.status === 'open').length,
    }),
    [tickets, refunds, complaints],
  );

  const activeComplaint = complaints.find((c) => c.id === activeComplaintId) ?? null;

  const ticketColumns: TableColumn<Ticket>[] = [
    {
      key: 'activity',
      label: '活动与票种',
      render: (row) => {
        const act = activities.find((a) => a.id === row.activityId);
        const tier = act?.tiers.find((t) => t.id === row.tierId);
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span className="xj-ellipsis" {...rpCol('activity')}>{act?.title ?? '活动已删除'}</span>
            <span className="xj-caption" {...rpCol('tier')}>{tier?.name ?? '标准票'}</span>
          </div>
        );
      },
    },
    {
      key: 'holder',
      label: '持票人',
      render: (row) => <span {...rpCol('holder')}>{userName(row.userId)}</span>,
    },
    {
      key: 'amount',
      label: '实付金额',
      render: (row) => (
        <span style={{ display: 'inline-flex' }} {...rpSwitch('paid', row.paidAmount > 0 ? 'yes' : 'no')}>
          <Badge tone={row.paidAmount > 0 ? 'gold' : 'neutral'}><span {...rpCol('amount')}>{`¥${row.paidAmount}`}</span></Badge>
        </span>
      ),
    },
    {
      key: 'status',
      label: '票券状态',
      render: (row) => (
        <span style={{ display: 'inline-flex' }} {...rpSwitch('status', row.status)}>
          <TicketStatusTag status={row.status} />
        </span>
      ),
    },
  ];

  const refundColumns: TableColumn<RefundRecord>[] = [
    {
      key: 'activity',
      label: '关联活动与用户',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span>{activityTitle(row.activityId)}</span>
          <span className="xj-caption">{userName(row.userId)} · 退款 {displayRecordNo('TK', row.createdAt, row.ticketId)}</span>
        </div>
      ),
    },
    {
      key: 'source',
      label: '退款来源',
      render: (row) => (
        <Badge tone={row.source === 'activity_cancel' ? 'orange' : 'blue'}>
          {REFUND_SOURCE_LABELS[row.source]}
        </Badge>
      ),
    },
    {
      key: 'amount',
      label: '金额与原因',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <strong>¥{row.amount}{row.couponRestored ? '（含返券）' : ''}</strong>
          <span className="xj-caption">{row.reason}</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: '状态与处置',
      render: (row) => {
        const meta = REFUND_STATUS_META[row.status];
        return (
          <div
            style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}
            {...rpState(`refund_${refundMark(row)}`, row.status)}
          >
            <Badge tone={meta.tone}>{meta.label}</Badge>
            {row.status === 'pending_review' ? (
              <>
                <Button
                  variant="primary"
                  size="sm"
                  data-interaction-id="adm-ord-refund-resolve"
                  {...rpArg(rpKey(row.id))}
                  onClick={() => {
                    const res = resolveAbnormalRefund(row.id, true);
                    setToastMsg(res.message);
                  }}
                >
                  <CheckCircle2 size={14} strokeWidth={1.75} />
                  <span>同意退款</span>
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  data-rp-action="refund-reject"
                  {...rpArg(rpKey(row.id))}
                  onClick={() => {
                    const res = resolveAbnormalRefund(row.id, false);
                    setToastMsg(res.message);
                  }}
                >
                  <XCircle size={14} strokeWidth={1.75} />
                  <span>驳回</span>
                </Button>
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  const complaintColumns: TableColumn<ComplaintRecord>[] = [
    {
      key: 'activity',
      label: '活动与投诉人',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span>{activityTitle(row.activityId)}</span>
          <span className="xj-caption">{userName(row.userId)}</span>
        </div>
      ),
    },
    {
      key: 'detail',
      label: '纠纷说明',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span>{row.detail}</span>
          <span className="xj-caption" {...rpState(`complaint_${rpKey(row.id)}`, row.status)}>{row.resolution ? `裁决：${row.resolution}` : ''}</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: '处理状态',
      render: (row) => {
        const meta = COMPLAINT_STATUS_META[row.status];
        return (
          <span style={{ display: 'inline-flex' }} {...rpState(`complaint_${rpKey(row.id)}`, row.status)}>
            <Badge tone={meta.tone}>{meta.label}</Badge>
          </span>
        );
      },
    },
    {
      key: 'actions',
      label: '裁决操作',
      render: (row) => (
        <Button
          variant={row.status === 'open' ? 'primary' : 'secondary'}
          size="sm"
          data-interaction-id="adm-ord-complaint"
          {...rpArg(rpKey(row.id))}
          {...rpState(`complaint_${rpKey(row.id)}`, row.status)}
          onClick={() => {
            setResolutionText(
              row.resolution ?? '已核实情况并督促主办方优化现场导流与规则公示。',
            );
            setActiveComplaintId(row.id);
          }}
        >
          <Gavel size={14} strokeWidth={1.75} />
          <span>{row.status === 'open' ? '受理裁决' : '更新裁决'}</span>
        </Button>
      ),
    },
  ];

  return (
    <AdminShell title="订单、退款与投诉纠纷监管">
      <section className="xj-kpi-strip" aria-label="订单退款投诉指标">
        <div className="xj-kpi-card">
          <span className="xj-caption">平台电子票订单总计</span>
          <strong className="xj-kpi-card__value" {...rpBind('admin_orders_total', counts.totalTickets)}>{counts.totalTickets}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">已完成退款 <span {...rpBind('kpi_refund_batch', counts.batchCancelRefunds)}>（含批量 {counts.batchCancelRefunds}）</span></span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_refund_done', counts.completedRefunds)}>{counts.completedRefunds}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">待审异常退票单</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_refund_pending', counts.pendingRefunds)}>{counts.pendingRefunds}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">待受理投诉纠纷</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_complaint_open', counts.openComplaints)}>{counts.openComplaints}</strong>
        </div>
      </section>

      <div className="xj-tab-bar" role="tablist" aria-label="订单退款与投诉标签切换">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orders'}
          className="xj-tab"
          data-orders-tab="orders"
          onClick={() => setActiveTab('orders')}
        >
          报名与电子票订单
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'refunds'}
          className="xj-tab"
          data-orders-tab="refunds"
          onClick={() => setActiveTab('refunds')}
        >
          退票与批量退款流水
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'complaints'}
          className="xj-tab"
          data-orders-tab="complaints"
          onClick={() => setActiveTab('complaints')}
        >
          活动投诉纠纷
        </button>
      </div>

      {activeTab === 'orders' ? (
        <div className="xj-page-stack" role="tabpanel" aria-label="报名订单列表">
          <div className="xj-pill-row" role="group" aria-label="按票券状态筛选">
            {(
              [
                { id: 'all', label: '全部订单' },
                { id: 'active', label: '待核销' },
                { id: 'checked_in', label: '已签到' },
                { id: 'refunded', label: '已退票' },
                { id: 'cancelled', label: '已取消' },
                { id: 'no_show', label: '已爽约' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className="xj-pill"
                aria-pressed={orderFilter === f.id}
                data-interaction-id="adm-ord-filter"
                data-order-filter={f.id}
                {...rpOption('order_filter', f.id)}
                onClick={() => {
                  setOrderFilter(f.id);
                  setOrderPage(1);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <ResponsiveTable
            caption="平台报名与电子票订单列表"
            captionId="admin-orders-table-caption"
            rows={pageRows(filteredTickets, orderPage)}
            repeater={{ id: 'admin_orders', row: (row) => ({ status: row.status, activity_id: row.activityId }) }}
            rowKey={(row) => row.id}
            markKey={rpTicketKey}
            rowHeaderLabel="订单票码"
            rowHeader={(row) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span className="xj-mono" {...rpCol('code')}>{row.qrCode}</span>
                <span className="xj-micro" style={{ fontWeight: 400 }} {...rpCol('time')}>
                  下单 {row.createdAt.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            )}
            columns={ticketColumns}
          />
          <TablePager id="admin_order_rows" page={orderPage} total={filteredTickets.length} onChange={setOrderPage} />
        </div>
      ) : activeTab === 'refunds' ? (
        <div className="xj-page-stack" role="tabpanel" aria-label="退票退款流水">
          <div className="xj-pill-row" role="group" aria-label="按退款来源筛选">
            {(
              [
                { id: 'all', label: '全部流水' },
                { id: 'activity_cancel', label: '活动取消批量退款' },
                { id: 'user_refund', label: '用户退票' },
                { id: 'abnormal_dispute', label: '异常退票审核' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className="xj-pill"
                aria-pressed={refundFilter === f.id}
                data-interaction-id="adm-ord-filter"
                data-refund-filter={f.id}
                {...rpOption('refund_filter', f.id)}
                onClick={() => setRefundFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <ResponsiveTable
            caption="退票与批量退款流水明细"
            captionId="admin-refunds-table-caption"
            rows={filteredRefunds}
            listId="refund_rows"
            rowKey={(row) => row.id}
            markKey={refundMark}
            rowHeaderLabel="退款单号"
            rowHeader={(row) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span className="xj-mono">{displayRecordNo('RF', row.createdAt, row.id)}</span>
                <span className="xj-micro">{row.createdAt.slice(0, 16).replace('T', ' ')}</span>
              </div>
            )}
            columns={refundColumns}
          />
          {filteredRefunds.length === 0 ? (
            <div className="xj-card" style={{ padding: '24px', textAlign: 'center' }} data-rp-empty="refund_rows">
              <p className="xj-heading-3">当前来源暂无退款流水</p>
              <p className="xj-caption">活动取消后会在这里自动生成批量退款记录</p>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="xj-page-stack" role="tabpanel" aria-label="投诉纠纷列表">
          <ResponsiveTable
            caption="用户活动投诉与纠纷裁决列表"
            captionId="admin-complaints-table-caption"
            rows={complaints}
            rowKey={(row) => row.id}
            rowHeaderLabel="投诉标题"
            rowHeader={(row) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span>{row.title}</span>
                <span className="xj-micro">{displayRecordNo('CP', row.createdAt, row.id)}</span>
              </div>
            )}
            columns={complaintColumns}
          />
        </div>
      )}

      <ModalDialog
        open={Boolean(activeComplaint)}
        onClose={() => setActiveComplaintId(null)}
        title={activeComplaint ? `投诉纠纷裁决：${activeComplaint.title}` : '投诉裁决'}
        footer={
          activeComplaint ? (
            <>
              <Button variant="secondary" autoFocus onClick={() => setActiveComplaintId(null)}>
                取消
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  const res = resolveComplaint(activeComplaint.id, 'rejected', resolutionText);
                  setToastMsg(res.message);
                  if (res.ok) setActiveComplaintId(null);
                }}
              >
                驳回申诉
              </Button>
              <Button
                variant="primary"
                data-confirm-complaint="true"
                onClick={() => {
                  const res = resolveComplaint(activeComplaint.id, 'resolved', resolutionText);
                  setToastMsg(res.message);
                  if (res.ok) setActiveComplaintId(null);
                }}
              >
                确认裁决并反馈用户
              </Button>
            </>
          ) : null
        }
      >
        {activeComplaint ? (
          <>
            <div className="xj-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div>投诉用户：{userName(activeComplaint.userId)}</div>
              <div>涉及活动：{activityTitle(activeComplaint.activityId)}</div>
              <div className="xj-caption">详情：{activeComplaint.detail}</div>
            </div>
            <label className="xj-field">
              <span className="xj-field__label">平台处理裁决意见</span>
              <textarea
                className="xj-textarea"
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
              />
            </label>
          </>
        ) : null}
      </ModalDialog>

      <Toast id="admin-orders-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </AdminShell>
  );
}
