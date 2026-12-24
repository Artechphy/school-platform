import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  variant?: 'modal' | 'drawer' | 'nav-drawer';
  children: ReactNode;
  footer?: ReactNode;
  widgetType?: string;
}

export function ModalDialog({
  open,
  onClose,
  title,
  variant = 'modal',
  children,
  footer,
  widgetType = 'modal',
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const variantClass =
    variant === 'drawer'
      ? 'xj-dialog--drawer'
      : variant === 'nav-drawer'
        ? 'xj-dialog--nav-drawer'
        : '';

  return (
    <dialog
      ref={dialogRef}
      className={`xj-dialog ${variantClass}`.trim()}
      aria-labelledby={titleId}
      data-widget-type={widgetType}
    >
      <div className="xj-dialog__header">
        <h1 id={titleId} className="xj-heading-2">
          {title}
        </h1>
        <button
          type="button"
          className="xj-btn xj-btn--ghost xj-btn--sm"
          aria-label="关闭弹窗"
          onClick={() => dialogRef.current?.close('close')}
        >
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>
      <div className="xj-dialog__body">{children}</div>
      {footer ? <div className="xj-dialog__footer">{footer}</div> : null}
    </dialog>
  );
}
