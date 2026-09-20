import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> & {
  children: ReactNode;
  label: string;
};

export function IconButton({ children, className = '', label, type = 'button', ...props }: IconButtonProps) {
  return (
    <button aria-label={label} className={`icon-button ${className}`.trim()} type={type} {...props}>
      {children}
    </button>
  );
}
