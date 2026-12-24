import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface PopoverPanelProps {
  id: string;
  title: string;
  children: ReactNode;
}

export function PopoverPanel({ id, title, children }: PopoverPanelProps) {
  return (
    <div id={id} popover="auto" className="xj-popover" role="region" aria-label={title}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <strong className="xj-heading-3">{title}</strong>
        <button
          type="button"
          className="xj-btn xj-btn--ghost xj-btn--sm"
          popoverTarget={id}
          popoverTargetAction="hide"
          aria-label="关闭浮层"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>
      {children}
    </div>
  );
}
