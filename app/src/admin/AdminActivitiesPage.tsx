import { useMemo, useState } from 'react';
import { CheckCircle2, Eye, OctagonAlert, XCircle } from 'lucide-react';
import { getActivityOccupiedCount, getActivityTotalQuota } from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import type { Activity } from '../store/types';
import { AdminShell } from '../components/shell/AdminShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { ActivityStatusTag } from '../components/primitives/StatusTag';
import { TablePager, pageRows } from '../components/primitives/TablePager';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpCol, rpKey, rpOption, rpSwitch } from '../components/rp';

export function AdminActivitiesPage() {
  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const approveActivity = usePlatformStore((s) => s.approveActivity);
  const rejectActivity = usePlatformStore((s) => s.rejectActivity);
  const forceCancelActivity = usePlatformStore((s) => s.forceCancelActivity);

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_review' | 'published'>('all');
  const [page, setPage] = useState(1);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const sortedActivities = useMemo(() => {
    const filtered =
      statusFilter === 'all'
        ? activities
        : activities.filter((a) => a.status === statusFilter);
    return [...filtered].sort((a, b) => {
      if (a.status === 'pending_review' && b.status !== 'pending_review') return -1;
      if (b.status === 'pending_review' && a.status !== 'pending_review') return 1;
      return b.heat - a.heat;
    });
  }, [activities, statusFilter]);

  const inspectedActivity = activities.find((a) => a.id === inspectId) ?? null;
  const cancelTargetActivity = activities.find((a) => a.id === confirmCancelId) ?? null;

  const counts = useMemo(
    () => ({
      pending: activities.filter((a) => a.status === 'pending_review').length,
      published: activities.filter((a) => a.status === 'published' || a.status === 'ongoing').length,
      rejected: activities.filter((a) => a.status === 'rejected').length,
      cancelled: activities.filter((a) => a.status === 'cancelled').length,
    }),
    [activities],
  );

  const columns: TableColumn<Activity>[] = [
    {
      key: 'category',
      label: '分类与主办方',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
          <Badge tone="blue">
            <span {...rpCol('category')}>{row.category}</span>
          </Badge>
          <span className="xj-caption xj-ellipsis" {...rpCol('organizer')}>{row.organizerName}</span>
        </div>
      ),
    },
    {
      key: 'quota',
      label: '时间与名额',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span {...rpCol('start')}>{row.startTime}</span>
          <span className="xj-caption" {...rpCol('quota')}>
            已占 {getActivityOccupiedCount(row, tickets)} / {getActivityTotalQuota(row)}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      label: '状态',
      render: (row) => (
        <span style={{ display: 'inline-flex' }} {...rpSwitch('status', row.status)}>
          <ActivityStatusTag status={row.status} />
        </span>
      ),
    },
    {
      key: 'actions',
      label: '审核与监管操作',
      render: (row) => (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }} {...rpSwitch('status', row.status)}>
          <Button
            variant="secondary"
            size="sm"
            data-interaction-id="adm-act-inspect"
            onClick={() => {
              setRejectReason('');
              setInspectId(row.id);
            }}
          >
            <Eye size={15} strokeWidth={1.75} />
            <span>查看详情</span>
          </Button>
          {row.status === 'pending_review' ? (
            <Button
              variant="primary"
              size="sm"
              data-interaction-id="adm-act-approve"
              onClick={() => {
                const res = approveActivity(row.id);
                setToastMsg(res.message);
              }}
            >
              <CheckCircle2 size={15} strokeWidth={1.75} />
              <span>通过上架</span>
            </Button>
          ) : null}
          {row.status === 'published' || row.status === 'ongoing' ? (
            <Button
              variant="danger"
              size="sm"
              data-interaction-id="adm-act-force-cancel"
              onClick={() => setConfirmCancelId(row.id)}
            >
              <OctagonAlert size={15} strokeWidth={1.75} />
              <span>强取消</span>
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <AdminShell title="活动上架图文审核与监管">
      <section className="xj-kpi-strip" aria-label="活动状态汇总">
        <div className="xj-kpi-card">
          <span className="xj-caption">待审核活动</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_act_pending', counts.pending)}>{counts.pending}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">已上架活动</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_act_published', counts.published)}>{counts.published}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">已驳回</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_act_rejected', counts.rejected)}>{counts.rejected}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">已取消（含批量退款）</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_act_cancelled', counts.cancelled)}>{counts.cancelled}</strong>
        </div>
      </section>

      <section className="xj-toolbar-row" aria-label="审核状态筛选">
        <div className="xj-pill-row" role="group" aria-label="按审核状态筛选">
          {[
            { id: 'all', label: '全部', variable: 'kpi_act_total', count: activities.length },
            { id: 'pending_review', label: '待审核', variable: 'kpi_act_pending', count: counts.pending },
            { id: 'published', label: '已上架', variable: 'kpi_act_published', count: counts.published },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="xj-pill"
              aria-pressed={statusFilter === tab.id}
              {...rpOption('act_filter', tab.id)}
              onClick={() => {
                setStatusFilter(tab.id as typeof statusFilter);
                setPage(1);
              }}
            >
              <span {...rpBind(tab.variable, tab.count)}>{tab.label} ({tab.count})</span>
            </button>
          ))}
        </div>
      </section>

      <ResponsiveTable
        caption="校园活动审核与监管列表"
        captionId="admin-activities-table-caption"
        rows={pageRows(sortedActivities, page)}
        repeater={{
          id: 'admin_activities',
          row: (row) => ({
            status: row.status,
            heat: row.heat,
            pending: row.status === 'pending_review' ? 1 : 0,
          }),
        }}
        rowKey={(row) => row.id}
        markKey={(row) => rpKey(row.id)}
        rowHeaderLabel="活动名称"
        rowHeader={(row) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span className="xj-ellipsis" {...rpCol('title')}>{row.title}</span>
            <span className="xj-micro xj-ellipsis" {...rpCol('location')}>{row.location}</span>
          </div>
        )}
        columns={columns}
      />
      <TablePager id="admin_activities" page={page} total={sortedActivities.length} onChange={setPage} />

      <ModalDialog
        open={Boolean(inspectedActivity)}
        onClose={() => setInspectId(null)}
        title={inspectedActivity ? `审核详情：${inspectedActivity.title}` : '活动详情'}
        variant="drawer"
        footer={
          inspectedActivity ? (
            <>
              {inspectedActivity.status === 'pending_review' ? (
                <>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      const res = rejectActivity(inspectedActivity.id, rejectReason);
                      setToastMsg(res.message);
                      if (res.ok) setInspectId(null);
                    }}
                  >
                    <XCircle size={15} strokeWidth={1.75} />
                    <span>驳回退回</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    data-interaction-id="adm-act-approve"
                    onClick={() => {
                      const res = approveActivity(inspectedActivity.id);
                      setToastMsg(res.message);
                      if (res.ok) setInspectId(null);
                    }}
                  >
                    <CheckCircle2 size={15} strokeWidth={1.75} />
                    <span>审核通过上架</span>
                  </Button>
                </>
              ) : null}
              {inspectedActivity.status === 'published' || inspectedActivity.status === 'ongoing' ? (
                <Button
                  variant="danger"
                  size="sm"
                  data-interaction-id="adm-act-force-cancel"
                  onClick={() => {
                    const target = inspectedActivity.id;
                    setInspectId(null);
                    setConfirmCancelId(target);
                  }}
                >
                  强制取消并批量退款
                </Button>
              ) : null}
              <Button variant="secondary" size="sm" onClick={() => setInspectId(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {inspectedActivity ? (
          <>
            <figure className="xj-detail-hero">
              <img src={inspectedActivity.cover} alt={inspectedActivity.title} />
            </figure>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <ActivityStatusTag status={inspectedActivity.status} />
              <Badge tone="blue">{inspectedActivity.category}</Badge>
              <span className="xj-caption">{inspectedActivity.organizerName}</span>
            </div>
            <p>{inspectedActivity.description}</p>
            <div>
              <h2 className="xj-heading-3" style={{ marginBlockEnd: '6px' }}>票种配置核查</h2>
              <div className="xj-tier-list">
                {inspectedActivity.tiers.map((tier) => (
                  <div key={tier.id} className="xj-tier-card">
                    <span>{tier.name}（限购 {tier.limitPerUser}）</span>
                    <span className="xj-mono">
                      {tier.price === 0 ? '免费' : `¥${tier.price}`} · 名额 {tier.quota}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {inspectedActivity.status === 'pending_review' ? (
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span className="xj-heading-3">驳回理由（驳回时必填）</span>
                <textarea
                  className="xj-textarea"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="例如：缺少校内场地审批说明或封面图文不符"
                />
              </label>
            ) : null}
          </>
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={Boolean(cancelTargetActivity)}
        onClose={() => setConfirmCancelId(null)}
        title="确认强制取消活动？"
        footer={
          <>
            <Button variant="secondary" autoFocus onClick={() => setConfirmCancelId(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!cancelTargetActivity) return;
                const res = forceCancelActivity(
                  cancelTargetActivity.id,
                  '管理员在后台审核台强制取消',
                );
                setToastMsg(res.message);
                setConfirmCancelId(null);
              }}
            >
              确认强取消并批量退款
            </Button>
          </>
        }
      >
        <p>
          确认取消 <strong {...rpBind('target_title', cancelTargetActivity?.title ?? '')}>{cancelTargetActivity?.title}</strong>？该操作将把全部有效票券转为「已退票」、候补转为「已取消」，并向全体受影响学生发送取消与退款通知。
        </p>
      </ModalDialog>

      <Toast id="admin-act-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </AdminShell>
  );
}
