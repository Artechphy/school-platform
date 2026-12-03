import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Flame, MapPin, Search, Sparkles } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { getActivityOccupiedCount, getActivityTotalQuota, isActivityFull } from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';

const CATEGORIES = ['全部', '演出', '讲座', '比赛', '聚会', '运动', '志愿'] as const;
const SORT_MODES = [
  { id: 'interest', label: '兴趣推荐' },
  { id: 'hot', label: '最热' },
  { id: 'soon', label: '临近开始' },
] as const;

export function HomePage() {
  const navigate = useNavigate();
  const [category, setCategory] = useState<string>('全部');
  const [sortBy, setSortBy] = useState<'interest' | 'hot' | 'soon'>('interest');

  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId));

  const visibleActivities = useMemo(() => {
    const published = activities.filter(
      (a) => a.status === 'published' || a.status === 'ongoing',
    );
    const filtered =
      category === '全部' ? published : published.filter((a) => a.category === category);

    return [...filtered].sort((a, b) => {
      if (sortBy === 'hot') return b.heat - a.heat;
      if (sortBy === 'soon') return a.startTime.localeCompare(b.startTime);
      const aMatch = currentUser?.interests.some((tag) => a.category.includes(tag) || a.title.includes(tag)) ? 1 : 0;
      const bMatch = currentUser?.interests.some((tag) => b.category.includes(tag) || b.title.includes(tag)) ? 1 : 0;
      if (bMatch !== aMatch) return bMatch - aMatch;
      return b.heat - a.heat;
    });
  }, [activities, category, sortBy, currentUser]);

  return (
    <AppShell>
      <div className="xj-page-stack">
        <section className="xj-hero-banner" aria-label="校聚活动发现横幅">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <h1 className="xj-heading-1">校聚 · 校园活动聚合</h1>
              <p className="xj-caption" style={{ color: 'rgba(255,255,255,0.88)' }}>
                发现社团好活动，签到攒青春值，信用优先自动候补
              </p>
            </div>
            <Badge tone="orange">
              <Sparkles size={14} />
              信用分 {currentUser?.creditScore ?? 100}
            </Badge>
          </div>

          <button
            type="button"
            className="xj-search-trigger"
            data-interaction-id="m-home-open-search"
            onClick={() => navigate(getRouteByPageId('m-search'))}
          >
            <Search size={18} />
            <span>搜索十佳歌手、外拍、AI 讲座或社团名称…</span>
          </button>
        </section>

        <section aria-label="活动分类筛选">
          <div className="xj-pill-row" role="group" aria-label="活动分类">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className="xj-pill"
                aria-pressed={category === cat}
                data-interaction-id="m-home-category"
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        <section className="xj-toolbar-row" aria-label="排序与活动总数">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 className="xj-heading-2">精选活动</h2>
            <Badge tone="neutral">{visibleActivities.length} 场</Badge>
          </div>
          <div className="xj-sort-group" role="group" aria-label="推荐排序">
            {SORT_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className="xj-sort-btn"
                aria-pressed={sortBy === mode.id}
                data-interaction-id="m-home-sort"
                onClick={() => setSortBy(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </section>

        {visibleActivities.length === 0 ? (
          <div className="xj-card" style={{ padding: '24px', textAlign: 'center' }}>
            <p className="xj-heading-3">当前分类暂无已上架活动</p>
            <p className="xj-caption" style={{ marginBlockStart: '6px' }}>
              可切换全部分类或前往后台审核上架新活动
            </p>
            <button
              type="button"
              className="xj-btn xj-btn--secondary xj-btn--sm"
              style={{ marginBlockStart: '12px' }}
              onClick={() => setCategory('全部')}
            >
              查看全部活动
            </button>
          </div>
        ) : (
          <section className="xj-activity-grid" aria-label="活动列表">
            {visibleActivities.map((act) => {
              const totalQuota = getActivityTotalQuota(act);
              const occupied = getActivityOccupiedCount(act, tickets);
              const full = isActivityFull(act, tickets);
              const pct = totalQuota > 0 ? Math.min(100, Math.round((occupied / totalQuota) * 100)) : 0;
              const minPrice = Math.min(...act.tiers.map((t) => t.price));

              return (
                <div key={act.id} className="xj-activity-card-wrap">
                  <button
                    type="button"
                    className="xj-activity-card"
                    data-interaction-id="m-home-open-detail"
                    data-widget-type="card"
                    onClick={() => navigate(`/m/activity/${act.id}`)}
                  >
                    <div className="xj-activity-card__media">
                      <img src={act.cover} alt={act.title} className="xj-activity-card__img" />
                    </div>
                    <div className="xj-activity-card__body">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <Badge tone="blue">{act.category}</Badge>
                        {full ? (
                          <Badge tone="orange">已满员 · 可候补</Badge>
                        ) : (
                          <Badge tone={minPrice === 0 ? 'success' : 'gold'}>
                            {minPrice === 0 ? '免费报名' : `¥${minPrice} 起`}
                          </Badge>
                        )}
                      </div>
                      <h3 className="xj-heading-3" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {act.title}
                      </h3>
                      <div className="xj-caption" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Calendar size={14} />
                        <span>{act.startTime}</span>
                      </div>
                      <div className="xj-caption" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={14} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {act.location}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBlockStart: '4px' }}>
                        <div className="xj-progress-track">
                          <div
                            className={`xj-progress-fill ${full ? 'xj-progress-fill--full' : ''}`}
                            style={{ inlineSize: `${pct}%` }}
                          />
                        </div>
                        <div className="xj-micro" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>已报名 {occupied}/{totalQuota}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <Flame size={12} /> {act.heat}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </AppShell>
  );
}
