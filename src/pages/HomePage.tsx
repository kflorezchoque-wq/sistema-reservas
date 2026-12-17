import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  MessageCircle,
  QrCode,
  Scissors,
  Sparkles,
  Stethoscope,
  Store,
} from 'lucide-react';
import { neon } from '../lib/neon';
import {
  extractErrorMessage,
  getCurrentUser,
  isNeonConfigured,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
} from '../lib/auth';
import { isValidPeruWhatsapp, isValidSlug, normalizePeruWhatsapp, slugify } from '../lib/utils';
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

  // Onboarding del negocio (primer ingreso)
  const [bizName, setBizName] = useState('');
  const [bizSlug, setBizSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [bizWhatsapp, setBizWhatsapp] = useState('51');
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const neonReady = isNeonConfigured();

  const loadUserAndBusiness = async () => {
    setCheckingSession(true);
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
      if (currentUser) {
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
      } else {
        setBusiness(null);
      }
    } catch {
      setUser(null);
      setBusiness(null);
    } finally {
      setCheckingSession(false);
    }
  };

  useEffect(() => {
    loadUserAndBusiness();
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!neonReady) {
      setAuthError(
        'Falta configurar VITE_NEON_AUTH_URL y VITE_NEON_DATA_API_URL en las variables de entorno.'
      );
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
      setAuthError(extractErrorMessage(err, 'No se pudo autenticar. Inténtalo de nuevo.'));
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

    setOnboardingLoading(true);
    try {
      // Verificar si el slug ya existe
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

      // 1. Insertar negocio
      const { data: createdList, error: insertErr } = await neon
        .from('businesses')
        .insert({
          owner_id: user.id,
          name: cleanName,
          slug: cleanSlug,
          whatsapp: normalizedWa,
          subscription_status: 'active',
        })
        .select();

      if (insertErr || !createdList || createdList.length === 0) {
        throw new Error(insertErr?.message || 'No se pudo guardar el negocio.');
      }

      const createdBusiness = createdList[0] as Business;

      // 2. Crear horarios automáticos: Lunes a Sábado 09:00 a 20:00, Domingo cerrado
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

      // 3. Crear 2 servicios de ejemplo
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
    try {
      await signOutUser();
      setUser(null);
      setBusiness(null);
    } catch {
      // Ignorar si ya expiró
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
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      {/* Top Bar Contract: 3 zonas exactas */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-zinc-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-xl font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 font-display"
          >
            TurnoPe
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600">
            <a
              href="#como-funciona"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Cómo funciona
            </a>
            <a
              href="#rubros"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Rubros
            </a>
            <a
              href="#beneficios"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Beneficios
            </a>
            <a
              href="#acceso-negocios"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Acceso
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {user && business ? (
              <Link
                to="/dashboard"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Ir a mi panel
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => scrollToAuth('register')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Crear mi agenda
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero + Auth / Onboarding Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pt-14 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Columna izquierda: Propuesta de valor */}
            <div className="lg:col-span-7 flex flex-col justify-between py-2">
              <div>
                <p className="text-xs sm:text-sm font-medium text-emerald-700 tracking-tight mb-3">
                  Agenda online para negocios en Perú · Precios en S/ · Confirmación por WhatsApp
                </p>

                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-zinc-900 leading-[1.1] max-w-2xl [text-wrap:balance]">
                  Tus clientes reservan en 30 segundos. Tú recibes la cita por WhatsApp.
                </h1>

                <p className="mt-5 text-base sm:text-lg text-zinc-600 leading-relaxed max-w-xl">
                  Diseñado para barberías, clínicas dentales, salones de belleza y centros de
                  estética. Comparte tu enlace propio o código QR y olvídate de responder mensajes
                  preguntando por horarios libres.
                </p>
              </div>

              {/* Puntos clave sin cajas anidadas */}
              <div className="mt-8 pt-6 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">Enlace y QR propios</p>
                  <p className="text-sm text-zinc-600 mt-1">
                    Tu dirección web lista para Instagram, TikTok y mostrador.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-900">Bloques sin cruces</p>
                  <p className="text-sm text-zinc-600 mt-1">
                    Calcula horarios libres cada 30 min según especialista y turno.
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-900">Directo a tu WhatsApp</p>
                  <p className="text-sm text-zinc-600 mt-1">
                    El cliente envía el resumen completo de su cita con un toque.
                  </p>
                </div>
              </div>
            </div>

            {/* Columna derecha: Auth o Onboarding o Acceso directo */}
            <div id="acceso-negocios" className="lg:col-span-5 flex flex-col">
              <div className="flex-1 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-7 flex flex-col justify-center">
                {checkingSession ? (
                  <div className="py-12 flex flex-col items-center justify-center text-zinc-500 gap-3">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                    <p className="text-sm">Verificando sesión...</p>
                  </div>
                ) : user && business ? (
                  /* Usuario autenticado con negocio configurado */
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs font-medium text-emerald-700">Sesión activa</p>
                      <h2 className="text-2xl font-bold text-zinc-900 mt-1">{business.name}</h2>
                      <p className="text-sm text-zinc-600 mt-1">
                        Tu página pública:{' '}
                        <span className="font-mono text-zinc-900">/{business.slug}</span>
                      </p>
                    </div>

                    <div className="space-y-3 pt-2">
                      <Link
                        to="/dashboard"
                        className="w-full min-h-[48px] px-4 py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors"
                      >
                        Abrir panel de administración
                        <ArrowRight className="w-4 h-4" />
                      </Link>

                      <Link
                        to={`/${business.slug}`}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 font-medium text-sm rounded-xl flex items-center justify-center gap-2 transition-colors"
                      >
                        Ver mi página de reservas
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </div>

                    <div className="pt-4 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-500">
                      <span className="truncate">{user.email}</span>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="inline-flex items-center gap-1.5 text-zinc-700 hover:text-zinc-900 font-medium cursor-pointer shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                ) : user && !business ? (
                  /* Primer ingreso: formulario rápido de onboarding del negocio */
                  <form onSubmit={handleCreateBusiness} className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-emerald-700">Paso final</p>
                        <h2 className="text-xl font-bold text-zinc-900 mt-0.5">
                          Configura tu negocio
                        </h2>
                        <p className="text-sm text-zinc-600 mt-1">
                          Crearemos tus horarios de lunes a sábado (09:00 a 20:00) y 2 servicios de
                          ejemplo automáticamente.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        title="Cerrar sesión"
                        className="p-2 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    </div>

                    {onboardingError && (
                      <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
                        {onboardingError}
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        Nombre de tu negocio
                      </label>
                      <input
                        type="text"
                        required
                        value={bizName}
                        onChange={(e) => handleBizNameChange(e.target.value)}
                        placeholder="Ej: Barbería Carlos"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        Enlace único (slug)
                      </label>
                      <div className="flex items-center border border-zinc-300 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-emerald-600 focus-within:border-emerald-600 bg-white">
                        <span className="px-3 py-2.5 text-xs font-mono text-zinc-500 bg-zinc-50 border-r border-zinc-200 shrink-0">
                          /
                        </span>
                        <input
                          type="text"
                          required
                          value={bizSlug}
                          onChange={(e) => handleBizSlugChange(e.target.value)}
                          placeholder="barberia-carlos"
                          className="w-full min-h-[44px] px-3 py-2.5 text-sm font-mono text-zinc-900 focus:outline-none"
                        />
                      </div>
                      <p className="text-xs text-zinc-500 mt-1">
                        Solo minúsculas, números y guiones. Sin espacios ni tildes.
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                        WhatsApp del negocio (Perú)
                      </label>
                      <input
                        type="tel"
                        required
                        value={bizWhatsapp}
                        onChange={(e) => setBizWhatsapp(e.target.value)}
                        placeholder="51999888777"
                        className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono bg-white border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                      <p className="text-xs text-zinc-500 mt-1">
                        Incluye el código 51 seguido de tus 9 dígitos (ej: 51999888777).
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={onboardingLoading}
                      className="w-full min-h-[48px] px-4 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                    <div className="grid grid-cols-2 p-1 bg-zinc-100 rounded-xl mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('register');
                          setAuthError(null);
                        }}
                        className={`min-h-[40px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          authMode === 'register'
                            ? 'bg-white text-zinc-900 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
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
                        className={`min-h-[40px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          authMode === 'login'
                            ? 'bg-white text-zinc-900 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        Iniciar sesión
                      </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="space-y-4">
                      {authError && (
                        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
                          {authError}
                        </div>
                      )}

                      {authMode === 'register' && (
                        <div>
                          <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                            Tu nombre completo
                          </label>
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ej: Carlos Mendoza"
                            className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                          Correo electrónico
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="carlos@tunegocio.pe"
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                          Contraseña
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Mínimo 6 caracteres"
                            className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-sm bg-white border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label="Mostrar u ocultar contraseña"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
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
                        className="w-full min-h-[48px] px-4 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Cómo funciona */}
        <section id="como-funciona" className="border-t border-zinc-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
                Así funciona para tu negocio y tus clientes
              </h2>
              <p className="text-zinc-600 mt-2 text-base">
                Sin aplicaciones complicadas que descargar. Todo corre rápido desde el navegador del
                celular.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="p-5 rounded-2xl border border-zinc-200 bg-zinc-50/50">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
                  <Store className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-zinc-900">01. Crea tu enlace</h3>
                <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
                  Registra tu negocio, personaliza tus servicios en S/ y define tu horario de
                  atención.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-zinc-200 bg-zinc-50/50">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
                  <QrCode className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-zinc-900">02. Comparte tu QR</h3>
                <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
                  Pon tu enlace en Instagram o imprime el cartel QR para que tus clientes reserven en
                  el local.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-zinc-200 bg-zinc-50/50">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-zinc-900">03. Cero cruces</h3>
                <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
                  El sistema solo muestra bloques libres de 30 min por especialista, sin exponer datos
                  privados.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-zinc-200 bg-zinc-50/50">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-zinc-900">04. Confirma por WhatsApp</h3>
                <p className="text-sm text-zinc-600 mt-1.5 leading-relaxed">
                  El cliente envía su resumen a tu WhatsApp y tú puedes mandarle recordatorios en un
                  clic.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Rubros en Perú */}
        <section id="rubros" className="border-t border-zinc-200 bg-zinc-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
                Pensado para los rubros con mayor demanda en Perú
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-zinc-200 rounded-2xl p-6">
                <Scissors className="w-6 h-6 text-zinc-900 mb-4" />
                <h3 className="text-lg font-bold text-zinc-900">Barberías y Peluquerías</h3>
                <p className="text-sm text-zinc-600 mt-2">
                  Cada barbero tiene su agenda separada. Tus clientes eligen corte, barba y horario
                  favorito.
                </p>
                <div className="mt-4 pt-4 border-t border-zinc-100 flex items-center justify-between text-sm">
                  <span className="text-zinc-500">Corte + Barba</span>
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    S/ 45.00
                  </span>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl p-6">
                <Stethoscope className="w-6 h-6 text-zinc-900 mb-4" />
                <h3 className="text-lg font-bold text-zinc-900">Clínicas Dentales</h3>
                <p className="text-sm text-zinc-600 mt-2">
                  Organiza evaluaciones, profilaxis y controles de ortodoncia con recordatorios por
                  WhatsApp.
                </p>
                <div className="mt-4 pt-4 border-t border-zinc-100 flex items-center justify-between text-sm">
                  <span className="text-zinc-500">Limpieza Dental</span>
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    S/ 90.00
                  </span>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl p-6">
                <Sparkles className="w-6 h-6 text-zinc-900 mb-4" />
                <h3 className="text-lg font-bold text-zinc-900">Salones y Estética</h3>
                <p className="text-sm text-zinc-600 mt-2">
                  Controla citas de manicure, pestañas, faciales y masajes con duración exacta por
                  servicio.
                </p>
                <div className="mt-4 pt-4 border-t border-zinc-100 flex items-center justify-between text-sm">
                  <span className="text-zinc-500">Limpieza Facial</span>
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    S/ 80.00
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Beneficios */}
        <section id="beneficios" className="border-t border-zinc-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
                  Control total desde tu celular
                </h2>
                <ul className="mt-6 space-y-3.5 text-sm sm:text-base text-zinc-700">
                  <li className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>
                      Cambia el estado de cada cita (pendiente, confirmada, completada o cancelada)
                      en un toque.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>
                      Activa o pausa servicios y especialistas en segundos sin perder historial.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>
                      Configura feriados o días cerrados de lunes a domingo en cualquier momento.
                    </span>
                  </li>
                </ul>
              </div>
              <div className="lg:col-span-5 flex lg:justify-end">
                <button
                  type="button"
                  onClick={() => scrollToAuth('register')}
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3.5 bg-zinc-900 hover:bg-zinc-800 text-white font-semibold text-sm rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Empezar ahora gratis
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 bg-zinc-50 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-zinc-500">
          <span className="font-bold text-zinc-900 font-display">TurnoPe</span>
          <span>Reservas y citas online para negocios en Perú</span>
        </div>
      </footer>
    </div>
  );
}
