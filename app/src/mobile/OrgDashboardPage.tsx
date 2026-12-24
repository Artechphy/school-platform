import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArchiveRestore,
  Ban,
  CalendarPlus,
  QrCode,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { getActivityOccupiedCount, getActivityTotalQuota } from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { ActivityStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';
import { rpArg, rpBind, rpKey, rpList, rpListItem, rpState } from '../components/rp';

export function OrgDashboardPage() {
  const navigate = useNavigate();

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const toggleActivityShelf = usePlatformStore((s) => s.toggleActivityShelf);
  const submitActivityForReview = usePlatformStore((s) => s.submitActivityForReview);
  const cancelActivity = usePlatformStore((s) => s.cancelActivity);

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const orgActivities = useMemo(() => {
    // 本人发布的活动与所在社团的活动一起管理，发布新活动后原有卡片不会消失。
    return activities.filter((a) => a.organizerId === currentUser.id || a.organizerId === 'u-org-photo');
  }, [activities, currentUser.id]);

  const stats = useMemo(() => {
    const ids = new Set(orgActivities.map((a) => a.id));
    const relatedTickets = tickets.filter((t) => ids.has(t.activityId));
    return {
      total: orgActivities.length,
      occupied: relatedTickets.filter(
        (t) => t.status === 'active' || t.status === 'checked_in' || t.status === 'pending_approval',
      ).length,
      checkedIn: relatedTickets.filter((t) => t.status === 'checked_in').length,
      pending: orgActivities.filter((a) => a.status === 'pending_review').length,
    };
  }, [orgActivities, tickets]);

  const cancelTarget = activities.find((a) => a.id === cancelTargetId) ?? null;

  return (
    <AppShell>
      <div className="xj-page-stack">
        <section className="xj-toolbar-row">
          <div>
            <h1 className="xj-heading-1">组织者活动工作台</h1>
            <p className="xj-caption">
              {currentUser.name} · {currentUser.verified ? '已认证' : '未认证，仅可预览'}
            </p>
          </div>
          <Button
            variant="primary"
            primaryAction
            data-interaction-id="m-org-create"
            onClick={() => navigate(getRouteByPageId('m-org-publish'))}
          >
            <CalendarPlus size={18} strokeWidth={1.75} />
            <span>发布新活动</span>
          </Button>
        </section>

        {!currentUser.verified || currentUser.banned ? (
          <div className="xj-alert xj-alert--warning" role="alert">
            <ShieldAlert size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <span>
              {currentUser.banned
                ? '当前账号已被封禁，暂时无法管理活动。'
                : '当前账号尚未完成组织/学生认证，认证后才能发布新活动。'}
            </span>
          </div>
        ) : null}

        <section className="xj-kpi-strip" aria-label="组织活动数据汇总">
          <div className="xj-kpi-card">
            <span className="xj-caption">名下活动数</span>
            <strong className="xj-kpi-card__value" {...rpBind('kpi_act_total', stats.total)}>{stats.total}</strong>
          </div>
          <div className="xj-kpi-card">
            <span className="xj-caption">有效占座报名</span>
            <strong className="xj-kpi-card__value" {...rpBind('org_occupied', stats.occupied)}>{stats.occupied}</strong>
          </div>
          <div className="xj-kpi-card">
            <span className="xj-caption">已核销签到</span>
            <strong className="xj-kpi-card__value" {...rpBind('org_checked', stats.checkedIn)}>{stats.checkedIn}</strong>
          </div>
          <div className="xj-kpi-card">
            <span className="xj-caption">待后台审核</span>
            <strong className="xj-kpi-card__value" {...rpBind('kpi_act_pending', stats.pending)}>{stats.pending}</strong>
          </div>
        </section>

        <section className="xj-page-stack" aria-label="我管理的校园活动" {...rpList('org_cards')}>
          {orgActivities.map((act) => {
            const occupied = getActivityOccupiedCount(act, tickets);
            const quota = getActivityTotalQuota(act);
            const canToggleShelf = act.status === 'published' || act.status === 'unpublished';
            const canCancel =
              act.status === 'published' ||
              act.status === 'unpublished' ||
              act.status === 'ongoing';
            const canSubmit = act.status === 'draft' || act.status === 'rejected';

            return (
              <article
                key={act.id}
                className="xj-card"
                style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                {...rpListItem(rpKey(act.id))}
                {...rpState(`org_${rpKey(act.id)}`, act.status)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <Badge tone="blue">{act.category}</Badge>
                    <ActivityStatusTag status={act.status} />
                  </div>
                  <span className="xj-caption">
                    已报名 {occupied}/{quota} · {act.startTime}
                  </span>
                </div>

                <div>
                  <h2 className="xj-heading-2">{act.title}</h2>
                  <p className="xj-caption">{act.location} · {act.tiers.length} 个票种</p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <Button
                    variant="primary"
                    size="sm"
                    data-interaction-id="m-org-open-checkin"
                    {...rpArg(rpKey(act.id))}
                    onClick={() => navigate(`/m/organizer/activity/${act.id}/checkin`)}
                  >
                    <QrCode size={15} strokeWidth={1.75} />
                    <span>核销台</span>
                  </Button>

                  {canSubmit ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const res = submitActivityForReview(act.id);
                        setToastMsg(res.message);
                      }}
                    >
                      <Send size={15} strokeWidth={1.75} />
                      <span>提交审核</span>
                    </Button>
                  ) : null}

                  {canToggleShelf ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      data-interaction-id="m-org-toggle-shelf"
                      {...rpArg(rpKey(act.id))}
                      onClick={() => {
                        const res = toggleActivityShelf(act.id);
                        setToastMsg(res.message);
                      }}
                    >
                      <ArchiveRestore size={15} strokeWidth={1.75} />
                      <span>{act.status === 'published' ? '暂下架' : '重新上架'}</span>
                    </Button>
                  ) : null}

                  {canCancel ? (
                    <Button
                      variant="danger"
                      size="sm"
                      data-interaction-id="m-org-cancel-activity"
                      {...rpArg(rpKey(act.id))}
                      onClick={() => setCancelTargetId(act.id)}
                    >
                      <Ban size={15} strokeWidth={1.75} />
                      <span>取消活动</span>
                    </Button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>

        <ModalDialog
          open={Boolean(cancelTarget)}
          onClose={() => setCancelTargetId(null)}
          title="确认取消活动并批量退款？"
          footer={
            <>
              <Button variant="secondary" autoFocus onClick={() => setCancelTargetId(null)}>
                保留活动
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (!cancelTarget) return;
                  const res = cancelActivity(cancelTarget.id, '组织者在工作台发起取消');
                  setToastMsg(res.message);
                  setCancelTargetId(null);
                }}
              >
                确认取消并全员退款
              </Button>
            </>
          }
        >
          <p>
            确认取消 <strong {...rpBind('target_title', cancelTarget?.title ?? '')}>{cancelTarget?.title}</strong>？取消后全部有效票券自动退票退款，候补同步取消，并通知所有报名同学。此操作不可撤销。
          </p>
        </ModalDialog>

        <Toast id="org-dash-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
