import { flows } from '../specs';
import type { Activity, ActivityStatus, Ticket, TicketStatus, TicketTier, User, WaitlistEntry } from './types';

export function assertActivityTransition(from: ActivityStatus, to: ActivityStatus): void {
  const transitions = flows.activity_lifecycle.transitions as Record<string, readonly string[]>;
  const allowed = transitions[from];
  if (!allowed || !allowed.includes(to)) {
    throw new Error(`Illegal activity state transition: ${from} -> ${to}`);
  }
}

export function assertTicketTransition(from: TicketStatus, to: TicketStatus): void {
  const transitions = flows.ticket_lifecycle.transitions as Record<string, readonly string[]>;
  const allowed = transitions[from];
  if (!allowed || !allowed.includes(to)) {
    throw new Error(`Illegal ticket state transition: ${from} -> ${to}`);
  }
}

export function isTerminalTicketStatus(status: TicketStatus): boolean {
  const terminals = flows.ticket_lifecycle.terminal_states as readonly string[];
  return terminals.includes(status);
}

export function getTierOccupiedCount(tickets: Ticket[], activityId: string, tierId: string): number {
  const occupying = flows.ticket_lifecycle.quota_occupying_states as readonly string[];
  return tickets.filter(
    (t) => t.activityId === activityId && t.tierId === tierId && occupying.includes(t.status),
  ).length;
}

export function getUserTierOccupiedCount(
  tickets: Ticket[],
  activityId: string,
  tierId: string,
  userId: string,
): number {
  const occupying = flows.ticket_lifecycle.quota_occupying_states as readonly string[];
  return tickets.filter(
    (t) =>
      t.activityId === activityId &&
      t.tierId === tierId &&
      t.userId === userId &&
      occupying.includes(t.status),
  ).length;
}

export function getActivityTotalQuota(activity: Activity): number {
  return activity.tiers.reduce((sum, tier) => sum + tier.quota, 0);
}

export function getActivityOccupiedCount(activity: Activity, tickets: Ticket[]): number {
  return activity.tiers.reduce(
    (sum, tier) => sum + getTierOccupiedCount(tickets, activity.id, tier.id),
    0,
  );
}

export function isActivityFull(activity: Activity, tickets: Ticket[]): boolean {
  return getActivityOccupiedCount(activity, tickets) >= getActivityTotalQuota(activity);
}

export type PurchaseCheckResult =
  | { ok: true }
  | {
      ok: false;
      code: 'BANNED' | 'UNVERIFIED' | 'ACTIVITY_NOT_OPEN' | 'SOLD_OUT' | 'LIMIT_EXCEEDED';
      message: string;
    };

export function canUserPurchaseTier(
  user: User,
  activity: Activity,
  tier: TicketTier,
  tickets: Ticket[],
): PurchaseCheckResult {
  if (user.banned) {
    return {
      ok: false,
      code: 'BANNED',
      message: `账号已被封禁（${user.banReason ?? '违反平台规范'}），禁止报名或购票。`,
    };
  }
  if (!user.verified) {
    return {
      ok: false,
      code: 'UNVERIFIED',
      message: '当前账号未完成校园身份认证，拦截报名与出票。',
    };
  }
  if (activity.status !== 'published' && activity.status !== 'ongoing') {
    return {
      ok: false,
      code: 'ACTIVITY_NOT_OPEN',
      message: '该活动当前未处于可报名上架状态。',
    };
  }
  const tierUsed = getTierOccupiedCount(tickets, activity.id, tier.id);
  if (tierUsed >= tier.quota) {
    return {
      ok: false,
      code: 'SOLD_OUT',
      message: `「${tier.name}」库存已为 0，无法继续出票。`,
    };
  }
  const userTierUsed = getUserTierOccupiedCount(tickets, activity.id, tier.id, user.id);
  if (userTierUsed >= tier.limitPerUser) {
    return {
      ok: false,
      code: 'LIMIT_EXCEEDED',
      message: `超出单人限购上限：「${tier.name}」每人限购 ${tier.limitPerUser} 张（已持有 ${userTierUsed} 张）。`,
    };
  }
  return { ok: true };
}

export function sortWaitlistEntries(entries: WaitlistEntry[]): WaitlistEntry[] {
  return [...entries].sort((a, b) => {
    if (b.creditScore !== a.creditScore) {
      return b.creditScore - a.creditScore;
    }
    return a.enqueuedAt.localeCompare(b.enqueuedAt);
  });
}
