import { useId, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  QrCode,
  ScanLine,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import type { Ticket } from '../store/types';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { ActivityStatusTag, TicketStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';

export function OrgCheckinPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const codeInputId = useId();

  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const users = usePlatformStore((s) => s.users);
  const pointsRules = usePlatformStore((s) => s.pointsRules);
  const checkInTicket = usePlatformStore((s) => s.checkInTicket);
  const reviewPendingTicket = usePlatformStore((s) => s.reviewPendingTicket);
  const settleActivityNoShow = usePlatformStore((s) => s.settleActivityNoShow);

  const activity = activities.find((a) => a.id === id) ?? activities[0];
  const activityTickets = useMemo(
    () => tickets.filter((t) => t.activityId === activity.id),
    [tickets, activity.id],
  );
  const pendingTickets = useMemo(
    () => activityTickets.filter((t) => t.status === 'pending_approval'),
    [activityTickets],
  );
  const rosterTickets = useMemo(() => {
    const priority = (t: Ticket) => (t.userId.startsWith('u-') ? 0 : 1);
    return [...activityTickets].sort((a, b) => priority(a) - priority(b)).slice(0, 12);
  }, [activityTickets]);

  const firstActiveTicket =
    activityTickets.find((t) => t.status === 'active' && t.userId.startsWith('u-')) ??
    activityTickets.find((t) => t.status === 'active');
  const [ticketCode, setTicketCode] = useState(firstActiveTicket?.qrCode ?? 'XJ-SINGER-SEED01');
  const [scanResult, setScanResult] = useState<{
    state: 'ready' | 'success' | 'duplicate-rejected' | 'error';
    message: string;
  }>({
    state: 'ready',
    message: `就绪：输入或扫码核销成功后将自动发放 +${pointsRules.checkin} 青春值`,
  });
  const [noshowOpen, setNoshowOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const handleScanSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = checkInTicket(activity.id, ticketCode);
    if (res.ok) {
      setScanResult({ state: 'success', message: res.message });
    } else if (res.code === 'ALREADY_CHECKED_IN') {
      setScanResult({ state: 'duplicate-rejected', message: res.message });
    } else {
      setScanResult({ state: 'error', message: res.message });
    }
    setToastMsg(res.message);
  };

  const columns: TableColumn<Ticket>[] = [
    {
      key: 'qrCode',
      label: '核销票码',
      render: (row) => <code className="xj-mono">{row.qrCode}</code>,
    },
    {
      key: 'tier',
      label: '票种',
      render: (row) => activity.tiers.find((t) => t.id === row.tierId)?.name ?? row.tierId,
    },
    {
      key: 'status',
      label: '票券状态',
      render: (row) => <TicketStatusTag status={row.status} />,
    },
    {
      key: 'quick',
      label: '快捷填入',
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setTicketCode(row.qrCode)}
        >
          填入票码
        </Button>
      ),
    },
  ];

  const activeCount = activityTickets.filter((t) => t.status === 'active').length;
  const checkedInCount = activityTickets.filter((t) => t.status === 'checked_in').length;

  return (
    <AppShell>
      <div className="xj-page-stack">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <Button variant="ghost" size="sm" onClick={() => navigate(getRouteByPageId('m-org-dashboard'))}>
            <ArrowLeft size={16} />
            <span>返回组织工作台</span>
          </Button>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <ActivityStatusTag status={activity.status} />
            <Badge tone="blue">待核销 {activeCount} · 已签到 {checkedInCount}</Badge>
          </div>
        </div>

        <h1 className="xj-heading-1">报名管理与现场核销签到 · {activity.title}</h1>

        <div className="xj-detail-container">
          <div className="xj-detail-grid xj-detail-grid--stack-mobile">
            <div className="xj-page-stack">
              <section className="xj-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <h2 className="xj-heading-2">需审核报名审批队列</h2>
                  <Badge tone="warning">{pendingTickets.length} 条待审</Badge>
                </div>

                {pendingTickets.length === 0 ? (
                  <p className="xj-caption">当前无待审批报名申请。</p>
                ) : (
                  <div className="xj-tier-list">
                    {pendingTickets.map((t) => {
                      const holder = users.find((u) => u.id === t.userId);
                      return (
                        <div key={t.id} className="xj-tier-card" style={{ flexWrap: 'wrap' }}>
                          <div>
                            <div className="xj-heading-3">
                              {holder?.name ?? t.userId} · <code className="xj-mono">{t.qrCode}</code>
                            </div>
                            <div className="xj-caption">
                              信用分 {holder?.creditScore ?? 100} · 申请票种：{activity.tiers.find((x) => x.id === t.tierId)?.name}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <Button
                              variant="primary"
                              size="sm"
                              data-interaction-id="m-checkin-approve"
                              onClick={() => {
                                const res = reviewPendingTicket(t.id, true);
                                setToastMsg(res.message);
                              }}
                            >
                              <UserCheck size={15} />
                              <span>通过激活</span>
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => {
                                const res = reviewPendingTicket(t.id, false);
                                setToastMsg(res.message);
                              }}
                            >
                              <XCircle size={15} />
                              <span>拒绝</span>
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="xj-page-stack">
                <h2 className="xj-heading-2">电子票核销名单（前 12 条）</h2>
                <ResponsiveTable
                  caption="活动电子票核销名单"
                  captionId="org-checkin-roster-caption"
                  rows={rosterTickets}
                  rowKey={(row) => row.id}
                  rowHeaderLabel="持票人"
                  rowHeader={(row) => {
                    const holder = users.find((u) => u.id === row.userId);
                    return holder?.name ?? row.userId;
                  }}
                  columns={columns}
                />
              </section>
            </div>

            <aside className="xj-card xj-detail-sticky-panel" aria-label="现场扫码与输码核销台">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ScanLine size={20} color="var(--color-brand-primary)" />
                <h2 className="xj-heading-2">扫码 / 输码核销签到</h2>
              </div>

              <form onSubmit={handleScanSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px', inlineSize: '100%' }}>
                <div className="xj-field">
                  <label htmlFor={codeInputId} className="xj-field__label">
                    电子票核销码
                  </label>
                  <input
                    id={codeInputId}
                    type="text"
                    required
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="xj-input xj-mono"
                    value={ticketCode}
                    onChange={(e) => setTicketCode(e.target.value)}
                    placeholder="输入票码，如 XJ-SINGER-SEED01"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  primaryAction
                  data-interaction-id="m-checkin-scan"
                >
                  <QrCode size={18} />
                  <span>确认核销签到并加青春值</span>
                </Button>
              </form>

              <div
                className={`xj-alert ${
                  scanResult.state === 'success'
                    ? 'xj-alert--success'
                    : scanResult.state === 'duplicate-rejected' || scanResult.state === 'error'
                      ? 'xj-alert--danger'
                      : 'xj-alert--info'
                }`}
                role="status"
                data-checkin-result={scanResult.state}
              >
                {scanResult.state === 'success' ? (
                  <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                ) : (
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                )}
                <span>{scanResult.message}</span>
              </div>

              <div style={{ borderBlockStart: '1px solid var(--color-border-default)', paddingBlockStart: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span className="xj-caption">活动结束后对仍未核销的「待核销」票券结算爽约：</span>
                <Button
                  variant="secondary"
                  size="sm"
                  data-interaction-id="m-checkin-settle-noshow"
                  onClick={() => setNoshowOpen(true)}
                >
                  活动结束一键结算爽约
                </Button>
              </div>
            </aside>
          </div>
        </div>

        <ModalDialog
          open={noshowOpen}
          onClose={() => setNoshowOpen(false)}
          title="确认结算未签到爽约？"
          footer={
            <>
              <Button variant="secondary" autoFocus onClick={() => setNoshowOpen(false)}>
                取消
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  const res = settleActivityNoShow(activity.id);
                  setToastMsg(res.message);
                  setNoshowOpen(false);
                }}
              >
                确认结算爽约并结束活动
              </Button>
            </>
          }
        >
          <p>
            仅将尚未签到的 <code>active</code> 票券转为 <code>no_show</code> 并扣除对应信用分；已完成签到的 <code>checked_in</code> 票券不受任何影响。
          </p>
        </ModalDialog>

        <Toast id="org-checkin-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
