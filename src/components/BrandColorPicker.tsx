import React from 'react';
import { Check } from 'lucide-react';
import {
  BRAND_COLOR_PRESETS,
  DEFAULT_BRAND_COLOR,
  getContrastTextColor,
  normalizeHexColor,
} from '../lib/utils';

interface BrandColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  compact?: boolean;
}

export default function BrandColorPicker({
  value,
  onChange,
  compact = false,
}: BrandColorPickerProps) {
  const normalized = normalizeHexColor(value || DEFAULT_BRAND_COLOR);

  const handleHexInput = (raw: string) => {
    const cleaned = raw.trim();
    if (/^#?[0-9a-fA-F]{0,6}$/.test(cleaned)) {
      onChange(cleaned.startsWith('#') ? cleaned : `#${cleaned}`);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {BRAND_COLOR_PRESETS.map((preset) => {
          const isSelected = normalized === preset.hex.toLowerCase();
          const checkColor = getContrastTextColor(preset.hex);
          return (
            <button
              key={preset.hex}
              type="button"
              title={preset.name}
              aria-label={`Elegir color ${preset.name}`}
              onClick={() => onChange(preset.hex)}
              style={{ backgroundColor: preset.hex }}
              className={`${
                compact ? 'w-7 h-7' : 'w-9 h-9'
              } rounded-lg flex items-center justify-center transition-transform cursor-pointer border ${
                isSelected
                  ? 'border-white scale-110 ring-2 ring-white/40'
                  : 'border-white/15 hover:scale-105'
              }`}
            >
              {isSelected && (
                <Check className="w-4 h-4" style={{ color: checkColor }} strokeWidth={3} />
              )}
            </button>
          );
        })}

        <label
          title="Selector de color personalizado"
          className={`${
            compact ? 'h-7 px-2 text-[11px]' : 'h-9 px-2.5 text-xs'
          } rounded-lg bg-[#090b10] border border-white/[0.08] hover:border-white/25 inline-flex items-center gap-1.5 cursor-pointer text-[#8b9bb4] hover:text-white`}
        >
          <input
            type="color"
            value={normalized}
            onChange={(e) => onChange(e.target.value)}
            className="w-5 h-5 rounded border-0 bg-transparent p-0 cursor-pointer"
          />
          <span className="font-mono uppercase text-[11px]">{normalized}</span>
        </label>
      </div>

      {!compact && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={value}
            onChange={(e) => handleHexInput(e.target.value)}
            placeholder="#6366f1"
            maxLength={7}
            className="w-32 min-h-[38px] px-3 py-1.5 bg-[#090b10] border border-white/[0.08] text-white font-mono text-xs rounded-lg outline-none focus:border-[#6366f1]"
          />
          {normalized !== DEFAULT_BRAND_COLOR && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_BRAND_COLOR)}
              className="text-xs text-[#8b9bb4] hover:text-white underline-offset-2 hover:underline cursor-pointer"
            >
              Restaurar por defecto
            </button>
          )}
        </div>
      )}
    </div>
  );
}
