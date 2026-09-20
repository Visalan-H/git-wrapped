type CodeMotifProps = {
  className?: string;
};

export function CodeMotif({ className = '' }: CodeMotifProps) {
  return (
    <svg aria-hidden="true" className={`code-motif ${className}`.trim()} viewBox="0 0 240 180">
      <path d="M47 48 17 90l30 42M193 48l30 42-30 42" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="11" />
      <path d="m139 29-38 122" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="11" />
      <circle cx="70" cy="31" fill="currentColor" r="10" />
      <circle cx="172" cy="148" fill="currentColor" r="10" />
    </svg>
  );
}
