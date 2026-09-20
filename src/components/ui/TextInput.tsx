import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  error?: ReactNode;
  hint?: ReactNode;
  id?: string;
  label: ReactNode;
};

export function TextInput({
  'aria-describedby': ariaDescribedBy,
  className = '',
  error,
  hint,
  id,
  label,
  required,
  ...props
}: TextInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [ariaDescribedBy, hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="text-input">
      <label className="text-input__label" htmlFor={inputId}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {hint ? <div className="text-input__hint" id={hintId}>{hint}</div> : null}
      <input
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={`text-input__field ${className}`.trim()}
        id={inputId}
        required={required}
        {...props}
      />
      {error ? <div className="text-input__error" id={errorId} role="alert">{error}</div> : null}
    </div>
  );
}
