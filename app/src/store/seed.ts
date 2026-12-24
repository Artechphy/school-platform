import { flows } from '../specs';
import type {
  Activity,
  AnnouncementItem,
  ChatThread,
  ComplaintRecord,
  CreditLedgerEntry,
  NotificationItem,
  PointsLedgerEntry,
  PointsRules,
  RedemptionRecord,
  RefundRecord,
  ReviewItem,
  Ticket,
  User,
  UserCoupon,
  WaitlistEntry,
} from './types';

export interface PlatformSeedState {
  currentUserId: string;
  users: User[];
  activities: Activity[];
  tickets: Ticket[];
  waitlist: WaitlistEntry[];
  favoritesByUser: Record<string, string[]>;
  notifications: NotificationItem[];
  chatThreads: ChatThread[];
  reviews: ReviewItem[];
  announcements: AnnouncementItem[];
  pointsRules: PointsRules;
  pointsLedger: PointsLedgerEntry[];
  coupons: UserCoupon[];
  creditLedger: CreditLedgerEntry[];
  redemptions: RedemptionRecord[];
  refunds: RefundRecord[];
  complaints: ComplaintRecord[];
}

const SEED_PHONES: Record<string, string> = {
  'u-student-unverified': '13800001001',
  'u-student-a': '13800001002',
  'u-student-b': '13800001003',
  'u-student-lowcredit': '13800001004',
  'u-org-photo': '13800001005',
  'u-admin': '13800001006',
};

function makeSeedTickets(): Ticket[] {
  const list: Ticket[] = [];
  // act-singer: earlybird quota 40 -> 28 occupied (including tkt-seed-1 for u-student-a)
  list.push({
    id: 'tkt-seed-1',
    activityId: 'act-singer',
    tierId: 'tier-singer-early',
    userId: 'u-student-a',
    status: 'active',
    qrCode: 'XJ-SINGER-SEED01',
    paidAmount: 15,
    createdAt: '2026-12-01T09:30:00Z',
  });
  for (let i = 2; i <= 28; i += 1) {
    list.push({
      id: `tkt-singer-eb-${i}`,
      activityId: 'act-singer',
      tierId: 'tier-singer-early',
      userId: `seed-holder-${i}`,
      status: 'active',
      qrCode: `XJ-SINGER-EB-${i}`,
      paidAmount: 15,
      createdAt: '2026-12-01T10:00:00Z',
    });
  }
  for (let i = 1; i <= 34; i += 1) {
    list.push({
      id: `tkt-singer-reg-${i}`,
      activityId: 'act-singer',
      tierId: 'tier-singer-normal',
      userId: `seed-holder-reg-${i}`,
      status: 'active',
      qrCode: `XJ-SINGER-REG-${i}`,
      paidAmount: 30,
      createdAt: '2026-12-01T11:00:00Z',
    });
  }
  // Pending approval ticket on act-singer for organizer approval check in S1
  list.push({
    id: 'tkt-seed-pending-1',
    activityId: 'act-singer',
    tierId: 'tier-singer-normal',
    userId: 'u-student-b',
    status: 'pending_approval',
    qrCode: 'XJ-SINGER-PEND01',
    paidAmount: 30,
    createdAt: '2026-12-01T11:30:00Z',
  });

  // act-photo: quota 20 -> 20 occupied (FULL for waitlist state)
  for (let i = 1; i <= 20; i += 1) {
    list.push({
      id: `tkt-photo-${i}`,
      activityId: 'act-photo',
      tierId: 'tier-photo-free',
      userId: i === 1 ? 'u-student-a' : `seed-photo-${i}`,
      status: 'active',
      qrCode: `XJ-PHOTO-${i}`,
      paidAmount: 0,
      createdAt: '2026-12-01T12:00:00Z',
    });
  }

  // act-ai-talk: quota 120 -> 89 occupied (including tkt-seed-checkedin for u-student-a)
  list.push({
    id: 'tkt-seed-checkedin',
    activityId: 'act-ai-talk',
    tierId: 'tier-ai-free',
    userId: 'u-student-a',
    status: 'checked_in',
    qrCode: 'XJ-AI-CHECKED01',
    paidAmount: 0,
    createdAt: '2026-12-01T13:05:00Z',
    checkedInAt: '2026-12-01T15:05:00Z',
  });
  for (let i = 2; i <= 89; i += 1) {
    list.push({
      id: `tkt-ai-${i}`,
      activityId: 'act-ai-talk',
      tierId: 'tier-ai-free',
      userId: `seed-ai-${i}`,
      status: 'active',
      qrCode: `XJ-AI-${i}`,
      paidAmount: 0,
      createdAt: '2026-12-01T13:00:00Z',
    });
  }

  // act-marathon: quota 200 -> 142 occupied + 1 refunded seed ticket for u-student-a
  list.push({
    id: 'tkt-seed-refunded',
    activityId: 'act-marathon',
    tierId: 'tier-run-free',
    userId: 'u-student-a',
    status: 'refunded',
    qrCode: 'XJ-RUN-REFUND01',
    paidAmount: 0,
    createdAt: '2026-12-01T14:05:00Z',
    refundedAt: '2026-12-01T16:20:00Z',
  });
  for (let i = 1; i <= 142; i += 1) {
    list.push({
      id: `tkt-run-${i}`,
      activityId: 'act-marathon',
      tierId: 'tier-run-free',
      userId: `seed-run-${i}`,
      status: 'active',
      qrCode: `XJ-RUN-${i}`,
      paidAmount: 0,
      createdAt: '2026-12-01T14:00:00Z',
    });
  }

  // act-cat-diary: 12 席已满，用于展示候补排队
  for (let i = 1; i <= 12; i += 1) {
    list.push({
      id: `tkt-cat-${i}`,
      activityId: 'act-cat-diary',
      tierId: 'tier-cat-free',
      userId: `seed-cat-${i}`,
      status: 'active',
      qrCode: `XJ-CAT-${String(i).padStart(2, '0')}`,
      paidAmount: 0,
      createdAt: '2026-12-01T08:40:00Z',
    });
  }

  return list;
}

export function createSeedState(): PlatformSeedState {
  const users: User[] = flows.seed_personas.map((persona) => ({
    id: persona.id,
    name: persona.name,
    role: persona.role as User['role'],
    verified: persona.verified,
    banned: persona.banned,
    creditScore: persona.creditScore,
    youthPoints: persona.youthPoints,
    priorityPassCount: 0,
    interests: [...persona.interests],
    phone: SEED_PHONES[persona.id],
    verificationStatus: persona.verified ? 'verified' : 'unverified',
  }));

  users.push({
    id: 'u-org-music',
    name: '星尘校园音乐社',
    role: 'organizer',
    verified: false,
    banned: false,
    creditScore: 100,
    youthPoints: 40,
    priorityPassCount: 0,
    interests: ['音乐', '演出'],
    phone: '13800001007',
    verificationStatus: 'pending',
    verificationSubmission: {
      targetRole: 'organizer',
      realName: '星尘校园音乐社',
      idNumber: 'ORG-2026-089',
      department: '校团委社团联合会',
      proofAsset: '/assets/proof-org-cert.jpg',
      submittedAt: '2026-12-01T14:00:00Z',
    },
  });

  const activities: Activity[] = [
    {
      id: 'act-singer',
      title: '校园十佳歌手大赛总决赛',
      category: '演出',
      organizerId: 'u-org-photo',
      organizerName: '校学生会文艺部 × 光影摄影社',
      cover: '/assets/covers/cover-singer.jpg',
      summary: '年度重磅舞台灯光秀与十强巅峰对决，现场签到即领青春值奖励。',
      description:
        '本届校园十佳歌手总决赛将在大礼堂主舞台举行，配备专业级线阵音响与环绕舞美。现场设观众荧光互动环节，入场扫码核销可自动累计青春值，并参与赛后精彩回顾相册共创。',
      startTime: '2026-12-12 19:00',
      endTime: '2026-12-12 21:30',
      locationType: 'campus',
      location: '东区学生活动中心大礼堂',
      signupMode: 'paid',
      status: 'published',
      heat: 980,
      tiers: [
        { id: 'tier-singer-early', name: '早鸟票', price: 15, quota: 40, limitPerUser: 1 },
        { id: 'tier-singer-normal', name: '普通票', price: 30, quota: 60, limitPerUser: 2 },
      ],
      reviewTags: ['舞美震撼', '氛围拉满', '组织有序', '签到顺畅'],
      highlightPhotos: [
        {
          id: 'hl-1',
          src: '/assets/covers/cover-singer.jpg',
          caption: '上届总决赛开场灯光与大合唱瞬间',
          author: '光影摄影社',
        },
        {
          id: 'hl-2',
          src: '/assets/covers/cover-photo.jpg',
          caption: '台前幕后纪实掠影与应援现场',
          author: '陈星河',
        },
      ],
    },
    {
      id: 'act-photo',
      title: '秋日校园银杏外拍与胶片沙龙',
      category: '聚会',
      organizerId: 'u-org-photo',
      organizerName: '光影摄影社',
      cover: '/assets/covers/cover-photo.jpg',
      summary: '20 席小班实地采风与人像构图指导，满员后自动开启信用优先候补。',
      description:
        '由光影摄影社骨干带队，沿银杏大道至南湖草坪进行分组外拍，并提供旁轴胶片机体验与后期调色分享。因场地与器材名额有限，仅设 20 个席位；退票后将按信用分与入队时间自动递补。',
      startTime: '2026-12-08 14:30',
      endTime: '2026-12-08 17:00',
      locationType: 'campus',
      location: '银杏大道南门集合',
      signupMode: 'free',
      status: 'published',
      heat: 860,
      tiers: [{ id: 'tier-photo-free', name: '免费采风席位', price: 0, quota: 20, limitPerUser: 1 }],
      reviewTags: ['出片率高', '干货满满', '小班氛围好'],
      highlightPhotos: [
        {
          id: 'hl-photo-1',
          src: '/assets/covers/cover-photo.jpg',
          caption: '去年秋日银杏大道光影人像精选',
          author: '光影摄影社',
        },
      ],
    },
    {
      id: 'act-ai-talk',
      title: '生成式 AI 与人机交互前沿讲座',
      category: '讲座',
      organizerId: 'u-org-photo',
      organizerName: '计算机学院科协',
      cover: '/assets/covers/cover-ai-talk.jpg',
      summary: '拆解真实工程化 Agent 工作流与跨端设计系统实践。',
      description:
        '邀请一线人机交互研究者与全栈工程师走进图书馆报告厅，结合开源项目演示响应式前端、确定性状态机与交互原型工程化实践，现场设 Q&A 互动赠书。',
      startTime: '2026-12-10 15:00',
      endTime: '2026-12-10 17:00',
      locationType: 'campus',
      location: '主图书馆一层报告厅',
      signupMode: 'free',
      status: 'published',
      heat: 790,
      tiers: [{ id: 'tier-ai-free', name: '讲座免费入场券', price: 0, quota: 120, limitPerUser: 1 }],
      reviewTags: ['视角前沿', '案例扎实'],
      highlightPhotos: [
        {
          id: 'hl-ai-1',
          src: '/assets/covers/cover-ai-talk.jpg',
          caption: '主讲人分享工程设计系统演进路线',
          author: '计算机学院科协',
        },
      ],
    },
    {
      id: 'act-marathon',
      title: '校园荧光夜跑 · 青春打卡季',
      category: '运动',
      organizerId: 'u-org-photo',
      organizerName: '校田径协会',
      cover: '/assets/covers/cover-marathon.jpg',
      summary: '3 公里环校夜跑打卡，完赛即领荧光手环与青春值加成。',
      description:
        '从中心体育场北门出发，沿校园绿道完成 3 公里夜跑打卡。沿途设置 3 个补给与能量印章站，鼓励同学们走出宿舍参与体育锻炼。',
      startTime: '2026-12-14 19:30',
      endTime: '2026-12-14 21:00',
      locationType: 'campus',
      location: '中心体育场北门广场',
      signupMode: 'free',
      status: 'published',
      heat: 910,
      tiers: [{ id: 'tier-run-free', name: '夜跑参赛券', price: 0, quota: 200, limitPerUser: 1 }],
      reviewTags: ['解压畅快', '补给贴心'],
      highlightPhotos: [
        {
          id: 'hl-run-1',
          src: '/assets/covers/cover-marathon.jpg',
          caption: '百人荧光方阵环校起跑瞬间',
          author: '校田径协会',
        },
      ],
    },
    {
      id: 'act-pending-hackathon',
      title: '冬日校园创意极客松 24H',
      category: '比赛',
      organizerId: 'u-org-photo',
      organizerName: '光影摄影社 × 创新工坊',
      cover: '/assets/covers/cover-hackathon.jpg',
      summary: '24 小时跨学科原型冲刺赛，覆盖产品设计、工程实现与路演答辩。',
      description:
        '面向全校本科生与研究生开放组队报名，围绕校园学习效率、绿色出行与社区共创三大主题完成可运行原型。当前等待后台管理员审核通过后正式上架移动端首页。',
      startTime: '2026-12-20 09:00',
      endTime: '2026-12-21 12:00',
      locationType: 'campus',
      location: '工程创新中心 3F 创客空间',
      signupMode: 'free',
      status: 'pending_review',
      heat: 650,
      tiers: [{ id: 'tier-hack-free', name: '参赛队伍通行票', price: 0, quota: 60, limitPerUser: 1 }],
      reviewTags: ['硬核实操', '导师带队'],
      highlightPhotos: [],
    },
    {
      id: 'act-cat-diary',
      title: '校园流浪猫领养日志愿招募',
      category: '志愿',
      organizerId: 'u-org-photo',
      organizerName: '校青年志愿者协会',
      cover: '/assets/covers/cover-cat.jpg',
      summary: '协助布置领养角、登记领养信息，和小猫度过一个温暖的下午。',
      description:
        '志愿者将分组负责领养角布置、猫咪陪护与领养信息登记，活动前由协会统一培训。为保证陪护质量仅招募 12 人，满员后按信用分与入队时间自动递补。',
      startTime: '2026-12-13 14:00',
      endTime: '2026-12-13 17:00',
      locationType: 'campus',
      location: '南苑宿舍区中心广场',
      signupMode: 'free',
      status: 'published',
      heat: 720,
      tiers: [{ id: 'tier-cat-free', name: '志愿者名额', price: 0, quota: 12, limitPerUser: 1 }],
      reviewTags: ['治愈系', '分工清晰'],
      highlightPhotos: [
        {
          id: 'hl-cat-1',
          src: '/assets/covers/cover-cat.jpg',
          caption: '春季领养日现场合影',
          author: '校青年志愿者协会',
        },
      ],
    },
  ];

  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl-seed-1',
      activityId: 'act-photo',
      tierId: 'tier-photo-free',
      userId: 'u-student-lowcredit',
      creditScore: 72,
      enqueuedAt: '2026-12-01T15:00:00Z',
      status: 'waitlisted',
    },
    {
      id: 'wl-seed-2',
      activityId: 'act-photo',
      tierId: 'tier-photo-free',
      userId: 'u-student-b',
      creditScore: 96,
      enqueuedAt: '2026-12-01T15:10:00Z',
      status: 'waitlisted',
    },
    {
      id: 'wl-seed-3',
      activityId: 'act-cat-diary',
      tierId: 'tier-cat-free',
      userId: 'u-student-a',
      creditScore: 100,
      enqueuedAt: '2026-12-01T15:20:00Z',
      status: 'waitlisted',
    },
  ];

  const couponItem = flows.youth_points_defaults.redeem_catalog[0];
  const merchItem = flows.youth_points_defaults.redeem_catalog[2];
  const reviewPts = flows.youth_points_defaults.earn_rules.review;

  const announcements: AnnouncementItem[] = [
    {
      id: 'ann-seed-1',
      title: '2026 冬季校园活动月暨青春值双倍积分周预告',
      content: '12 月参与校内核销签到与活动首评均可正常累计青春值，凭高信用分（>=90）可享满员活动优先候补递补。',
      level: 'important',
      status: 'published',
      authorName: '校团委管理员',
      createdAt: '2026-12-01T08:00:00Z',
    },
    {
      id: 'ann-seed-2',
      title: '关于严格落实活动核销签到与防爽约信用规则的通知',
      content: '已报名电子票若活动结束未核销签到将自动扣除 15 信用分；若临时无法到场请提前在我的票券中退票释放名额。',
      level: 'info',
      status: 'published',
      authorName: '校团委管理员',
      createdAt: '2026-11-30T10:00:00Z',
    },
  ];

  const chatThreads: ChatThread[] = [
    {
      id: 'thread-photo-1',
      activityId: 'act-photo',
      activityTitle: '秋日校园银杏外拍与胶片沙龙',
      studentId: 'u-student-a',
      organizerId: 'u-org-photo',
      updatedAt: '2026-12-01T14:20:00Z',
      messages: [
        {
          id: 'msg-seed-1',
          threadId: 'thread-photo-1',
          senderId: 'u-student-a',
          senderName: '陈星河',
          content: '你好，请问银杏外拍当天需要自带胶片相机吗？',
          createdAt: '2026-12-01T14:12:00Z',
          readBy: ['u-student-a', 'u-org-photo'],
        },
        {
          id: 'msg-seed-2',
          threadId: 'thread-photo-1',
          senderId: 'u-org-photo',
          senderName: '光影摄影社',
          content: '社团会准备 6 台旁轴胶片机供大家轮流体验，只需提前 10 分钟到银杏大道南门集合核销即可。',
          createdAt: '2026-12-01T14:20:00Z',
          readBy: ['u-org-photo'],
        },
      ],
    },
    {
      id: 'thread-singer-1',
      activityId: 'act-singer',
      activityTitle: '校园十佳歌手大赛总决赛',
      studentId: 'u-student-b',
      organizerId: 'u-org-photo',
      updatedAt: '2026-12-01T16:40:00Z',
      messages: [
        {
          id: 'msg-seed-3',
          threadId: 'thread-singer-1',
          senderId: 'u-student-b',
          senderName: '周清扬',
          content: '请问总决赛当天大礼堂东门几点开始开放扫码核销入场？',
          createdAt: '2026-12-01T16:40:00Z',
          readBy: ['u-student-b'],
        },
      ],
    },
  ];

  const reviews: ReviewItem[] = [
    {
      id: 'rev-seed-1',
      activityId: 'act-photo',
      userId: 'u-student-b',
      userName: '周清扬',
      rating: 5,
      tags: ['出片率高', '小班氛围好'],
      comment: '学长学姐的人像构图指导非常实用，银杏光线绝美，现场胶片试拍体验拉满！',
      photos: [
        { src: '/assets/covers/cover-photo.jpg', caption: '银杏大道光影试拍成片' },
      ],
      createdAt: '2026-12-01T18:30:00Z',
      pointsAwarded: reviewPts,
      organizerReply: '感谢认可！欢迎下次继续参与社团冬季暗房冲洗体验营。',
      organizerReplyAt: '2026-12-01T19:00:00Z',
      organizerReplyAuthor: '光影摄影社',
    },
    {
      id: 'rev-seed-2',
      activityId: 'act-singer',
      userId: 'u-student-b',
      userName: '周清扬',
      rating: 5,
      tags: ['舞美震撼', '氛围拉满'],
      comment: '线阵音响与荧光互动效果太棒了，十强选手现场实力在线，入场核销很丝滑！',
      photos: [
        { src: '/assets/covers/cover-singer.jpg', caption: '十佳总决赛主舞台应援现场' },
      ],
      createdAt: '2026-12-01T21:45:00Z',
      pointsAwarded: reviewPts,
    },
  ];

  return {
    currentUserId: 'u-student-a',
    users,
    activities,
    tickets: makeSeedTickets(),
    waitlist,
    favoritesByUser: {
      'u-student-a': ['act-ai-talk'],
    },
    notifications: [
      {
        id: 'ntf-seed-1',
        userId: 'u-student-a',
        category: 'business',
        title: '报名成功提醒',
        content: '你已成功锁定「校园十佳歌手大赛总决赛 · 早鸟票」，活动当天请出示电子票核销码签到。',
        createdAt: '2026-12-01T09:30:05Z',
        read: false,
      },
      {
        id: 'ntf-ann-seed-1',
        userId: 'u-student-a',
        category: 'announcement',
        announcementId: 'ann-seed-1',
        title: '系统公告：2026 冬季校园活动月暨青春值双倍积分周预告',
        content: '12 月参与校内核销签到与活动首评均可正常累计青春值，凭高信用分（>=90）可享满员活动优先候补递补。',
        createdAt: '2026-12-01T08:00:00Z',
        read: false,
      },
      {
        id: 'ntf-org-seed-1',
        userId: 'u-org-photo',
        category: 'business',
        title: '待审核报名提醒',
        content: '同学「周清扬」提交了「校园十佳歌手大赛总决赛」需审核报名，请前往核销台审批。',
        createdAt: '2026-12-01T11:30:05Z',
        read: false,
      },
    ],
    chatThreads,
    reviews,
    announcements,
    pointsRules: {
      checkin: flows.youth_points_defaults.earn_rules.checkin,
      review: flows.youth_points_defaults.earn_rules.review,
      invite_friend: flows.youth_points_defaults.earn_rules.invite_friend,
      publish_quality_activity: flows.youth_points_defaults.earn_rules.publish_quality_activity,
      validityDays: flows.youth_points_defaults.validity_days,
    },
    pointsLedger: [
      {
        id: 'pts-seed-1',
        userId: 'u-student-a',
        delta: flows.youth_points_defaults.earn_rules.checkin,
        reason: '现场核销签到「生成式 AI 与人机交互前沿讲座」',
        type: 'checkin',
        refId: 'tkt-seed-checkedin',
        createdAt: '2026-12-01T15:05:00Z',
        expiresAt: '2027-05-30T15:05:00Z',
      },
    ],
    coupons: [
      {
        id: 'cpn-seed-1',
        userId: 'u-student-a',
        title: couponItem.title,
        discount: couponItem.discount ?? 10,
        used: false,
        createdAt: '2026-12-01T09:00:00Z',
      },
    ],
    creditLedger: [
      {
        id: 'crd-seed-1',
        userId: 'u-student-a',
        delta: flows.credit_policy.checkin_bonus,
        reason: '按时核销签到「生成式 AI 与人机交互前沿讲座」守约加分',
        type: 'checkin_bonus',
        refId: 'tkt-seed-checkedin',
        createdAt: '2026-12-01T15:05:00Z',
      },
      {
        id: 'crd-seed-2',
        userId: 'u-student-lowcredit',
        delta: -flows.credit_policy.no_show_penalty,
        reason: '历史活动已报名未核销签到触发爽约扣分',
        type: 'no_show_penalty',
        refId: 'act-past-seed',
        createdAt: '2026-11-28T20:00:00Z',
      },
    ],
    redemptions: [
      {
        id: 'rdm-seed-1',
        userId: 'u-student-b',
        itemId: merchItem.id,
        itemType: merchItem.type as RedemptionRecord['itemType'],
        itemTitle: merchItem.title,
        cost: merchItem.cost,
        status: 'pending_audit',
        createdAt: '2026-12-01T16:10:00Z',
      },
      {
        id: 'rdm-seed-2',
        userId: 'u-student-a',
        itemId: couponItem.id,
        itemType: couponItem.type as RedemptionRecord['itemType'],
        itemTitle: couponItem.title,
        cost: couponItem.cost,
        status: 'completed',
        createdAt: '2026-12-01T09:00:00Z',
      },
    ],
    refunds: [
      {
        id: 'ref-seed-1',
        ticketId: 'tkt-seed-refunded',
        activityId: 'act-marathon',
        userId: 'u-student-a',
        amount: 0,
        source: 'user_refund',
        status: 'completed',
        reason: '用户主动申请退票释放名额',
        couponRestored: false,
        createdAt: '2026-12-01T16:20:00Z',
        resolvedAt: '2026-12-01T16:20:00Z',
      },
      {
        id: 'ref-seed-2',
        ticketId: 'tkt-singer-eb-2',
        activityId: 'act-singer',
        userId: 'seed-holder-2',
        amount: 15,
        source: 'abnormal_dispute',
        status: 'pending_review',
        reason: '临近开演突发就医申请异常退票审核',
        couponRestored: false,
        createdAt: '2026-12-01T17:10:00Z',
      },
    ],
    complaints: [
      {
        id: 'cmp-seed-1',
        activityId: 'act-singer',
        userId: 'u-student-a',
        title: '演出入场通道指引标识不清',
        detail: '建议主办方在大礼堂东门增设早鸟票核销快速通道标识牌。',
        status: 'open',
        createdAt: '2026-12-01T18:00:00Z',
      },
      {
        id: 'cmp-seed-2',
        activityId: 'act-photo',
        userId: 'u-student-lowcredit',
        title: '咨询满员候补信用排序规则',
        detail: '为何先加入银杏外拍候补队列，仍需按信用分重新排序？',
        status: 'open',
        createdAt: '2026-12-01T18:20:00Z',
      },
    ],
  };
}
