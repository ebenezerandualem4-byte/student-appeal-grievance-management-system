'use client';

import Image from 'next/image';
import { Scale } from 'lucide-react';
import { useState } from 'react';

export interface DbuLogoProps {
  className?: string;
  compact?: boolean;
}

/** Shared DBU identity mark. The supplied asset belongs at /public/images/dbu-logo.png. */
export function DbuLogo({ className = '', compact = false }: DbuLogoProps) {
  const [hasError, setHasError] = useState(false);
  const width = compact ? 46 : 88;
  const height = compact ? 32 : 61;

  if (hasError) {
    return (
      <span
        aria-label="Debre Berhan University logo"
        className={`inline-flex items-center justify-center rounded-lg bg-brand-action text-on-brand ${compact ? 'h-9 w-11' : 'h-16 w-24'} ${className}`}
      >
        <Scale className={compact ? 'h-5 w-5' : 'h-7 w-7'} aria-hidden="true" />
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
      priority={!compact}
    />
  );
}
