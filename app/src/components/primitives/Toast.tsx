import { useEffect, useRef } from 'react';
import { flows } from '../../specs';

interface ToastProps {
  id: string;
  message: string | null;
  onDismiss: () => void;
}

export function Toast({ id, message, onDismiss }: ToastProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !message) return;

    if (typeof el.showPopover === 'function') {
      try {
        el.showPopover();
      } catch {
        el.classList.add(':popover-open');
      }
    } else {
      el.classList.add(':popover-open');
    }

    const timer = window.setTimeout(() => {
      if (typeof el.hidePopover === 'function') {
        try {
          el.hidePopover();
        } catch {
          el.classList.remove(':popover-open');
        }
      } else {
        el.classList.remove(':popover-open');
      }
      onDismiss();
    }, flows.global_interactions.feedback_patterns.toast_duration_ms);

    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  return (
    <div ref={ref} id={id} popover="manual" className="xj-toast" role="status" aria-live="polite">
      {message ?? ''}
    </div>
  );
}
