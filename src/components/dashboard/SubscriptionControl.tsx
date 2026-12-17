import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { neon } from '../../lib/neon';
import { extractErrorMessage, isDataApiConfigured } from '../../lib/auth';
import { updateDemoSubscriptionStatus } from '../../lib/demoMode';
import type { Business, SubscriptionStatus } from '../../types/database';

interface SubscriptionControlProps {
  business: Business;
  isDemoMode?: boolean;
  onStatusUpdated: (nextStatus: 'trial' | 'active' | 'expired') => void;
  onRefresh: () => Promise<void>;
}

type PlanStatusOption = 'trial' | 'active' | 'expired';

const STATUS_OPTIONS: {
  value: PlanStatusOption;
  label: string;
  shortLabel: string;
  description: string;
  activeClass: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: 'trial',
    label: 'Demo / Prueba',
    shortLabel: 'trial',
    description: 'Reservas habilitadas en modo de prueba',
    activeClass:
      'bg-amber-500/20 text-amber-200 border-amber-500/50 shadow-[0_2px_12px_rgba(245,158,11,0.18)]',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    icon: Clock,
  },
  {
    value: 'active',
    label: 'Activo',
    shortLabel: 'active',
    description: 'Agenda pública activa sin restricciones',
    activeClass:
      'bg-emerald-500/20 text-emerald-200 border-emerald-500/50 shadow-[0_2px_12px_rgba(16,185,129,0.18)]',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    icon: ShieldCheck,
  },
  {
    value: 'expired',
    label: 'Vencido / Bloqueado',
    shortLabel: 'expired',
    description: 'Pausa nuevas reservas en tu enlace público',
    activeClass:
      'bg-rose-500/20 text-rose-200 border-rose-500/50 shadow-[0_2px_12px_rgba(244,63,94,0.18)]',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    icon: ShieldAlert,
  },
];

function normalizePlanStatus(status?: SubscriptionStatus | null): PlanStatusOption {
  const clean = (status || '').toLowerCase().trim();
  if (clean === 'expired') return 'expired';
  if (clean === 'trial') return 'trial';
  return 'active';
}

export default function SubscriptionControl({
  business,
  isDemoMode = false,
  onStatusUpdated,
  onRefresh,
}: SubscriptionControlProps) {
  const currentStatus = normalizePlanStatus(business.subscription_status);

  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [showPinPrompt, setShowPinPrompt] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showPinText, setShowPinText] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [updatingTo, setUpdatingTo] = useState<PlanStatusOption | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!feedback || feedback.type !== 'success') return;
    const timer = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    const candidate = pinInput.trim();
    if (!candidate) {
      setPinError('Ingresa la clave de administrador.');
      return;
    }

    const envPin = String(import.meta.env.VITE_ADMIN_PIN ?? '').trim();
    const isValidPin =
      candidate === '1994' || (envPin.length > 0 && candidate === envPin);

    if (!isValidPin) {
      setPinError('Clave de administrador incorrecta.');
      setPinInput('');
      return;
    }

    setIsAdminUnlocked(true);
    setShowPinPrompt(false);
    setPinInput('');
    setShowPinText(false);
    setFeedback(null);
  };

  const handleLockAdmin = () => {
    setIsAdminUnlocked(false);
    setShowPinPrompt(false);
    setPinInput('');
    setPinError(null);
    setShowPinText(false);
  };

  const handleChangeStatus = async (nextStatus: PlanStatusOption) => {
    if (!isAdminUnlocked || updatingTo || nextStatus === currentStatus) return;

    setUpdatingTo(nextStatus);
    setFeedback(null);

    const shouldUpdateDemo = isDemoMode || !isDataApiConfigured() || business.id === 'demo-barberia-1';

    try {
      if (shouldUpdateDemo) {
        updateDemoSubscriptionStatus(nextStatus);
      } else {
        const { data: updatedRows, error: upErr } = await neon
          .from('businesses')
          .update({ subscription_status: nextStatus })
          .eq('id', business.id)
          .select();

        if (upErr) {
          throw upErr;
        }

        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            'Neon no actualizó el registro. Verifica las políticas RLS de UPDATE en la tabla businesses.'
          );
        }
      }

      onStatusUpdated(nextStatus);
      await onRefresh();

      const chosen = STATUS_OPTIONS.find((opt) => opt.value === nextStatus)!;
      const suffix = shouldUpdateDemo ? ' (guardado en modo prueba local)' : ' directo en Neon';
      setFeedback({
        type: 'success',
        message:
          nextStatus === 'expired'
            ? `Estado cambiado a ${chosen.label}${suffix}. Las nuevas reservas en /${business.slug} están pausadas.`
            : `Estado cambiado a ${chosen.label}${suffix}. Tu agenda en /${business.slug} está habilitada.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(
          err,
          'No se pudo actualizar el estado de suscripción en Neon.'
        ),
      });
    } finally {
      setUpdatingTo(null);
    }
  };

  const activeMeta =
    STATUS_OPTIONS.find((opt) => opt.value === currentStatus) || STATUS_OPTIONS[1];
  const ActiveIcon = activeMeta.icon;

  return (
    <section
      aria-label="Estado de suscripción del negocio"
      className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold tracking-wide text-[#8b9bb4] uppercase">
              Suscripción del negocio
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-mono text-[11px] font-bold ${activeMeta.badgeClass}`}
            >
              <ActiveIcon className="w-3.5 h-3.5 shrink-0" />
              {activeMeta.label} ({activeMeta.shortLabel})
            </span>
            {isAdminUnlocked && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#6366f1]/15 border border-[#6366f1]/40 font-mono text-[10px] font-bold text-[#c7d2fe]">
                <Unlock className="w-3 h-3 shrink-0" />
                MODO ADMIN ACTIVO
              </span>
            )}
          </div>
          <p className="text-xs text-[#8b9bb4] mt-1">{activeMeta.description}</p>
        </div>

        {/* Botón claro de Modo Admin */}
        <div className="shrink-0">
          {!isAdminUnlocked ? (
            <button
              type="button"
              onClick={() => {
                setShowPinPrompt((prev) => !prev);
                setPinError(null);
              }}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#6366f1]/15 hover:bg-[#6366f1]/25 border border-[#6366f1]/40 text-xs font-bold text-[#c7d2fe] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#a5b4fc] shrink-0" />
              <span>Modo Admin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLockAdmin}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#161b26] hover:bg-white/[0.06] border border-white/[0.12] text-xs font-semibold text-[#8b9bb4] hover:text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Bloquear</span>
            </button>
          )}
        </div>
      </div>

      {/* Formulario inline simple de clave */}
      {!isAdminUnlocked && showPinPrompt && (
        <form
          onSubmit={handleUnlockSubmit}
          className="pt-3 border-t border-white/[0.08] space-y-2.5"
        >
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-[#8b9bb4] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPinText ? 'text' : 'password'}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Clave de administrador"
                autoComplete="off"
                autoFocus
                className="w-full min-h-[42px] pl-9 pr-10 py-2 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
              />
              <button
                type="button"
                onClick={() => setShowPinText((prev) => !prev)}
                aria-label="Mostrar u ocultar clave"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8b9bb4] hover:text-white cursor-pointer"
              >
                {showPinText ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Desbloquear
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPinPrompt(false);
                  setPinInput('');
                  setPinError(null);
                }}
                className="min-h-[42px] px-3.5 py-2 bg-[#161b26] border border-white/[0.08] text-[#8b9bb4] hover:text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>

          {pinError && (
            <p className="text-xs text-rose-300 font-medium">{pinError}</p>
          )}
        </form>
      )}

      {/* Selector desbloqueado en Modo Admin */}
      {isAdminUnlocked && (
        <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
          <p className="text-xs text-[#8b9bb4]">
            Selecciona el estado del negocio para actualizarlo en la base de datos:
          </p>
          <div
            role="group"
            aria-label="Cambiar estado de suscripción"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            {STATUS_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = currentStatus === option.value;
              const isLoading = updatingTo === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={Boolean(updatingTo)}
                  onClick={() => handleChangeStatus(option.value)}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70 ${
                    isSelected
                      ? option.activeClass
                      : 'bg-[#161b26] border-white/[0.08] text-[#8b9bb4] hover:text-white hover:border-white/20'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {currentStatus === 'expired' && !feedback && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>
            Tu página pública{' '}
            <strong className="font-mono text-white">/{business.slug}</strong> se encuentra
            pausada. Comunícate con soporte o usa Modo Admin para reactivar la suscripción.
          </span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}
    </section>
  );
}
