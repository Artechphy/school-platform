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
import { TablePager, pageRows } from '../components/primitives/TablePager';
import { ActivityStatusTag, TicketStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';
import { rpArg, rpBind, rpOption, rpState } from '../components/rp';
import { displayUserName } from '../store/display';

type CheckinTab = 'scan' | 'approval' | 'noshow';

const CHECKIN_TABS: Array<{ id: CheckinTab; label: string }> = [
  { id: 'scan', label: '扫码核销' },
  { id: 'approval', label: '报名审核' },
  { id: 'noshow', label: '爽约结算' },
];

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
    return [...activityTickets].sort((a, b) => priority(a) - priority(b));
  }, [activityTickets]);

  const firstActiveTicket =
    activityTickets.find((t) => t.status === 'active' && t.userId.startsWith('u-')) ??
    activityTickets.find((t) => t.status === 'active');
  const [tab, setTab] = useState<CheckinTab>('scan');
  const [rosterPage, setRosterPage] = useState(1);
  const [ticketCode, setTicketCode] = useState(firstActiveTicket?.qrCode ?? 'XJ-SINGER-SEED01');
  const [scanResult, setScanResult] = useState<{
    state: 'ready' | 'success' | 'duplicate-rejected' | 'error';
    message: string;
  }>({
    state: 'ready',
    message: `核销成功后，持票同学自动获得 +${pointsRules.checkin} 青春值`,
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

  const activeCount = activityTickets.filter((t) => t.status === 'active').length;
  const checkedInCount = activityTickets.filter((t) => t.status === 'checked_in').length;

  return (
    <AppShell>
      <div className="xj-page-stack">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <Button variant="ghost" size="sm" onClick={() => navigate(getRouteByPageId('m-org-dashboard'))}>
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>返回组织工作台</span>
          </Button>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex' }} {...rpState('noshow_settled', activity.status === 'ended' ? 1 : 0)}><ActivityStatusTag status={activity.status} /></span>
            <Badge tone="blue"><span {...rpBind('checkin_active', activeCount)}>待核销 {activeCount}</span><span {...rpBind('checkin_done', checkedInCount)}> · 已签到 {checkedInCount}</span></Badge>
          </div>
        </div>

        <div>
          <h1 className="xj-heading-1">{activity.title}</h1>
          <p className="xj-caption">{activity.startTime} · {activity.location}</p>
        </div>

        <div className="xj-tab-bar" role="tablist" aria-label="核销台功能切换">
          {CHECKIN_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              className="xj-tab"
              aria-selected={tab === item.id}
              data-checkin-tab={item.id}
              {...rpOption('checkin_tab', item.id)}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'scan' ? (
          <div className="xj-page-stack" role="tabpanel" aria-label="扫码核销">
            <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="xj-icon-tile">
                  <ScanLine size={18} strokeWidth={1.75} />
                </span>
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
                    placeholder="输入电子票上的核销码"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  primaryAction
                  data-interaction-id="m-checkin-scan"
                >
                  <QrCode size={18} strokeWidth={1.75} />
                  <span>确认核销签到</span>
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
                {...rpState('scan_result', scanResult.state)}
                data-checkin-result={scanResult.state}
              >
                {scanResult.state === 'success' ? (
                  <CheckCircle2 size={18} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                ) : (
                  <AlertTriangle size={18} strokeWidth={1.75} style={{ flexShrink: 0 }} />
                )}
                <span {...rpBind('scan_message', scanResult.message)}>{scanResult.message}</span>
              </div>
            </section>

            <section className="xj-page-stack" aria-label="电子票核销名单">
              <h2 className="xj-heading-2">核销名单</h2>
              <div className="xj-tier-list" {...rpState('checkin_roster_page', rosterPage)}>
                {pageRows(rosterTickets, rosterPage).map((row) => (
                  <div key={row.id} className="xj-tier-card">
                    <div style={{ minInlineSize: 0 }}>
                      <div className="xj-heading-3">
                        {displayUserName(users, row.userId)} · {activity.tiers.find((t) => t.id === row.tierId)?.name ?? '标准票'}
                      </div>
                      <div className="xj-caption xj-mono">{row.qrCode}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <span style={{ display: 'inline-flex' }} {...rpState(row.id === 'tkt-seed-1' ? 'tk_1' : `seat_${row.qrCode}`, row.status)}><TicketStatusTag status={row.status} /></span>
                      <Button variant="secondary" size="sm" data-rp-action="checkin-fill" {...rpArg(row.qrCode)} onClick={() => setTicketCode(row.qrCode)}>
                        填入
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <TablePager id="checkin_roster" page={rosterPage} total={rosterTickets.length} onChange={setRosterPage} />
            </section>
          </div>
        ) : null}

        {tab === 'approval' ? (
          <section className="xj-card" role="tabpanel" aria-label="报名审核" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <h2 className="xj-heading-2">待审批报名</h2>
              <Badge tone="warning"><span {...rpBind('checkin_pending', pendingTickets.length)}>{pendingTickets.length} 条待审</span></Badge>
            </div>

            <div {...rpState('checkin_pending', pendingTickets.length)}>
              {pendingTickets.length === 0 ? (
                <p className="xj-caption">报名申请已全部处理完毕。</p>
              ) : (
                <div className="xj-tier-list">
                  {pendingTickets.map((t) => {
                    const holder = users.find((u) => u.id === t.userId);
                    return (
                      <div key={t.id} className="xj-tier-card" style={{ flexWrap: 'wrap' }}>
                        <div>
                          <div className="xj-heading-3">{displayUserName(users, t.userId)}</div>
                          <div className="xj-caption">
                            信用分 {holder?.creditScore ?? 100} · 申请{activity.tiers.find((x) => x.id === t.tierId)?.name}
                          </div>
                          <div className="xj-caption xj-mono">{t.qrCode}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <Button
                            variant="primary"
                            size="sm"
                            data-interaction-id="m-checkin-approve"
                            onClick={() => {
                              const res = reviewPendingTicket(t.id, true);
                              setToastMsg(res.message);
                            }}
                          >
                            <UserCheck size={15} strokeWidth={1.75} />
                            <span>通过</span>
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            data-rp-action="checkin-reject"
                            onClick={() => {
                              const res = reviewPendingTicket(t.id, false);
                              setToastMsg(res.message);
                            }}
                          >
                            <XCircle size={15} strokeWidth={1.75} />
                            <span>拒绝</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        ) : null}

        {tab === 'noshow' ? (
          <section className="xj-card" role="tabpanel" aria-label="爽约结算" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 className="xj-heading-2">活动结束后结算爽约</h2>
            <div className="xj-kpi-strip">
              <div className="xj-kpi-card">
                <span className="xj-caption">未签到票券</span>
                <strong className="xj-kpi-card__value" {...rpBind('checkin_active', activeCount)}>{activeCount}</strong>
              </div>
              <div className="xj-kpi-card">
                <span className="xj-caption">已签到票券</span>
                <strong className="xj-kpi-card__value" {...rpBind('checkin_done', checkedInCount)}>{checkedInCount}</strong>
              </div>
            </div>
            <p className="xj-caption">结算后，未签到票券记为「爽约」并扣除对应信用分，已签到同学不受影响。</p>
            <span style={{ display: 'grid' }} {...rpState('noshow_settled', activity.status === 'ended' ? 1 : 0)}>
              <Button
                variant="danger"
                disabled={activity.status === 'ended'}
                data-interaction-id="m-checkin-settle-noshow"
                onClick={() => setNoshowOpen(true)}
              >
                {activity.status === 'ended' ? '已完成爽约结算' : '结算爽约并结束活动'}
              </Button>
            </span>
          </section>
        ) : null}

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
            将把 <span {...rpBind('checkin_active', activeCount)}>{activeCount} 张未签到票券</span>记为「爽约」并扣除对应信用分，已签到票券不受影响。结算后活动状态变为「已结束」。
          </p>
        </ModalDialog>

        <Toast id="org-checkin-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
