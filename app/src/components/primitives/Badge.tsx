import type { ReactNode } from 'react';

interface BadgeProps {
  tone?: 'blue' | 'orange' | 'gold' | 'success' | 'warning' | 'danger' | 'neutral';
  children: ReactNode;
}

export function Badge({ tone = 'blue', children }: BadgeProps) {
  return <span className={`xj-badge xj-badge--${tone}`}>{children}</span>;
}
