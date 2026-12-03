import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Sparkles } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { Toast } from '../components/primitives/Toast';

const INTEREST_OPTIONS = [
  '演出',
  '音乐',
  '讲座',
  '学术',
  '比赛',
  '摄影',
  '聚会',
  '运动',
  '体育',
  '户外',
  '志愿',
  '公益',
  '艺术',
] as const;

export function InterestsPage() {
  const navigate = useNavigate();
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const activities = usePlatformStore((s) => s.activities);
  const updateUserInterests = usePlatformStore((s) => s.updateUserInterests);

  const [selected, setSelected] = useState<string[]>(currentUser.interests);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const matchedCount = useMemo(() => {
    return activities.filter(
      (a) =>
        (a.status === 'published' || a.status === 'ongoing') &&
        selected.some((tag) => a.category.includes(tag) || a.title.includes(tag) || a.summary.includes(tag)),
    ).length;
  }, [activities, selected]);

  const toggleTag = (tag: string) => {
    setSelected((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleSave = () => {
    const res = updateUserInterests(selected);
    setToastMsg(res.message);
  };

  return (
    <AppShell>
      <div className="xj-page-stack" style={{ maxInlineSize: '680px', marginInline: 'auto', inlineSize: '100%' }}>
        <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <h1 className="xj-heading-1">校园兴趣标签配置</h1>
              <p className="xj-caption">
                已选标签会实时决定移动端首页「兴趣推荐」的活动排序权重
              </p>
            </div>
            <Badge tone="blue">
              <Sparkles size={14} />
              匹配 {matchedCount} 场已上架活动
            </Badge>
          </div>

          <div className="xj-tag-grid" role="group" aria-label="校园兴趣标签多选">
            {INTEREST_OPTIONS.map((tag) => {
              const active = selected.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className="xj-tag-chip"
                  aria-pressed={active}
                  data-interaction-id="m-interests-toggle"
                  onClick={() => toggleTag(tag)}
                >
                  {active ? <Check size={14} style={{ display: 'inline', marginInlineEnd: '4px' }} /> : null}
                  {tag}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', paddingBlockStart: '8px', borderBlockStart: '1px solid var(--color-border-default)' }}>
            <span className="xj-caption">当前已选：{selected.length > 0 ? selected.join('、') : '暂未选择'}</span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button variant="secondary" onClick={() => navigate(getRouteByPageId('m-home'))}>
                查看首页推荐
              </Button>
              <Button
                variant="primary"
                primaryAction
                data-interaction-id="m-interests-save"
                onClick={handleSave}
              >
                保存标签并联动推荐
              </Button>
            </div>
          </div>
        </section>

        <Toast id="interests-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
