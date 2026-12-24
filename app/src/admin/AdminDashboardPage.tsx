import { useMemo, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import { flows } from '../specs';
import { getActivityOccupiedCount, getActivityTotalQuota } from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import { AdminShell } from '../components/shell/AdminShell';
import { Badge } from '../components/primitives/Badge';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { rpBind, rpOption, rpState } from '../components/rp';

type DashRange = '7d' | '30d' | 'semester';

interface CategoryStatRow {
  category: string;
  activityCount: number;
  totalQuota: number;
  occupiedCount: number;
  checkedInCount: number;
  conversionRate: number;
  totalHeat: number;
}

const RANGE_LABELS: Record<DashRange, { label: string; factor: number; periods: string[] }> = {
  '7d': {
    label: '近 7 天',
    factor: 1,
    periods: ['11-28', '11-29', '11-30', '12-01', '12-02', '12-03'],
  },
  '30d': {
    label: '近 30 天',
    factor: 1.4,
    periods: ['W1', 'W2', 'W3', 'W4', 'W5', '本周'],
  },
  semester: {
    label: '全学期',
    factor: 2.1,
    periods: ['09月', '10月', '11月上', '11月下', '12月上', '当前'],
  },
};

export function AdminDashboardPage() {
  const [range, setRange] = useState<DashRange>('7d');

  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const users = usePlatformStore((s) => s.users);
  const reviews = usePlatformStore((s) => s.reviews);

  const metrics = useMemo(() => {
    const occupying = new Set<string>(flows.ticket_lifecycle.quota_occupying_states);
    const totalActivities = activities.length;
    const publishedCount = activities.filter(
      (a) => a.status === 'published' || a.status === 'ongoing',
    ).length;

    const totalQuota = activities.reduce((sum, a) => sum + getActivityTotalQuota(a), 0);
    const totalOccupied = tickets.filter((t) => occupying.has(t.status)).length;
    const totalCheckedIn = tickets.filter((t) => t.status === 'checked_in').length;
    const conversionRate =
      totalQuota > 0 ? Math.round((totalOccupied / totalQuota) * 100) : 0;
    const checkinRate =
      totalOccupied > 0 ? Math.round((totalCheckedIn / totalOccupied) * 100) : 0;
    const verifiedUsers = users.filter((u) => u.verified && !u.banned).length;

    return {
      totalActivities,
      publishedCount,
      totalQuota,
      totalOccupied,
      totalCheckedIn,
      conversionRate,
      checkinRate,
      verifiedUsers,
      totalReviews: reviews.length,
    };
  }, [activities, tickets, users, reviews]);

  const categoryRows = useMemo<CategoryStatRow[]>(() => {
    const byCat = new Map<string, CategoryStatRow>();
    for (const act of activities) {
      const existing = byCat.get(act.category) ?? {
        category: act.category,
        activityCount: 0,
        totalQuota: 0,
        occupiedCount: 0,
        checkedInCount: 0,
        conversionRate: 0,
        totalHeat: 0,
      };
      const quota = getActivityTotalQuota(act);
      const occupied = getActivityOccupiedCount(act, tickets);
      const checkedIn = tickets.filter(
        (t) => t.activityId === act.id && t.status === 'checked_in',
      ).length;

      existing.activityCount += 1;
      existing.totalQuota += quota;
      existing.occupiedCount += occupied;
      existing.checkedInCount += checkedIn;
      existing.totalHeat += act.heat;
      existing.conversionRate =
        existing.totalQuota > 0
          ? Math.round((existing.occupiedCount / existing.totalQuota) * 100)
          : 0;
      byCat.set(act.category, existing);
    }
    return Array.from(byCat.values()).sort((a, b) => b.totalHeat - a.totalHeat);
  }, [activities, tickets]);

  const maxHeat = Math.max(1, ...categoryRows.map((r) => r.totalHeat));

  const trendSeries = useMemo(() => {
    const cfg = RANGE_LABELS[range];
    const base = Math.max(10, Math.round(metrics.totalOccupied * 0.12 * cfg.factor));
    const weights = [0.55, 0.72, 0.64, 0.88, 0.94, 1.0];
    return cfg.periods.map((label, idx) => ({
      label,
      value: Math.round(base * weights[idx]),
      pct: Math.round(weights[idx] * 100),
    }));
  }, [range, metrics.totalOccupied]);

  const columns: TableColumn<CategoryStatRow>[] = [
    {
      key: 'activities',
      label: '活动数',
      render: (row) => `${row.activityCount} 场`,
    },
    {
      key: 'occupancy',
      label: '已报名 / 总名额',
      render: (row) => `${row.occupiedCount} / ${row.totalQuota}`,
    },
    {
      key: 'conversion',
      label: '报名转化率',
      render: (row) => <Badge tone={row.conversionRate >= 70 ? 'success' : 'blue'}>{row.conversionRate}%</Badge>,
    },
    {
      key: 'checkedIn',
      label: '累计核销',
      render: (row) => `${row.checkedInCount} 人次`,
    },
    {
      key: 'heat',
      label: '综合热度',
      render: (row) => <Badge tone="orange">{row.totalHeat}</Badge>,
    },
  ];

  return (
    <AdminShell title="后台数据统计看板">
      <div className="xj-toolbar-row">
        <div>
          <h2 className="xj-heading-2">实时运营指标总览</h2>
          <p className="xj-caption">
            发布、报名、核销与评价数据实时汇总
          </p>
        </div>

        <div className="xj-sort-group" role="group" aria-label="统计周期筛选">
          {(['7d', '30d', 'semester'] as DashRange[]).map((r) => (
            <button
              key={r}
              type="button"
              className="xj-sort-btn"
              aria-pressed={range === r}
              data-interaction-id="adm-dash-range"
              data-dash-range={r}
              {...rpOption('dash_range', r)}
              onClick={() => setRange(r)}
            >
              {RANGE_LABELS[r].label}
            </button>
          ))}
        </div>
      </div>

      <section className="xj-kpi-strip" aria-label="平台实时核心 KPI">
        <div className="xj-kpi-card">
          <span className="xj-caption">活动发布总量</span>
          <strong className="xj-kpi-card__value" data-kpi-activities={metrics.totalActivities} {...rpBind('kpi_act_total', metrics.totalActivities)}>
            {metrics.totalActivities}
          </strong>
          <span className="xj-micro" {...rpBind('kpi_act_published', metrics.publishedCount)}>已上架开放 {metrics.publishedCount} 场</span>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">有效报名占用 / 转化率</span>
          <strong className="xj-kpi-card__value" data-kpi-registrations={metrics.totalOccupied}>
            {metrics.totalOccupied} · {metrics.conversionRate}%
          </strong>
          <span className="xj-micro">总容量 {metrics.totalQuota} 席</span>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">累计核销与评价沉淀</span>
          <strong className="xj-kpi-card__value" data-kpi-checkins={metrics.totalCheckedIn}>
            {metrics.totalCheckedIn} 核销 / {metrics.totalReviews} 评
          </strong>
          <span className="xj-micro">核销转化率 {metrics.checkinRate}%</span>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">已认证活跃用户</span>
          <strong className="xj-kpi-card__value" data-kpi-verified-users={metrics.verifiedUsers} {...rpBind('kpi_user_active', metrics.verifiedUsers)}>
            {metrics.verifiedUsers}
          </strong>
          <span className="xj-micro">共 {users.length} 个平台账户</span>
        </div>
      </section>

      <section
        className="xj-chart-grid"
        data-interaction-id="adm-dash-charts"
        data-widget-type="chart"
        data-active-range={range}
        aria-label="分类热度与活跃趋势图表"
      >
        <div className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <BarChart3 size={18} strokeWidth={1.75} color="var(--color-brand-primary)" />
              <h3 className="xj-heading-3">各分类热度与报名转化分布</h3>
            </div>
            <Badge tone="blue">{categoryRows.length} 个分类</Badge>
          </div>
          <div className="xj-bar-list">
            {categoryRows.map((row) => {
              const widthPct = Math.max(8, Math.round((row.totalHeat / maxHeat) * 100));
              return (
                <div key={row.category} className="xj-bar-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }} className="xj-caption">
                    <span>{row.category}（{row.activityCount} 场）</span>
                    <span>热度 {row.totalHeat} · 转化 {row.conversionRate}%</span>
                  </div>
                  <div className="xj-bar-track">
                    <div className="xj-bar-fill" style={{ inlineSize: `${widthPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="xj-card"
          style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
          {...rpState('dash_range', range)}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <TrendingUp size={18} strokeWidth={1.75} color="var(--color-brand-accent)" />
              <h3 className="xj-heading-3">平台活跃报名趋势（{RANGE_LABELS[range].label}）</h3>
            </div>
            <Badge tone="orange">峰值 {trendSeries[trendSeries.length - 1]?.value ?? 0} 人次</Badge>
          </div>
          <div className="xj-trend-bars">
            {trendSeries.map((pt) => (
              <div key={pt.label} className="xj-trend-col">
                <span className="xj-micro">{pt.value}</span>
                <div
                  className="xj-trend-col__bar"
                  style={{ blockSize: `${Math.max(24, pt.pct)}px` }}
                />
                <span className="xj-micro">{pt.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ResponsiveTable
        caption="各分类活动运营明细表"
        captionId="admin-dashboard-category-table"
        rows={categoryRows}
        rowKey={(row) => row.category}
        rowHeaderLabel="活动分类"
        rowHeader={(row) => <Badge tone="blue">{row.category}</Badge>}
        columns={columns}
      />
    </AdminShell>
  );
}
