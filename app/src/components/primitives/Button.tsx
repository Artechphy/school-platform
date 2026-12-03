import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  primaryAction?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  primaryAction = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    'xj-btn',
    `xj-btn--${variant}`,
    size === 'sm' ? 'xj-btn--sm' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={classes}
      data-primary-action={primaryAction ? 'true' : undefined}
      {...rest}
    >
      {children}
    </button>
  );
}
