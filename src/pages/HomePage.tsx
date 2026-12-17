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
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zonas exactas */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-indigo-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-xl font-extrabold tracking-tight text-indigo-600 whitespace-nowrap shrink-0 font-display"
          >
            TurnoPe
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#como-funciona"
              className="hover:text-indigo-600 transition-colors whitespace-nowrap shrink-0"
            >
              Cómo funciona
            </a>
            <a
              href="#rubros"
              className="hover:text-indigo-600 transition-colors whitespace-nowrap shrink-0"
            >
              Rubros
            </a>
            <a
              href="#beneficios"
              className="hover:text-indigo-600 transition-colors whitespace-nowrap shrink-0"
            >
              Beneficios
            </a>
            <a
              href="#acceso-negocios"
              className="hover:text-indigo-600 transition-colors whitespace-nowrap shrink-0"
            >
              Acceso
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {user && business ? (
              <Link
                to="/dashboard"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                Ir a mi panel
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => scrollToAuth('register')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Crear mi agenda
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero + Auth / Onboarding Split con degradado sutil */}
        <section className="bg-gradient-to-br from-indigo-50 via-white to-emerald-50 border-b border-indigo-100/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pt-14 sm:pb-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              {/* Columna izquierda: Propuesta de valor */}
              <div className="lg:col-span-7 flex flex-col justify-between py-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100/80 text-indigo-700 border border-indigo-200/80 mb-4">
                    Agenda online en Perú · Precios en S/ · Confirmación por WhatsApp
                  </span>

                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.1] max-w-2xl [text-wrap:balance]">
                    Tus clientes reservan en 30 segundos. Tú recibes la cita por{' '}
                    <span className="text-indigo-600">WhatsApp</span>.
                  </h1>

                  <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                    Diseñado para barberías, clínicas dentales, salones de belleza y centros de
                    estética. Comparte tu enlace propio o código QR y olvídate de responder mensajes
                    preguntando por horarios libres.
                  </p>
                </div>

                {/* Puntos clave */}
                <div className="mt-8 pt-6 border-t border-indigo-100 grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div>
                    <p className="text-sm font-bold text-indigo-700">Enlace y QR propios</p>
                    <p className="text-sm text-slate-600 mt-1">
                      Tu dirección web lista para Instagram, TikTok y mostrador.
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-emerald-700">Bloques sin cruces</p>
                    <p className="text-sm text-slate-600 mt-1">
                      Calcula horarios libres cada 30 min según especialista y turno.
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#16A34A]">Directo a tu WhatsApp</p>
                    <p className="text-sm text-slate-600 mt-1">
                      El cliente envía el resumen completo de su cita con un toque.
                    </p>
                  </div>
                </div>
              </div>

              {/* Columna derecha: Auth o Onboarding o Acceso directo */}
              <div id="acceso-negocios" className="lg:col-span-5 flex flex-col">
                <div className="flex-1 bg-white border border-slate-200/80 shadow-md rounded-2xl p-6 sm:p-7 flex flex-col justify-center">
                  {checkingSession ? (
                    <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-3">
                      <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                      <p className="text-sm">Verificando sesión...</p>
                    </div>
                  ) : user && business ? (
                    /* Usuario autenticado con negocio configurado */
                    <div className="space-y-5">
                      <div>
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Sesión activa
                        </span>
                        <h2 className="text-2xl font-bold text-slate-900 mt-2">{business.name}</h2>
                        <p className="text-sm text-slate-600 mt-1">
                          Tu página pública:{' '}
                          <span className="font-mono font-medium text-indigo-600">
                            /{business.slug}
                          </span>
                        </p>
                      </div>

                      <div className="space-y-3 pt-2">
                        <Link
                          to="/dashboard"
                          className="w-full min-h-[48px] px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors"
                        >
                          Abrir panel de administración
                          <ArrowRight className="w-4 h-4" />
                        </Link>

                        <Link
                          to={`/${business.slug}`}
                          className="w-full min-h-[44px] px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors"
                        >
                          Ver mi página de reservas
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                      </div>

                      <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span className="truncate">{user.email}</span>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          className="inline-flex items-center gap-1.5 text-slate-700 hover:text-indigo-600 font-medium cursor-pointer shrink-0"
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
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            Paso final
                          </span>
                          <h2 className="text-xl font-bold text-slate-900 mt-1.5">
                            Configura tu negocio
                          </h2>
                          <p className="text-sm text-slate-600 mt-1">
                            Crearemos tus horarios de lunes a sábado (09:00 a 20:00) y 2 servicios de
                            ejemplo automáticamente.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleSignOut}
                          title="Cerrar sesión"
                          className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                        </button>
                      </div>

                      {onboardingError && (
                        <div className="p-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
                          {onboardingError}
                        </div>
                      )}

                      <div>
                        <label className="block text-sm font-medium text-slate-800 mb-1.5">
                          Nombre de tu negocio
                        </label>
                        <input
                          type="text"
                          required
                          value={bizName}
                          onChange={(e) => handleBizNameChange(e.target.value)}
                          placeholder="Ej: Barbería Carlos"
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-800 mb-1.5">
                          Enlace único (slug)
                        </label>
                        <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-indigo-600 focus-within:border-indigo-600 bg-white">
                          <span className="px-3 py-2.5 text-xs font-mono text-slate-500 bg-slate-50 border-r border-slate-200 shrink-0">
                            /
                          </span>
                          <input
                            type="text"
                            required
                            value={bizSlug}
                            onChange={(e) => handleBizSlugChange(e.target.value)}
                            placeholder="barberia-carlos"
                            className="w-full min-h-[44px] px-3 py-2.5 text-sm font-mono text-slate-900 focus:outline-none"
                          />
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Solo minúsculas, números y guiones. Sin espacios ni tildes.
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-800 mb-1.5">
                          WhatsApp del negocio (Perú)
                        </label>
                        <input
                          type="tel"
                          required
                          value={bizWhatsapp}
                          onChange={(e) => setBizWhatsapp(e.target.value)}
                          placeholder="51999888777"
                          className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                        />
                        <p className="text-xs text-slate-500 mt-1">
                          Incluye el código 51 seguido de tus 9 dígitos (ej: 51999888777).
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={onboardingLoading}
                        className="w-full min-h-[48px] px-4 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-sm rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                      <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl mb-5">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('register');
                            setAuthError(null);
                          }}
                          className={`min-h-[40px] px-3 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            authMode === 'register'
                              ? 'bg-white text-indigo-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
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
                              ? 'bg-white text-indigo-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Iniciar sesión
                        </button>
                      </div>

                      <form onSubmit={handleAuthSubmit} className="space-y-4">
                        {authError && (
                          <div className="p-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
                            {authError}
                          </div>
                        )}

                        {authMode === 'register' && (
                          <div>
                            <label className="block text-sm font-medium text-slate-800 mb-1.5">
                              Tu nombre completo
                            </label>
                            <input
                              type="text"
                              required
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Ej: Carlos Mendoza"
                              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-sm font-medium text-slate-800 mb-1.5">
                            Correo electrónico
                          </label>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="carlos@tunegocio.pe"
                            className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-slate-800 mb-1.5">
                            Contraseña
                          </label>
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Mínimo 6 caracteres"
                              className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              aria-label="Mostrar u ocultar contraseña"
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-indigo-600 cursor-pointer"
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
                          className="w-full min-h-[48px] px-4 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-sm rounded-xl shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
          </div>
        </section>

        {/* Cómo funciona */}
        <section id="como-funciona" className="bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Así funciona para tu negocio y tus clientes
              </h2>
              <p className="text-slate-600 mt-2 text-base">
                Sin aplicaciones complicadas que descargar. Todo corre rápido desde el navegador del
                celular.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="p-5 rounded-2xl border border-slate-200/80 bg-white shadow-md">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center mb-4">
                  <Store className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">01. Crea tu enlace</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Registra tu negocio, personaliza tus servicios en S/ y define tu horario de
                  atención.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200/80 bg-white shadow-md">
                <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 flex items-center justify-center mb-4">
                  <QrCode className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">02. Comparte tu QR</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Pon tu enlace en Instagram o imprime el cartel QR para que tus clientes reserven en
                  el local.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200/80 bg-white shadow-md">
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center mb-4">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">03. Cero cruces</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  El sistema solo muestra bloques libres de 30 min por especialista, sin exponer datos
                  privados.
                </p>
              </div>

              <div className="p-5 rounded-2xl border border-slate-200/80 bg-white shadow-md">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#25D366] border border-emerald-100 flex items-center justify-center mb-4">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">04. Confirma por WhatsApp</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  El cliente envía su resumen a tu WhatsApp y tú puedes mandarle recordatorios en un
                  clic.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Rubros en Perú con badges de colores suaves */}
        <section id="rubros" className="border-t border-slate-200/80 bg-slate-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Pensado para los rubros con mayor demanda en Perú
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center">
                      <Scissors className="w-5 h-5" />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Barberías
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">Barberías y Peluquerías</h3>
                  <p className="text-sm text-slate-600 mt-2">
                    Cada barbero tiene su agenda separada. Tus clientes eligen corte, barba y
                    horario favorito.
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
                  <span className="text-slate-500">Corte + Barba</span>
                  <span className="font-mono font-bold text-indigo-700 tabular-nums">
                    S/ 45.00
                  </span>
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Clínicas Dentales
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">Clínicas Dentales</h3>
                  <p className="text-sm text-slate-600 mt-2">
                    Organiza evaluaciones, profilaxis y controles de ortodoncia con recordatorios
                    por WhatsApp.
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
                  <span className="text-slate-500">Limpieza Dental</span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    S/ 90.00
                  </span>
                </div>
              </div>

              <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                      Salones y Estética
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">Salones y Estética</h3>
                  <p className="text-sm text-slate-600 mt-2">
                    Controla citas de manicure, pestañas, faciales y masajes con duración exacta por
                    servicio.
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
                  <span className="text-slate-500">Limpieza Facial</span>
                  <span className="font-mono font-bold text-amber-700 tabular-nums">
                    S/ 80.00
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Beneficios */}
        <section id="beneficios" className="border-t border-slate-200/80 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
            <div className="bg-gradient-to-r from-indigo-50 via-white to-emerald-50 border border-indigo-100 rounded-3xl p-6 sm:p-10 shadow-md grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Control total desde tu celular
                </h2>
                <ul className="mt-6 space-y-3.5 text-sm sm:text-base text-slate-700">
                  <li className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                    <span>
                      Cambia el estado de cada cita (pendiente, confirmada, completada o cancelada)
                      en un toque.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      Activa o pausa servicios y especialistas en segundos sin perder historial.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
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
                  className="w-full sm:w-auto min-h-[48px] px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-md inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Empezar ahora gratis
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <span className="font-extrabold text-indigo-600 font-display">TurnoPe</span>
          <span>Reservas y citas online para negocios en Perú</span>
        </div>
      </footer>
    </div>
  );
}
