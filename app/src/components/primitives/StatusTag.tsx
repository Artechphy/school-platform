import { Badge } from './Badge';
import type { ActivityStatus, TicketStatus } from '../../store/types';

const ACTIVITY_LABELS: Record<ActivityStatus, { label: string; tone: 'blue' | 'orange' | 'gold' | 'success' | 'warning' | 'danger' | 'neutral' }> = {
  draft: { label: '草稿', tone: 'neutral' },
  pending_review: { label: '待审核', tone: 'warning' },
  rejected: { label: '已驳回', tone: 'danger' },
  published: { label: '已上架', tone: 'success' },
  unpublished: { label: '已下架', tone: 'neutral' },
  ongoing: { label: '进行中', tone: 'blue' },
  ended: { label: '已结束', tone: 'neutral' },
  cancelled: { label: '已取消', tone: 'danger' },
};

const TICKET_LABELS: Record<TicketStatus, { label: string; tone: 'blue' | 'orange' | 'gold' | 'success' | 'warning' | 'danger' | 'neutral' }> = {
  pending_approval: { label: '待审批', tone: 'warning' },
  waitlisted: { label: '候补中', tone: 'orange' },
  active: { label: '待核销', tone: 'blue' },
  checked_in: { label: '已签到', tone: 'success' },
  refunded: { label: '已退票', tone: 'neutral' },
  cancelled: { label: '已取消', tone: 'danger' },
  no_show: { label: '已爽约', tone: 'danger' },
};

export function ActivityStatusTag({ status }: { status: ActivityStatus }) {
  const meta = ACTIVITY_LABELS[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function TicketStatusTag({ status }: { status: TicketStatus }) {
  const meta = TICKET_LABELS[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
