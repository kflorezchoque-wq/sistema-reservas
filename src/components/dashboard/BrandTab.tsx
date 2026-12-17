import React, { useEffect, useState } from 'react';
import { Check, Loader2, Trash2 } from 'lucide-react';
import { neon } from '../../lib/neon';
import { extractErrorMessage } from '../../lib/auth';
import { updateDemoBusiness } from '../../lib/demoMode';
import {
  DEFAULT_BRAND_COLOR,
  getAccentReadableOnDark,
  getContrastTextColor,
  hexToRgba,
  isValidHexColor,
  isValidHttpUrl,
  normalizeHexColor,
} from '../../lib/utils';
import BrandColorPicker from '../BrandColorPicker';
import BusinessLogo from '../BusinessLogo';
import type { Business } from '../../types/database';

interface BrandTabProps {
  business: Business;
  isDemoMode?: boolean;
  onRefresh: () => Promise<void>;
}

export default function BrandTab({
  business,
  isDemoMode = false,
  onRefresh,
}: BrandTabProps) {
  const [logoUrl, setLogoUrl] = useState(business.logo_url || '');
  const [primaryColor, setPrimaryColor] = useState(
    normalizeHexColor(business.primary_color || DEFAULT_BRAND_COLOR)
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLogoUrl(business.logo_url || '');
    setPrimaryColor(normalizeHexColor(business.primary_color || DEFAULT_BRAND_COLOR));
  }, [business.logo_url, business.primary_color]);

  const previewColor = normalizeHexColor(primaryColor);
  const previewContrast = getContrastTextColor(previewColor);
  const previewAccentText = getAccentReadableOnDark(previewColor);
  const previewTintBg = hexToRgba(previewColor, 0.16);
  const previewTintBorder = hexToRgba(previewColor, 0.5);
  const previewGlow = hexToRgba(previewColor, 0.28);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    const cleanLogo = logoUrl.trim();
    if (cleanLogo && !isValidHttpUrl(cleanLogo)) {
      setError('Ingresa una URL válida que empiece con https:// o http://.');
      return;
    }

    if (!isValidHexColor(primaryColor)) {
      setError('El color principal debe ser un código hexadecimal válido (ej: #6366f1).');
      return;
    }

    const normalizedColor = normalizeHexColor(primaryColor);

    setSaving(true);
    try {
      if (isDemoMode) {
        updateDemoBusiness({
          logo_url: cleanLogo || null,
          primary_color: normalizedColor,
        });
      } else {
        let { error: upErr } = await neon
          .from('businesses')
          .update({
            logo_url: cleanLogo || null,
            primary_color: normalizedColor,
          })
          .eq('id', business.id);

        // Compatibilidad con esquemas existentes si aún no tienen primary_color
        if (upErr && upErr.message.toLowerCase().includes('primary_color')) {
          const retry = await neon
            .from('businesses')
            .update({ logo_url: cleanLogo || null })
            .eq('id', business.id);
          if (retry.error) throw new Error(retry.error.message);
          throw new Error(
            'Se guardó tu logo, pero falta agregar la columna primary_color (text) en la tabla businesses de Neon.'
          );
        }

        if (upErr) throw new Error(upErr.message);
      }

      await onRefresh();
      setSavedNotice(true);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo guardar la personalización de marca.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Marca y apariencia
          </h2>
          <p className="text-sm text-[#8b9bb4] mt-0.5">
            Personaliza el logo y color principal que verán tus clientes en{' '}
            <span className="font-mono text-[#a5b4fc]">/{business.slug}</span>.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          style={{
            backgroundColor: previewColor,
            color: previewContrast,
            boxShadow: `0 4px 16px ${previewGlow}`,
          }}
          className="min-h-[44px] px-5 py-2.5 hover:opacity-95 disabled:opacity-60 text-sm font-bold rounded-lg inline-flex items-center justify-center gap-2 transition-opacity shrink-0 cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Guardando...
            </>
          ) : savedNotice ? (
            <>
              <Check className="w-4 h-4" />
              Cambios guardados
            </>
          ) : (
            'Guardar marca'
          )}
        </button>
      </div>

      {error && (
        <div className="p-3 text-sm text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Formulario de edición */}
        <div className="lg:col-span-7 bg-[#11141e] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-6">
          <div>
            <label className="block text-sm font-semibold text-white mb-1.5">
              URL del logo del negocio
            </label>
            <p className="text-xs text-[#8b9bb4] mb-3">
              Pega el enlace directo de tu logotipo (PNG, JPG o WebP). Si lo dejas vacío,
              mostraremos la inicial de tu negocio con tu color de marca.
            </p>
            <div className="flex items-center gap-2.5">
              <BusinessLogo
                name={business.name}
                logoUrl={logoUrl}
                primaryColor={previewColor}
                size="lg"
              />
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => {
                  setSavedNotice(false);
                  setLogoUrl(e.target.value);
                }}
                placeholder="https://tudominio.com/logo.png"
                className="flex-1 min-h-[44px] px-3.5 py-2.5 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
              />
              {logoUrl.trim() && (
                <button
                  type="button"
                  title="Quitar logo"
                  onClick={() => {
                    setSavedNotice(false);
                    setLogoUrl('');
                  }}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#161b26] border border-white/[0.08] text-[#8b9bb4] hover:text-rose-300 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="pt-5 border-t border-white/[0.08]">
            <label className="block text-sm font-semibold text-white mb-1.5">
              Color principal
            </label>
            <p className="text-xs text-[#8b9bb4] mb-3">
              Se aplicará a los botones principales, selecciones de servicio, fechas y horarios
              activos en tu página pública.
            </p>
            <BrandColorPicker
              value={primaryColor}
              onChange={(hex) => {
                setSavedNotice(false);
                setPrimaryColor(hex);
              }}
            />
          </div>
        </div>

        {/* Vista previa en vivo */}
        <div className="lg:col-span-5 bg-[#11141e] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold text-[#8b9bb4]">
              VISTA PREVIA EN CELULAR
            </span>
            <span
              style={{
                backgroundColor: previewTintBg,
                borderColor: previewTintBorder,
                color: previewAccentText,
              }}
              className="font-mono text-[10px] font-bold px-2 py-0.5 rounded border"
            >
              {previewColor.toUpperCase()}
            </span>
          </div>

          {/* Simulación de cabecera y tarjeta en /:slug */}
          <div className="bg-[#090a0f] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#11141e] border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <BusinessLogo
                  name={business.name}
                  logoUrl={logoUrl}
                  primaryColor={previewColor}
                  size="sm"
                />
                <span className="text-sm font-bold text-white truncate">{business.name}</span>
              </div>
              <span className="text-[11px] font-mono text-[#8b9bb4]">/{business.slug}</span>
            </div>

            <div className="p-4 space-y-3">
              <div
                style={{
                  backgroundColor: previewTintBg,
                  borderColor: previewColor,
                }}
                className="p-3 rounded-xl border flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-white">Servicio Seleccionado</p>
                  <p className="text-[11px] text-[#8b9bb4] font-mono mt-0.5">30 min</p>
                </div>
                <span
                  style={{ color: previewAccentText }}
                  className="font-mono text-sm font-bold tabular-nums"
                >
                  S/ 35.00
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div
                  style={{
                    backgroundColor: previewColor,
                    borderColor: previewColor,
                    color: previewContrast,
                  }}
                  className="py-2 rounded-lg text-center font-mono text-xs font-bold border"
                >
                  10:00
                </div>
                <div className="py-2 rounded-lg text-center font-mono text-xs font-bold bg-[#161b26] border border-white/[0.08] text-white">
                  10:30
                </div>
                <div className="py-2 rounded-lg text-center font-mono text-xs font-bold bg-[#161b26] border border-white/[0.08] text-white">
                  11:00
                </div>
              </div>

              <div
                style={{
                  backgroundColor: previewColor,
                  color: previewContrast,
                  boxShadow: `0 4px 14px ${previewGlow}`,
                }}
                className="w-full py-2.5 rounded-lg text-center text-xs font-bold"
              >
                Confirmar reserva
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
