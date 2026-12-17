import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  LogOut,
  Palette,
  QrCode,
  RefreshCw,
  Scissors,
} from 'lucide-react';
import { neon } from '../lib/neon';
import {
  extractErrorMessage,
  getCurrentUser,
  isDataApiConfigured,
  signOutUser,
} from '../lib/auth';
import {
  disableDemoSession,
  getDemoState,
  isDemoSessionActive,
} from '../lib/demoMode';
import AppointmentsTab from '../components/dashboard/AppointmentsTab';
import CatalogTab from '../components/dashboard/CatalogTab';
import ScheduleTab from '../components/dashboard/ScheduleTab';
import BrandTab from '../components/dashboard/BrandTab';
import ShareQrTab from '../components/dashboard/ShareQrTab';
import SubscriptionControl from '../components/dashboard/SubscriptionControl';
import BusinessLogo from '../components/BusinessLogo';
import type {
  Appointment,
  AuthUser,
  Availability,
  Business,
  Service,
  StaffMember,
} from '../types/database';

type DashboardTab = 'citas' | 'servicios' | 'horarios' | 'marca' | 'qr';

const TABS: {
  id: DashboardTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'citas', label: 'Citas', shortLabel: 'Citas', icon: Calendar },
  { id: 'servicios', label: 'Servicios y Personal', shortLabel: 'Servicios', icon: Scissors },
  { id: 'horarios', label: 'Horarios', shortLabel: 'Horarios', icon: Clock },
  { id: 'marca', label: 'Marca y Logo', shortLabel: 'Marca', icon: Palette },
  { id: 'qr', label: 'Mi Enlace y QR', shortLabel: 'QR y Link', icon: QrCode },
];

export default function DashboardPage() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<DashboardTab>('citas');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [neonDiagnosticError, setNeonDiagnosticError] = useState<string | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [availability, setAvailability] = useState<Availability[]>([]);

  const loadBusinessChildrenFromNeon = async (biz: Business) => {
    const [apptRes, servRes, staffRes, availRes] = await Promise.all([
      neon
        .from('appointments')
        .select('*')
        .eq('business_id', biz.id)
        .order('appointment_date', { ascending: true })
        .order('start_time', { ascending: true }),
      neon
        .from('services')
        .select('*')
        .eq('business_id', biz.id)
        .order('name', { ascending: true }),
      neon
        .from('staff')
        .select('*')
        .eq('business_id', biz.id)
        .order('name', { ascending: true }),
      neon.from('availability').select('*').eq('business_id', biz.id),
    ]);

    setAppointments((apptRes.data as Appointment[]) || []);
    setServices((servRes.data as Service[]) || []);
    setStaff((staffRes.data as StaffMember[]) || []);
    setAvailability((availRes.data as Availability[]) || []);
  };

  const applyDemoDashboardFallback = () => {
    const demo = getDemoState();
    setIsDemoMode(true);
    setUser(demo.user);
    setBusiness(demo.business);
    setAppointments(demo.appointments);
    setServices(demo.services);
    setStaff(demo.staff);
    setAvailability(demo.availability);
  };

  const loadDashboardData = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    setNeonDiagnosticError(null);

    try {
      const currentUser = await getCurrentUser();
      if (!currentUser) {
        if (!isDemoSessionActive()) {
          navigate('/', { replace: true });
          return;
        }

        // Si VITE_NEON_DATA_API_URL está configurada, intentar leer directo de Neon antes de caer a modo demo
        if (isDataApiConfigured()) {
          try {
            const { data: bizList, error: bizErr } = await neon
              .from('businesses')
              .select('*')
              .order('name', { ascending: true })
              .limit(1);

            if (bizErr) {
              throw bizErr;
            }

            if (bizList && bizList.length > 0) {
              const liveBiz = bizList[0] as Business;
              setIsDemoMode(false);
              setUser({
                id: liveBiz.owner_id,
                email: 'admin@turnope.pe',
                name: liveBiz.name,
              });
              setBusiness(liveBiz);
              await loadBusinessChildrenFromNeon(liveBiz);
              return;
            }

            setNeonDiagnosticError(
              'Neon Data API respondió 0 negocios visibles para lectura sin sesión (verifica si hay negocios creados o las políticas RLS de SELECT en businesses).'
            );
          } catch (neonErr) {
            setNeonDiagnosticError(
              extractErrorMessage(
                neonErr,
                'Error de conexión, origen o permisos al consultar businesses en Neon.'
              )
            );
          }
        }

        applyDemoDashboardFallback();
        return;
      }

      setIsDemoMode(false);
      setUser(currentUser);

      const { data: bizList, error: bizErr } = await neon
        .from('businesses')
        .select('*')
        .eq('owner_id', currentUser.id)
        .limit(1);

      if (bizErr) throw bizErr;

      if (!bizList || bizList.length === 0) {
        navigate('/', { replace: true });
        return;
      }

      const biz = bizList[0] as Business;
      setBusiness(biz);
      await loadBusinessChildrenFromNeon(biz);
    } catch (err) {
      const exactMsg = extractErrorMessage(
        err,
        'No se pudo cargar tu panel de administración desde Neon.'
      );
      if (isDemoSessionActive()) {
        setNeonDiagnosticError(exactMsg);
        applyDemoDashboardFallback();
      } else {
        setError(exactMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData(true);
  }, []);

  const handleSignOut = async () => {
    const wasDemo = isDemoMode;
    disableDemoSession();
    try {
      if (!wasDemo) {
        await signOutUser();
      }
    } finally {
      navigate('/', { replace: true });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090a0f] flex flex-col items-center justify-center px-4">
        <Loader2 className="w-7 h-7 animate-spin text-[#6366f1]" />
        <p className="text-sm text-[#8b9bb4] mt-3">Cargando panel de tu negocio...</p>
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="min-h-screen bg-[#090a0f] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-[#11141e] border border-white/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-2xl p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-white">No se pudo abrir el panel</h1>
          <p className="text-sm text-[#8b9bb4]">{error || 'Negocio no encontrado.'}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => loadDashboardData(true)}
              className="min-h-[44px] px-4 py-2 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reintentar
            </button>
            <Link
              to="/"
              className="min-h-[44px] px-4 py-2 bg-[#161b26] border border-white/[0.08] text-white text-sm font-semibold rounded-lg inline-flex items-center"
            >
              Inicio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090a0f] text-[#f0f4fc] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#11141e] border-r border-white/[0.08] no-print">
        <div className="h-16 px-6 flex items-center justify-between border-b border-white/[0.08]">
          <Link
            to="/"
            className="text-lg font-extrabold tracking-tight text-white font-display"
          >
            Turno<span className="text-[#6366f1]">Pe</span>
          </Link>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#6366f1]/15 border border-[#6366f1]/40 text-[#c7d2fe]">
            PANEL
          </span>
        </div>

        <div className="px-4 py-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <BusinessLogo
              name={business.name}
              logoUrl={business.logo_url}
              primaryColor={business.primary_color}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{business.name}</p>
              <Link
                to={`/${business.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-mono font-medium text-[#a5b4fc] hover:text-white"
              >
                /{business.slug}
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#6366f1] text-white shadow-[0_4px_16px_rgba(99,102,241,0.25)]'
                    : 'text-[#8b9bb4] hover:bg-[#161b26] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/[0.08] space-y-2">
          <p className="text-xs text-[#8b9bb4] truncate px-2">{user?.email}</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[42px] px-3.5 py-2 text-sm font-medium text-[#8b9bb4] hover:bg-rose-500/15 hover:text-rose-300 rounded-lg flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Top Bar Móvil */}
      <header className="lg:hidden bg-[#11141e] border-b border-white/[0.08] px-4 h-14 flex items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <BusinessLogo
            name={business.name}
            logoUrl={business.logo_url}
            primaryColor={business.primary_color}
            size="sm"
          />
          <h1 className="text-base font-bold text-white truncate font-display">
            {business.name}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to={`/${business.slug}`}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#c7d2fe] bg-[#6366f1]/15 border border-[#6366f1]/40 rounded-lg inline-flex items-center gap-1"
          >
            Ver página
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Cerrar sesión"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#8b9bb4] hover:bg-rose-500/15 hover:text-rose-300 rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
          {neonDiagnosticError && (
            <div className="px-4 py-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 space-y-2">
              <div className="text-xs text-rose-200 space-y-1">
                <p className="font-bold text-white">Error al leer businesses en Neon:</p>
                <p className="font-mono break-words">{neonDiagnosticError}</p>
              </div>
              <button
                type="button"
                onClick={() => loadDashboardData(true)}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-white cursor-pointer"
              >
                Reintentar Neon
              </button>
            </div>
          )}

          {isDemoMode && (
            <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-amber-200">
                <span className="font-mono font-bold text-amber-300 mr-2">MODO PRUEBA LOCAL</span>
                {isDataApiConfigured()
                  ? `Usando ${business.name} de respaldo local. Revisa el mensaje de Neon arriba si esperabas tus datos reales.`
                  : `Estás administrando ${business.name} sin VITE_NEON_DATA_API_URL configurada. Los cambios se guardan en este navegador.`}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#161b26] border border-white/[0.1] text-xs font-semibold text-white hover:border-white/25 cursor-pointer shrink-0"
              >
                Salir de modo prueba
              </button>
            </div>
          )}

          <SubscriptionControl
            business={business}
            isDemoMode={isDemoMode}
            onStatusUpdated={(nextStatus) =>
              setBusiness((prev) =>
                prev ? { ...prev, subscription_status: nextStatus } : prev
              )
            }
            onRefresh={() => loadDashboardData(false)}
          />

          {activeTab === 'citas' && (
            <AppointmentsTab
              business={business}
              isDemoMode={isDemoMode}
              appointments={appointments}
              services={services}
              staff={staff}
              onRefresh={() => loadDashboardData(false)}
            />
          )}

          {activeTab === 'servicios' && (
            <CatalogTab
              business={business}
              isDemoMode={isDemoMode}
              services={services}
              staff={staff}
              onRefresh={() => loadDashboardData(false)}
            />
          )}

          {activeTab === 'horarios' && (
            <ScheduleTab
              business={business}
              isDemoMode={isDemoMode}
              availability={availability}
              onRefresh={() => loadDashboardData(false)}
            />
          )}

          {activeTab === 'marca' && (
            <BrandTab
              business={business}
              isDemoMode={isDemoMode}
              onRefresh={() => loadDashboardData(false)}
            />
          )}

          {activeTab === 'qr' && <ShareQrTab business={business} />}
        </div>
      </main>

      {/* Bottom Tab Bar Móvil (Thumb Zone) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#11141e]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 h-15 no-print">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                isActive ? 'text-[#a5b4fc] font-semibold' : 'text-[#8b9bb4]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
