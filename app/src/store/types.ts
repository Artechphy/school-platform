import { flows } from '../specs';

export type ActivityStatus = (typeof flows.activity_lifecycle.states)[number];
export type TicketStatus = (typeof flows.ticket_lifecycle.states)[number];
export type UserRole = 'student' | 'organizer' | 'admin';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface VerificationSubmission {
  targetRole: 'student' | 'organizer';
  realName: string;
  idNumber: string;
  department: string;
  proofAsset: string;
  submittedAt: string;
  rejectReason?: string;
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
  verified: boolean;
  banned: boolean;
  creditScore: number;
  youthPoints: number;
  priorityPassCount?: number;
  interests: string[];
  phone?: string;
  verificationStatus: VerificationStatus;
  verificationSubmission?: VerificationSubmission;
  banReason?: string;
}

export interface TicketTier {
  id: string;
  name: string;
  price: number;
  quota: number;
  limitPerUser: number;
}

export interface HighlightPhoto {
  id: string;
  src: string;
  caption: string;
  author: string;
}

export interface Activity {
  id: string;
  title: string;
  category: string;
  organizerId: string;
  organizerName: string;
  cover: string;
  summary: string;
  description: string;
  startTime: string;
  endTime: string;
  locationType: 'campus' | 'off_campus' | 'online';
  location: string;
  signupMode: 'free' | 'paid' | 'approval';
  status: ActivityStatus;
  heat: number;
  rejectReason?: string;
  cancelReason?: string;
  tiers: TicketTier[];
  reviewTags: string[];
  highlightPhotos: HighlightPhoto[];
}

export interface Ticket {
  id: string;
  activityId: string;
  tierId: string;
  userId: string;
  status: TicketStatus;
  qrCode: string;
  paidAmount: number;
  createdAt: string;
  checkedInAt?: string;
  refundedAt?: string;
  couponId?: string;
  discountAmount?: number;
}

export interface WaitlistEntry {
  id: string;
  activityId: string;
  tierId: string;
  userId: string;
  creditScore: number;
  enqueuedAt: string;
  status: 'waitlisted' | 'promoted' | 'cancelled';
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: 'business' | 'announcement';
  title: string;
  content: string;
  createdAt: string;
  read: boolean;
  announcementId?: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
  readBy: string[];
}

export interface ChatThread {
  id: string;
  activityId: string;
  activityTitle: string;
  studentId: string;
  organizerId: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface ReviewPhoto {
  src: string;
  caption: string;
}

export interface ReviewItem {
  id: string;
  activityId: string;
  userId: string;
  userName: string;
  rating: number;
  tags: string[];
  comment: string;
  photos: ReviewPhoto[];
  createdAt: string;
  pointsAwarded: number;
  organizerReply?: string;
  organizerReplyAt?: string;
  organizerReplyAuthor?: string;
}

export type AnnouncementStatus = 'published' | 'archived';

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  level: 'info' | 'important' | 'warning';
  status: AnnouncementStatus;
  authorName: string;
  createdAt: string;
  archivedAt?: string;
}

export interface PointsLedgerEntry {
  id: string;
  userId: string;
  delta: number;
  reason: string;
  type: 'checkin' | 'review' | 'invite' | 'publish' | 'redeem';
  refId?: string;
  createdAt: string;
  expiresAt: string;
}

export interface UserCoupon {
  id: string;
  userId: string;
  title: string;
  discount: number;
  used: boolean;
  usedByTicketId?: string;
  createdAt: string;
}

export interface PointsRules {
  checkin: number;
  review: number;
  invite_friend: number;
  publish_quality_activity: number;
  validityDays: number;
}

export interface CreditLedgerEntry {
  id: string;
  userId: string;
  delta: number;
  reason: string;
  type: 'checkin_bonus' | 'no_show_penalty' | 'initial';
  refId?: string;
  createdAt: string;
}

export type RedemptionStatus = 'completed' | 'pending_audit' | 'approved' | 'rejected';

export interface RedemptionRecord {
  id: string;
  userId: string;
  itemId: string;
  itemType: 'coupon' | 'priority_pass' | 'merch';
  itemTitle: string;
  cost: number;
  status: RedemptionStatus;
  createdAt: string;
  reviewedAt?: string;
  rejectReason?: string;
}

export type RefundStatus = 'completed' | 'pending_review' | 'rejected';

export interface RefundRecord {
  id: string;
  ticketId: string;
  activityId: string;
  userId: string;
  amount: number;
  source: 'user_refund' | 'activity_cancel' | 'abnormal_dispute';
  status: RefundStatus;
  reason: string;
  couponRestored?: boolean;
  createdAt: string;
  resolvedAt?: string;
}

export type ComplaintStatus = 'open' | 'resolved' | 'rejected';

export interface ComplaintRecord {
  id: string;
  activityId: string;
  userId: string;
  title: string;
  detail: string;
  status: ComplaintStatus;
  resolution?: string;
  createdAt: string;
  resolvedAt?: string;
}
