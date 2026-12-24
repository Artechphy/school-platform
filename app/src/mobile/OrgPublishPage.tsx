import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Save, Send, ShieldAlert, Trash2 } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import type { Activity, TicketTier } from '../store/types';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { Toast } from '../components/primitives/Toast';
import { rpOption } from '../components/rp';

const CATEGORIES = ['演出', '讲座', '比赛', '聚会', '运动', '志愿'] as const;
const COVER_OPTIONS = [
  { label: '舞台演出', src: '/assets/covers/cover-singer.jpg' },
  { label: '外拍沙龙', src: '/assets/covers/cover-photo.jpg' },
  { label: '科技讲座', src: '/assets/covers/cover-ai-talk.jpg' },
  { label: '极客竞赛', src: '/assets/covers/cover-hackathon.jpg' },
  { label: '校园运动', src: '/assets/covers/cover-marathon.jpg' },
  { label: '志愿公益', src: '/assets/covers/cover-cat.jpg' },
];

type DraftTier = Omit<TicketTier, 'id'> & { tempId: string };

export function OrgPublishPage() {
  const navigate = useNavigate();
  const titleId = useId();
  const categoryId = useId();
  const startId = useId();
  const endId = useId();
  const locationId = useId();
  const summaryId = useId();

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const createActivity = usePlatformStore((s) => s.createActivity);

  const [title, setTitle] = useState('春日草坪音乐与光影交流夜');
  const [category, setCategory] = useState<string>('演出');
  const [cover, setCover] = useState('/assets/covers/cover-singer.jpg');
  const [startTime, setStartTime] = useState('2026-12-24 18:30');
  const [endTime, setEndTime] = useState('2026-12-24 21:00');
  const [locationType, setLocationType] = useState<Activity['locationType']>('campus');
  const [location, setLocation] = useState('南湖大草坪露天舞台');
  const [signupMode, setSignupMode] = useState<Activity['signupMode']>('paid');
  const [summary, setSummary] = useState('多票种开放预约，核销签到即送青春值奖励。');
  const [tiers, setTiers] = useState<DraftTier[]>([
    { tempId: 'tier-1', name: '早鸟票', price: 15, quota: 30, limitPerUser: 1 },
  ]);
  const [guardDialogOpen, setGuardDialogOpen] = useState(false);
  const [createdInfo, setCreatedInfo] = useState<{ id: string; mode: 'draft' | 'pending_review' } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const totalQuota = tiers.reduce((sum, t) => sum + (Number(t.quota) || 0), 0);

  const handleAddTier = () => {
    const nextIdx = tiers.length + 1;
    setTiers((prev) => [
      ...prev,
      {
        tempId: `tier-${Date.now()}-${nextIdx}`,
        name: nextIdx === 2 ? '普通票' : `加开票种 ${nextIdx}`,
        price: 30,
        quota: 60,
        limitPerUser: 2,
      },
    ]);
    setToastMsg('已添加新票种行，请核对库存与限购数量');
  };

  const updateTier = (tempId: string, patch: Partial<DraftTier>) => {
    setTiers((prev) => prev.map((t) => (t.tempId === tempId ? { ...t, ...patch } : t)));
  };

  const handleSave = (mode: 'draft' | 'pending_review') => {
    if (currentUser.banned) {
      setToastMsg('账号已被封禁，禁止发布活动');
      return;
    }
    if (!currentUser.verified) {
      setGuardDialogOpen(true);
      return;
    }
    const res = createActivity(
      {
        title,
        category,
        cover,
        summary,
        description: summary,
        startTime,
        endTime,
        locationType,
        location,
        signupMode,
        tiers: tiers.map(({ name, price, quota, limitPerUser }) => ({
          name,
          price: Number(price),
          quota: Number(quota),
          limitPerUser: Number(limitPerUser),
        })),
      },
      mode,
    );
    setToastMsg(res.message);
    if (res.ok && res.activityId) {
      setCreatedInfo({ id: res.activityId, mode });
    }
  };

  return (
    <AppShell>
      <div
        className="xj-page-stack"
        style={{ maxInlineSize: '820px', marginInline: 'auto', inlineSize: '100%' }}
        data-publish-tiers={tiers.length}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <Button variant="ghost" size="sm" onClick={() => navigate(getRouteByPageId('m-org-dashboard'))}>
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>返回组织工作台</span>
          </Button>
          <Badge tone={tiers.length > 1 ? 'blue' : 'neutral'}>
            当前 {tiers.length} 个票种 · 总库存 {totalQuota} 席
          </Badge>
        </div>

        <h1 className="xj-heading-1">发布校园活动与多票种设置</h1>

        {!currentUser.verified || currentUser.banned ? (
          <div className="xj-alert xj-alert--danger" role="alert" data-publish-guard="blocked">
            <ShieldAlert size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <strong>
                {currentUser.banned
                  ? '账号已被封禁，禁止创建或提交活动'
                  : '完成身份或组织资质认证后才能发布活动'}
              </strong>
              {!currentUser.verified && !currentUser.banned ? (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(getRouteByPageId('m-auth-verify'))}
                  >
                    前往身份认证
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {createdInfo ? (
          <div className="xj-alert xj-alert--success" data-publish-created={createdInfo.id}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <strong>
                {createdInfo.mode === 'draft'
                  ? `草稿已保存，仅你自己可见`
                  : `已提交审核，通过后将展示在首页`}
              </strong>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate(getRouteByPageId('m-org-dashboard'))}
                >
                  查看组织工作台
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(getRouteByPageId('m-messages'))}
                >
                  查看审核进度
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave('pending_review');
          }}
          className="xj-page-stack"
        >
          <fieldset className="xj-fieldset" style={{ background: 'var(--color-bg-surface)' }}>
            <legend>基础活动信息</legend>

            <div className="xj-field">
              <label htmlFor={titleId} className="xj-field__label">
                活动标题
              </label>
              <input
                id={titleId}
                type="text"
                required
                className="xj-input"
                data-interaction-id="m-pub-form"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="xj-form-grid">
              <div className="xj-field">
                <label htmlFor={categoryId} className="xj-field__label">
                  活动分类
                </label>
                <select
                  id={categoryId}
                  className="xj-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="xj-field">
                <label htmlFor={locationId} className="xj-field__label">
                  活动地点 / 线上会议室
                </label>
                <input
                  id={locationId}
                  type="text"
                  required
                  className="xj-input"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
            </div>

            <div className="xj-form-grid">
              <div className="xj-field">
                <label htmlFor={startId} className="xj-field__label">
                  开始时间
                </label>
                <input
                  id={startId}
                  type="text"
                  required
                  className="xj-input"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>

              <div className="xj-field">
                <label htmlFor={endId} className="xj-field__label">
                  结束时间
                </label>
                <input
                  id={endId}
                  type="text"
                  required
                  className="xj-input"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>

            <div className="xj-field">
              <span className="xj-field__label">场地类型</span>
              <div className="xj-radio-group">
                {[
                  { value: 'campus', label: '校内场地' },
                  { value: 'off_campus', label: '校外集合' },
                  { value: 'online', label: '线上直播' },
                ].map((opt) => (
                  <label key={opt.value} className="xj-radio-card">
                    <input
                      type="radio"
                      name="locationType"
                      value={opt.value}
                      checked={locationType === opt.value}
                      onChange={() => setLocationType(opt.value as Activity['locationType'])}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="xj-field">
              <span className="xj-field__label">报名与收费模式</span>
              <div className="xj-radio-group">
                {[
                  { value: 'free', label: '免费直出票' },
                  { value: 'paid', label: '付费购票' },
                  { value: 'approval', label: '需组织者审批' },
                ].map((opt) => (
                  <label key={opt.value} className="xj-radio-card">
                    <input
                      type="radio"
                      name="signupMode"
                      value={opt.value}
                      checked={signupMode === opt.value}
                      onChange={() => setSignupMode(opt.value as Activity['signupMode'])}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="xj-field">
              <span className="xj-field__label">选择活动封面图</span>
              <div className="xj-cover-picker">
                {COVER_OPTIONS.map((item) => (
                  <button
                    key={item.src}
                    type="button"
                    className="xj-cover-option"
                    aria-pressed={cover === item.src}
                    {...rpOption('pub_cover', COVER_OPTIONS.indexOf(item) + 1)}
                    onClick={() => setCover(item.src)}
                  >
                    <img src={item.src} alt={item.label} />
                    <div className="xj-micro" style={{ padding: '6px', color: 'var(--color-text-primary)' }}>
                      {item.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="xj-field">
              <label htmlFor={summaryId} className="xj-field__label">
                活动亮点简介
              </label>
              <textarea
                id={summaryId}
                className="xj-textarea"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>
          </fieldset>

          <fieldset className="xj-fieldset" style={{ background: 'var(--color-bg-surface)' }}>
            <legend>多票种与单人限购配置</legend>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="xj-caption">可设置免费票、早鸟票、普通票及库存与限购</span>
              <Button
                variant="secondary"
                size="sm"
                data-interaction-id="m-pub-tiers"
                onClick={handleAddTier}
              >
                <Plus size={15} strokeWidth={1.75} />
                <span>添加票种</span>
              </Button>
            </div>

            <div className="xj-tier-list">
              {tiers.map((tier, idx) => (
                <div
                  key={tier.tempId}
                  className="xj-card"
                  style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', background: 'var(--color-bg-page-mobile)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <strong className="xj-heading-3">票种 #{idx + 1}</strong>
                    {tiers.length > 1 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`删除票种 ${tier.name}`}
                        onClick={() => setTiers((prev) => prev.filter((item) => item.tempId !== tier.tempId))}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                        <span>删除</span>
                      </Button>
                    ) : null}
                  </div>
                  <div className="xj-form-grid">
                    <label className="xj-field">
                      <span className="xj-field__label">票种名称</span>
                      <input
                        type="text"
                        required
                        className="xj-input"
                        value={tier.name}
                        onChange={(e) => updateTier(tier.tempId, { name: e.target.value })}
                      />
                    </label>
                    <label className="xj-field">
                      <span className="xj-field__label">票价（元，0 为免费）</span>
                      <input
                        type="number"
                        min={0}
                        required
                        className="xj-input"
                        value={tier.price}
                        onChange={(e) => updateTier(tier.tempId, { price: Number(e.target.value) })}
                      />
                    </label>
                    <label className="xj-field">
                      <span className="xj-field__label">票种库存（张）</span>
                      <input
                        type="number"
                        min={1}
                        required
                        className="xj-input"
                        value={tier.quota}
                        onChange={(e) => updateTier(tier.tempId, { quota: Number(e.target.value) })}
                      />
                    </label>
                    <label className="xj-field">
                      <span className="xj-field__label">单人限购（张）</span>
                      <input
                        type="number"
                        min={1}
                        required
                        className="xj-input"
                        value={tier.limitPerUser}
                        onChange={(e) =>
                          updateTier(tier.tempId, { limitPerUser: Number(e.target.value) })
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <Button
              variant="secondary"
              data-interaction-id="m-pub-draft"
              onClick={() => handleSave('draft')}
            >
              <Save size={16} strokeWidth={1.75} />
              <span>保存草稿</span>
            </Button>
            <Button
              type="submit"
              variant="primary"
              primaryAction
              data-interaction-id="m-pub-submit"
            >
              <Send size={16} strokeWidth={1.75} />
              <span>提交审核</span>
            </Button>
          </div>
        </form>

        <ModalDialog
          open={guardDialogOpen}
          onClose={() => setGuardDialogOpen(false)}
          title="需先完成身份或组织资质认证"
          footer={
            <>
              <Button variant="secondary" autoFocus onClick={() => setGuardDialogOpen(false)}>
                取消
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setGuardDialogOpen(false);
                  navigate(getRouteByPageId('m-auth-verify'));
                }}
              >
                前往认证页
              </Button>
            </>
          }
        >
          <p>
            当前账号 <strong>{currentUser.name}</strong> 尚未通过资质认证，认证通过后即可保存草稿与发布活动。
          </p>
        </ModalDialog>

        <Toast id="org-pub-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
