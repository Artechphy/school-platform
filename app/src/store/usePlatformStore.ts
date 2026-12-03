import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { flows } from '../specs';
import {
  assertActivityTransition,
  assertTicketTransition,
  canUserPurchaseTier,
  isActivityFull,
  sortWaitlistEntries,
} from './domain';
import { createSeedState, type PlatformSeedState } from './seed';
import type {
  Activity,
  AnnouncementItem,
  ChatMessage,
  ChatThread,
  ComplaintStatus,
  CreditLedgerEntry,
  HighlightPhoto,
  PointsLedgerEntry,
  PointsRules,
  RedemptionRecord,
  RefundRecord,
  ReviewItem,
  ReviewPhoto,
  Ticket,
  TicketStatus,
  TicketTier,
  User,
  WaitlistEntry,
} from './types';

export type ActionResult<T extends object = Record<string, unknown>> = {
  ok: boolean;
  message: string;
  code?: string;
} & Partial<T>;

export interface CreateActivityInput {
  title: string;
  category: string;
  cover: string;
  summary: string;
  description: string;
  startTime: string;
  endTime: string;
  locationType: Activity['locationType'];
  location: string;
  signupMode: Activity['signupMode'];
  tiers: Array<Omit<TicketTier, 'id'> & { id?: string }>;
}

interface PlatformStore extends PlatformSeedState {
  switchPersona: (userId: string) => void;
  getCurrentUser: () => User;
  loginWithSms: (phone: string, code: string) => ActionResult<{ userId: string }>;
  loginWithOAuth: (provider: 'wechat' | 'qq', targetUserId?: string) => ActionResult<{ userId: string }>;
  submitVerification: (input: {
    targetRole: 'student' | 'organizer';
    realName: string;
    idNumber: string;
    department: string;
    proofAsset: string;
  }) => ActionResult;
  updateUserInterests: (interests: string[]) => ActionResult;
  approveUserVerification: (userId: string) => ActionResult;
  rejectUserVerification: (userId: string, reason: string) => ActionResult;
  setUserBanned: (userId: string, banned: boolean, reason?: string) => ActionResult;
  toggleFavorite: (activityId: string) => ActionResult;
  joinWaitlist: (activityId: string, tierId: string) => ActionResult;
  createActivity: (
    input: CreateActivityInput,
    mode: 'draft' | 'pending_review',
  ) => ActionResult<{ activityId: string }>;
  submitActivityForReview: (activityId: string) => ActionResult;
  toggleActivityShelf: (activityId: string) => ActionResult;
  cancelActivity: (activityId: string, reason: string) => ActionResult;
  approveActivity: (activityId: string) => ActionResult;
  rejectActivity: (activityId: string, reason: string) => ActionResult;
  forceCancelActivity: (activityId: string, reason: string) => ActionResult;
  purchaseTicket: (input: {
    activityId: string;
    tierId: string;
    couponId?: string | null;
    paymentMethod?: 'wechat' | 'alipay';
    paymentConfirmed?: boolean;
  }) => ActionResult<{ ticketId: string; qrCode: string; status: TicketStatus }>;
  refundTicket: (ticketId: string) => ActionResult<{
    promotedUserId?: string;
    promotedTicketId?: string;
    promotedQrCode?: string;
    refundId?: string;
  }>;
  cancelWaitlist: (entryId: string) => ActionResult;
  reviewPendingTicket: (ticketId: string, approve: boolean) => ActionResult;
  checkInTicket: (
    activityId: string,
    rawCode: string,
  ) => ActionResult<{ ticketId: string; pointsAwarded: number; holderName: string }>;
  settleActivityNoShow: (activityId: string) => ActionResult<{ noShowCount: number }>;
  redeemPointsItem: (itemId: string) => ActionResult<{ redemptionId?: string; couponId?: string }>;
  updatePointsRules: (rules: PointsRules) => ActionResult;
  reviewRedemption: (redemptionId: string, approve: boolean, rejectReason?: string) => ActionResult;
  resolveAbnormalRefund: (refundId: string, approve: boolean) => ActionResult<{ promotedUserId?: string }>;
  resolveComplaint: (
    complaintId: string,
    status: Extract<ComplaintStatus, 'resolved' | 'rejected'>,
    resolution: string,
  ) => ActionResult;
  markNotificationRead: (notificationId: string) => ActionResult;
  markAllNotificationsRead: (scope?: 'business' | 'announcement' | 'chats' | 'all') => ActionResult;
  ensureChatThread: (activityId: string) => ActionResult<{ threadId: string }>;
  sendChatMessage: (threadId: string, content: string) => ActionResult<{ messageId: string }>;
  markThreadRead: (threadId: string) => ActionResult;
  submitReview: (input: {
    activityId: string;
    rating: number;
    tags: string[];
    comment: string;
    photos: ReviewPhoto[];
  }) => ActionResult<{ reviewId?: string; pointsAwarded: number }>;
  replyReview: (reviewId: string, replyText: string) => ActionResult;
  publishAnnouncement: (input: {
    title: string;
    content: string;
    level: AnnouncementItem['level'];
  }) => ActionResult<{ announcementId: string; notifiedCount: number }>;
  archiveAnnouncement: (announcementId: string) => ActionResult;
  resetSeed: () => void;
}

function getUserById(users: User[], userId: string): User {
  const user = users.find((u) => u.id === userId);
  if (!user) {
    throw new Error(`Unknown persona id: ${userId}`);
  }
  return user;
}

function getActivityById(activities: Activity[], activityId: string): Activity {
  const activity = activities.find((a) => a.id === activityId);
  if (!activity) {
    throw new Error(`Unknown activity id: ${activityId}`);
  }
  return activity;
}

function computeExpiryIso(validityDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + validityDays);
  return d.toISOString();
}

function promoteWaitlistForSeat(
  state: PlatformSeedState,
  activity: Activity,
  tierId: string,
  now: string,
  tickets: Ticket[],
  waitlist: WaitlistEntry[],
): {
  tickets: Ticket[];
  waitlist: WaitlistEntry[];
  promotedUserId?: string;
  promotedTicketId?: string;
  promotedQrCode?: string;
  promotedUserName?: string;
} {
  if (!flows.waitlist_policy.auto_promote_on_refund) {
    return { tickets, waitlist };
  }
  const promoteCount = flows.waitlist_policy.promote_count_per_release;
  if (promoteCount <= 0) {
    return { tickets, waitlist };
  }

  const candidates = waitlist
    .filter((w) => w.activityId === activity.id && w.tierId === tierId && w.status === 'waitlisted')
    .filter((w) => {
      const candidateUser = state.users.find((u) => u.id === w.userId);
      return candidateUser && !candidateUser.banned && candidateUser.verified;
    })
    .map((w) => {
      const candidateUser = state.users.find((u) => u.id === w.userId)!;
      return { ...w, creditScore: candidateUser.creditScore };
    });

  if (candidates.length === 0) {
    return { tickets, waitlist };
  }

  const [winner] = sortWaitlistEntries(candidates);
  if (!winner) {
    return { tickets, waitlist };
  }

  assertTicketTransition('waitlisted', 'active');
  const seq = tickets.length + 1;
  const codePrefix =
    activity.id
      .replace(/^act-/, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6) || 'ACT';
  const promotedTicketId = `tkt-wl-${Date.now()}-${seq}`;
  const promotedQrCode = `XJ-WL-${codePrefix}-${String(seq).padStart(3, '0')}`;
  const winnerUser = state.users.find((u) => u.id === winner.userId);

  const nextWaitlist = waitlist.map((w) =>
    w.id === winner.id ? { ...w, status: 'promoted' as const, creditScore: winner.creditScore } : w,
  );
  const promotedTicket: Ticket = {
    id: promotedTicketId,
    activityId: activity.id,
    tierId,
    userId: winner.userId,
    status: 'active',
    qrCode: promotedQrCode,
    paidAmount: 0,
    createdAt: now,
  };

  return {
    tickets: [promotedTicket, ...tickets],
    waitlist: nextWaitlist,
    promotedUserId: winner.userId,
    promotedTicketId,
    promotedQrCode,
    promotedUserName: winnerUser?.name ?? winner.userId,
  };
}

export const usePlatformStore = create<PlatformStore>()(
  persist(
    (set, get) => ({
      ...createSeedState(),

      switchPersona: (userId) => {
        const user = getUserById(get().users, userId);
        set({ currentUserId: user.id });
      },

      getCurrentUser: () => getUserById(get().users, get().currentUserId),

      loginWithSms: (phone, code) => {
        const cleanPhone = phone.trim();
        const cleanCode = code.trim();
        if (!/^1\d{10}$/.test(cleanPhone)) {
          return { ok: false, code: 'INVALID_PHONE', message: '请输入有效的 11 位校园绑定手机号。' };
        }
        if (!/^\d{4,6}$/.test(cleanCode)) {
          return { ok: false, code: 'INVALID_CODE', message: '请输入 4-6 位数字验证码（演示码 884826）。' };
        }
        if (cleanPhone === '13800009999') {
          return {
            ok: false,
            code: 'BANNED',
            message: '该账号因违反平台规范已被管理员封禁，禁止登录（原因：历史刷票违规）。',
          };
        }
        const state = get();
        const matched = state.users.find((u) => u.phone === cleanPhone);
        if (!matched) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到该手机号对应的校园账号，请先选择演示账号或联系管理员。' };
        }
        if (matched.banned) {
          return {
            ok: false,
            code: 'BANNED',
            message: `账号「${matched.name}」已被封禁，禁止登录（原因：${matched.banReason ?? '违反校园活动平台规范'}）。`,
          };
        }
        set({ currentUserId: matched.id });
        return { ok: true, userId: matched.id, message: `欢迎回来，${matched.name}` };
      },

      loginWithOAuth: (provider, targetUserId) => {
        const state = get();
        const uid = targetUserId ?? (provider === 'wechat' ? 'u-student-a' : 'u-student-unverified');
        const user = getUserById(state.users, uid);
        if (user.banned) {
          return {
            ok: false,
            code: 'BANNED',
            message: `账号「${user.name}」已被封禁，禁止快捷登录（原因：${user.banReason ?? '违反平台规范'}）。`,
          };
        }
        set({ currentUserId: user.id });
        return {
          ok: true,
          userId: user.id,
          message: `已通过${provider === 'wechat' ? '微信' : 'QQ'}快捷登录为「${user.name}」`,
        };
      },

      submitVerification: (input) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止提交认证申请。' };
        }
        if (user.verified) {
          return { ok: false, code: 'ALREADY_VERIFIED', message: '当前账号已完成认证，无需重复提交。' };
        }
        if (!input.realName.trim() || !input.idNumber.trim() || !input.department.trim() || !input.proofAsset) {
          return { ok: false, code: 'INVALID_FORM', message: '请完整填写姓名/组织名称、证件号、院系/挂靠单位并上传模拟凭证。' };
        }

        const now = new Date().toISOString();
        set({
          users: state.users.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  role: input.targetRole,
                  verificationStatus: 'pending',
                  verificationSubmission: {
                    targetRole: input.targetRole,
                    realName: input.realName.trim(),
                    idNumber: input.idNumber.trim(),
                    department: input.department.trim(),
                    proofAsset: input.proofAsset,
                    submittedAt: now,
                  },
                }
              : u,
          ),
          notifications: [
            {
              id: `ntf-vsub-${Date.now()}`,
              userId: user.id,
              category: 'business',
              title: '认证材料已提交',
              content: '你的校园身份/组织资质认证已提交，等待管理员在后台审核。',
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: '认证申请已提交，当前处于「审核中」状态' };
      },

      updateUserInterests: (interests) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，无法保存兴趣标签。' };
        }
        const unique = Array.from(new Set(interests.map((tag) => tag.trim()).filter(Boolean)));
        set({
          users: state.users.map((u) => (u.id === user.id ? { ...u, interests: unique } : u)),
        });
        return { ok: true, message: `已保存 ${unique.length} 个兴趣标签，首页推荐已同步更新` };
      },

      approveUserVerification: (userId) => {
        const state = get();
        const target = getUserById(state.users, userId);
        const now = new Date().toISOString();
        set({
          users: state.users.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  verified: true,
                  verificationStatus: 'verified',
                  verificationSubmission: u.verificationSubmission
                    ? { ...u.verificationSubmission, rejectReason: undefined }
                    : undefined,
                }
              : u,
          ),
          notifications: [
            {
              id: `ntf-uapp-${Date.now()}`,
              userId,
              category: 'business',
              title: '身份认证已通过',
              content: `「${target.name}」身份/资质审核已通过，现已解锁活动报名、购票与发布权限。`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: `已通过「${target.name}」的认证审核，移动端权限即时解锁` };
      },

      rejectUserVerification: (userId, reason) => {
        const cleanReason = reason.trim();
        if (!cleanReason) {
          return { ok: false, code: 'REASON_REQUIRED', message: '驳回认证时必须填写明确原因。' };
        }
        const state = get();
        const target = getUserById(state.users, userId);
        const now = new Date().toISOString();
        set({
          users: state.users.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  verified: false,
                  verificationStatus: 'rejected',
                  verificationSubmission: u.verificationSubmission
                    ? { ...u.verificationSubmission, rejectReason: cleanReason }
                    : undefined,
                }
              : u,
          ),
          notifications: [
            {
              id: `ntf-urej-${Date.now()}`,
              userId,
              category: 'business',
              title: '身份认证未通过',
              content: `你的认证申请被驳回：${cleanReason}`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: `已驳回「${target.name}」的认证申请` };
      },

      setUserBanned: (userId, banned, reason) => {
        const state = get();
        const target = getUserById(state.users, userId);
        if (target.role === 'admin') {
          return { ok: false, code: 'CANNOT_BAN_ADMIN', message: '禁止封禁平台管理员账号。' };
        }
        const cleanReason = banned ? reason?.trim() || '违反校园活动平台规范' : undefined;
        const now = new Date().toISOString();
        set({
          users: state.users.map((u) =>
            u.id === userId ? { ...u, banned, banReason: cleanReason } : u,
          ),
          notifications: [
            {
              id: `ntf-ban-${Date.now()}`,
              userId,
              category: 'business',
              title: banned ? '账号封禁通知' : '账号解封通知',
              content: banned
                ? `账号「${target.name}」已被管理员封禁（原因：${cleanReason}），写操作与登录权限已冻结。`
                : `账号「${target.name}」已解除封禁，恢复正常平台使用权限。`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });
        return {
          ok: true,
          message: banned ? `已封禁「${target.name}」，移动端写入口已即时拦截` : `已解封「${target.name}」`,
        };
      },

      toggleFavorite: (activityId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止执行写操作。' };
        }
        getActivityById(state.activities, activityId);
        const existing = state.favoritesByUser[user.id] ?? [];
        const exists = existing.includes(activityId);
        const nextFavorites = exists
          ? existing.filter((id) => id !== activityId)
          : [...existing, activityId];
        set({
          favoritesByUser: {
            ...state.favoritesByUser,
            [user.id]: nextFavorites,
          },
        });
        return {
          ok: true,
          message: exists ? '已取消收藏该活动' : '已收藏到个人中心',
        };
      },

      joinWaitlist: (activityId, tierId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，无法加入候补队列。' };
        }
        if (!user.verified) {
          return { ok: false, code: 'UNVERIFIED', message: '未完成学生身份认证，请先前往身份认证。' };
        }
        const activity = getActivityById(state.activities, activityId);
        if (!isActivityFull(activity, state.tickets)) {
          return { ok: false, message: '当前尚有余票，可直接报名无需候补。' };
        }
        const alreadyQueued = state.waitlist.some(
          (w) =>
            w.activityId === activityId &&
            w.userId === user.id &&
            w.status === 'waitlisted',
        );
        if (alreadyQueued) {
          return { ok: false, message: '你已在当前活动候补队列中。' };
        }

        const entryId = `wl-${Date.now()}-${state.waitlist.length + 1}`;
        set({
          waitlist: [
            ...state.waitlist,
            {
              id: entryId,
              activityId,
              tierId,
              userId: user.id,
              creditScore: user.creditScore,
              enqueuedAt: new Date().toISOString(),
              status: 'waitlisted',
            },
          ],
          notifications: [
            {
              id: `ntf-${Date.now()}`,
              userId: user.id,
              category: 'business',
              title: '已加入候补队列',
              content: `你已进入「${activity.title}」候补排队（当前信用分 ${user.creditScore} 分）。`,
              createdAt: new Date().toISOString(),
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: '已加入信用优先候补队列' };
      },

      createActivity: (input, mode) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止发布活动。' };
        }
        if (!user.verified) {
          return { ok: false, code: 'UNVERIFIED', message: '未通过身份/组织资质认证，禁止发布活动。' };
        }
        if (!input.title.trim() || !input.location.trim() || !input.startTime.trim()) {
          return { ok: false, code: 'INVALID_FORM', message: '请填写活动标题、开始时间与活动地点。' };
        }
        if (input.tiers.length === 0) {
          return { ok: false, code: 'INVALID_TIERS', message: '至少需要配置 1 个有效票种。' };
        }
        const invalidTier = input.tiers.find((t) => !t.name.trim() || t.quota <= 0 || t.limitPerUser < 1 || t.price < 0);
        if (invalidTier) {
          return { ok: false, code: 'INVALID_TIERS', message: '票种名称不能为空，库存须 > 0、限购须 ≥ 1、价格不能为负。' };
        }

        const seq = state.activities.length + 1;
        const activityId = `act-${Date.now()}-${seq}`;
        const normalizedTiers: TicketTier[] = input.tiers.map((t, idx) => ({
          id: t.id || `tier-${activityId}-${idx + 1}`,
          name: t.name.trim(),
          price: Number(t.price),
          quota: Math.floor(t.quota),
          limitPerUser: Math.floor(t.limitPerUser),
        }));

        const newActivity: Activity = {
          id: activityId,
          title: input.title.trim(),
          category: input.category,
          organizerId: user.id,
          organizerName: user.name,
          cover: input.cover || '/assets/covers/cover-hackathon.svg',
          summary: input.summary.trim() || `${input.title.trim()} · 欢迎报名参与`,
          description: input.description.trim() || input.summary.trim() || input.title.trim(),
          startTime: input.startTime.trim(),
          endTime: input.endTime.trim() || input.startTime.trim(),
          locationType: input.locationType,
          location: input.location.trim(),
          signupMode: input.signupMode,
          status: mode,
          heat: 120,
          tiers: normalizedTiers,
          reviewTags: [],
          highlightPhotos: [],
        };

        set({
          activities: [newActivity, ...state.activities],
          notifications: [
            {
              id: `ntf-pub-${Date.now()}`,
              userId: user.id,
              category: 'business',
              title: mode === 'draft' ? '活动草稿已保存' : '活动已提交后台审核',
              content:
                mode === 'draft'
                  ? `「${newActivity.title}」已保存为草稿，仅自己可见。`
                  : `「${newActivity.title}」已提交后台审核，管理员审过后将自动上架移动端首页。`,
              createdAt: new Date().toISOString(),
              read: false,
            },
            ...state.notifications,
          ],
        });

        return {
          ok: true,
          activityId,
          message: mode === 'draft' ? '草稿已保存（仅发布者可见）' : '已提交后台审核（未审前不出现在学生端首页）',
        };
      },

      submitActivityForReview: (activityId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止提交审核。' };
        }
        if (!user.verified) {
          return { ok: false, code: 'UNVERIFIED', message: '未完成认证，无法提交活动审核。' };
        }
        const activity = getActivityById(state.activities, activityId);
        assertActivityTransition(activity.status, 'pending_review');
        set({
          activities: state.activities.map((a) =>
            a.id === activityId ? { ...a, status: 'pending_review', rejectReason: undefined } : a,
          ),
        });
        return { ok: true, message: `「${activity.title}」已提交管理员审核` };
      },

      toggleActivityShelf: (activityId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止上下架活动。' };
        }
        const activity = getActivityById(state.activities, activityId);
        const nextStatus = activity.status === 'published' ? 'unpublished' : 'published';
        assertActivityTransition(activity.status, nextStatus);
        set({
          activities: state.activities.map((a) =>
            a.id === activityId ? { ...a, status: nextStatus } : a,
          ),
        });
        return {
          ok: true,
          message: nextStatus === 'published' ? `已重新上架「${activity.title}」` : `已下架「${activity.title}」`,
        };
      },

      cancelActivity: (activityId, reason) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止取消活动。' };
        }
        return get().forceCancelActivity(activityId, reason || '组织者主动取消活动');
      },

      approveActivity: (activityId) => {
        const state = get();
        const activity = getActivityById(state.activities, activityId);
        assertActivityTransition(activity.status, 'published');
        set({
          activities: state.activities.map((a) =>
            a.id === activityId ? { ...a, status: 'published', rejectReason: undefined } : a,
          ),
          notifications: [
            {
              id: `ntf-app-${Date.now()}`,
              userId: activity.organizerId,
              category: 'business',
              title: '活动审核已通过',
              content: `「${activity.title}」已通过管理员审核并上架移动端首页。`,
              createdAt: new Date().toISOString(),
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: `已审核通过「${activity.title}」并同步上架` };
      },

      rejectActivity: (activityId, reason) => {
        const cleanReason = reason.trim();
        if (!cleanReason) {
          return { ok: false, message: '驳回时必须填写明确理由。' };
        }
        const state = get();
        const activity = getActivityById(state.activities, activityId);
        assertActivityTransition(activity.status, 'rejected');
        set({
          activities: state.activities.map((a) =>
            a.id === activityId ? { ...a, status: 'rejected', rejectReason: cleanReason } : a,
          ),
          notifications: [
            {
              id: `ntf-rej-${Date.now()}`,
              userId: activity.organizerId,
              category: 'business',
              title: '活动审核被驳回',
              content: `「${activity.title}」未通过审核：${cleanReason}`,
              createdAt: new Date().toISOString(),
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: `已驳回「${activity.title}」` };
      },

      forceCancelActivity: (activityId, reason) => {
        const cleanReason = reason.trim() || '管理员依据平台规范取消活动';
        const state = get();
        const activity = getActivityById(state.activities, activityId);
        assertActivityTransition(activity.status, 'cancelled');

        const affectedUserIds = new Set<string>([activity.organizerId]);
        const restoredCouponIds = new Set<string>();
        const cancelRefunds: RefundRecord[] = [];
        const now = new Date().toISOString();

        const nextTickets = state.tickets.map((t) => {
          if (t.activityId !== activityId) return t;
          if (t.status === 'active') {
            assertTicketTransition(t.status, 'refunded');
            affectedUserIds.add(t.userId);
            if (t.couponId) restoredCouponIds.add(t.couponId);
            cancelRefunds.push({
              id: `ref-cancel-${Date.now()}-${cancelRefunds.length + 1}`,
              ticketId: t.id,
              activityId,
              userId: t.userId,
              amount: t.paidAmount,
              source: 'activity_cancel',
              status: 'completed',
              reason: `活动取消批量退款：${cleanReason}`,
              couponRestored: Boolean(t.couponId),
              createdAt: now,
              resolvedAt: now,
            });
            return { ...t, status: 'refunded' as TicketStatus, refundedAt: now };
          }
          if (t.status === 'pending_approval' || t.status === 'waitlisted') {
            assertTicketTransition(t.status, 'cancelled');
            affectedUserIds.add(t.userId);
            return { ...t, status: 'cancelled' as TicketStatus };
          }
          return t;
        });

        const nextWaitlist = state.waitlist.map((w) => {
          if (w.activityId !== activityId || w.status !== 'waitlisted') return w;
          affectedUserIds.add(w.userId);
          return { ...w, status: 'cancelled' as const };
        });

        const nextCoupons = state.coupons.map((c) =>
          restoredCouponIds.has(c.id) ? { ...c, used: false, usedByTicketId: undefined } : c,
        );

        const cancelNotifs = Array.from(affectedUserIds).map((uid, idx) => ({
          id: `ntf-cancel-${Date.now()}-${idx}`,
          userId: uid,
          category: 'business' as const,
          title: '活动已取消与批量退款通知',
          content: `「${activity.title}」已取消（${cleanReason}），有效票券已自动退票退款。`,
          createdAt: now,
          read: false,
        }));

        set({
          activities: state.activities.map((a) =>
            a.id === activityId ? { ...a, status: 'cancelled', cancelReason: cleanReason } : a,
          ),
          tickets: nextTickets,
          waitlist: nextWaitlist,
          coupons: nextCoupons,
          refunds: [...cancelRefunds, ...state.refunds],
          notifications: [...cancelNotifs, ...state.notifications],
        });

        return {
          ok: true,
          message: `已取消「${activity.title}」并同步结算 ${cancelRefunds.length} 笔退票退款流水`,
        };
      },

      purchaseTicket: ({ activityId, tierId, couponId, paymentMethod = 'wechat', paymentConfirmed = false }) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        const activity = getActivityById(state.activities, activityId);
        const tier = activity.tiers.find((t) => t.id === tierId);
        if (!tier) {
          return { ok: false, code: 'UNKNOWN_TIER', message: '所选票种不存在。' };
        }

        const guard = canUserPurchaseTier(user, activity, tier, state.tickets);
        if (!guard.ok) {
          return guard;
        }

        let appliedCoupon = null;
        if (couponId) {
          appliedCoupon = state.coupons.find(
            (c) => c.id === couponId && c.userId === user.id && !c.used,
          );
          if (!appliedCoupon) {
            return { ok: false, code: 'INVALID_COUPON', message: '所选优惠券不可用或已被使用。' };
          }
        }

        const discount = appliedCoupon ? Math.min(tier.price, appliedCoupon.discount) : 0;
        const finalPrice = Math.max(0, tier.price - discount);
        if (finalPrice > 0 && !paymentConfirmed) {
          return {
            ok: false,
            code: 'PAYMENT_REQUIRED',
            message: '付费票种需在模拟支付确认后才可生成电子票。',
          };
        }

        const seq = state.tickets.length + 1;
        const ticketId = `tkt-${Date.now()}-${seq}`;
        const codePrefix = activity.id.replace(/^act-/, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'ACT';
        const qrCode = `XJ-${codePrefix}-${String(seq).padStart(3, '0')}`;
        const status: TicketStatus = activity.signupMode === 'approval' ? 'pending_approval' : 'active';
        const now = new Date().toISOString();

        const newTicket = {
          id: ticketId,
          activityId: activity.id,
          tierId: tier.id,
          userId: user.id,
          status,
          qrCode,
          paidAmount: finalPrice,
          createdAt: now,
          couponId: appliedCoupon?.id,
          discountAmount: discount,
        };

        set({
          tickets: [newTicket, ...state.tickets],
          coupons: appliedCoupon
            ? state.coupons.map((c) =>
                c.id === appliedCoupon.id ? { ...c, used: true, usedByTicketId: ticketId } : c,
              )
            : state.coupons,
          notifications: [
            {
              id: `ntf-tkt-${Date.now()}`,
              userId: user.id,
              category: 'business',
              title: status === 'pending_approval' ? '报名申请已提交' : '报名成功 · 电子票已生成',
              content:
                status === 'pending_approval'
                  ? `你已申请「${activity.title} · ${tier.name}」，等待组织者审批通过后激活电子票。`
                  : `你已成功取得「${activity.title} · ${tier.name}」电子票（${paymentMethod === 'alipay' ? '支付宝' : '微信'}实付 ¥${finalPrice}），核销码 ${qrCode}。`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });

        return {
          ok: true,
          ticketId,
          qrCode,
          status,
          message:
            status === 'pending_approval'
              ? '报名已提交，等待组织者审批'
              : `出票成功！电子票码 ${qrCode}`,
        };
      },

      refundTicket: (ticketId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止执行退票操作。' };
        }
        const ticket = state.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到指定电子票记录。' };
        }
        if (ticket.status !== 'active') {
          return {
            ok: false,
            code: 'TERMINAL_OR_INVALID',
            message: `当前票券状态为「${ticket.status}」，互斥终态或非待核销票券不可退票。`,
          };
        }

        assertTicketTransition(ticket.status, 'refunded');
        const activity = getActivityById(state.activities, ticket.activityId);
        const now = new Date().toISOString();

        const refundedTickets = state.tickets.map((t) =>
          t.id === ticketId ? { ...t, status: 'refunded' as TicketStatus, refundedAt: now } : t,
        );

        const promotion = promoteWaitlistForSeat(
          state,
          activity,
          ticket.tierId,
          now,
          refundedTickets,
          state.waitlist,
        );

        const refundId = `ref-${Date.now()}-${state.refunds.length + 1}`;
        const newRefund: RefundRecord = {
          id: refundId,
          ticketId: ticket.id,
          activityId: activity.id,
          userId: ticket.userId,
          amount: ticket.paidAmount,
          source: 'user_refund',
          status: 'completed',
          reason: '用户主动退票退款并释放名额',
          couponRestored: Boolean(ticket.couponId),
          createdAt: now,
          resolvedAt: now,
        };

        const newNotifications = [
          {
            id: `ntf-ref-${Date.now()}`,
            userId: ticket.userId,
            category: 'business' as const,
            title: '退票退款成功',
            content: `「${activity.title}」电子票（${ticket.qrCode}）已完成退票退款，实付 ¥${ticket.paidAmount} 及已用优惠券已返还。`,
            createdAt: now,
            read: false,
          },
        ];

        if (promotion.promotedUserId && promotion.promotedQrCode) {
          newNotifications.unshift({
            id: `ntf-wl-${Date.now()}-1`,
            userId: promotion.promotedUserId,
            category: 'business' as const,
            title: '候补自动递补成功 · 电子票已生成',
            content: `「${activity.title}」因原持票人退票释放名额，系统已按信用优先为你自动递补生成电子票（核销码 ${promotion.promotedQrCode}）。`,
            createdAt: now,
            read: false,
          });
        }

        set({
          tickets: promotion.tickets,
          waitlist: promotion.waitlist,
          refunds: [newRefund, ...state.refunds],
          coupons: ticket.couponId
            ? state.coupons.map((c) =>
                c.id === ticket.couponId ? { ...c, used: false, usedByTicketId: undefined } : c,
              )
            : state.coupons,
          notifications: [...newNotifications, ...state.notifications],
        });

        return {
          ok: true,
          refundId,
          promotedUserId: promotion.promotedUserId,
          promotedTicketId: promotion.promotedTicketId,
          promotedQrCode: promotion.promotedQrCode,
          message: promotion.promotedUserId
            ? `退票退款成功，已按信用优先自动递补「${promotion.promotedUserName}」（票码 ${promotion.promotedQrCode}）`
            : '退票退款成功，实付款与优惠券已返还（名额已释放）',
        };
      },

      cancelWaitlist: (entryId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止取消候补。' };
        }
        const entry = state.waitlist.find((w) => w.id === entryId);
        if (!entry || entry.status !== 'waitlisted') {
          return { ok: false, message: '该候补记录不存在或已取消。' };
        }
        const activity = getActivityById(state.activities, entry.activityId);
        set({
          waitlist: state.waitlist.map((w) =>
            w.id === entryId ? { ...w, status: 'cancelled' } : w,
          ),
          notifications: [
            {
              id: `ntf-cwl-${Date.now()}`,
              userId: entry.userId,
              category: 'business',
              title: '已取消候补排队',
              content: `你已主动退出「${activity.title}」候补队列。`,
              createdAt: new Date().toISOString(),
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: '已退出候补排队' };
      },

      reviewPendingTicket: (ticketId, approve) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止审批报名。' };
        }
        const ticket = state.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到待审批报名记录。' };
        }
        const nextStatus: TicketStatus = approve ? 'active' : 'cancelled';
        assertTicketTransition(ticket.status, nextStatus);
        const activity = getActivityById(state.activities, ticket.activityId);

        set({
          tickets: state.tickets.map((t) =>
            t.id === ticketId ? { ...t, status: nextStatus } : t,
          ),
          notifications: [
            {
              id: `ntf-tapp-${Date.now()}`,
              userId: ticket.userId,
              category: 'business',
              title: approve ? '报名审核已通过' : '报名审核未通过',
              content: approve
                ? `你报名的「${activity.title}」已获组织者审批通过，电子票（${ticket.qrCode}）已生效。`
                : `你报名的「${activity.title}」未通过组织者审核，名额已释放。`,
              createdAt: new Date().toISOString(),
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: approve ? '已审批通过并激活电子票' : '已拒绝该报名申请' };
      },

      checkInTicket: (activityId, rawCode) => {
        const state = get();
        const operator = getUserById(state.users, state.currentUserId);
        if (operator.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止执行核销操作。' };
        }
        const code = rawCode.trim().toUpperCase();
        if (!code) {
          return { ok: false, code: 'EMPTY_CODE', message: '请输入或扫描 电子票核销码。' };
        }

        const ticket = state.tickets.find(
          (t) => t.activityId === activityId && t.qrCode.toUpperCase() === code,
        );
        if (!ticket) {
          return { ok: false, code: 'NOT_FOUND', message: `未在本场活动中找到核销码「${code}」。` };
        }
        if (ticket.status === 'checked_in') {
          return {
            ok: false,
            code: 'ALREADY_CHECKED_IN',
            message: `核销被拒绝：票码 ${ticket.qrCode} 已于先前完成核销，青春值与流水不重复发放。`,
          };
        }
        if (ticket.status !== 'active') {
          return {
            ok: false,
            code: 'INVALID_STATUS',
            message: `票券当前状态为「${ticket.status}」，不可核销签到。`,
          };
        }

        assertTicketTransition('active', 'checked_in');
        const activity = getActivityById(state.activities, activityId);
        const pointsDelta = state.pointsRules.checkin;
        const creditBonus = flows.credit_policy.checkin_bonus;
        const maxScore = flows.credit_policy.max_score;
        const now = new Date().toISOString();
        const holder = state.users.find((u) => u.id === ticket.userId);
        const holderName = holder?.name ?? ticket.userId;
        const nextCreditScore = holder ? Math.min(maxScore, holder.creditScore + creditBonus) : maxScore;

        const creditEntry: CreditLedgerEntry = {
          id: `crd-${Date.now()}-${state.creditLedger.length + 1}`,
          userId: ticket.userId,
          delta: creditBonus,
          reason: `现场核销签到「${activity.title}」守约加分`,
          type: 'checkin_bonus',
          refId: ticket.id,
          createdAt: now,
        };

        set({
          tickets: state.tickets.map((t) =>
            t.id === ticket.id ? { ...t, status: 'checked_in', checkedInAt: now } : t,
          ),
          users: state.users.map((u) =>
            u.id === ticket.userId
              ? {
                  ...u,
                  youthPoints: u.youthPoints + pointsDelta,
                  creditScore: Math.min(maxScore, u.creditScore + creditBonus),
                }
              : u,
          ),
          waitlist: state.waitlist.map((w) =>
            w.userId === ticket.userId && w.status === 'waitlisted'
              ? { ...w, creditScore: nextCreditScore }
              : w,
          ),
          creditLedger: [creditEntry, ...state.creditLedger],
          pointsLedger: [
            {
              id: `pts-${Date.now()}-${state.pointsLedger.length + 1}`,
              userId: ticket.userId,
              delta: pointsDelta,
              reason: `现场核销签到「${activity.title}」`,
              type: 'checkin',
              refId: ticket.id,
              createdAt: now,
              expiresAt: computeExpiryIso(state.pointsRules.validityDays),
            },
            ...state.pointsLedger,
          ],
          notifications: [
            {
              id: `ntf-chk-${Date.now()}`,
              userId: ticket.userId,
              category: 'business',
              title: '签到核销成功 · 青春值已入账',
              content: `你已成功签到「${activity.title}」，获赠 +${pointsDelta} 青春值与 +${creditBonus} 信用分。`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });

        return {
          ok: true,
          code: 'CHECKED_IN',
          ticketId: ticket.id,
          pointsAwarded: pointsDelta,
          holderName,
          message: `核销成功：${holderName}（${ticket.qrCode}）已签到，青春值 +${pointsDelta}`,
        };
      },

      settleActivityNoShow: (activityId) => {
        const state = get();
        const operator = getUserById(state.users, state.currentUserId);
        if (operator.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止执行爽约结算。' };
        }
        const activity = getActivityById(state.activities, activityId);

        const noShowUserCounts = new Map<string, number>();
        let noShowCount = 0;

        const nextTickets = state.tickets.map((t) => {
          if (t.activityId !== activityId || t.status !== 'active') {
            return t;
          }
          assertTicketTransition('active', 'no_show');
          noShowCount += 1;
          noShowUserCounts.set(t.userId, (noShowUserCounts.get(t.userId) ?? 0) + 1);
          return { ...t, status: 'no_show' as TicketStatus };
        });

        const penalty = flows.credit_policy.no_show_penalty;
        const minScore = flows.credit_policy.min_score;
        const updatedCreditMap = new Map<string, number>();
        const nextUsers = state.users.map((u) => {
          const count = noShowUserCounts.get(u.id);
          if (!count) return u;
          const nextScore = Math.max(minScore, u.creditScore - penalty * count);
          updatedCreditMap.set(u.id, nextScore);
          return {
            ...u,
            creditScore: nextScore,
          };
        });

        const nextWaitlist = state.waitlist.map((w) => {
          if (w.status !== 'waitlisted') return w;
          const updated = updatedCreditMap.get(w.userId);
          return updated !== undefined ? { ...w, creditScore: updated } : w;
        });

        let nextActivities = state.activities;
        if (activity.status === 'published') {
          assertActivityTransition('published', 'ongoing');
          assertActivityTransition('ongoing', 'ended');
          nextActivities = state.activities.map((a) =>
            a.id === activityId ? { ...a, status: 'ended' } : a,
          );
        } else if (activity.status === 'ongoing') {
          assertActivityTransition('ongoing', 'ended');
          nextActivities = state.activities.map((a) =>
            a.id === activityId ? { ...a, status: 'ended' } : a,
          );
        }

        const now = new Date().toISOString();
        const newCreditEntries: CreditLedgerEntry[] = Array.from(noShowUserCounts.entries()).map(
          ([uid, count], idx) => ({
            id: `crd-noshow-${Date.now()}-${idx}`,
            userId: uid,
            delta: -penalty * count,
            reason: `活动「${activity.title}」已结束未核销签到（爽约 ${count} 票）`,
            type: 'no_show_penalty',
            refId: activityId,
            createdAt: now,
          }),
        );

        const noShowNotifs = Array.from(noShowUserCounts.keys()).map((uid, idx) => ({
          id: `ntf-noshow-${Date.now()}-${idx}`,
          userId: uid,
          category: 'business' as const,
          title: '活动未签到爽约扣分提醒',
          content: `「${activity.title}」已结束并结算，因未核销签到扣除信用分 ${penalty} 分（已签到用户不受影响）。`,
          createdAt: now,
          read: false,
        }));

        set({
          activities: nextActivities,
          tickets: nextTickets,
          users: nextUsers,
          waitlist: nextWaitlist,
          creditLedger: [...newCreditEntries, ...state.creditLedger],
          notifications: [...noShowNotifs, ...state.notifications],
        });

        return {
          ok: true,
          noShowCount,
          message: `已完成活动结束结算：${noShowCount} 张未签到票券记为爽约（已签到票券未受影响）`,
        };
      },

      redeemPointsItem: (itemId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止兑换青春值商品。' };
        }
        const item = flows.youth_points_defaults.redeem_catalog.find((c) => c.id === itemId);
        if (!item) {
          return { ok: false, code: 'UNKNOWN_ITEM', message: '未找到指定青春值兑换商品。' };
        }
        if (!flows.youth_points_defaults.allow_negative_balance && user.youthPoints < item.cost) {
          return {
            ok: false,
            code: 'INSUFFICIENT_POINTS',
            message: `青春值余额不足：兑换「${item.title}」需要 ${item.cost} 分，当前仅 ${user.youthPoints} 分（严禁负分兑换）。`,
          };
        }

        const now = new Date().toISOString();
        const redemptionId = `rdm-${Date.now()}-${state.redemptions.length + 1}`;
        const status: RedemptionRecord['status'] = item.requires_admin_audit ? 'pending_audit' : 'completed';

        const newRedemption: RedemptionRecord = {
          id: redemptionId,
          userId: user.id,
          itemId: item.id,
          itemType: item.type as RedemptionRecord['itemType'],
          itemTitle: item.title,
          cost: item.cost,
          status,
          createdAt: now,
        };

        let createdCouponId: string | undefined;
        let nextCoupons = state.coupons;
        if (item.type === 'coupon') {
          createdCouponId = `cpn-${Date.now()}-${state.coupons.length + 1}`;
          nextCoupons = [
            {
              id: createdCouponId,
              userId: user.id,
              title: item.title,
              discount: 'discount' in item && typeof item.discount === 'number' ? item.discount : 10,
              used: false,
              createdAt: now,
            },
            ...state.coupons,
          ];
        }

        const nextUsers = state.users.map((u) => {
          if (u.id !== user.id) return u;
          return {
            ...u,
            youthPoints: u.youthPoints - item.cost,
            priorityPassCount:
              item.type === 'priority_pass' ? (u.priorityPassCount ?? 0) + 1 : u.priorityPassCount ?? 0,
          };
        });

        set({
          users: nextUsers,
          coupons: nextCoupons,
          redemptions: [newRedemption, ...state.redemptions],
          pointsLedger: [
            {
              id: `pts-rdm-${Date.now()}-${state.pointsLedger.length + 1}`,
              userId: user.id,
              delta: -item.cost,
              reason: `兑换「${item.title}」`,
              type: 'redeem',
              refId: redemptionId,
              createdAt: now,
              expiresAt: computeExpiryIso(state.pointsRules.validityDays),
            },
            ...state.pointsLedger,
          ],
          notifications: [
            {
              id: `ntf-rdm-${Date.now()}`,
              userId: user.id,
              category: 'business',
              title: item.requires_admin_audit ? '兑换申请已提交后台审核' : '青春值兑换成功',
              content: item.requires_admin_audit
                ? `已扣除 ${item.cost} 青春值申请兑换「${item.title}」，待管理员在后台核准后发放。`
                : `已消耗 ${item.cost} 青春值成功兑换「${item.title}」，可立即使用。`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });

        return {
          ok: true,
          redemptionId,
          couponId: createdCouponId,
          message: item.requires_admin_audit
            ? `已提交「${item.title}」兑换申请，扣除 ${item.cost} 青春值，待后台审核`
            : `兑换成功：「${item.title}」已发放，消耗 ${item.cost} 青春值`,
        };
      },

      updatePointsRules: (rules) => {
        const nums = [
          rules.checkin,
          rules.review,
          rules.invite_friend,
          rules.publish_quality_activity,
          rules.validityDays,
        ];
        if (nums.some((n) => !Number.isFinite(n))) {
          return { ok: false, code: 'INVALID_RULES', message: '规则分值与有效期必须为有效数字。' };
        }
        const normalized: PointsRules = {
          checkin: Math.max(0, Math.round(rules.checkin)),
          review: Math.max(0, Math.round(rules.review)),
          invite_friend: Math.max(0, Math.round(rules.invite_friend)),
          publish_quality_activity: Math.max(0, Math.round(rules.publish_quality_activity)),
          validityDays: Math.max(1, Math.round(rules.validityDays)),
        };
        set({ pointsRules: normalized });
        return {
          ok: true,
          message: `已更新青春值规则（签到 +${normalized.checkin} · 有效期 ${normalized.validityDays} 天），移动端即时生效`,
        };
      },

      reviewRedemption: (redemptionId, approve, rejectReason) => {
        const state = get();
        const record = state.redemptions.find((r) => r.id === redemptionId);
        if (!record) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到指定兑换记录。' };
        }
        if (record.status !== 'pending_audit') {
          return { ok: false, code: 'ALREADY_REVIEWED', message: '该兑换记录已审核处理。' };
        }
        const cleanReason = rejectReason?.trim() || '库存暂不足或不符合兑换条件';
        if (!approve && !cleanReason) {
          return { ok: false, code: 'REASON_REQUIRED', message: '驳回兑换时须填写原因。' };
        }
        const now = new Date().toISOString();

        const nextRedemptions = state.redemptions.map((r) =>
          r.id === redemptionId
            ? {
                ...r,
                status: (approve ? 'approved' : 'rejected') as RedemptionRecord['status'],
                reviewedAt: now,
                rejectReason: approve ? undefined : cleanReason,
              }
            : r,
        );

        let nextUsers = state.users;
        let nextLedger = state.pointsLedger;
        if (!approve) {
          nextUsers = state.users.map((u) =>
            u.id === record.userId ? { ...u, youthPoints: u.youthPoints + record.cost } : u,
          );
          nextLedger = [
            {
              id: `pts-rdm-ref-${Date.now()}`,
              userId: record.userId,
              delta: record.cost,
              reason: `兑换驳回退还青春值「${record.itemTitle}」`,
              type: 'redeem',
              refId: record.id,
              createdAt: now,
              expiresAt: computeExpiryIso(state.pointsRules.validityDays),
            },
            ...state.pointsLedger,
          ];
        }

        set({
          redemptions: nextRedemptions,
          users: nextUsers,
          pointsLedger: nextLedger,
          notifications: [
            {
              id: `ntf-rdmaud-${Date.now()}`,
              userId: record.userId,
              category: 'business',
              title: approve ? '周边兑换审核已通过' : '周边兑换申请已驳回并退分',
              content: approve
                ? `你兑换的「${record.itemTitle}」已核准通过，请凭校园卡前往学生活动中心领取。`
                : `「${record.itemTitle}」兑换申请未通过（${cleanReason}），${record.cost} 青春值已退回。`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });

        return {
          ok: true,
          message: approve ? `已核准「${record.itemTitle}」兑换发放` : `已驳回兑换并退还 ${record.cost} 青春值`,
        };
      },

      resolveAbnormalRefund: (refundId, approve) => {
        const state = get();
        const refund = state.refunds.find((r) => r.id === refundId);
        if (!refund) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到指定退款单。' };
        }
        if (refund.status !== 'pending_review') {
          return { ok: false, code: 'ALREADY_RESOLVED', message: '该退款单已裁决完成。' };
        }
        const now = new Date().toISOString();
        const activity = getActivityById(state.activities, refund.activityId);

        if (!approve) {
          set({
            refunds: state.refunds.map((r) =>
              r.id === refundId ? { ...r, status: 'rejected', resolvedAt: now } : r,
            ),
            notifications: [
              {
                id: `ntf-refrej-${Date.now()}`,
                userId: refund.userId,
                category: 'business',
                title: '异常退票申诉未通过',
                content: `「${activity.title}」异常退票申请未获平台批准，原电子票保持有效。`,
                createdAt: now,
                read: false,
              },
              ...state.notifications,
            ],
          });
          return { ok: true, message: '已驳回该异常退票退款单' };
        }

        const linkedTicket = state.tickets.find((t) => t.id === refund.ticketId);
        let nextTickets = state.tickets;
        let nextWaitlist = state.waitlist;
        let nextCoupons = state.coupons;
        let promotedUserId: string | undefined;
        let promotedQrCode: string | undefined;

        if (linkedTicket && linkedTicket.status === 'active') {
          assertTicketTransition('active', 'refunded');
          const refundedTickets = state.tickets.map((t) =>
            t.id === linkedTicket.id ? { ...t, status: 'refunded' as TicketStatus, refundedAt: now } : t,
          );
          const promotion = promoteWaitlistForSeat(
            state,
            activity,
            linkedTicket.tierId,
            now,
            refundedTickets,
            state.waitlist,
          );
          nextTickets = promotion.tickets;
          nextWaitlist = promotion.waitlist;
          promotedUserId = promotion.promotedUserId;
          promotedQrCode = promotion.promotedQrCode;
          if (linkedTicket.couponId) {
            nextCoupons = state.coupons.map((c) =>
              c.id === linkedTicket.couponId ? { ...c, used: false, usedByTicketId: undefined } : c,
            );
          }
        }

        const notifs = [
          {
            id: `ntf-refok-${Date.now()}`,
            userId: refund.userId,
            category: 'business' as const,
            title: '异常退票审核已通过',
            content: `平台已核准「${activity.title}」退款申请（¥${refund.amount}），款项已原路退回。`,
            createdAt: now,
            read: false,
          },
        ];
        if (promotedUserId && promotedQrCode) {
          notifs.unshift({
            id: `ntf-refwl-${Date.now()}-1`,
            userId: promotedUserId,
            category: 'business' as const,
            title: '候补自动递补成功 · 电子票已生成',
            content: `「${activity.title}」名额释放后已按信用优先为你递补生成电子票（${promotedQrCode}）。`,
            createdAt: now,
            read: false,
          });
        }

        set({
          tickets: nextTickets,
          waitlist: nextWaitlist,
          coupons: nextCoupons,
          refunds: state.refunds.map((r) =>
            r.id === refundId
              ? { ...r, status: 'completed', couponRestored: Boolean(linkedTicket?.couponId), resolvedAt: now }
              : r,
          ),
          notifications: [...notifs, ...state.notifications],
        });

        return {
          ok: true,
          promotedUserId,
          message: promotedUserId
            ? `已核准异常退票 ¥${refund.amount}，并自动递补候补用户（${promotedQrCode}）`
            : `已核准异常退票退款 ¥${refund.amount}`,
        };
      },

      resolveComplaint: (complaintId, status, resolution) => {
        const cleanResolution = resolution.trim();
        if (!cleanResolution) {
          return { ok: false, code: 'RESOLUTION_REQUIRED', message: '裁决投诉时请填写处理意见。' };
        }
        const state = get();
        const complaint = state.complaints.find((c) => c.id === complaintId);
        if (!complaint) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到指定投诉纠纷记录。' };
        }
        const now = new Date().toISOString();
        set({
          complaints: state.complaints.map((c) =>
            c.id === complaintId
              ? { ...c, status, resolution: cleanResolution, resolvedAt: now }
              : c,
          ),
          notifications: [
            {
              id: `ntf-cmp-${Date.now()}`,
              userId: complaint.userId,
              category: 'business',
              title: status === 'resolved' ? '投诉纠纷已处理反馈' : '投诉申诉已核查关闭',
              content: `关于「${complaint.title}」的平台裁决结果：${cleanResolution}`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: `已裁决并反馈投诉「${complaint.title}」` };
      },

      markNotificationRead: (notificationId) => {
        const state = get();
        const target = state.notifications.find((n) => n.id === notificationId);
        if (!target) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到目标消息记录。' };
        }
        set({
          notifications: state.notifications.map((n) =>
            n.id === notificationId ? { ...n, read: true } : n,
          ),
        });
        return { ok: true, message: '已标记该条消息为已读' };
      },

      markAllNotificationsRead: (scope = 'all') => {
        const state = get();
        const userId = state.currentUserId;
        const nextNotifications = state.notifications.map((n) => {
          if (n.userId !== userId) return n;
          if (scope === 'all') return { ...n, read: true };
          if (scope === 'business' && n.category === 'business') return { ...n, read: true };
          if (scope === 'announcement' && n.category === 'announcement') return { ...n, read: true };
          return n;
        });

        const nextThreads =
          scope === 'all' || scope === 'chats'
            ? state.chatThreads.map((thread) => {
                if (thread.studentId !== userId && thread.organizerId !== userId) {
                  return thread;
                }
                return {
                  ...thread,
                  messages: thread.messages.map((msg) =>
                    msg.readBy.includes(userId) ? msg : { ...msg, readBy: [...msg.readBy, userId] },
                  ),
                };
              })
            : state.chatThreads;

        set({
          notifications: nextNotifications,
          chatThreads: nextThreads,
        });
        return { ok: true, message: '已清除当前未读提醒' };
      },

      ensureChatThread: (activityId) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止发起私信会话。' };
        }
        const activity = getActivityById(state.activities, activityId);
        const existing =
          user.id === activity.organizerId
            ? state.chatThreads.find((t) => t.activityId === activity.id)
            : state.chatThreads.find(
                (t) =>
                  t.activityId === activity.id &&
                  t.studentId === user.id &&
                  t.organizerId === activity.organizerId,
              );

        if (existing) {
          return { ok: true, threadId: existing.id, message: '已打开私信会话' };
        }

        const now = new Date().toISOString();
        const threadId = `thread-${activity.id}-${user.id}-${Date.now()}`;
        const organizer = state.users.find((u) => u.id === activity.organizerId);
        const welcomeMsg: ChatMessage = {
          id: `msg-init-${Date.now()}`,
          threadId,
          senderId: activity.organizerId,
          senderName: organizer?.name ?? activity.organizerName,
          content: `你好！欢迎咨询「${activity.title}」，可直接发送活动集合、票种或核销相关问题。`,
          createdAt: now,
          readBy: [activity.organizerId, user.id],
        };
        const newThread: ChatThread = {
          id: threadId,
          activityId: activity.id,
          activityTitle: activity.title,
          studentId: user.id,
          organizerId: activity.organizerId,
          updatedAt: now,
          messages: [welcomeMsg],
        };

        set({
          chatThreads: [newThread, ...state.chatThreads],
        });
        return { ok: true, threadId, message: '已创建私信会话' };
      },

      sendChatMessage: (threadId, content) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止发送私信。' };
        }
        const clean = content.trim();
        if (!clean) {
          return { ok: false, code: 'EMPTY_MESSAGE', message: '请输入私信内容后再发送。' };
        }
        const thread = state.chatThreads.find((t) => t.id === threadId);
        if (!thread) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到对应的私信会话。' };
        }

        const now = new Date().toISOString();
        const messageId = `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const newMessage: ChatMessage = {
          id: messageId,
          threadId: thread.id,
          senderId: user.id,
          senderName: user.name,
          content: clean,
          createdAt: now,
          readBy: [user.id],
        };

        set({
          chatThreads: state.chatThreads.map((t) =>
            t.id === thread.id
              ? {
                  ...t,
                  updatedAt: now,
                  messages: [
                    ...t.messages.map((m) =>
                      m.readBy.includes(user.id) ? m : { ...m, readBy: [...m.readBy, user.id] },
                    ),
                    newMessage,
                  ],
                }
              : t,
          ),
        });
        return { ok: true, messageId, message: '私信已发送' };
      },

      markThreadRead: (threadId) => {
        const state = get();
        const userId = state.currentUserId;
        const thread = state.chatThreads.find((t) => t.id === threadId);
        if (!thread) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到会话。' };
        }
        if (thread.studentId !== userId && thread.organizerId !== userId) {
          return { ok: true, message: '非当前会话参与者' };
        }
        const hasUnread = thread.messages.some(
          (m) => m.senderId !== userId && !m.readBy.includes(userId),
        );
        if (!hasUnread) {
          return { ok: true, message: '已无未读消息' };
        }
        set({
          chatThreads: state.chatThreads.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.readBy.includes(userId) ? m : { ...m, readBy: [...m.readBy, userId] },
                  ),
                }
              : t,
          ),
        });
        return { ok: true, message: '会话消息已标记已读' };
      },

      submitReview: (input) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return {
            ok: false,
            code: 'BANNED',
            pointsAwarded: 0,
            message: '账号已被封禁，禁止提交活动评价。',
          };
        }
        const activity = getActivityById(state.activities, input.activityId);
        const hasCheckedIn = state.tickets.some(
          (t) => t.activityId === activity.id && t.userId === user.id && t.status === 'checked_in',
        );
        if (!hasCheckedIn) {
          return {
            ok: false,
            code: 'NOT_CHECKED_IN',
            pointsAwarded: 0,
            message: '仅完成现场核销签到的持票学生可提交活动评价。',
          };
        }

        const alreadyReviewed =
          state.reviews.some((r) => r.activityId === activity.id && r.userId === user.id) ||
          state.pointsLedger.some(
            (l) => l.userId === user.id && l.type === 'review' && l.refId === activity.id,
          );
        if (alreadyReviewed) {
          return {
            ok: false,
            code: 'DUPLICATE_REVIEW',
            pointsAwarded: 0,
            message: '防刷分拦截：你已对本场活动完成首评，重复提交不再发放青春值。',
          };
        }

        const cleanComment = input.comment.trim();
        const rating = Math.round(input.rating);
        if (!cleanComment || rating < 1 || rating > 5) {
          return {
            ok: false,
            code: 'INVALID_REVIEW',
            pointsAwarded: 0,
            message: '请选择 1-5 星评分并填写评价内容。',
          };
        }

        const cleanTags = Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean)));
        const validPhotos = input.photos.filter((p) => p.src.startsWith('/assets/'));
        const now = new Date().toISOString();
        const pts = state.pointsRules.review;
        const reviewId = `rev-${Date.now()}`;

        const newReview: ReviewItem = {
          id: reviewId,
          activityId: activity.id,
          userId: user.id,
          userName: user.name,
          rating,
          tags: cleanTags,
          comment: cleanComment,
          photos: validPhotos,
          createdAt: now,
          pointsAwarded: pts,
        };

        const ledgerEntry: PointsLedgerEntry = {
          id: `pts-rev-${Date.now()}`,
          userId: user.id,
          delta: pts,
          reason: `首次评价活动「${activity.title}」奖励青春值`,
          type: 'review',
          refId: activity.id,
          createdAt: now,
          expiresAt: computeExpiryIso(state.pointsRules.validityDays),
        };

        const mergedTags = Array.from(new Set([...activity.reviewTags, ...cleanTags]));
        const appendedPhotos: HighlightPhoto[] = validPhotos.map((p, idx) => ({
          id: `hl-${reviewId}-${idx + 1}`,
          src: p.src,
          caption: p.caption || `${user.name} 的活动现场回顾`,
          author: user.name,
        }));

        set({
          users: state.users.map((u) =>
            u.id === user.id ? { ...u, youthPoints: u.youthPoints + pts } : u,
          ),
          pointsLedger: [ledgerEntry, ...state.pointsLedger],
          reviews: [newReview, ...state.reviews],
          activities: state.activities.map((a) =>
            a.id === activity.id
              ? {
                  ...a,
                  reviewTags: mergedTags,
                  highlightPhotos: [...appendedPhotos, ...a.highlightPhotos],
                }
              : a,
          ),
          notifications: [
            {
              id: `ntf-rev-stu-${Date.now()}`,
              userId: user.id,
              category: 'business',
              title: `评价发布成功（+${pts} 青春值）`,
              content: `你对「${activity.title}」的首评已同步至精彩回顾相册，青春值 +${pts} 已入账。`,
              createdAt: now,
              read: false,
            },
            {
              id: `ntf-rev-org-${Date.now() + 1}`,
              userId: activity.organizerId,
              category: 'business',
              title: '收到新的参与者评价',
              content: `学生「${user.name}」为「${activity.title}」给出了 ${rating} 星评价，快去回复吧。`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });

        return {
          ok: true,
          reviewId,
          pointsAwarded: pts,
          message: `首评发布成功！青春值 +${pts} 已入账，标签与照片已自动聚合到精彩回顾相册。`,
        };
      },

      replyReview: (reviewId, replyText) => {
        const state = get();
        const user = getUserById(state.users, state.currentUserId);
        if (user.banned) {
          return { ok: false, code: 'BANNED', message: '账号已被封禁，禁止回复评价。' };
        }
        const review = state.reviews.find((r) => r.id === reviewId);
        if (!review) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到目标评价记录。' };
        }
        const activity = getActivityById(state.activities, review.activityId);
        if (user.id !== activity.organizerId && user.role !== 'admin') {
          return { ok: false, code: 'FORBIDDEN', message: '仅活动组织者或管理员可回复参与者评价。' };
        }
        const clean = replyText.trim();
        if (!clean) {
          return { ok: false, code: 'EMPTY_REPLY', message: '请输入回复内容。' };
        }
        const now = new Date().toISOString();
        set({
          reviews: state.reviews.map((r) =>
            r.id === reviewId
              ? {
                  ...r,
                  organizerReply: clean,
                  organizerReplyAt: now,
                  organizerReplyAuthor: user.name,
                }
              : r,
          ),
          notifications: [
            {
              id: `ntf-rrep-${Date.now()}`,
              userId: review.userId,
              category: 'business',
              title: '组织者回复了你的评价',
              content: `「${activity.title}」主办方 ${user.name} 回复：${clean}`,
              createdAt: now,
              read: false,
            },
            ...state.notifications,
          ],
        });
        return { ok: true, message: '已回复参与者评价（不额外发放青春值）' };
      },

      publishAnnouncement: (input) => {
        const state = get();
        const admin = getUserById(state.users, state.currentUserId);
        const cleanTitle = input.title.trim();
        const cleanContent = input.content.trim();
        if (!cleanTitle || !cleanContent) {
          return { ok: false, code: 'INVALID_FORM', message: '请填写完整的公告标题与正文内容。' };
        }
        const now = new Date().toISOString();
        const announcementId = `ann-${Date.now()}`;
        const newAnnouncement: AnnouncementItem = {
          id: announcementId,
          title: cleanTitle,
          content: cleanContent,
          level: input.level,
          status: 'published',
          authorName: admin.name,
          createdAt: now,
        };

        const mobileRecipients = state.users.filter((u) => u.role !== 'admin');
        const newNotifs = mobileRecipients.map((recipient, idx) => ({
          id: `ntf-ann-${Date.now()}-${idx}`,
          userId: recipient.id,
          category: 'announcement' as const,
          announcementId,
          title: `系统公告：${cleanTitle}`,
          content: cleanContent,
          createdAt: now,
          read: false,
        }));

        set({
          announcements: [newAnnouncement, ...state.announcements],
          notifications: [...newNotifs, ...state.notifications],
        });

        return {
          ok: true,
          announcementId,
          notifiedCount: mobileRecipients.length,
          message: `系统公告「${cleanTitle}」已发布，并实时推送至 ${mobileRecipients.length} 位移动端用户`,
        };
      },

      archiveAnnouncement: (announcementId) => {
        const state = get();
        const target = state.announcements.find((a) => a.id === announcementId);
        if (!target) {
          return { ok: false, code: 'NOT_FOUND', message: '未找到指定系统公告。' };
        }
        if (target.status === 'archived') {
          return { ok: false, code: 'ALREADY_ARCHIVED', message: '该公告已处于下线状态。' };
        }
        const now = new Date().toISOString();
        set({
          announcements: state.announcements.map((a) =>
            a.id === announcementId ? { ...a, status: 'archived', archivedAt: now } : a,
          ),
        });
        return { ok: true, message: `已下线公告「${target.title}」` };
      },

      resetSeed: () => {
        set({ ...createSeedState() });
      },
    }),
    {
      name: 'xiaoju-platform-store-v1',
      partialize: (state) => ({
        currentUserId: state.currentUserId,
        users: state.users,
        activities: state.activities,
        tickets: state.tickets,
        waitlist: state.waitlist,
        favoritesByUser: state.favoritesByUser,
        notifications: state.notifications,
        chatThreads: state.chatThreads,
        reviews: state.reviews,
        announcements: state.announcements,
        pointsRules: state.pointsRules,
        pointsLedger: state.pointsLedger,
        coupons: state.coupons,
        creditLedger: state.creditLedger,
        redemptions: state.redemptions,
        refunds: state.refunds,
        complaints: state.complaints,
      }),
      onRehydrateStorage: () => (state) => {
        if (state && typeof window !== 'undefined') {
          queueMicrotask(() => {
            usePlatformStore.setState({ currentUserId: state.currentUserId });
          });
        }
      },
    },
  ),
);
