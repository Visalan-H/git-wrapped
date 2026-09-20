import type { HTMLAttributes, ReactNode } from 'react';

export type VisuallyHiddenProps = HTMLAttributes<HTMLSpanElement> & {
  children: ReactNode;
};

export function VisuallyHidden({ children, className = '', ...props }: VisuallyHiddenProps) {
  return (
    <span className={`visually-hidden ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}
