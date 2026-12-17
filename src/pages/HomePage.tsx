import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Headphones,
  Link2,
  Loader2,
  LogOut,
  MessageCircle,
  Shield,
} from 'lucide-react';
import { neon } from '../lib/neon';
import {
  extractErrorMessage,
  getCurrentUser,
  isNeonConfigured,
  isPreviewOriginOrNetworkError,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
} from '../lib/auth';
import {
  disableDemoSession,
  enableDemoSession,
  getDemoState,
  isDemoSessionActive,
} from '../lib/demoMode';
import {
  DEFAULT_BRAND_COLOR,
  getContrastTextColor,
  isValidHttpUrl,
  isValidPeruWhatsapp,
  isValidSlug,
  normalizeHexColor,
  normalizePeruWhatsapp,
  slugify,
} from '../lib/utils';
import BrandColorPicker from '../components/BrandColorPicker';
import BusinessLogo from '../components/BusinessLogo';
import AdminPanelModal from '../components/AdminPanelModal';
import type { AuthUser, Business } from '../types/database';

type AuthMode = 'login' | 'register';

export default function HomePage() {
  const navigate = useNavigate();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authOfferDemo, setAuthOfferDemo] = useState(false);
  const [isDemoActive, setIsDemoActive] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  // Onboarding del negocio (primer ingreso)
  const [bizName, setBizName] = useState('');
  const [bizSlug, setBizSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [bizWhatsapp, setBizWhatsapp] = useState('51');
  const [bizLogoUrl, setBizLogoUrl] = useState('');
  const [bizPrimaryColor, setBizPrimaryColor] = useState(DEFAULT_BRAND_COLOR);
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const neonReady = isNeonConfigured();

  const loadUserAndBusiness = async () => {
    setCheckingSession(true);
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
      if (currentUser) {
        setIsDemoActive(false);
        const { data, error } = await neon
          .from('businesses')
          .select('*')
          .eq('owner_id', currentUser.id)
          .limit(1);

        if (!error && data && data.length > 0) {
          setBusiness(data[0] as Business);
        } else {
          setBusiness(null);
        }
      } else if (isDemoSessionActive()) {
        const demo = getDemoState();
        setIsDemoActive(true);
        setUser(demo.user);
        setBusiness(demo.business);
      } else {
        setIsDemoActive(false);
        setBusiness(null);
      }
    } catch {
      if (isDemoSessionActive()) {
        const demo = getDemoState();
        setIsDemoActive(true);
        setUser(demo.user);
        setBusiness(demo.business);
      } else {
        setIsDemoActive(false);
        setUser(null);
        setBusiness(null);
      }
    } finally {
      setCheckingSession(false);
    }
  };

  useEffect(() => {
    loadUserAndBusiness();
  }, []);

  const handleEnterLocalDemo = () => {
    enableDemoSession();
    navigate('/dashboard');
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthOfferDemo(false);

    if (!neonReady) {
      setAuthError(
        'Falta configurar VITE_NEON_AUTH_URL y VITE_NEON_DATA_API_URL en las variables de entorno.'
      );
      setAuthOfferDemo(true);
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    if (authMode === 'register') {
      if (!name.trim()) {
        setAuthError('Ingresa tu nombre completo.');
        return;
      }
      if (password.length < 6) {
        setAuthError('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
    }

    setAuthLoading(true);
    try {
      const loggedUser =
        authMode === 'register'
          ? await signUpWithEmail(name.trim(), cleanEmail, password)
          : await signInWithEmail(cleanEmail, password);

      disableDemoSession();
      setIsDemoActive(false);
      setUser(loggedUser);

      const { data, error } = await neon
        .from('businesses')
        .select('*')
        .eq('owner_id', loggedUser.id)
        .limit(1);

      if (!error && data && data.length > 0) {
        setBusiness(data[0] as Business);
        navigate('/dashboard');
      } else {
        setBusiness(null);
      }
    } catch (err) {
      const rawMessage = extractErrorMessage(err, 'No se pudo autenticar. Inténtalo de nuevo.');
      const isOriginOrNet = isPreviewOriginOrNetworkError(rawMessage);
      setAuthError(
        isOriginOrNet
          ? `Neon Auth bloqueó el acceso desde este dominio de vista previa (${rawMessage}). Puedes entrar directamente al panel usando el modo prueba local.`
          : rawMessage
      );
      setAuthOfferDemo(true);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleBizNameChange = (value: string) => {
    setBizName(value);
    if (!slugTouched) {
      setBizSlug(slugify(value));
    }
  };

  const handleBizSlugChange = (value: string) => {
    setSlugTouched(true);
    const cleaned = value
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-{2,}/g, '-');
    setBizSlug(cleaned);
  };

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setOnboardingError(null);

    const cleanName = bizName.trim();
    const cleanSlug = bizSlug.trim().replace(/^-+|-+$/g, '');
    const normalizedWa = normalizePeruWhatsapp(bizWhatsapp);

    if (cleanName.length < 2) {
      setOnboardingError('Ingresa el nombre de tu negocio (mínimo 2 caracteres).');
      return;
    }

    if (!isValidSlug(cleanSlug)) {
      setOnboardingError(
        'El enlace único solo puede tener letras minúsculas, números y guiones (ej: barberia-carlos).'
      );
      return;
    }

    if (!isValidPeruWhatsapp(normalizedWa)) {
      setOnboardingError(
        'Ingresa un número de WhatsApp válido de Perú (ej: 51999888777).'
      );
      return;
    }

    const cleanLogo = bizLogoUrl.trim();
    if (cleanLogo && !isValidHttpUrl(cleanLogo)) {
      setOnboardingError('La URL del logo debe empezar con https:// o http://');
      return;
    }

    const normalizedColor = normalizeHexColor(bizPrimaryColor);

    setOnboardingLoading(true);
    try {
      const { data: existing, error: checkErr } = await neon
        .from('businesses')
        .select('id')
        .eq('slug', cleanSlug)
        .limit(1);

      if (checkErr) {
        throw new Error(checkErr.message);
      }
      if (existing && existing.length > 0) {
        setOnboardingError('Ese enlace ya está en uso. Prueba con otro nombre o agrega tu distrito.');
        setOnboardingLoading(false);
        return;
      }

      const payload: Record<string, unknown> = {
        owner_id: user.id,
        name: cleanName,
        slug: cleanSlug,
        whatsapp: normalizedWa,
        logo_url: cleanLogo || null,
        primary_color: normalizedColor,
        subscription_status: 'active',
      };

      let { data: createdList, error: insertErr } = await neon
        .from('businesses')
        .insert(payload)
        .select();

      // Compatibilidad con esquemas existentes si aún no tienen primary_color
      if (insertErr && insertErr.message.toLowerCase().includes('primary_color')) {
        const { primary_color: _omit, ...compatPayload } = payload;
        const retry = await neon.from('businesses').insert(compatPayload).select();
        createdList = retry.data;
        insertErr = retry.error;
      }

      if (insertErr || !createdList || createdList.length === 0) {
        throw new Error(insertErr?.message || 'No se pudo guardar el negocio.');
      }

      const createdBusiness = createdList[0] as Business;

      const defaultAvailability = [
        { business_id: createdBusiness.id, day_of_week: 1, start_time: '09:00', end_time: '20:00', is_closed: false },
        { business_id: createdBusiness.id, day_of_week: 2, start_time: '09:00', end_time: '20:00', is_closed: false },
        { business_id: createdBusiness.id, day_of_week: 3, start_time: '09:00', end_time: '20:00', is_closed: false },
        { business_id: createdBusiness.id, day_of_week: 4, start_time: '09:00', end_time: '20:00', is_closed: false },
        { business_id: createdBusiness.id, day_of_week: 5, start_time: '09:00', end_time: '20:00', is_closed: false },
        { business_id: createdBusiness.id, day_of_week: 6, start_time: '09:00', end_time: '20:00', is_closed: false },
        { business_id: createdBusiness.id, day_of_week: 0, start_time: '09:00', end_time: '14:00', is_closed: true },
      ];

      const { error: availErr } = await neon.from('availability').insert(defaultAvailability);
      if (availErr) {
        console.error('Error creando horarios por defecto:', availErr.message);
      }

      const sampleServices = [
        {
          business_id: createdBusiness.id,
          name: 'Atención Clásica',
          duration_minutes: 30,
          price: 30,
          is_active: true,
        },
        {
          business_id: createdBusiness.id,
          name: 'Servicio Completo Premium',
          duration_minutes: 60,
          price: 55,
          is_active: true,
        },
      ];

      const { error: servErr } = await neon.from('services').insert(sampleServices);
      if (servErr) {
        console.error('Error creando servicios de ejemplo:', servErr.message);
      }

      setBusiness(createdBusiness);
      navigate('/dashboard');
    } catch (err) {
      setOnboardingError(
        extractErrorMessage(err, 'Ocurrió un error al registrar tu negocio.')
      );
    } finally {
      setOnboardingLoading(false);
    }
  };

  const handleSignOut = async () => {
    disableDemoSession();
    setIsDemoActive(false);
    try {
      await signOutUser();
    } catch {
      // Ignorar si ya expiró o era modo demo
    } finally {
      setUser(null);
      setBusiness(null);
    }
  };

  const scrollToAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    const el = document.getElementById('acceso-negocios');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#090a0f] text-[#f0f4fc] flex flex-col justify-between overflow-x-hidden">
      <div className="max-w-[1520px] mx-auto px-4 sm:px-8 w-full flex-1 flex flex-col justify-between">
        {/* HEADER */}
        <header className="border-b border-white/[0.08] py-4 flex items-center justify-between gap-6 shrink-0">
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <span className="text-[1.4rem] font-extrabold tracking-[-0.03em] text-white whitespace-nowrap font-display">
              Turno<span className="text-[#6366f1]">Pe</span>
            </span>
            <span className="hidden sm:inline-block font-mono text-[0.65rem] px-2 py-0.5 bg-[#6366f1]/15 border border-[#6366f1] rounded text-[#c7d2fe] whitespace-nowrap">
              PERÚ 24/7
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8">
            <a
              href="#como-funciona"
              className="text-[#8b9bb4] hover:text-white text-[0.85rem] font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Cómo funciona
            </a>
            <a
              href="#rubros"
              className="text-[#8b9bb4] hover:text-white text-[0.85rem] font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Rubros
            </a>
            <a
              href="#beneficios"
              className="text-[#8b9bb4] hover:text-white text-[0.85rem] font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Beneficios
            </a>
            <a
              href="#acceso-negocios"
              className="text-[#8b9bb4] hover:text-white text-[0.85rem] font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Acceso
            </a>
          </nav>

          <div className="shrink-0">
            {user && business ? (
              <Link
                to="/dashboard"
                className="bg-[#161b26] hover:bg-white/[0.06] text-white border border-white/[0.08] hover:border-white/20 px-4 sm:px-5 py-2.5 rounded-lg text-[0.85rem] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <span>Ir a mi panel</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => scrollToAuth('register')}
                className="bg-[#161b26] hover:bg-white/[0.06] text-white border border-white/[0.08] hover:border-white/20 px-4 sm:px-5 py-2.5 rounded-lg text-[0.85rem] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Crear mi agenda</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* HERO SPLIT */}
        <main className="py-6 sm:py-8 flex-1 flex flex-col justify-center">
          <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 lg:gap-10 items-center">
            {/* Hero Copy */}
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[0.7rem] tracking-[0.04em] px-3.5 py-1.5 rounded-full bg-[#6366f1]/[0.12] border border-[#6366f1]/35 text-[#a5b4fc] mb-4">
                <span className="w-1.5 h-1.5 rounded-full bg-[#25d366]" />
                <span>AGENDA ONLINE EN PERÚ · PRECIOS EN S/ · CONFIRMACIÓN POR WHATSAPP</span>
              </div>

              <h1 className="text-[clamp(2.1rem,3.1vw,3.2rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-white mb-4 [text-wrap:balance]">
                Tus clientes reservan en 30 segundos. Tú recibes la cita por{' '}
                <span className="bg-gradient-to-r from-[#25d366] to-[#4ade80] bg-clip-text text-transparent">
                  WhatsApp
                </span>
                .
              </h1>

              <p className="text-[0.95rem] leading-[1.55] text-[#8b9bb4] mb-6 max-w-[600px]">
                Diseñado para barberías, clínicas dentales, salones de belleza y centros de
                estética. Comparte tu enlace propio o código QR y olvídate de responder mensajes
                preguntando por horarios libres.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-white/[0.08]">
                <div>
                  <h4 className="text-[0.82rem] font-bold text-[#a5b4fc] mb-1 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    Enlace y QR propios
                  </h4>
                  <p className="text-[0.75rem] text-[#8b9bb4] leading-[1.4]">
                    Tu dirección web lista para Instagram, TikTok y mostrador.
                  </p>
                </div>

                <div>
                  <h4 className="text-[0.82rem] font-bold text-[#6ee7b7] mb-1 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    Bloques sin cruces
                  </h4>
                  <p className="text-[0.75rem] text-[#8b9bb4] leading-[1.4]">
                    Calcula horarios libres cada 30 min según especialista y turno.
                  </p>
                </div>

                <div>
                  <h4 className="text-[0.82rem] font-bold text-[#86efac] mb-1 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    Directo a tu WhatsApp
                  </h4>
                  <p className="text-[0.75rem] text-[#8b9bb4] leading-[1.4]">
                    El cliente envía el resumen completo de su cita con un toque.
                  </p>
                </div>
              </div>
            </div>

            {/* AUTH / ONBOARDING CARD */}
            <div id="acceso-negocios">
              <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-6 sm:p-7 shadow-[0_16px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.05)]">
                {checkingSession ? (
                  <div className="py-12 flex flex-col items-center justify-center text-[#8b9bb4] gap-3">
                    <Loader2 className="w-6 h-6 animate-spin text-[#6366f1]" />
                    <p className="text-sm">Verificando sesión...</p>
                  </div>
                ) : user && business ? (
                  /* Usuario autenticado con negocio configurado */
                  <div className="space-y-5">
                    <div>
                      <span
                        className={`inline-block font-mono text-[0.65rem] font-bold px-2.5 py-0.5 rounded border ${
                          isDemoActive
                            ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        }`}
                      >
                        {isDemoActive ? 'MODO PRUEBA LOCAL' : 'SESIÓN ACTIVA'}
                      </span>
                      <h2 className="text-2xl font-bold text-white mt-2">{business.name}</h2>
                      <p className="text-sm text-[#8b9bb4] mt-1">
                        Tu página pública:{' '}
                        <span className="font-mono text-[#a5b4fc]">/{business.slug}</span>
                      </p>
                    </div>

                    <div className="space-y-3 pt-1">
                      <Link
                        to="/dashboard"
                        className="w-full min-h-[46px] px-4 py-3 bg-[#6366f1] hover:bg-[#4f46e5] text-white font-bold text-sm rounded-lg shadow-[0_4px_16px_rgba(99,102,241,0.25)] flex items-center justify-center gap-2 transition-colors"
                      >
                        Abrir panel de administración
                        <ArrowRight className="w-4 h-4" />
                      </Link>

                      <Link
                        to={`/${business.slug}`}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-[#161b26] hover:bg-white/[0.06] text-[#f0f4fc] border border-white/[0.08] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors"
                      >
                        Ver mi página de reservas
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </div>

                    <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between text-xs text-[#8b9bb4]">
                      <span className="truncate">{user.email}</span>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="inline-flex items-center gap-1.5 text-white hover:text-[#a5b4fc] font-medium cursor-pointer shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                ) : user && !business ? (
                  /* Primer ingreso: formulario rápido de onboarding */
                  <form onSubmit={handleCreateBusiness} className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-block font-mono text-[0.65rem] font-bold px-2 py-0.5 rounded bg-[#6366f1]/15 border border-[#6366f1]/40 text-[#a5b4fc]">
                          PASO FINAL
                        </span>
                        <h2 className="text-xl font-bold text-white mt-1.5">
                          Configura tu negocio
                        </h2>
                        <p className="text-xs text-[#8b9bb4] mt-1">
                          Crearemos tus horarios (Lun–Sáb 09:00–20:00) y 2 servicios de ejemplo.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        title="Cerrar sesión"
                        className="p-2 text-[#8b9bb4] hover:text-white rounded-lg cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    </div>

                    {onboardingError && (
                      <div className="p-3 text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg">
                        {onboardingError}
                      </div>
                    )}

                    <div>
                      <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-1.5">
                        Nombre de tu negocio
                      </label>
                      <input
                        type="text"
                        required
                        value={bizName}
                        onChange={(e) => handleBizNameChange(e.target.value)}
                        placeholder="Ej: Barbería Carlos"
                        className="w-full min-h-[42px] bg-[#090b10] border border-white/[0.08] text-white px-3.5 py-2 rounded-lg text-[0.82rem] outline-none focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/25"
                      />
                    </div>

                    <div>
                      <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-1.5">
                        Enlace único (slug)
                      </label>
                      <div className="flex items-center bg-[#090b10] border border-white/[0.08] rounded-lg overflow-hidden focus-within:border-[#6366f1] focus-within:ring-2 focus-within:ring-[#6366f1]/25">
                        <span className="px-3 py-2 text-xs font-mono text-[#8b9bb4] bg-white/[0.03] border-r border-white/[0.08] shrink-0">
                          /
                        </span>
                        <input
                          type="text"
                          required
                          value={bizSlug}
                          onChange={(e) => handleBizSlugChange(e.target.value)}
                          placeholder="barberia-carlos"
                          className="w-full min-h-[42px] bg-transparent px-3 py-2 text-[0.82rem] font-mono text-white outline-none"
                        />
                      </div>
                      <p className="text-[0.7rem] text-[#8b9bb4] mt-1">
                        Solo minúsculas, números y guiones.
                      </p>
                    </div>

                    <div>
                      <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-1.5">
                        WhatsApp del negocio (Perú)
                      </label>
                      <input
                        type="tel"
                        required
                        value={bizWhatsapp}
                        onChange={(e) => setBizWhatsapp(e.target.value)}
                        placeholder="51999888777"
                        className="w-full min-h-[42px] bg-[#090b10] border border-white/[0.08] text-white font-mono px-3.5 py-2 rounded-lg text-[0.82rem] outline-none focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/25"
                      />
                    </div>

                    <div>
                      <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-1.5">
                        URL del logo (opcional)
                      </label>
                      <div className="flex items-center gap-2.5">
                        <BusinessLogo
                          name={bizName || 'N'}
                          logoUrl={bizLogoUrl}
                          primaryColor={bizPrimaryColor}
                          size="md"
                        />
                        <input
                          type="url"
                          value={bizLogoUrl}
                          onChange={(e) => setBizLogoUrl(e.target.value)}
                          placeholder="https://ejemplo.com/mi-logo.png"
                          className="flex-1 min-h-[42px] bg-[#090b10] border border-white/[0.08] text-white px-3.5 py-2 rounded-lg text-[0.82rem] outline-none focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/25"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-2">
                        Color principal de tu marca
                      </label>
                      <BrandColorPicker
                        value={bizPrimaryColor}
                        onChange={setBizPrimaryColor}
                        compact
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={onboardingLoading}
                      style={{
                        backgroundColor: normalizeHexColor(bizPrimaryColor),
                        color: getContrastTextColor(normalizeHexColor(bizPrimaryColor)),
                      }}
                      className="w-full min-h-[46px] hover:opacity-95 disabled:opacity-60 py-3 rounded-lg font-bold text-[0.85rem] flex items-center justify-center gap-2 transition-opacity cursor-pointer"
                    >
                      {onboardingLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Creando tu agenda...
                        </>
                      ) : (
                        <>
                          Guardar y entrar al panel
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  /* Login / Registro para negocios */
                  <div>
                    <div className="grid grid-cols-2 bg-black/30 p-[3px] rounded-[10px] border border-white/[0.08] mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('register');
                          setAuthError(null);
                        }}
                        className={`min-h-[38px] py-2 text-[0.8rem] font-semibold rounded-[8px] transition-all cursor-pointer whitespace-nowrap ${
                          authMode === 'register'
                            ? 'bg-[#161b26] text-white border border-white/10 shadow-[0_2px_8px_rgba(0,0,0,0.3)]'
                            : 'text-[#8b9bb4] hover:text-white'
                        }`}
                      >
                        Registrar negocio
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('login');
                          setAuthError(null);
                        }}
                        className={`min-h-[38px] py-2 text-[0.8rem] font-semibold rounded-[8px] transition-all cursor-pointer whitespace-nowrap ${
                          authMode === 'login'
                            ? 'bg-[#161b26] text-white border border-white/10 shadow-[0_2px_8px_rgba(0,0,0,0.3)]'
                            : 'text-[#8b9bb4] hover:text-white'
                        }`}
                      >
                        Iniciar sesión
                      </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                      {authError && (
                        <div className="p-3.5 text-xs text-rose-200 bg-rose-500/15 border border-rose-500/35 rounded-xl space-y-2.5">
                          <p className="leading-relaxed">{authError}</p>
                          {authOfferDemo && (
                            <button
                              type="button"
                              onClick={handleEnterLocalDemo}
                              className="w-full min-h-[42px] px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-[#090a0f] font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                              <span>Entrar en modo prueba local</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {authMode === 'register' && (
                        <div>
                          <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-1.5 tracking-[0.02em]">
                            Tu nombre completo
                          </label>
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ej: Carlos Mendoza"
                            className="w-full min-h-[42px] bg-[#090b10] border border-white/[0.08] text-white px-3.5 py-2.5 rounded-lg text-[0.82rem] outline-none focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/25 transition-colors"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-1.5 tracking-[0.02em]">
                          Correo electrónico
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="carlos@tunegocio.pe"
                          className="w-full min-h-[42px] bg-[#090b10] border border-white/[0.08] text-white px-3.5 py-2.5 rounded-lg text-[0.82rem] outline-none focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/25 transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-[0.75rem] font-semibold text-[#8b9bb4] mb-1.5 tracking-[0.02em]">
                          Contraseña
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Mínimo 6 caracteres"
                            className="w-full min-h-[42px] bg-[#090b10] border border-white/[0.08] text-white pl-3.5 pr-10 py-2.5 rounded-lg text-[0.82rem] outline-none focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/25 transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label="Mostrar u ocultar contraseña"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8b9bb4] hover:text-white cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full min-h-[46px] bg-[#6366f1] hover:bg-[#4f46e5] disabled:opacity-60 text-white py-3 rounded-lg font-bold text-[0.85rem] shadow-[0_4px_16px_rgba(99,102,241,0.25)] flex items-center justify-center gap-2 mt-4 transition-colors cursor-pointer"
                      >
                        {authLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            {authMode === 'register' ? 'Creando cuenta...' : 'Ingresando...'}
                          </>
                        ) : authMode === 'register' ? (
                          <>
                            Crear cuenta gratis
                            <ArrowRight className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            Entrar a mi panel
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </form>

                    <div className="mt-4 pt-3.5 border-t border-white/[0.08] text-center">
                      <button
                        type="button"
                        onClick={handleEnterLocalDemo}
                        className="w-full min-h-[40px] px-3.5 py-2 rounded-lg bg-[#161b26] hover:bg-white/[0.06] border border-white/[0.08] hover:border-amber-500/40 text-xs font-semibold text-amber-300 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <span>Entrar en modo prueba local (Barbería Demo)</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>

        {/* BOTTOM DOCK: HOW IT WORKS + RUBROS + BENEFITS */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr_0.85fr] gap-5 py-5 border-t border-white/[0.08] shrink-0">
          {/* PANEL 1: CÓMO FUNCIONA */}
          <section
            id="como-funciona"
            className="bg-[#11141e] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[0.85rem] font-bold text-white">
                  Así funciona para tu negocio y tus clientes
                </h2>
                <span className="font-mono text-[0.65rem] text-[#8b9bb4] shrink-0">01–04</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-[#161b26] border border-white/[0.08] p-3 rounded-lg">
                  <div className="font-mono text-[0.65rem] font-bold text-[#6366f1] mb-1">01</div>
                  <h3 className="text-[0.75rem] font-bold text-white mb-0.5">Crea tu enlace</h3>
                  <p className="text-[0.68rem] text-[#8b9bb4] leading-[1.35]">
                    Registra tu negocio, personaliza servicios en S/ y define horarios.
                  </p>
                </div>

                <div className="bg-[#161b26] border border-white/[0.08] p-3 rounded-lg">
                  <div className="font-mono text-[0.65rem] font-bold text-[#6366f1] mb-1">02</div>
                  <h3 className="text-[0.75rem] font-bold text-white mb-0.5">Comparte tu QR</h3>
                  <p className="text-[0.68rem] text-[#8b9bb4] leading-[1.35]">
                    Pon tu enlace en Instagram o imprime el cartel QR en mostrador.
                  </p>
                </div>

                <div className="bg-[#161b26] border border-white/[0.08] p-3 rounded-lg">
                  <div className="font-mono text-[0.65rem] font-bold text-[#6366f1] mb-1">03</div>
                  <h3 className="text-[0.75rem] font-bold text-white mb-0.5">Cero cruces</h3>
                  <p className="text-[0.68rem] text-[#8b9bb4] leading-[1.35]">
                    Solo muestra bloques libres de 30 min por especialista sin fallas.
                  </p>
                </div>

                <div className="bg-[#161b26] border border-white/[0.08] p-3 rounded-lg">
                  <div className="font-mono text-[0.65rem] font-bold text-[#25d366] mb-1">04</div>
                  <h3 className="text-[0.75rem] font-bold text-white mb-0.5">
                    Confirma WhatsApp
                  </h3>
                  <p className="text-[0.68rem] text-[#8b9bb4] leading-[1.35]">
                    El cliente manda su resumen y respondes recordatorios en un clic.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* PANEL 2: RUBROS */}
          <section
            id="rubros"
            className="bg-[#11141e] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[0.85rem] font-bold text-white">
                  Pensado para los rubros con mayor demanda
                </h2>
                <span className="font-mono text-[0.65rem] text-[#8b9bb4] shrink-0">Perú</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="bg-[#161b26] border border-white/[0.08] rounded-lg p-3 flex flex-col justify-between">
                  <div>
                    <div className="mb-1.5">
                      <span className="inline-block font-mono text-[0.62rem] font-semibold px-1.5 py-0.5 rounded bg-[#6366f1]/15 text-[#a5b4fc]">
                        BARBERÍAS
                      </span>
                    </div>
                    <h3 className="text-[0.75rem] font-bold text-white">
                      Barberías y Peluquerías
                    </h3>
                    <p className="text-[0.66rem] text-[#8b9bb4] leading-[1.3] mt-1">
                      Agendas separadas por barbero para corte y barba.
                    </p>
                  </div>
                  <div className="mt-2.5 pt-1.5 border-t border-white/[0.05] flex justify-between text-[0.68rem]">
                    <span className="text-[#8b9bb4]">Corte + Barba</span>
                    <span className="font-mono font-bold text-white tabular-nums">S/ 45.00</span>
                  </div>
                </div>

                <div className="bg-[#161b26] border border-white/[0.08] rounded-lg p-3 flex flex-col justify-between">
                  <div>
                    <div className="mb-1.5">
                      <span className="inline-block font-mono text-[0.62rem] font-semibold px-1.5 py-0.5 rounded bg-[#10b981]/15 text-[#6ee7b7]">
                        DENTALES
                      </span>
                    </div>
                    <h3 className="text-[0.75rem] font-bold text-white">Clínicas Dentales</h3>
                    <p className="text-[0.66rem] text-[#8b9bb4] leading-[1.3] mt-1">
                      Profilaxis, evaluaciones y ortodoncia organizada.
                    </p>
                  </div>
                  <div className="mt-2.5 pt-1.5 border-t border-white/[0.05] flex justify-between text-[0.68rem]">
                    <span className="text-[#8b9bb4]">Limpieza Dental</span>
                    <span className="font-mono font-bold text-white tabular-nums">S/ 90.00</span>
                  </div>
                </div>

                <div className="bg-[#161b26] border border-white/[0.08] rounded-lg p-3 flex flex-col justify-between">
                  <div>
                    <div className="mb-1.5">
                      <span className="inline-block font-mono text-[0.62rem] font-semibold px-1.5 py-0.5 rounded bg-[#f59e0b]/15 text-[#fcd34d]">
                        ESTÉTICA
                      </span>
                    </div>
                    <h3 className="text-[0.75rem] font-bold text-white">Salones y Estética</h3>
                    <p className="text-[0.66rem] text-[#8b9bb4] leading-[1.3] mt-1">
                      Pestañas, manicure y faciales con duración exacta.
                    </p>
                  </div>
                  <div className="mt-2.5 pt-1.5 border-t border-white/[0.05] flex justify-between text-[0.68rem]">
                    <span className="text-[#8b9bb4]">Limpieza Facial</span>
                    <span className="font-mono font-bold text-white tabular-nums">S/ 80.00</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* PANEL 3: BENEFICIOS CALLOUT */}
          <section
            id="beneficios"
            className="border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between bg-gradient-to-br from-[#6366f1]/10 to-[#10b981]/5"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[0.85rem] font-bold text-white">
                  Control total desde tu celular
                </h2>
                <span className="font-mono text-[0.65rem] text-[#8b9bb4] shrink-0">Panel</span>
              </div>
              <ul className="space-y-2 mb-4">
                <li className="text-[0.72rem] text-slate-300 flex items-start gap-2 leading-[1.35]">
                  <Check className="w-3.5 h-3.5 text-[#6366f1] shrink-0 mt-0.5" />
                  <span>
                    Cambia el estado de cada cita (pendiente, confirmada, completada) en un toque.
                  </span>
                </li>
                <li className="text-[0.72rem] text-slate-300 flex items-start gap-2 leading-[1.35]">
                  <Check className="w-3.5 h-3.5 text-[#10b981] shrink-0 mt-0.5" />
                  <span>
                    Activa o pausa servicios y especialistas en segundos sin perder historial.
                  </span>
                </li>
                <li className="text-[0.72rem] text-slate-300 flex items-start gap-2 leading-[1.35]">
                  <Check className="w-3.5 h-3.5 text-[#6366f1] shrink-0 mt-0.5" />
                  <span>Configura feriados o días cerrados de lunes a domingo cuando quieras.</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => scrollToAuth('register')}
              className="w-full min-h-[40px] bg-white hover:bg-slate-200 text-[#090a0f] py-2.5 px-4 rounded-lg font-bold text-[0.78rem] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Empezar ahora gratis</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>
        </div>

        {/* FOOTER */}
        <footer className="border-t border-white/[0.08] py-5 flex flex-col items-center justify-center gap-2.5 text-center shrink-0">
          <p className="text-xs text-[#8b9bb4]">
            <span className="font-bold text-white">TurnoPe</span> · Reservas y citas online para negocios en Perú
          </p>
          <div className="inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-indigo-950/50 border border-indigo-500/30 shadow-[0_4px_16px_rgba(99,102,241,0.12)]">
            <Headphones className="w-4 h-4 text-indigo-400 shrink-0" aria-hidden="true" />
            <span className="text-sm font-medium text-slate-200">
              Powered by <span className="font-semibold text-white">F-Nexus Systems</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            className="mt-0.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-300 hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Panel Admin</span>
          </button>
        </footer>
      </div>

      <AdminPanelModal
        isOpen={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        onDemoBusinessUpdated={loadUserAndBusiness}
      />
    </div>
  );
}
