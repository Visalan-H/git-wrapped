import type { HTMLAttributes, ReactNode } from 'react';

export type StatusTone = 'info' | 'success' | 'warning' | 'error';

export type StatusMessageProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  title?: ReactNode;
  tone?: StatusTone;
};

const marks: Record<StatusTone, string> = {
  error: '!',
  info: 'i',
  success: '✓',
  warning: '!',
};

export function StatusMessage({ children, className = '', title, tone = 'info', ...props }: StatusMessageProps) {
  const isError = tone === 'error';

  return (
    <div
      aria-live={isError ? 'assertive' : 'polite'}
      className={`status status--${tone} ${className}`.trim()}
      role={isError ? 'alert' : 'status'}
      {...props}
    >
      <span aria-hidden="true" className="status__mark">{marks[tone]}</span>
      <div>
        {title ? <strong className="status__title">{title}</strong> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}
