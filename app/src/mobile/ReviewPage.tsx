import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  MessageSquareReply,
  Share2,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { PopoverPanel } from '../components/primitives/PopoverPanel';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpKey, rpState, rpToggle } from '../components/rp';

type ReviewTab = 'submit-review' | 'highlight-album';

const PRESET_TAGS = ['舞美震撼', '组织有序', '出片率高', '干货满满', '签到顺畅', '氛围拉满'];

const PRESET_PHOTOS = [
  { src: '/assets/covers/cover-ai-talk.jpg', caption: '技术讲座主会场与互动瞬间' },
  { src: '/assets/covers/cover-photo.jpg', caption: '银杏外拍与胶片实景创作' },
  { src: '/assets/covers/cover-singer.jpg', caption: '十佳舞台灯光与荧光应援' },
  { src: '/assets/covers/cover-marathon.jpg', caption: '荧光夜跑方阵与完赛打卡' },
];

export function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const activities = usePlatformStore((s) => s.activities);
  const tickets = usePlatformStore((s) => s.tickets);
  const reviews = usePlatformStore((s) => s.reviews);
  const pointsRules = usePlatformStore((s) => s.pointsRules);
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const submitReview = usePlatformStore((s) => s.submitReview);
  const replyReview = usePlatformStore((s) => s.replyReview);

  const activity = activities.find((a) => a.id === id) ?? activities.find((a) => a.id === 'act-photo') ?? activities[0];
  const activityReviews = useMemo(
    () => reviews.filter((r) => r.activityId === activity.id),
    [reviews, activity.id],
  );

  const hasCheckedIn = tickets.some(
    (t) => t.activityId === activity.id && t.userId === currentUser.id && t.status === 'checked_in',
  );
  const hasReviewed = activityReviews.some((r) => r.userId === currentUser.id);
  const canReplyAsOrganizer =
    currentUser.id === activity.organizerId || currentUser.role === 'admin';

  const [tab, setTab] = useState<ReviewTab>('submit-review');
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(['干货满满', '组织有序']);
  const [comment, setComment] = useState('');
  const [selectedPhotoSrcs, setSelectedPhotoSrcs] = useState<string[]>([PRESET_PHOTOS[0].src]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; code?: string; message: string } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const avgRating =
    activityReviews.length > 0
      ? (
          activityReviews.reduce((sum, r) => sum + r.rating, 0) / activityReviews.length
        ).toFixed(1)
      : '5.0';

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const togglePhoto = (src: string) => {
    setSelectedPhotoSrcs((prev) =>
      prev.includes(src) ? prev.filter((s) => s !== src) : [...prev, src],
    );
  };

  const handleSubmitReview = () => {
    const photos = PRESET_PHOTOS.filter((p) => selectedPhotoSrcs.includes(p.src));
    const res = submitReview({
      activityId: activity.id,
      rating,
      tags: selectedTags,
      comment: comment.trim() || '活动组织有序，现场签到顺畅且体验很棒！',
      photos,
    });
    setFeedback({ ok: res.ok, code: res.code, message: res.message });
    setToastMsg(res.message);
    if (!res.ok) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      setComment('');
    }
  };

  const handleReply = (reviewId: string) => {
    const draft = (replyDrafts[reviewId] || '').trim() || '感谢同学参与与反馈，欢迎下次继续参加我们的校园活动！';
    const res = replyReview(reviewId, draft);
    setToastMsg(res.message);
    if (res.ok) {
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
    }
  };

  const guardState = !hasCheckedIn
    ? 'not-checked-in'
    : hasReviewed
      ? 'already-reviewed'
      : 'eligible';

  return (
    <AppShell>
      <div className="xj-page-stack">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <Button variant="ghost" size="sm" onClick={() => navigate(`/m/activity/${activity.id}`)}>
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>返回活动详情</span>
          </Button>
          <Badge tone="gold"><span {...rpBind('rule_review', pointsRules.review)}>首评奖励 +{pointsRules.review} 青春值</span></Badge>
        </div>

        <section className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <Badge tone="blue">{activity.category}</Badge>
            <span className="xj-caption">综合评分 ★ {avgRating}<span {...rpBind('review_count', activityReviews.length)}> · {activityReviews.length} 条评价</span></span>
          </div>
          <h1 className="xj-heading-1">{activity.title} · 评价与回顾</h1>
          <p className="xj-caption">主办方：{activity.organizerName}</p>
        </section>

        {feedback ? (
          <div
            className={`xj-alert ${feedback.ok ? 'xj-alert--success' : 'xj-alert--danger'}`}
            data-review-error={feedback.ok ? undefined : feedback.code}
            data-review-result={feedback.ok ? 'first-success' : 'rejected'}
          >
            {feedback.ok ? <CheckCircle2 size={18} strokeWidth={1.75} /> : <ShieldAlert size={18} strokeWidth={1.75} />}
            <span>{feedback.message}</span>
          </div>
        ) : null}

        <div className="xj-tab-bar" role="tablist" aria-label="评价与回顾相册切换">
          <button
            type="button"
            role="tab"
            className="xj-tab"
            aria-selected={tab === 'submit-review'}
            data-review-tab="submit-review"
            onClick={() => setTab('submit-review')}
          >
            活动评价
          </button>
          <button
            type="button"
            role="tab"
            className="xj-tab"
            aria-selected={tab === 'highlight-album'}
            data-review-tab="highlight-album"
            onClick={() => setTab('highlight-album')}
          >
            精彩回顾相册
          </button>
        </div>

        {tab === 'submit-review' ? (
          <div className="xj-page-stack" role="tabpanel" aria-label="双向评价表单与记录">
            <section
              className="xj-card"
              style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
              data-review-guard={guardState}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <h2 className="xj-heading-2">发表参与评价</h2>
                {guardState === 'eligible' ? (
                  <Badge tone="success">已签到 · 可领 +{pointsRules.review} 青春值</Badge>
                ) : guardState === 'already-reviewed' ? (
                  <Badge tone="warning">已完成首评</Badge>
                ) : (
                  <Badge tone="danger">签到后可评价</Badge>
                )}
              </div>

              <div className="xj-field">
                <span className="xj-field__label">整体评分</span>
                <div className="xj-star-row" role="group" aria-label="星级评分">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      className="xj-star-btn"
                      aria-pressed={rating >= star}
                      aria-label={`${star} 星`}
                      {...rpState(`review_star_${star}`, rating >= star ? 1 : 0)}
                      onClick={() => setRating(star)}
                    >
                      <Star size={18} strokeWidth={1.75} fill={rating >= star ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="xj-field">
                <span className="xj-field__label">印象标签</span>
                <div className="xj-tag-grid">
                  {PRESET_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="xj-pill"
                      aria-pressed={selectedTags.includes(tag)}
                      {...rpToggle(`review_tag_${PRESET_TAGS.indexOf(tag) + 1}`, selectedTags.includes(tag))}
                      onClick={() => toggleTag(tag)}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>

              <label className="xj-field">
                <span className="xj-field__label">评价正文</span>
                <textarea
                  className="xj-textarea"
                  placeholder="分享你的现场参与体验、对主办方的建议或亮点瞬间…"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  data-review-input="comment"
                />
              </label>

              <div className="xj-field">
                <span className="xj-field__label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Camera size={15} strokeWidth={1.75} /> 选择现场照片
                </span>
                <div className="xj-cover-picker">
                  {PRESET_PHOTOS.map((photo) => (
                    <button
                      key={photo.src}
                      type="button"
                      className="xj-cover-option"
                      aria-pressed={selectedPhotoSrcs.includes(photo.src)}
                      {...rpToggle(`review_photo_${PRESET_PHOTOS.indexOf(photo) + 1}`, selectedPhotoSrcs.includes(photo.src))}
                      onClick={() => togglePhoto(photo.src)}
                    >
                      <img src={photo.src} alt={photo.caption} />
                    </button>
                  ))}
                </div>
              </div>

              <Button
                variant="primary"
                primaryAction
                data-interaction-id="m-rev-submit"
                onClick={handleSubmitReview}
              >
                {guardState === 'eligible'
                  ? `提交首评并领取 +${pointsRules.review} 青春值`
                  : guardState === 'already-reviewed'
                    ? '已评价，不可重复提交'
                    : '签到后才可评价'}
              </Button>
            </section>

            <section className="xj-page-stack" aria-label="参与者评价与组织者回复">
              <h2 className="xj-heading-2">同学评价与主办方回复</h2>
              {activityReviews.length === 0 ? (
                <div className="xj-card" style={{ padding: '20px', textAlign: 'center' }}>
                  <p className="xj-caption">暂无评价记录，完成现场核销签到后即可发布首条评价。</p>
                </div>
              ) : (
                activityReviews.map((rev) => (
                  <article key={rev.id} className="xj-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <strong className="xj-heading-3">{rev.userName}</strong>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Badge tone="gold">{rev.rating} 星</Badge>
                        <Badge tone="success">首评 +{rev.pointsAwarded} 青春值</Badge>
                      </div>
                    </div>
                    <p {...rpBind('review_text', rev.comment)}>{rev.comment}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {rev.tags.map((tag) => (
                        <Badge key={tag} tone="neutral">#{tag}</Badge>
                      ))}
                    </div>
                    {rev.photos.length > 0 ? (
                      <div className="xj-album-grid">
                        {rev.photos.map((photo, idx) => (
                          <figure key={`${rev.id}-${idx}`} className="xj-album-item">
                            <img src={photo.src} alt={photo.caption} />
                            <figcaption style={{ padding: '6px 8px' }} className="xj-micro">
                              {photo.caption}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    ) : null}

                    <div {...rpState(`reply_${rpKey(rev.id)}`, rev.organizerReply ? 1 : 0)}>
                    {rev.organizerReply ? (
                      <div className="xj-reply-box" data-review-reply={rev.id}>
                        <strong className="xj-caption" style={{ color: 'var(--color-brand-primary)' }}>
                          {rev.organizerReplyAuthor ?? activity.organizerName} 回复：
                        </strong>
                        <p className="xj-caption" {...rpBind('reply_text', rev.organizerReply)} style={{ color: 'var(--color-text-primary)' }}>
                          {rev.organizerReply}
                        </p>
                      </div>
                    ) : canReplyAsOrganizer ? (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingBlockStart: '6px' }}>
                        <input
                          type="text"
                          className="xj-input"
                          style={{ flex: '1 1 200px' }}
                          placeholder="回复这位同学…"
                          value={replyDrafts[rev.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          data-reply-input={rev.id}
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          data-interaction-id="m-rev-org-reply"
                          onClick={() => handleReply(rev.id)}
                        >
                          <MessageSquareReply size={15} strokeWidth={1.75} />
                          <span>回复参与者</span>
                        </Button>
                      </div>
                    ) : null}
                    </div>
                  </article>
                ))
              )}
            </section>
          </div>
        ) : (
          <section className="xj-page-stack" role="tabpanel" aria-label="自动生成的精彩回顾相册">
            <div
              className="xj-card"
              style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
              data-album-photo-count={activity.highlightPhotos.length}
              data-album-tag-count={activity.reviewTags.length}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={18} strokeWidth={1.75} color="var(--color-brand-primary)" />
                  <h2 className="xj-heading-2">精彩回顾</h2>
                </div>
                <button
                  type="button"
                  className="xj-btn xj-btn--secondary xj-btn--sm"
                  popoverTarget="review-album-share-popover"
                  data-interaction-id="m-rev-album-share"
                >
                  <Share2 size={15} strokeWidth={1.75} />
                  <span>分享回顾相册</span>
                </button>
              </div>

              <p className="xj-caption">
                汇集往届现场与同学评价照片，共 {activity.highlightPhotos.length} 张图片、{activity.reviewTags.length} 个高频标签。
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {activity.reviewTags.map((tag) => (
                  <Badge key={tag} tone="blue">#{tag}</Badge>
                ))}
              </div>

              {activity.highlightPhotos.length === 0 ? (
                <p className="xj-caption">暂无回顾照片，欢迎成为首位签到并评价的参与者！</p>
              ) : (
                <div className="xj-album-grid">
                  {activity.highlightPhotos.map((photo) => (
                    <figure key={photo.id} className="xj-album-item" data-widget-type="card">
                      <img src={photo.src} alt={photo.caption} />
                      <figcaption style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span className="xj-caption" style={{ color: 'var(--color-text-primary)' }}>
                          {photo.caption}
                        </span>
                        <span className="xj-micro">供图：{photo.author}</span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        <PopoverPanel id="review-album-share-popover" title="分享精彩回顾相册">
          <p className="xj-caption">将「{activity.title}」精彩回顾相册与高频评价标签分享给校园好友：</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
            {['微信好友', '朋友圈', '生成回忆海报', '复制相册口令'].map((channel) => (
              <Button
                key={channel}
                variant="secondary"
                size="sm"
                popoverTarget="review-album-share-popover"
                popoverTargetAction="hide"
                onClick={() => setToastMsg(`已通过「${channel}」分享精彩回顾相册`)}
              >
                {channel}
              </Button>
            ))}
          </div>
        </PopoverPanel>

        <Toast id="review-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
