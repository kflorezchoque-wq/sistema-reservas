import React, { useEffect, useState } from 'react';
import {
  DEFAULT_BRAND_COLOR,
  getContrastTextColor,
  normalizeHexColor,
} from '../lib/utils';

interface BusinessLogoProps {
  name: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-sm rounded-lg',
  md: 'w-10 h-10 text-base rounded-xl',
  lg: 'w-12 h-12 text-lg rounded-xl',
};

export default function BusinessLogo({
  name,
  logoUrl,
  primaryColor,
  size = 'sm',
}: BusinessLogoProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const trimmedUrl = logoUrl?.trim();
  const brandColor = normalizeHexColor(primaryColor || DEFAULT_BRAND_COLOR);
  const contrastText = getContrastTextColor(brandColor);
  const initial = (name.trim().charAt(0) || 'T').toUpperCase();
  const sizeCls = SIZE_CLASSES[size];

  if (trimmedUrl && !imgError) {
    return (
      <img
        src={trimmedUrl}
        alt={`Logo de ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeCls} object-cover border border-white/10 bg-[#161b26] shrink-0`}
      />
    );
  }

  return (
    <div
      style={{ backgroundColor: brandColor, color: contrastText }}
      className={`${sizeCls} flex items-center justify-center font-bold shrink-0 border border-white/10`}
      aria-label={`Inicial de ${name}`}
    >
      {initial}
    </div>
  );
}
