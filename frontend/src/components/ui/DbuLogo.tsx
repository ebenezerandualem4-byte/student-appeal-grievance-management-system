'use client';

import Image from 'next/image';
import { useState } from 'react';

export interface DbuLogoProps {
  className?: string;
  compact?: boolean;
  priority?: boolean;
}

/** Shared DBU identity mark. The supplied asset belongs at /public/images/dbu-logo.png. */
export function DbuLogo({
  className = '',
  compact = false,
  priority = !compact,
}: DbuLogoProps) {
  const [hasError, setHasError] = useState(false);
  const width = compact ? 46 : 88;
  const height = compact ? 32 : 61;

  if (hasError) {
    return (
      <span
        aria-label="Debre Berhan University logo"
        className={`inline-flex items-center justify-center rounded-lg border border-white/20 bg-brand-action font-display font-bold text-on-brand ${compact ? 'h-9 w-11 text-xs' : 'h-16 w-24 text-lg'} ${className}`}
      >
        DBU
      </span>
    );
  }

  return (
    <Image
      src="/images/dbu-logo.png"
      alt="Debre Berhan University logo"
      width={width}
      height={height}
      className={`object-contain ${className}`}
      onError={() => setHasError(true)}
      priority={priority}
    />
  );
}
