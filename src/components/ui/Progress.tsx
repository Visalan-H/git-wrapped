import { useId } from 'react';

export type ProgressProps = {
  label: string;
  max?: number;
  value?: number;
};

export function Progress({ label, max = 100, value }: ProgressProps) {
  const labelId = useId();
  const isIndeterminate = value === undefined;
  const safeMax = Math.max(max, 1);
  const safeValue = Math.min(Math.max(value ?? 0, 0), safeMax);
  const percentage = (safeValue / safeMax) * 100;

  return (
    <div className="progress">
      <div className="progress__label" id={labelId}>{label}</div>
      <div
        aria-busy={isIndeterminate || undefined}
        aria-labelledby={labelId}
        aria-valuemax={isIndeterminate ? undefined : safeMax}
        aria-valuemin={isIndeterminate ? undefined : 0}
        aria-valuenow={isIndeterminate ? undefined : safeValue}
        className={`progress__track${isIndeterminate ? ' progress__track--indeterminate' : ''}`}
        role="progressbar"
      >
        <span className="progress__value" style={isIndeterminate ? undefined : { width: `${percentage}%` }} />
      </div>
    </div>
  );
}
