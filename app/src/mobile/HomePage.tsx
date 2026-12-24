import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Flame, MapPin, Search, Sparkles } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { getActivityOccupiedCount, getActivityTotalQuota, isActivityFull } from '../store/domain';
import type { Activity } from '../store/types';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { rpBind, rpCol, rpItem, rpKey, rpOption, rpRepeater, rpSwitch } from '../components/rp';

const CATEGORIES = ['全部', '演出', '讲座', '比赛', '聚会', '运动', '志愿'] as const;
const SORT_MODES = [
  { id: 'interest', label: '兴趣推荐' },
  { id: 'hot', label: '最热' },
  { id: 'soon', label: '临近开始' },
] as const;

/** 兴趣标签命中分类、标题或主办社团即视为相关。 */
const matchesInterest = (activity: Activity, interests: string[] = []) =>
  interests.some((tag) => [activity.category, activity.title, activity.organizerName].some((text) => text.includes(tag)));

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
      const aMatch = matchesInterest(a, currentUser?.interests) ? 1 : 0;
      const bMatch = matchesInterest(b, currentUser?.interests) ? 1 : 0;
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
              <Sparkles size={14} strokeWidth={1.75} />
              <span {...rpBind('credit_score', currentUser?.creditScore ?? 100)}>
                信用分 {currentUser?.creditScore ?? 100}
              </span>
            </Badge>
          </div>

          <button
            type="button"
            className="xj-search-trigger"
            data-interaction-id="m-home-open-search"
            onClick={() => navigate(getRouteByPageId('m-search'))}
          >
            <Search size={18} strokeWidth={1.75} />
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
                {...rpOption('home_category', cat)}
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
            <Badge tone="neutral">
              <span {...rpBind('home_count', visibleActivities.length)}>{visibleActivities.length} 场</span>
            </Badge>
          </div>
          <div className="xj-sort-group" role="group" aria-label="推荐排序">
            {SORT_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className="xj-sort-btn"
                aria-pressed={sortBy === mode.id}
                data-interaction-id="m-home-sort"
                {...rpOption('home_sort', mode.id)}
                onClick={() => setSortBy(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </section>

        {visibleActivities.length === 0 ? (
          <div className="xj-card" style={{ padding: '24px', textAlign: 'center' }} data-rp-empty="home_activities">
            <p className="xj-heading-3">当前分类暂无已上架活动</p>
            <p className="xj-caption" style={{ marginBlockStart: '6px' }}>
              换个分类看看，或等待新活动上架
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
          <section className="xj-activity-grid" aria-label="活动列表" {...rpRepeater('home_activities')}>
            {visibleActivities.map((act, index) => {
              const totalQuota = getActivityTotalQuota(act);
              const occupied = getActivityOccupiedCount(act, tickets);
              const full = isActivityFull(act, tickets);
              const pct = totalQuota > 0 ? Math.min(100, Math.round((occupied / totalQuota) * 100)) : 0;
              const minPrice = Math.min(...act.tiers.map((t) => t.price));

              return (
                <div
                  key={act.id}
                  className="xj-activity-card-wrap"
                  {...rpItem(rpKey(act.id), {
                    category: act.category,
                    status: act.status,
                    heat: act.heat,
                    start: act.startTime,
                    rank: index + 1,
                  })}
                >
                  <button
                    type="button"
                    className="xj-activity-card"
                    data-interaction-id="m-home-open-detail"
                    data-widget-type="card"
                    onClick={() => navigate(`/m/activity/${act.id}`)}
                  >
                    <div className="xj-activity-card__media" {...rpSwitch('cover', rpKey(act.id))}>
                      <img src={act.cover} alt={act.title} className="xj-activity-card__img" />
                    </div>
                    <div className="xj-activity-card__body">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <Badge tone="blue">
                          <span {...rpCol('category')}>{act.category}</span>
                        </Badge>
                        <span
                          style={{ display: 'inline-flex' }}
                          {...rpSwitch('ticketing', full ? 'full' : minPrice === 0 ? 'free' : `from-${minPrice}`)}
                        >
                          {full ? (
                            <Badge tone="orange">已满员 · 可候补</Badge>
                          ) : (
                            <Badge tone={minPrice === 0 ? 'success' : 'gold'}>
                              {minPrice === 0 ? '免费报名' : `¥${minPrice} 起`}
                            </Badge>
                          )}
                        </span>
                      </div>
                      <h3 className="xj-heading-3" {...rpCol('title')} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {act.title}
                      </h3>
                      <div className="xj-caption" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Calendar size={14} strokeWidth={1.75} className="xj-meta-icon" />
                        <span {...rpCol('start')}>{act.startTime}</span>
                      </div>
                      <div className="xj-caption" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={14} strokeWidth={1.75} className="xj-meta-icon" />
                        <span {...rpCol('location')} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {act.location}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBlockStart: '4px' }}>
                        <div className="xj-progress-track" {...rpSwitch('progress', `${pct}${full ? '-full' : ''}`)}>
                          <div
                            className={`xj-progress-fill ${full ? 'xj-progress-fill--full' : ''}`}
                            style={{ inlineSize: `${pct}%` }}
                          />
                        </div>
                        <div className="xj-micro" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span {...rpCol('enrolled')}>已报名 {occupied}/{totalQuota}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <Flame size={14} strokeWidth={1.75} className="xj-meta-icon" />
                            <span {...rpCol('heat')}>{act.heat}</span>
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
