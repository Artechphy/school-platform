import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Flame, MapPin, RotateCcw, Search, SearchX } from 'lucide-react';
import { getActivityOccupiedCount, getActivityTotalQuota, isActivityFull } from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { rpBind, rpKey, rpList, rpListItem, rpOption, rpState } from '../components/rp';

type TimeFilter = 'all' | 'this_week' | 'later';
type LocationFilter = 'all' | 'campus' | 'off_campus' | 'online';
type PriceFilter = 'all' | 'free' | 'paid';
type SortMode = 'heat' | 'soon' | 'default';

export function SearchPage() {
  const navigate = useNavigate();
  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);

  const [keyword, setKeyword] = useState('');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [locationFilter, setLocationFilter] = useState<LocationFilter>('all');
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('heat');

  const hasActiveFilter =
    keyword.trim().length > 0 ||
    timeFilter !== 'all' ||
    locationFilter !== 'all' ||
    priceFilter !== 'all' ||
    sortMode !== 'heat';

  const resetAll = () => {
    setKeyword('');
    setTimeFilter('all');
    setLocationFilter('all');
    setPriceFilter('all');
    setSortMode('heat');
  };

  const results = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const published = activities.filter(
      (a) => a.status === 'published' || a.status === 'ongoing',
    );

    const filtered = published.filter((act) => {
      if (q) {
        const hay = `${act.title} ${act.category} ${act.organizerName} ${act.location} ${act.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (locationFilter !== 'all' && act.locationType !== locationFilter) {
        return false;
      }

      const minPrice = Math.min(...act.tiers.map((t) => t.price));
      if (priceFilter === 'free' && minPrice > 0) return false;
      if (priceFilter === 'paid' && minPrice === 0) return false;

      if (timeFilter === 'this_week' && act.startTime > '2026-12-12 23:59') {
        return false;
      }
      if (timeFilter === 'later' && act.startTime <= '2026-12-12 23:59') {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'heat') return b.heat - a.heat;
      if (sortMode === 'soon') return a.startTime.localeCompare(b.startTime);
      return a.title.localeCompare(b.title, 'zh-CN');
    });
  }, [activities, keyword, timeFilter, locationFilter, priceFilter, sortMode]);

  return (
    <AppShell>
      <div
        className="xj-page-stack"
        data-search-state={results.length > 0 ? 'results' : 'empty'}
      >
        <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div>
              <h1 className="xj-heading-1">搜索与多维筛选</h1>
              <p className="xj-caption">按关键词、时间、地点与票价找活动</p>
            </div>
            <span style={{ display: 'inline-flex', minInlineSize: '97px', minBlockSize: '36px' }} {...rpState('search_dirty', hasActiveFilter ? 1 : 0)}>
              {hasActiveFilter ? (
                <Button variant="ghost" size="sm" onClick={resetAll}>
                  <RotateCcw size={15} strokeWidth={1.75} />
                  <span>清空条件</span>
                </Button>
              ) : null}
            </span>
          </div>

          <label className="xj-field">
            <span className="sr-only">搜索活动关键词</span>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search
                size={18} strokeWidth={1.75}
                style={{ position: 'absolute', insetInlineStart: '12px', color: 'var(--color-text-muted)', pointerEvents: 'none' }}
              />
              <input
                type="search"
                className="xj-input"
                style={{ paddingInlineStart: '38px' }}
                placeholder="输入活动标题、社团、地点或分类关键词…"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                data-interaction-id="m-search-keyword"
              />
            </div>
          </label>

          <div className="xj-filter-group" aria-label="多维筛选条件">
            <div className="xj-filter-row">
              <span className="xj-filter-label">时间</span>
              <div className="xj-pill-row">
                {[
                  { id: 'all', label: '全部时间' },
                  { id: 'this_week', label: '本周及近期' },
                  { id: 'later', label: '下周及后续' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="xj-pill"
                    aria-pressed={timeFilter === opt.id}
                    data-interaction-id="m-search-filters"
                    data-search-filter={`time:${opt.id}`}
                    {...rpOption('search_time', opt.id)}
                    onClick={() => setTimeFilter(opt.id as TimeFilter)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="xj-filter-row">
              <span className="xj-filter-label">地点</span>
              <div className="xj-pill-row">
                {[
                  { id: 'all', label: '全部地点' },
                  { id: 'campus', label: '校内场地' },
                  { id: 'off_campus', label: '校外实践' },
                  { id: 'online', label: '线上直播' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="xj-pill"
                    aria-pressed={locationFilter === opt.id}
                    data-interaction-id="m-search-filters"
                    data-search-filter={`location:${opt.id}`}
                    {...rpOption('search_location', opt.id)}
                    onClick={() => setLocationFilter(opt.id as LocationFilter)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="xj-filter-row">
              <span className="xj-filter-label">票价</span>
              <div className="xj-pill-row">
                {[
                  { id: 'all', label: '不限价格' },
                  { id: 'free', label: '免费活动' },
                  { id: 'paid', label: '付费活动' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="xj-pill"
                    aria-pressed={priceFilter === opt.id}
                    data-interaction-id="m-search-filters"
                    data-search-filter={`price:${opt.id}`}
                    {...rpOption('search_price', opt.id)}
                    onClick={() => setPriceFilter(opt.id as PriceFilter)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="xj-filter-row">
              <span className="xj-filter-label">排序</span>
              <div className="xj-pill-row">
                {[
                  { id: 'heat', label: '热度优先' },
                  { id: 'soon', label: '临近开始' },
                  { id: 'default', label: '名称排序' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="xj-pill"
                    aria-pressed={sortMode === opt.id}
                    data-interaction-id="m-search-filters"
                    data-search-filter={`sort:${opt.id}`}
                    {...rpOption('search_sort', opt.id)}
                    onClick={() => setSortMode(opt.id as SortMode)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="xj-toolbar-row" aria-label="检索结果统计">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 className="xj-heading-2">检索结果</h2>
            <Badge tone={results.length > 0 ? 'blue' : 'warning'} >
              <span data-search-count={results.length} {...rpBind('search_count', results.length)}>{results.length} 场匹配</span>
            </Badge>
          </div>
        </section>

        {results.length === 0 ? (
          <section
            className="xj-card"
            style={{
              padding: '32px 20px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '12px',
            }}
            aria-label="无匹配活动空态"
            data-rp-empty="search_results"
          >
            <SearchX size={40} strokeWidth={1.75} color="var(--color-text-muted)" />
            <h3 className="xj-heading-2">未找到符合条件的校园活动</h3>
            <p className="xj-caption" style={{ maxInlineSize: '360px' }}>
              当前关键词或筛选组合暂无已上架活动，可尝试放宽地点/价格条件或重置全部筛选条件。
            </p>
            <Button
              variant="primary"
              primaryAction
              data-interaction-id="m-search-reset"
              onClick={resetAll}
            >
              <RotateCcw size={16} strokeWidth={1.75} />
              <span>重置筛选条件</span>
            </Button>
          </section>
        ) : (
          <section className="xj-activity-grid" aria-label="搜索结果列表" {...rpList('search_results')}>
            {results.map((act) => {
              const totalQuota = getActivityTotalQuota(act);
              const occupied = getActivityOccupiedCount(act, tickets);
              const full = isActivityFull(act, tickets);
              const pct = totalQuota > 0 ? Math.min(100, Math.round((occupied / totalQuota) * 100)) : 0;
              const minPrice = Math.min(...act.tiers.map((t) => t.price));

              return (
                <div key={act.id} className="xj-activity-card-wrap" {...rpListItem(rpKey(act.id))}>
                  <button
                    type="button"
                    className="xj-activity-card"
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
                        <Calendar size={14} strokeWidth={1.75} className="xj-meta-icon" />
                        <span>{act.startTime}</span>
                      </div>
                      <div className="xj-caption" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={14} strokeWidth={1.75} className="xj-meta-icon" />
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
                            <Flame size={14} strokeWidth={1.75} className="xj-meta-icon" /> {act.heat}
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
