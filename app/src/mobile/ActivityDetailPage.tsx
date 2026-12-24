import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Heart,
  MapPin,
  MessageSquare,
  Share2,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { getRouteByPageId } from '../specs';
import {
  getActivityOccupiedCount,
  getActivityTotalQuota,
  getTierOccupiedCount,
  isActivityFull,
  sortWaitlistEntries,
} from '../store/domain';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { ActivityStatusTag } from '../components/primitives/StatusTag';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { PopoverPanel } from '../components/primitives/PopoverPanel';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpKey, rpState, rpTierKey } from '../components/rp';

export function ActivityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const waitlist = usePlatformStore((s) => s.waitlist);
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const favoritesByUser = usePlatformStore((s) => s.favoritesByUser);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const joinWaitlist = usePlatformStore((s) => s.joinWaitlist);
  const ensureChatThread = usePlatformStore((s) => s.ensureChatThread);

  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [albumExpanded, setAlbumExpanded] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const activity = activities.find((a) => a.id === id) ?? activities[0];
  const totalQuota = getActivityTotalQuota(activity);
  const occupied = getActivityOccupiedCount(activity, tickets);
  const full = isActivityFull(activity, tickets);
  const isFavorited = (favoritesByUser[currentUser.id] ?? []).includes(activity.id);

  const activeWaitlist = sortWaitlistEntries(
    waitlist.filter((w) => w.activityId === activity.id && w.status === 'waitlisted'),
  );
  const userWaitlistRank = activeWaitlist.findIndex((w) => w.userId === currentUser.id);
  const cancelled = activity.status === 'cancelled';
  const varKey = rpKey(activity.id);

  const handlePrimaryRegister = () => {
    if (currentUser.banned) {
      setToastMsg('账号已被封禁，禁止报名或购票操作');
      return;
    }
    if (!currentUser.verified) {
      setAuthDialogOpen(true);
      return;
    }
    navigate(`/m/activity/${activity.id}/checkout`);
  };

  const handleJoinWaitlist = () => {
    if (!currentUser.verified || currentUser.banned) {
      setAuthDialogOpen(true);
      return;
    }
    const targetTier = activity.tiers[0];
    const res = joinWaitlist(activity.id, targetTier.id);
    setToastMsg(res.message);
  };

  return (
    <AppShell>
      <div className="xj-page-stack">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(getRouteByPageId('m-home'))}
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>返回首页</span>
          </Button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Button
              variant="secondary"
              size="sm"
              data-interaction-id="m-detail-favorite"
              {...rpState(`fav_${varKey}`, isFavorited ? 1 : 0)}
              onClick={() => {
                const res = toggleFavorite(activity.id);
                setToastMsg(res.message);
              }}
            >
              <Heart size={16} strokeWidth={1.75} fill={isFavorited ? 'currentColor' : 'none'} />
              <span>{isFavorited ? '已收藏' : '收藏'}</span>
            </Button>
            <button
              type="button"
              className="xj-btn xj-btn--secondary xj-btn--sm"
              popoverTarget="detail-share-popover"
              data-interaction-id="m-detail-share"
            >
              <Share2 size={16} strokeWidth={1.75} />
              <span>分享</span>
            </button>
          </div>
        </div>

        <div className="xj-detail-container">
          <div className="xj-detail-grid">
            <div className="xj-page-stack">
              <figure className="xj-detail-hero">
                <img src={activity.cover} alt={activity.title} />
              </figure>

              <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <Badge tone="blue">{activity.category}</Badge>
                  <span style={{ display: 'inline-flex' }} {...rpState(`live_${varKey}`, cancelled ? 0 : 1)}>
                    <ActivityStatusTag status={activity.status} />
                  </span>
                  {full ? <Badge tone="orange"><span {...rpBind(`queue_${varKey}`, activeWaitlist.length)}>名额已满 · 候补 {activeWaitlist.length} 人</span></Badge> : null}
                </div>
                <h1 className="xj-heading-1">{activity.title}</h1>
                <p className="xj-caption">{activity.summary}</p>

                <div className="xj-meta-list">
                  <div className="xj-meta-item">
                    <Calendar size={14} strokeWidth={1.75} className="xj-meta-icon" />
                    <span>{activity.startTime} — {activity.endTime}</span>
                  </div>
                  <div className="xj-meta-item">
                    <MapPin size={14} strokeWidth={1.75} className="xj-meta-icon" />
                    <span>{activity.location}</span>
                  </div>
                  <div className="xj-meta-item">
                    <Users size={14} strokeWidth={1.75} className="xj-meta-icon" />
                    <span {...rpBind(`occ_${varKey}`, occupied)}>已报名 {occupied}/{totalQuota} · 主办方：{activity.organizerName}</span>
                  </div>
                </div>
              </section>

              <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <h2 className="xj-heading-2">活动详情与票种说明</h2>
                <p style={{ color: 'var(--color-text-secondary)' }}>{activity.description}</p>
                <div className="xj-tier-list">
                  {activity.tiers.map((tier) => {
                    const tierUsed = getTierOccupiedCount(tickets, activity.id, tier.id);
                    return (
                      <div key={tier.id} className="xj-tier-card">
                        <div>
                          <div className="xj-heading-3">{tier.name}</div>
                          <div className="xj-caption">
                            余量 <span {...rpBind(`tier_left_${rpTierKey(tier.id)}`, Math.max(0, tier.quota - tierUsed))}>{Math.max(0, tier.quota - tierUsed)}</span>/{tier.quota} · 每人限购 {tier.limitPerUser} 张
                          </div>
                        </div>
                        <Badge tone={tier.price === 0 ? 'success' : 'gold'}>
                          {tier.price === 0 ? '免费' : `¥${tier.price}`}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 className="xj-heading-2">往届精彩回顾与评价标签</h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/m/activity/${activity.id}/review`)}
                    >
                      <span>全部评价与相册</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-interaction-id="m-detail-album"
                      {...rpState('album_open', albumExpanded ? 1 : 0)}
                      onClick={() => setAlbumExpanded((v) => !v)}
                    >
                      <Sparkles size={15} strokeWidth={1.75} />
                      <span>{albumExpanded ? '收起相册' : '展开相册'}</span>
                    </Button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {activity.reviewTags.map((tag) => (
                    <Badge key={tag} tone="neutral">
                      #{tag}
                    </Badge>
                  ))}
                </div>

                {albumExpanded ? (
                  <div className="xj-album-grid" {...rpState('album_open', 1)}>
                    {activity.highlightPhotos.length > 0 ? (
                      activity.highlightPhotos.map((photo) => (
                        <figure key={photo.id} className="xj-album-item" data-widget-type="card">
                          <img src={photo.src} alt={photo.caption} />
                          <figcaption style={{ padding: '8px' }} className="xj-caption">
                            {photo.caption}
                          </figcaption>
                        </figure>
                      ))
                    ) : (
                      <p className="xj-caption">首届活动暂无往届照片，活动结束签到评价后将自动聚合。</p>
                    )}
                  </div>
                ) : null}
              </section>
            </div>

            <aside className="xj-detail-sticky-bar" aria-label="报名与候补行动区" {...rpState(`live_${varKey}`, cancelled ? 0 : 1)}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minInlineSize: 0 }}>
                <span
                  className="xj-heading-3"
                  {...(full && !cancelled ? rpState(`wait_${varKey}`, userWaitlistRank >= 0 ? 1 : 0) : {})}
                  {...(!full && !cancelled ? rpBind(`left_${varKey}`, Math.max(0, totalQuota - occupied)) : {})}
                >
                  {cancelled
                    ? '活动已取消，报名关闭'
                    : full
                    ? userWaitlistRank >= 0
                      ? `候补排第 ${userWaitlistRank + 1} 位`
                      : <span {...rpBind(`queue_${varKey}`, activeWaitlist.length)}>当前满员（候补 {activeWaitlist.length} 人）</span>
                    : `剩余 ${Math.max(0, totalQuota - occupied)} 个名额`}
                </span>
                <span className="xj-caption" {...rpState('user_verified', currentUser.verified ? 1 : 0)}>
                  {currentUser.verified ? (
                    <>
                      <span {...rpBind('user_name', currentUser.name)}>当前身份：{currentUser.name}</span>
                      <span {...rpBind('credit_score', currentUser.creditScore)}> · 信用 {currentUser.creditScore}</span>
                    </>
                  ) : (
                    '未完成学生认证，报名前需核验'
                  )}
                </span>
              </div>

              <div className="xj-detail-sticky-bar__actions">
                <Button
                  variant="secondary"
                  size="sm"
                  data-interaction-id="m-detail-chat"
                  onClick={() => {
                    const res = ensureChatThread(activity.id);
                    if (!res.ok || !res.threadId) {
                      setToastMsg(res.message);
                      return;
                    }
                    navigate(`/m/messages/chat/${res.threadId}`);
                  }}
                >
                  <MessageSquare size={16} strokeWidth={1.75} />
                  <span>私信</span>
                </Button>

                {cancelled ? (
                  <Button variant="secondary" disabled>
                    活动已取消
                  </Button>
                ) : full ? (
                  <Button
                    variant="accent"
                    primaryAction
                    data-interaction-id="m-detail-waitlist"
                    {...rpState(`wait_${varKey}`, userWaitlistRank >= 0 ? 1 : 0)}
                    onClick={handleJoinWaitlist}
                  >
                    {userWaitlistRank >= 0 ? '已入候补队列' : '加入候补'}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    primaryAction
                    data-interaction-id="m-detail-register"
                    onClick={handlePrimaryRegister}
                  >
                    立即报名/购票
                  </Button>
                )}
              </div>
            </aside>
          </div>
        </div>

        <ModalDialog
          open={authDialogOpen}
          onClose={() => setAuthDialogOpen(false)}
          title="需完成学生身份认证"
          footer={
            <>
              <Button variant="secondary" autoFocus onClick={() => setAuthDialogOpen(false)}>
                暂不认证
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setAuthDialogOpen(false);
                  navigate(getRouteByPageId('m-auth-verify'));
                }}
              >
                前往身份认证
              </Button>
            </>
          }
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
            <ShieldAlert size={22} strokeWidth={1.75} color="var(--color-brand-accent)" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <p>
                当前账号 <strong>{currentUser.name}</strong> 尚未通过校园身份审核，按平台规则拦截报名/候补写入。
              </p>
              <p className="xj-caption">
                上传学生证或学信网截图并由管理员审核通过后，即可立即解锁全部活动报名与电子票生成。
              </p>
            </div>
          </div>
        </ModalDialog>

        <PopoverPanel id="detail-share-popover" title="分享校园活动">
          <p className="xj-caption">选择分享渠道，或生成活动邀请海报：</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
            {['微信好友', '朋友圈', 'QQ 空间', '生成海报卡片'].map((channel) => (
              <Button
                key={channel}
                variant="secondary"
                size="sm"
                popoverTarget="detail-share-popover"
                popoverTargetAction="hide"
                onClick={() => setToastMsg(`已生成「${channel}」分享口令`)}
              >
                {channel}
              </Button>
            ))}
          </div>
        </PopoverPanel>

        <Toast id="detail-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
