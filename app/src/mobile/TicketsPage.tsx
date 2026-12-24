import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, QrCode, Ticket as TicketIcon, XCircle } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { sortWaitlistEntries } from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { TicketStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';
import { rpArg, rpBind, rpKey, rpList, rpListItem, rpOption, rpState, rpTicketKey } from '../components/rp';

type TicketTab = 'upcoming' | 'ongoing' | 'waitlisted' | 'ended' | 'cancelled';

const TABS: Array<{ id: TicketTab; label: string }> = [
  { id: 'upcoming', label: '待开始' },
  { id: 'ongoing', label: '进行中' },
  { id: 'waitlisted', label: '候补中' },
  { id: 'ended', label: '已结束' },
  { id: 'cancelled', label: '已取消' },
];

export function TicketsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TicketTab>('upcoming');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const waitlist = usePlatformStore((s) => s.waitlist);
  const cancelWaitlist = usePlatformStore((s) => s.cancelWaitlist);

  const userTickets = useMemo(
    () => tickets.filter((t) => t.userId === currentUser.id),
    [tickets, currentUser.id],
  );

  const userWaitlist = useMemo(
    () => waitlist.filter((w) => w.userId === currentUser.id && w.status === 'waitlisted'),
    [waitlist, currentUser.id],
  );

  const filteredTickets = useMemo(() => {
    return userTickets.filter((t) => {
      const act = activities.find((a) => a.id === t.activityId);
      if (activeTab === 'upcoming') {
        return (
          (t.status === 'active' || t.status === 'pending_approval') &&
          act?.status !== 'ongoing' &&
          act?.status !== 'ended'
        );
      }
      if (activeTab === 'ongoing') {
        return t.status === 'active' && act?.status === 'ongoing';
      }
      if (activeTab === 'ended') {
        return t.status === 'checked_in' || t.status === 'no_show' || act?.status === 'ended';
      }
      if (activeTab === 'cancelled') {
        return t.status === 'refunded' || t.status === 'cancelled';
      }
      return false;
    });
  }, [userTickets, activities, activeTab]);

  return (
    <AppShell>
      <div className="xj-page-stack">
        <section className="xj-toolbar-row">
          <div>
            <h1 className="xj-heading-1">我的票券与候补</h1>
            <p className="xj-caption">持票人 {currentUser.name}<span {...rpBind('points_balance', currentUser.youthPoints)}> · 青春值 {currentUser.youthPoints}</span></p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate(getRouteByPageId('m-home'))}>
            去发现活动
          </Button>
        </section>

        <div className="xj-tab-bar" role="tablist" aria-label="票券状态分组">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className="xj-tab"
              data-interaction-id="m-tickets-tab"
              data-ticket-tab={tab.id}
              {...rpOption('ticket_tab', tab.id)}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'waitlisted' ? (
          userWaitlist.length === 0 ? (
            <div data-rp-empty="waitlist" className="xj-card" style={{ padding: '24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
              <TicketIcon size={28} strokeWidth={1.75} color="var(--color-text-muted)" />
              <p className="xj-heading-3">当前暂无候补排队记录</p>
              <Button variant="primary" size="sm" onClick={() => navigate(getRouteByPageId('m-home'))}>
                去发现活动
              </Button>
            </div>
          ) : (
            <div className="xj-page-stack" {...rpList('waitlist')}>
              {userWaitlist.map((entry) => {
                const act = activities.find((a) => a.id === entry.activityId);
                const sorted = sortWaitlistEntries(
                  waitlist.filter((w) => w.activityId === entry.activityId && w.status === 'waitlisted'),
                );
                const rank = sorted.findIndex((w) => w.id === entry.id) + 1;
                return (
                  <article key={entry.id} {...rpListItem(rpKey(entry.activityId))} className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <TicketStatusTag status="waitlisted" />
                      <Badge tone="gold">信用分 {entry.creditScore} · 队列第 {rank} 位</Badge>
                    </div>
                    <h2 className="xj-heading-3">{act?.title ?? '活动已删除'}</h2>
                    <div className="xj-caption">
                      入队时间：{entry.enqueuedAt.slice(0, 16).replace('T', ' ')}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/m/activity/${entry.activityId}`)}
                      >
                        查看活动
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        data-interaction-id="m-tickets-cancel-waitlist"
                        {...rpArg(rpKey(entry.activityId))}
                        onClick={() => {
                          const res = cancelWaitlist(entry.id);
                          setToastMsg(res.message);
                        }}
                      >
                        <XCircle size={15} strokeWidth={1.75} />
                        <span>取消候补</span>
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : filteredTickets.length === 0 ? (
          <div data-rp-empty="tickets" className="xj-card" style={{ padding: '24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
            <TicketIcon size={28} strokeWidth={1.75} color="var(--color-text-muted)" />
            <p className="xj-heading-3">「{TABS.find((t) => t.id === activeTab)?.label}」暂无票券记录</p>
            <Button variant="primary" size="sm" onClick={() => navigate(getRouteByPageId('m-home'))}>
              去发现活动
            </Button>
          </div>
        ) : (
          <div className="xj-page-stack" {...rpList('tickets')}>
            {filteredTickets.map((ticket) => {
              const act = activities.find((a) => a.id === ticket.activityId);
              const tier = act?.tiers.find((t) => t.id === ticket.tierId);
              return (
                <article key={ticket.id} {...rpListItem(rpTicketKey(ticket))} {...rpState(`tk_${rpTicketKey(ticket)}`, ticket.status)} className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <TicketStatusTag status={ticket.status} />
                    <span className="xj-mono">{ticket.qrCode}</span>
                  </div>
                  <h2 className="xj-heading-3">{act?.title ?? '活动已删除'}</h2>
                  <div className="xj-caption" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={14} strokeWidth={1.75} className="xj-meta-icon" />
                    <span>{act?.startTime} · {tier?.name ?? '标准票'} · 实付 ¥<span {...rpBind(`paid_${rpTicketKey(ticket)}`, ticket.paidAmount)}>{ticket.paidAmount}</span></span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <Button
                      variant="primary"
                      size="sm"
                      data-interaction-id="m-tickets-open-detail"
                      {...rpArg(rpTicketKey(ticket))}
                      onClick={() => navigate(`/m/tickets/${ticket.id}`)}
                    >
                      <QrCode size={15} strokeWidth={1.75} />
                      <span>打开电子票</span>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <Toast id="tickets-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
