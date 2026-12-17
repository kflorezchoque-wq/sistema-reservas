import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { neon } from '../lib/neon';
import { extractErrorMessage, isDataApiConfigured } from '../lib/auth';
import {
  getDemoAdminBusinesses,
  updateAnyDemoBusinessStatus,
} from '../lib/demoMode';
import { getLimaNow } from '../lib/utils';
import BusinessLogo from './BusinessLogo';
import type { Business, SubscriptionStatus } from '../types/database';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDemoBusinessUpdated?: () => void;
}

type PlanStatus = 'trial' | 'active' | 'expired';
type StatusFilter = 'all' | PlanStatus;

interface ExpirationMeta {
  diffDays: number | null;
  label: string;
  targetDateFormatted: string | null;
  isUrgent: boolean;
  isOverdue: boolean;
}

const PLAN_OPTIONS: {
  value: PlanStatus;
  label: string;
  shortLabel: string;
  activeClass: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: 'trial',
    label: 'Demo / Prueba',
    shortLabel: 'trial',
    activeClass:
      'bg-amber-500/20 text-amber-200 border-amber-500/50 shadow-[0_2px_10px_rgba(245,158,11,0.16)]',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    icon: Clock,
  },
  {
    value: 'active',
    label: 'Activo',
    shortLabel: 'active',
    activeClass:
      'bg-emerald-500/20 text-emerald-200 border-emerald-500/50 shadow-[0_2px_10px_rgba(16,185,129,0.16)]',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    icon: ShieldCheck,
  },
  {
    value: 'expired',
    label: 'Vencido',
    shortLabel: 'expired',
    activeClass:
      'bg-rose-500/20 text-rose-200 border-rose-500/50 shadow-[0_2px_10px_rgba(244,63,94,0.16)]',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    icon: ShieldAlert,
  },
];

function normalizePlan(status?: SubscriptionStatus | null): PlanStatus {
  const clean = (status || '').toLowerCase().trim();
  if (clean === 'expired') return 'expired';
  if (clean === 'trial') return 'trial';
  return 'active';
}

function getExpirationMeta(biz: Business, todayISO: string): ExpirationMeta {
  let targetDate: Date | null = null;

  if (biz.trial_ends_at) {
    const parsed = new Date(biz.trial_ends_at);
    if (!Number.isNaN(parsed.getTime())) {
      targetDate = parsed;
    }
  } else if (biz.created_at) {
    const created = new Date(biz.created_at);
    if (!Number.isNaN(created.getTime())) {
      targetDate = new Date(created.getTime() + 30 * 24 * 60 * 60 * 1000);
    }
  }

  if (!targetDate) {
    return {
      diffDays: null,
      label: 'Sin fecha límite',
      targetDateFormatted: null,
      isUrgent: false,
      isOverdue: false,
    };
  }

  const [ty, tm, td] = todayISO.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate()
  );
  const diffDays = Math.round((targetUtc - todayUtc) / (24 * 60 * 60 * 1000));

  const targetDateFormatted = new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(targetDate);

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return {
      diffDays,
      label: `Venció hace ${abs} ${abs === 1 ? 'día' : 'días'}`,
      targetDateFormatted,
      isUrgent: true,
      isOverdue: true,
    };
  }

  if (diffDays === 0) {
    return {
      diffDays,
      label: 'Vence hoy',
      targetDateFormatted,
      isUrgent: true,
      isOverdue: true,
    };
  }

  if (diffDays <= 7) {
    return {
      diffDays,
      label: `Falta${diffDays === 1 ? '' : 'n'} ${diffDays} ${diffDays === 1 ? 'día' : 'días'}`,
      targetDateFormatted,
      isUrgent: true,
      isOverdue: false,
    };
  }

  return {
    diffDays,
    label: `Faltan ${diffDays} días`,
    targetDateFormatted,
    isUrgent: false,
    isOverdue: false,
  };
}

export default function AdminPanelModal({
  isOpen,
  onClose,
  onDemoBusinessUpdated,
}: AdminPanelModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [loadingList, setLoadingList] = useState(false);
  const [usingDemoData, setUsingDemoData] = useState(false);
  const [neonError, setNeonError] = useState<string | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const { dateISO: todayISO } = useMemo(() => getLimaNow(), []);

  useEffect(() => {
    if (!feedback || feedback.type !== 'success') return;
    const timer = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const loadBusinesses = async () => {
    setLoadingList(true);
    setFeedback(null);
    setNeonError(null);

    if (!isDataApiConfigured()) {
      setBusinesses(getDemoAdminBusinesses());
      setUsingDemoData(true);
      setLoadingList(false);
      return;
    }

    try {
      const { data, error } = await neon
        .from('businesses')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        throw error;
      }

      const list = (data as Business[]) || [];
      setBusinesses(list);
      setUsingDemoData(false);
    } catch (err) {
      const exactMessage = extractErrorMessage(
        err,
        'Error al conectar con Neon Data API.'
      );
      setNeonError(exactMessage);
      setBusinesses([]);
      setUsingDemoData(false);
    } finally {
      setLoadingList(false);
    }
  };

  const handleLoadLocalDemoFallback = () => {
    setBusinesses(getDemoAdminBusinesses());
    setUsingDemoData(true);
    setFeedback(null);
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    const candidate = pinInput.trim();
    if (!candidate) {
      setPinError('Ingresa el PIN de administrador.');
      return;
    }

    const envPin = String(import.meta.env.VITE_ADMIN_PIN ?? '').trim();
    const isValidPin =
      candidate === '1994' || (envPin.length > 0 && candidate === envPin);

    if (!isValidPin) {
      setPinError('PIN incorrecto.');
      setPinInput('');
      return;
    }

    setUnlocked(true);
    setPinInput('');
    setShowPin(false);
    loadBusinesses();
  };

  const handleCloseAndLock = () => {
    setUnlocked(false);
    setPinInput('');
    setPinError(null);
    setShowPin(false);
    setFeedback(null);
    onClose();
  };

  const handleStatusChange = async (biz: Business, nextStatus: PlanStatus) => {
    const currentPlan = normalizePlan(biz.subscription_status);
    if (updatingKey || currentPlan === nextStatus) return;

    setUpdatingKey(`${biz.id}:${nextStatus}`);
    setFeedback(null);

    try {
      if (usingDemoData) {
        const updated = updateAnyDemoBusinessStatus(biz.id, nextStatus);
        setBusinesses(updated);
        onDemoBusinessUpdated?.();
      } else {
        const { data: updatedRows, error } = await neon
          .from('businesses')
          .update({ subscription_status: nextStatus })
          .eq('id', biz.id)
          .select();

        if (error) {
          throw error;
        }

        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            'Neon no devolvió filas actualizadas. Verifica las políticas RLS de UPDATE en la tabla businesses.'
          );
        }

        const updatedRow = updatedRows[0] as Business;
        setBusinesses((prev) =>
          prev.map((item) => (item.id === biz.id ? updatedRow : item))
        );
      }

      const chosen = PLAN_OPTIONS.find((p) => p.value === nextStatus)!;
      setFeedback({
        type: 'success',
        message: `${biz.name}: estado guardado ${
          usingDemoData ? 'en modo prueba local' : 'directo en Neon'
        } como ${chosen.label} (${nextStatus}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(
          err,
          `No se pudo actualizar el estado de ${biz.name}.`
        ),
      });
    } finally {
      setUpdatingKey(null);
    }
  };

  const summary = useMemo(() => {
    let trial = 0;
    let active = 0;
    let expired = 0;
    businesses.forEach((b) => {
      const plan = normalizePlan(b.subscription_status);
      if (plan === 'trial') trial += 1;
      else if (plan === 'expired') expired += 1;
      else active += 1;
    });
    return {
      total: businesses.length,
      trial,
      active,
      expired,
    };
  }, [businesses]);

  const alertBusinesses = useMemo(() => {
    return businesses
      .map((biz) => ({
        biz,
        plan: normalizePlan(biz.subscription_status),
        exp: getExpirationMeta(biz, todayISO),
      }))
      .filter(({ plan, exp }) => exp.isUrgent || plan === 'expired')
      .sort((a, b) => {
        const da = a.exp.diffDays ?? 9999;
        const db = b.exp.diffDays ?? 9999;
        return da - db;
      });
  }, [businesses, todayISO]);

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return businesses.filter((biz) => {
      const plan = normalizePlan(biz.subscription_status);
      if (statusFilter !== 'all' && plan !== statusFilter) return false;
      if (q) {
        const matchName = biz.name.toLowerCase().includes(q);
        const matchSlug = biz.slug.toLowerCase().includes(q);
        const matchWa = (biz.whatsapp || '').toLowerCase().includes(q);
        if (!matchName && !matchSlug && !matchWa) return false;
      }
      return true;
    });
  }, [businesses, searchQuery, statusFilter]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Panel Admin"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      {!unlocked ? (
        /* Pantalla de verificación de PIN */
        <div className="w-full max-w-md bg-[#11141e] border border-white/[0.1] rounded-2xl p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)] space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#6366f1]/15 border border-[#6366f1]/40 text-[#a5b4fc] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Panel Admin</h2>
                <p className="text-xs text-[#8b9bb4]">
                  Acceso exclusivo para gestionar suscripciones
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCloseAndLock}
              aria-label="Cerrar"
              className="p-2 text-[#8b9bb4] hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            {pinError && (
              <div className="p-3 text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg">
                {pinError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                Clave / PIN de administrador
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#8b9bb4] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPin ? 'text' : 'password'}
                  value={pinInput}
                  onChange={(e) => {
                    if (pinError) setPinError(null);
                    setPinInput(e.target.value);
                  }}
                  placeholder="Ingresa el PIN"
                  autoComplete="off"
                  autoFocus
                  className="w-full min-h-[44px] pl-9 pr-10 py-2.5 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label="Mostrar u ocultar PIN"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8b9bb4] hover:text-white cursor-pointer"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCloseAndLock}
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#161b26] border border-white/[0.08] text-[#8b9bb4] hover:text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-bold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                Ingresar
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Panel exclusivo de administración */
        <div className="w-full max-w-5xl max-h-[92vh] bg-[#090a0f] border border-white/[0.1] rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.7)] flex flex-col overflow-hidden">
          {/* Cabecera */}
          <div className="px-5 py-4 bg-[#11141e] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#6366f1]/20 border border-[#6366f1]/40 text-[#a5b4fc] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-white truncate">
                    Panel Admin · TurnoPe
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                      usingDemoData
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    }`}
                  >
                    {usingDemoData ? 'MODO PRUEBA LOCAL' : 'NEON EN VIVO'}
                  </span>
                </div>
                <p className="text-xs text-[#8b9bb4] truncate">
                  Control central de negocios registrados, vencimientos y suscripciones
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadBusinesses}
                disabled={loadingList}
                className="min-h-[38px] px-3 py-1.5 bg-[#161b26] hover:bg-white/[0.06] border border-white/[0.08] text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`}
                />
                Actualizar
              </button>
              <button
                type="button"
                onClick={handleCloseAndLock}
                className="min-h-[38px] px-3.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-semibold text-rose-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Bloquear y salir
              </button>
            </div>
          </div>

          {/* Cuerpo desplazable */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {neonError && (
              <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 space-y-3">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-rose-200">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-white">Error real de conexión o permisos en Neon</p>
                    <p className="font-mono text-xs break-words text-rose-200">{neonError}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadBusinesses}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-white cursor-pointer"
                  >
                    Reintentar conexión con Neon
                  </button>
                  {!usingDemoData && (
                    <button
                      type="button"
                      onClick={handleLoadLocalDemoFallback}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#161b26] hover:bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-amber-300 cursor-pointer"
                    >
                      Cargar Barbería Demo local mientras tanto
                    </button>
                  )}
                </div>
              </div>
            )}

            {usingDemoData && !isDataApiConfigured() && (
              <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                VITE_NEON_DATA_API_URL no está configurada: mostrando datos locales de prueba.
              </div>
            )}

            {usingDemoData && isDataApiConfigured() && (
              <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                Visualizando Barbería Demo en modo local (los cambios aquí no se envían a Neon).
              </div>
            )}

            {feedback && (
              <div
                role="status"
                className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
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

            {/* Resumen rápido */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-[#161b26] border-[#6366f1]/50'
                    : 'bg-[#11141e] border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-[#8b9bb4]">
                  <span>Total negocios</span>
                  <Building2 className="w-4 h-4 text-[#a5b4fc]" />
                </div>
                <p className="text-2xl font-extrabold font-mono text-white mt-1 tabular-nums">
                  {summary.total}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('trial')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  statusFilter === 'trial'
                    ? 'bg-amber-500/15 border-amber-500/50'
                    : 'bg-[#11141e] border-white/[0.08] hover:border-amber-500/30'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-amber-300">
                  <span>En trial (Demo)</span>
                  <Clock className="w-4 h-4" />
                </div>
                <p className="text-2xl font-extrabold font-mono text-white mt-1 tabular-nums">
                  {summary.trial}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  statusFilter === 'active'
                    ? 'bg-emerald-500/15 border-emerald-500/50'
                    : 'bg-[#11141e] border-white/[0.08] hover:border-emerald-500/30'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-emerald-300">
                  <span>Activos</span>
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <p className="text-2xl font-extrabold font-mono text-white mt-1 tabular-nums">
                  {summary.active}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('expired')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  statusFilter === 'expired'
                    ? 'bg-rose-500/15 border-rose-500/50'
                    : 'bg-[#11141e] border-white/[0.08] hover:border-rose-500/30'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-rose-300">
                  <span>Vencidos</span>
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <p className="text-2xl font-extrabold font-mono text-white mt-1 tabular-nums">
                  {summary.expired}
                </p>
              </button>
            </div>

            {/* Alerta de próximos a vencer o vencidos */}
            <section className="bg-[#11141e] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <h3 className="text-sm font-bold text-white">
                    Próximos a vencer o cumplir el mes / demo ({alertBusinesses.length})
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[#8b9bb4]">
                  Ventana de 7 días o vencidos
                </span>
              </div>

              {alertBusinesses.length === 0 ? (
                <p className="text-xs text-[#8b9bb4]">
                  No hay negocios vencidos ni próximos a vencer en los siguientes 7 días.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {alertBusinesses.map(({ biz, plan, exp }) => (
                    <div
                      key={`alert-${biz.id}`}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        exp.isOverdue || plan === 'expired'
                          ? 'bg-rose-500/10 border-rose-500/30'
                          : 'bg-amber-500/10 border-amber-500/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                          {biz.name}
                        </p>
                        <p className="text-[11px] font-mono text-[#8b9bb4] truncate">
                          /{biz.slug}
                          {exp.targetDateFormatted ? ` · ${exp.targetDateFormatted}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold shrink-0 ${
                          exp.isOverdue || plan === 'expired'
                            ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                            : 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                        }`}
                      >
                        {exp.diffDays !== null ? exp.label : 'Estado vencido'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Buscador y lista completa */}
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8b9bb4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar negocio por nombre, slug o WhatsApp..."
                    className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm bg-[#11141e] border border-white/[0.08] text-white rounded-xl outline-none focus:border-[#6366f1]"
                  />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(['all', 'trial', 'active', 'expired'] as StatusFilter[]).map(
                    (f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setStatusFilter(f)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          statusFilter === f
                            ? 'bg-[#6366f1] border-[#6366f1] text-white'
                            : 'bg-[#11141e] border-white/[0.08] text-[#8b9bb4] hover:text-white'
                        }`}
                      >
                        {f === 'all'
                          ? 'Todos'
                          : f === 'trial'
                            ? 'Trial'
                            : f === 'active'
                              ? 'Active'
                              : 'Expired'}
                      </button>
                    )
                  )}
                </div>
              </div>

              {loadingList ? (
                <div className="py-12 flex flex-col items-center justify-center text-[#8b9bb4] gap-2.5">
                  <Loader2 className="w-6 h-6 animate-spin text-[#6366f1]" />
                  <p className="text-sm">Cargando negocios...</p>
                </div>
              ) : filteredBusinesses.length === 0 ? (
                <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-8 text-center text-sm text-[#8b9bb4] space-y-3">
                  {businesses.length === 0 && !neonError && !usingDemoData ? (
                    <>
                      <p>
                        Neon Data API respondió 0 negocios visibles en la tabla{' '}
                        <span className="font-mono text-white">businesses</span> (verifica
                        si hay registros creados o las políticas RLS de lectura).
                      </p>
                      <button
                        type="button"
                        onClick={handleLoadLocalDemoFallback}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#161b26] hover:bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-amber-300 cursor-pointer"
                      >
                        Probar con Barbería Demo local
                      </button>
                    </>
                  ) : neonError ? (
                    <p>Corrige el error de Neon arriba o carga Barbería Demo local para probar.</p>
                  ) : (
                    <p>No hay negocios que coincidan con el filtro seleccionado.</p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredBusinesses.map((biz) => {
                    const currentPlan = normalizePlan(biz.subscription_status);
                    const planMeta =
                      PLAN_OPTIONS.find((p) => p.value === currentPlan) ||
                      PLAN_OPTIONS[1];
                    const PlanIcon = planMeta.icon;
                    const exp = getExpirationMeta(biz, todayISO);

                    return (
                      <div
                        key={biz.id}
                        className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <BusinessLogo
                            name={biz.name}
                            logoUrl={biz.logo_url}
                            primaryColor={biz.primary_color}
                            size="md"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm sm:text-base font-bold text-white truncate">
                                {biz.name}
                              </h4>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${planMeta.badgeClass}`}
                              >
                                <PlanIcon className="w-3 h-3 shrink-0" />
                                {planMeta.shortLabel}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8b9bb4]">
                              <Link
                                to={`/${biz.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[#a5b4fc] hover:text-white"
                              >
                                /{biz.slug}
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                              {biz.whatsapp && (
                                <span className="font-mono">WA: {biz.whatsapp}</span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 font-mono ${
                                  exp.isOverdue
                                    ? 'text-rose-300'
                                    : exp.isUrgent
                                      ? 'text-amber-300'
                                      : 'text-[#8b9bb4]'
                                }`}
                              >
                                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                                {exp.label}
                                {exp.targetDateFormatted
                                  ? ` (${exp.targetDateFormatted})`
                                  : ''}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Control directo de estado */}
                        <div className="grid grid-cols-3 gap-2 shrink-0">
                          {PLAN_OPTIONS.map((option) => {
                            const Icon = option.icon;
                            const isSelected = currentPlan === option.value;
                            const isBusy = updatingKey === `${biz.id}:${option.value}`;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                disabled={Boolean(updatingKey)}
                                onClick={() => handleStatusChange(biz, option.value)}
                                aria-pressed={isSelected}
                                className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-70 ${
                                  isSelected
                                    ? option.activeClass
                                    : 'bg-[#161b26] border-white/[0.08] text-[#8b9bb4] hover:text-white hover:border-white/20'
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                ) : (
                                  <Icon className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">{option.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
