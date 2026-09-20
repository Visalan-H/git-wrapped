import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonTone = 'primary' | 'secondary' | 'quiet';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  tone?: ButtonTone;
};

export function Button({ children, className = '', tone = 'primary', type = 'button', ...props }: ButtonProps) {
  return (
    <button className={`button button--${tone} ${className}`.trim()} type={type} {...props}>
      {children}
    </button>
  );
}
