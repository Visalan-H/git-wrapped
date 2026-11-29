import { useState } from 'react';

export interface AvatarProps {
  src: string;
  name: string;
  alt?: string;
  className?: string;
}

/** A square avatar printed in the slide's ink. Falls back to an initial when the image fails. */
export function Avatar({ src, name, alt = '', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const classes = `avatar ${className}`.trim();

  if (failed || !src) {
    return (
      <div aria-hidden="true" className={`${classes} avatar--fallback`}>
        {name.slice(0, 1).toUpperCase()}
      </div>
    );
  }

  return (
    <div className={classes}>
      <img
        alt={alt}
        aria-hidden={alt ? undefined : true}
        decoding="async"
        height={220}
        onError={() => setFailed(true)}
        src={src}
        width={220}
      />
    </div>
  );
}
