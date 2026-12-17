import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Headphones,
  Loader2,
  MessageCircle,
  RefreshCw,
  Scissors,
  User,
} from 'lucide-react';
import { neon } from '../lib/neon';
import { extractErrorMessage } from '../lib/auth';
import {
  getDemoState,
  isDemoSessionActive,
  mutateDemoState,
} from '../lib/demoMode';
import {
  computeAvailableSlots,
  DEFAULT_BRAND_COLOR,
  formatCurrencyPEN,
  formatReadableDate,
  getAccentReadableOnDark,
  getContrastTextColor,
  getLimaNow,
  getUpcomingDates,
  hexToRgba,
  normalizeHexColor,
  normalizePeruWhatsapp,
  normalizeTimeHHMM,
  type TimeSlotOption,
} from '../lib/utils';
import BusinessLogo from '../components/BusinessLogo';
import type {
  Availability,
  Business,
  PublicBusySlot,
  Service,
  StaffMember,
} from '../types/database';

interface ConfirmedBooking {
  serviceName: string;
  servicePrice: number;
  serviceDuration: number;
  staffName: string | null;
  dateISO: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string;
  notes: string;
}

export default function BookingPage() {
  const { slug } = useParams<{ slug: string }>();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDemoBooking, setIsDemoBooking] = useState(false);
  const [business, setBusiness] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [availability, setAvailability] = useState<Availability[]>([]);
  const [busySlots, setBusySlots] = useState<PublicBusySlot[]>([]);

  const upcomingDates = useMemo(() => getUpcomingDates(14), []);

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('any');
  const [selectedDate, setSelectedDate] = useState<string>(upcomingDates[0]?.dateISO || '');
  const [selectedSlot, setSelectedSlot] = useState<TimeSlotOption | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedBooking | null>(null);

  const applyDemoData = () => {
    const demo = getDemoState();
    setIsDemoBooking(true);
    setBusiness(demo.business);

    if ((demo.business.subscription_status || '').toLowerCase().trim() === 'expired') {
      return;
    }

    const activeServices = demo.services.filter((s) => s.is_active);
    const activeStaff = demo.staff.filter((st) => st.is_active);
    const demoBusy: PublicBusySlot[] = demo.appointments
      .filter((a) => a.status !== 'cancelled')
      .map((a) => ({
        id: a.id,
        business_id: a.business_id,
        staff_id: a.staff_id,
        appointment_date: a.appointment_date,
        start_time: a.start_time,
        end_time: a.end_time,
        status: a.status,
      }));

    setServices(activeServices);
    setStaff(activeStaff);
    setAvailability(demo.availability);
    setBusySlots(demoBusy);

    if (activeServices.length > 0 && !selectedServiceId) {
      setSelectedServiceId(activeServices[0].id);
    }

    const firstOpenDay = upcomingDates.find((d) => {
      const av = demo.availability.find((a) => a.day_of_week === d.dayOfWeek);
      return av && !av.is_closed;
    });
    if (firstOpenDay) {
      setSelectedDate(firstOpenDay.dateISO);
    }
  };

  const fetchBusinessData = async () => {
    if (!slug) return;
    setLoading(true);
    setLoadError(null);

    if (slug === 'barberia-demo' && (isDemoSessionActive() || !import.meta.env.VITE_NEON_DATA_API_URL)) {
      applyDemoData();
      setLoading(false);
      return;
    }

    try {
      setIsDemoBooking(false);
      const { data: bizList, error: bizErr } = await neon
        .from('businesses')
        .select('*')
        .eq('slug', slug)
        .limit(1);

      if (bizErr) {
        throw new Error(bizErr.message);
      }

      if (!bizList || bizList.length === 0) {
        if (slug === 'barberia-demo') {
          applyDemoData();
          setLoading(false);
          return;
        }
        setBusiness(null);
        setLoading(false);
        return;
      }

      const biz = bizList[0] as Business;
      setBusiness(biz);

      if ((biz.subscription_status || '').toLowerCase().trim() === 'expired') {
        setLoading(false);
        return;
      }

      const { dateISO: todayISO } = getLimaNow();

      const [servRes, staffRes, availRes, busyRes] = await Promise.all([
        neon
          .from('services')
          .select('*')
          .eq('business_id', biz.id)
          .eq('is_active', true)
          .order('price', { ascending: true }),
        neon
          .from('staff')
          .select('*')
          .eq('business_id', biz.id)
          .eq('is_active', true)
          .order('name', { ascending: true }),
        neon
          .from('availability')
          .select('*')
          .eq('business_id', biz.id),
        neon
          .from('public_busy_slots')
          .select('*')
          .eq('business_id', biz.id)
          .gte('appointment_date', todayISO),
      ]);

      const loadedServices = (servRes.data as Service[]) || [];
      const loadedStaff = (staffRes.data as StaffMember[]) || [];
      const loadedAvailability = (availRes.data as Availability[]) || [];
      const loadedBusy = (busyRes.data as PublicBusySlot[]) || [];

      setServices(loadedServices);
      setStaff(loadedStaff);
      setAvailability(loadedAvailability);
      setBusySlots(loadedBusy);

      if (loadedServices.length > 0 && !selectedServiceId) {
        setSelectedServiceId(loadedServices[0].id);
      }

      const firstOpenDay = upcomingDates.find((d) => {
        const av = loadedAvailability.find((a) => a.day_of_week === d.dayOfWeek);
        return av && !av.is_closed;
      });
      if (firstOpenDay) {
        setSelectedDate(firstOpenDay.dateISO);
      }
    } catch (err) {
      if (slug === 'barberia-demo') {
        applyDemoData();
      } else {
        setLoadError(
          extractErrorMessage(err, 'No se pudo cargar la agenda de este negocio.')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBusinessData();
  }, [slug]);

  const brandColor = useMemo(
    () => normalizeHexColor(business?.primary_color || DEFAULT_BRAND_COLOR),
    [business?.primary_color]
  );
  const brandContrast = useMemo(() => getContrastTextColor(brandColor), [brandColor]);
  const brandAccentText = useMemo(() => getAccentReadableOnDark(brandColor), [brandColor]);
  const brandTintBg = useMemo(() => hexToRgba(brandColor, 0.16), [brandColor]);
  const brandTintBorder = useMemo(() => hexToRgba(brandColor, 0.48), [brandColor]);
  const brandGlow = useMemo(() => hexToRgba(brandColor, 0.28), [brandColor]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) || null,
    [services, selectedServiceId]
  );

  const selectedDateMeta = useMemo(
    () => upcomingDates.find((d) => d.dateISO === selectedDate),
    [upcomingDates, selectedDate]
  );

  const availabilityForSelectedDay = useMemo(() => {
    if (!selectedDateMeta) return undefined;
    return availability.find((a) => a.day_of_week === selectedDateMeta.dayOfWeek);
  }, [availability, selectedDateMeta]);

  const availableSlots = useMemo(() => {
    if (!selectedService || !selectedDate) return [];
    return computeAvailableSlots({
      dateISO: selectedDate,
      availabilityForDay: availabilityForSelectedDay,
      durationMinutes: selectedService.duration_minutes,
      busySlots,
      activeStaff: staff,
      selectedStaffId,
    });
  }, [
    selectedService,
    selectedDate,
    availabilityForSelectedDay,
    busySlots,
    staff,
    selectedStaffId,
  ]);

  useEffect(() => {
    if (!selectedSlot) return;
    const stillValid = availableSlots.some(
      (s) =>
        s.startTime === selectedSlot.startTime &&
        s.assignedStaffId === selectedSlot.assignedStaffId
    );
    if (!stillValid) {
      setSelectedSlot(null);
    }
  }, [availableSlots, selectedSlot]);

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !selectedService || !selectedSlot) return;

    setSubmitError(null);

    const cleanName = customerName.trim();
    const cleanPhoneRaw = customerPhone.trim();
    const digitsOnly = cleanPhoneRaw.replace(/\D/g, '');

    if (cleanName.length < 2) {
      setSubmitError('Por favor ingresa tu nombre completo.');
      return;
    }

    if (digitsOnly.length < 9) {
      setSubmitError('Ingresa un número de WhatsApp válido (mínimo 9 dígitos).');
      return;
    }

    setSubmitting(true);
    try {
      let refreshedBusy: PublicBusySlot[] = [];

      if (isDemoBooking) {
        const latestDemo = getDemoState();
        const latestDemoStatus = (latestDemo.business.subscription_status || '')
          .toLowerCase()
          .trim();

        if (latestDemoStatus === 'expired') {
          setBusiness((prev) =>
            prev ? { ...prev, subscription_status: 'expired' } : prev
          );
          setSubmitting(false);
          return;
        }

        refreshedBusy = latestDemo.appointments
          .filter(
            (a) => a.appointment_date === selectedDate && a.status !== 'cancelled'
          )
          .map((a) => ({
            id: a.id,
            business_id: a.business_id,
            staff_id: a.staff_id,
            appointment_date: a.appointment_date,
            start_time: a.start_time,
            end_time: a.end_time,
            status: a.status,
          }));
      } else {
        const [{ data: latestBiz }, { data: latestBusy }] = await Promise.all([
          neon
            .from('businesses')
            .select('subscription_status')
            .eq('id', business.id)
            .limit(1),
          neon
            .from('public_busy_slots')
            .select('*')
            .eq('business_id', business.id)
            .eq('appointment_date', selectedDate),
        ]);

        const latestStatus = (
          (latestBiz?.[0] as { subscription_status?: string } | undefined)
            ?.subscription_status ||
          business.subscription_status ||
          ''
        )
          .toLowerCase()
          .trim();

        if (latestStatus === 'expired') {
          setBusiness((prev) =>
            prev ? { ...prev, subscription_status: 'expired' } : prev
          );
          setSubmitting(false);
          return;
        }

        refreshedBusy = (latestBusy as PublicBusySlot[]) || [];
      }

      setBusySlots((prev) => [
        ...prev.filter((b) => b.appointment_date !== selectedDate),
        ...refreshedBusy,
      ]);

      const refreshedSlots = computeAvailableSlots({
        dateISO: selectedDate,
        availabilityForDay: availabilityForSelectedDay,
        durationMinutes: selectedService.duration_minutes,
        busySlots: refreshedBusy,
        activeStaff: staff,
        selectedStaffId,
      });

      const matchingSlot = refreshedSlots.find(
        (s) => s.startTime === selectedSlot.startTime
      );

      if (!matchingSlot) {
        setSelectedSlot(null);
        setSubmitError(
          'Ese horario acaba de ser reservado por otra persona. Por favor elige otro bloque libre.'
        );
        setSubmitting(false);
        return;
      }

      const finalPhone = normalizePeruWhatsapp(cleanPhoneRaw) || digitsOnly;

      if (isDemoBooking) {
        mutateDemoState((prev) => ({
          ...prev,
          appointments: [
            ...prev.appointments,
            {
              id: `demo-appt-${Date.now()}`,
              business_id: business.id,
              service_id: selectedService.id,
              staff_id: matchingSlot.assignedStaffId,
              customer_name: cleanName,
              customer_phone: finalPhone,
              appointment_date: selectedDate,
              start_time: matchingSlot.startTime,
              end_time: matchingSlot.endTime,
              status: 'pending',
              notes: notes.trim() || null,
            },
          ],
        }));
      } else {
        const { error: insertErr } = await neon.from('appointments').insert({
          business_id: business.id,
          service_id: selectedService.id,
          staff_id: matchingSlot.assignedStaffId,
          customer_name: cleanName,
          customer_phone: finalPhone,
          appointment_date: selectedDate,
          start_time: matchingSlot.startTime,
          end_time: matchingSlot.endTime,
          status: 'pending',
          notes: notes.trim() || null,
        });

        if (insertErr) {
          throw new Error(insertErr.message);
        }
      }

      const assignedStaffMember = matchingSlot.assignedStaffId
        ? staff.find((st) => st.id === matchingSlot.assignedStaffId)
        : null;

      setConfirmed({
        serviceName: selectedService.name,
        servicePrice: Number(selectedService.price),
        serviceDuration: selectedService.duration_minutes,
        staffName: assignedStaffMember?.name || null,
        dateISO: selectedDate,
        startTime: matchingSlot.startTime,
        endTime: matchingSlot.endTime,
        customerName: cleanName,
        customerPhone: finalPhone,
        notes: notes.trim(),
      });
    } catch (err) {
      setSubmitError(
        extractErrorMessage(err, 'No se pudo registrar tu cita. Intenta nuevamente.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const buildWhatsappUrl = (booking: ConfirmedBooking, biz: Business): string => {
    const bizWa = normalizePeruWhatsapp(biz.whatsapp);
    const lines = [
      `Hola *${biz.name}*, acabo de reservar una cita online:`,
      ``,
      `• *Servicio:* ${booking.serviceName} (${formatCurrencyPEN(booking.servicePrice)})`,
      booking.staffName ? `• *Especialista:* ${booking.staffName}` : null,
      `• *Fecha:* ${formatReadableDate(booking.dateISO)} (${booking.dateISO})`,
      `• *Hora:* ${normalizeTimeHHMM(booking.startTime)} - ${normalizeTimeHHMM(booking.endTime)}`,
      `• *Cliente:* ${booking.customerName}`,
      `• *WhatsApp:* ${booking.customerPhone}`,
      booking.notes ? `• *Notas:* ${booking.notes}` : null,
      ``,
      `Por favor confírmame la disponibilidad. ¡Gracias!`,
    ].filter((l) => l !== null);

    return `https://wa.me/${bizWa}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const resetBooking = () => {
    setConfirmed(null);
    setSelectedSlot(null);
    setNotes('');
    fetchBusinessData();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090a0f] flex flex-col items-center justify-center px-4">
        <Loader2 className="w-7 h-7 animate-spin text-[#6366f1]" />
        <p className="text-sm text-[#8b9bb4] mt-3">Cargando agenda del negocio...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#090a0f] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-[#11141e] border border-white/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-2xl p-6 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">Error de conexión</h1>
          <p className="text-sm text-[#8b9bb4]">{loadError}</p>
          <button
            type="button"
            onClick={fetchBusinessData}
            className="min-h-[44px] px-5 py-2.5 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="min-h-screen bg-[#090a0f] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-[#11141e] border border-white/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-2xl p-7 text-center space-y-4">
          <Scissors className="w-10 h-10 text-[#6366f1] mx-auto" />
          <h1 className="text-xl font-bold text-white">Negocio no encontrado</h1>
          <p className="text-sm text-[#8b9bb4]">
            No encontramos una agenda registrada bajo el enlace{' '}
            <span className="font-mono text-[#a5b4fc]">/{slug}</span>.
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-semibold rounded-lg"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    );
  }

  // Estado expirado: aviso elegante
  if ((business.subscription_status || '').toLowerCase().trim() === 'expired') {
    return (
      <div className="min-h-screen bg-[#090a0f] flex flex-col">
        <header className="bg-[#11141e]/90 backdrop-blur-md border-b border-white/[0.08]">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BusinessLogo
                name={business.name}
                logoUrl={business.logo_url}
                primaryColor={brandColor}
                size="sm"
              />
              <span className="font-bold text-white font-display truncate">{business.name}</span>
            </div>
            <Link to="/" className="text-xs font-semibold text-[#a5b4fc] hover:text-white shrink-0">
              Turno<span style={{ color: brandAccentText }}>Pe</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full bg-[#11141e] border border-white/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-2xl p-7 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold text-white">Agenda temporalmente inactiva</h1>
            <p className="text-sm text-[#8b9bb4] leading-relaxed">
              Las reservas online para <strong className="text-white">{business.name}</strong> se
              encuentran pausadas en este momento. Puedes comunicarte directamente con el local si
              necesitas atención.
            </p>
            {business.whatsapp && (
              <a
                href={`https://wa.me/${normalizePeruWhatsapp(business.whatsapp)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-5 py-3 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold text-sm rounded-xl shadow-lg inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-5 h-5" />
                Escribir por WhatsApp
              </a>
            )}
          </div>
        </main>

        <footer className="py-6 px-4 text-center">
          <div className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Powered by <span className="font-medium text-slate-300">F-Nexus Systems</span>
            </span>
          </div>
        </footer>
      </div>
    );
  }

  // Tarjeta de éxito tras confirmar
  if (confirmed) {
    const waUrl = buildWhatsappUrl(confirmed, business);
    return (
      <div className="min-h-screen bg-[#090a0f] flex flex-col">
        <header className="bg-[#11141e]/90 backdrop-blur-md border-b border-white/[0.08]">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BusinessLogo
                name={business.name}
                logoUrl={business.logo_url}
                primaryColor={brandColor}
                size="sm"
              />
              <span className="font-bold text-white font-display truncate">{business.name}</span>
            </div>
            <span className="px-2.5 py-0.5 rounded font-mono text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
              RESERVA REGISTRADA
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
          <div className="max-w-lg w-full bg-[#11141e] border border-white/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-[#25d366] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-bold text-white pt-2">
                ¡Tu cita quedó reservada!
              </h1>
              <p className="text-sm text-[#8b9bb4]">
                Envía el resumen por WhatsApp al negocio para recibir tu confirmación final.
              </p>
            </div>

            <div className="border-t border-b border-white/[0.08] py-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#8b9bb4]">Negocio</span>
                <span className="font-semibold text-white text-right">{business.name}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#8b9bb4]">Servicio</span>
                <span className="font-semibold text-white text-right">
                  {confirmed.serviceName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#8b9bb4]">Precio</span>
                <span
                  style={{ color: brandAccentText }}
                  className="font-mono font-bold tabular-nums"
                >
                  {formatCurrencyPEN(confirmed.servicePrice)}
                </span>
              </div>
              {confirmed.staffName && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[#8b9bb4]">Especialista</span>
                  <span className="font-medium text-white text-right">
                    {confirmed.staffName}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#8b9bb4]">Fecha</span>
                <span className="font-medium text-white capitalize">
                  {formatReadableDate(confirmed.dateISO)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#8b9bb4]">Horario</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {confirmed.startTime} – {confirmed.endTime}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#8b9bb4]">Cliente</span>
                <span className="font-medium text-white text-right">
                  {confirmed.customerName}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[54px] px-5 py-3.5 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold text-base rounded-xl flex items-center justify-center gap-2.5 shadow-lg transition-colors"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                Enviar confirmación por WhatsApp
              </a>

              <button
                type="button"
                onClick={resetBooking}
                style={{ color: brandAccentText }}
                className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold hover:bg-white/[0.05] rounded-xl transition-colors cursor-pointer"
              >
                Hacer otra reserva
              </button>
            </div>
          </div>
        </main>

        <footer className="py-6 px-4 text-center">
          <div className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Powered by <span className="font-medium text-slate-300">F-Nexus Systems</span>
            </span>
          </div>
        </footer>
      </div>
    );
  }

  const canConfirm = Boolean(!submitting && selectedService && selectedSlot);

  return (
    <div className="min-h-screen bg-[#090a0f] text-[#f0f4fc] flex flex-col pb-28 lg:pb-10">
      {/* Encabezado del local con logo y acento de marca */}
      <header className="sticky top-0 z-30 bg-[#11141e]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BusinessLogo
              name={business.name}
              logoUrl={business.logo_url}
              primaryColor={brandColor}
              size="sm"
            />
            <h1 className="text-base sm:text-lg font-bold text-white truncate font-display">
              {business.name}
            </h1>
          </div>

          <Link
            to="/"
            className="text-xs font-bold text-white hover:opacity-80 whitespace-nowrap shrink-0"
          >
            Turno<span style={{ color: brandAccentText }}>Pe</span>
          </Link>
        </div>
      </header>

      {/* Banner superior personalizado */}
      <div
        style={{
          backgroundImage: `linear-gradient(90deg, ${brandTintBg}, #11141e 55%, rgba(16, 185, 129, 0.08))`,
        }}
        className="border-b border-white/[0.08]"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p
              style={{ color: brandAccentText }}
              className="font-mono text-[11px] font-bold tracking-wide"
            >
              RESERVA ONLINE INMEDIATA
            </p>
            <p className="text-sm text-[#8b9bb4] mt-0.5">
              Elige tu servicio, horario disponible y confirma directo por WhatsApp.
            </p>
          </div>
          <span className="inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded font-mono text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            TARIFAS EN S/
          </span>
        </div>
      </div>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <form onSubmit={handleBookingSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Columna principal de pasos */}
            <div className="lg:col-span-7 space-y-8">
              {/* Paso 1: Servicio */}
              <section className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg font-bold text-white">1. Elige el servicio</h2>
                  <span style={{ color: brandAccentText }} className="font-mono text-xs">
                    {services.length} disponibles
                  </span>
                </div>

                {services.length === 0 ? (
                  <div className="p-6 bg-[#11141e] border border-white/[0.08] rounded-2xl text-center text-sm text-[#8b9bb4]">
                    Este negocio aún no tiene servicios activos publicados.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {services.map((service) => {
                      const isSelected = service.id === selectedServiceId;
                      return (
                        <button
                          key={service.id}
                          type="button"
                          onClick={() => setSelectedServiceId(service.id)}
                          style={
                            isSelected
                              ? {
                                  backgroundColor: brandTintBg,
                                  borderColor: brandColor,
                                  boxShadow: `0 4px 16px ${brandGlow}`,
                                }
                              : undefined
                          }
                          className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 min-h-[64px] ${
                            isSelected
                              ? ''
                              : 'bg-[#11141e] border-white/[0.08] hover:border-white/20'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm sm:text-base font-semibold text-white truncate">
                              {service.name}
                            </p>
                            <p className="text-xs sm:text-sm text-[#8b9bb4] mt-0.5 flex items-center gap-1.5">
                              <Clock
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: brandAccentText }}
                              />
                              <span className="font-mono tabular-nums">
                                {service.duration_minutes} min
                              </span>
                            </p>
                          </div>
                          <span
                            style={{ color: isSelected ? brandAccentText : '#ffffff' }}
                            className="font-mono text-sm sm:text-base font-bold tabular-nums shrink-0"
                          >
                            {formatCurrencyPEN(service.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Paso 2: Especialista (solo si existen activos) */}
              {staff.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-lg font-bold text-white">2. Elige un especialista</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedStaffId('any')}
                      style={
                        selectedStaffId === 'any'
                          ? {
                              backgroundColor: brandTintBg,
                              borderColor: brandColor,
                            }
                          : undefined
                      }
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 min-h-[56px] ${
                        selectedStaffId === 'any'
                          ? ''
                          : 'bg-[#11141e] border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <div
                        style={{ backgroundColor: brandTintBg, color: brandAccentText }}
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                      >
                        <User className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          Cualquiera disponible
                        </p>
                        <p className="text-xs text-[#8b9bb4] truncate">
                          Te asignamos el primer turno libre
                        </p>
                      </div>
                    </button>

                    {staff.map((member) => {
                      const isSelected = selectedStaffId === member.id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => setSelectedStaffId(member.id)}
                          style={
                            isSelected
                              ? {
                                  backgroundColor: brandTintBg,
                                  borderColor: brandColor,
                                }
                              : undefined
                          }
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 min-h-[56px] ${
                            isSelected
                              ? ''
                              : 'bg-[#11141e] border-white/[0.08] hover:border-white/20'
                          }`}
                        >
                          <div
                            style={{ backgroundColor: brandColor, color: brandContrast }}
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                          >
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">
                              {member.name}
                            </p>
                            {member.specialty && (
                              <p className="text-xs text-[#8b9bb4] truncate">{member.specialty}</p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Paso 3: Fecha y hora */}
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-white">
                  {staff.length > 0 ? '3.' : '2.'} Fecha y hora disponible
                </h2>

                {/* Scroller horizontal de fechas */}
                <div className="flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
                  {upcomingDates.map((d) => {
                    const dayAv = availability.find((a) => a.day_of_week === d.dayOfWeek);
                    const isClosed = !dayAv || dayAv.is_closed;
                    const isSelected = d.dateISO === selectedDate;
                    return (
                      <button
                        key={d.dateISO}
                        type="button"
                        onClick={() => setSelectedDate(d.dateISO)}
                        style={
                          isSelected
                            ? {
                                backgroundColor: brandColor,
                                borderColor: brandColor,
                                color: brandContrast,
                                boxShadow: `0 4px 16px ${brandGlow}`,
                              }
                            : undefined
                        }
                        className={`shrink-0 min-w-[68px] min-h-[72px] px-3 py-2.5 rounded-xl border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                          isSelected
                            ? ''
                            : isClosed
                              ? 'bg-[#11141e]/60 border-white/[0.04] text-[#8b9bb4]/40'
                              : 'bg-[#11141e] border-white/[0.08] text-white hover:border-white/30'
                        }`}
                      >
                        <span className="font-mono text-[10px] font-bold uppercase">
                          {d.isToday ? 'Hoy' : d.dayShort}
                        </span>
                        <span className="text-lg font-bold tabular-nums leading-tight mt-0.5">
                          {d.dayNum}
                        </span>
                        <span className="text-[11px] opacity-85">{d.monthShort}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Bloques de 30 minutos */}
                <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-4 sm:p-5">
                  {!selectedService ? (
                    <p className="text-sm text-[#8b9bb4] text-center py-4">
                      Selecciona primero un servicio para ver los horarios.
                    </p>
                  ) : !availabilityForSelectedDay || availabilityForSelectedDay.is_closed ? (
                    <div className="text-center py-6 space-y-1">
                      <Calendar className="w-6 h-6 text-[#8b9bb4] mx-auto" />
                      <p className="text-sm font-medium text-white">Cerrado este día</p>
                      <p className="text-xs text-[#8b9bb4]">
                        Elige otra fecha disponible en la parte superior.
                      </p>
                    </div>
                  ) : availableSlots.length === 0 ? (
                    <div className="text-center py-6 space-y-1">
                      <Clock className="w-6 h-6 text-[#8b9bb4] mx-auto" />
                      <p className="text-sm font-medium text-white">
                        Sin horarios libres para esta fecha
                      </p>
                      <p className="text-xs text-[#8b9bb4]">
                        Prueba otro día o cambia de especialista.
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="font-mono text-xs text-[#8b9bb4] mb-3">
                        Horarios disponibles ({availableSlots.length}) · Bloques de 30 min
                      </p>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {availableSlots.map((slot) => {
                          const isSelected = selectedSlot?.startTime === slot.startTime;
                          return (
                            <button
                              key={slot.startTime}
                              type="button"
                              onClick={() => setSelectedSlot(slot)}
                              style={
                                isSelected
                                  ? {
                                      backgroundColor: brandColor,
                                      borderColor: brandColor,
                                      color: brandContrast,
                                      boxShadow: `0 4px 12px ${brandGlow}`,
                                    }
                                  : undefined
                              }
                              className={`min-h-[44px] px-3 py-2 rounded-lg border font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                                isSelected
                                  ? ''
                                  : 'bg-[#161b26] border-white/[0.08] text-white hover:border-white/30'
                              }`}
                            >
                              {slot.startTime}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Paso 4: Datos del cliente */}
              <section className="space-y-4">
                <h2 className="text-lg font-bold text-white">
                  {staff.length > 0 ? '4.' : '3.'} Tus datos
                </h2>

                <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
                  {submitError && (
                    <div className="p-3 text-sm text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg">
                      {submitError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ej: Luis Quispe"
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-white/40"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                      Tu número de WhatsApp
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="999888777"
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-white/40"
                    />
                    <p className="text-xs text-[#8b9bb4] mt-1">
                      Para enviarte recordatorios de tu cita.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                      Nota adicional (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej: Preferencia de estilo, alergia o indicación..."
                      className="w-full px-3.5 py-2.5 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-white/40 resize-none"
                    />
                  </div>
                </div>
              </section>
            </div>

            {/* Columna derecha en desktop: Resumen sticky */}
            <aside className="lg:col-span-5 lg:sticky lg:top-20">
              <div className="bg-[#11141e] border border-white/[0.08] shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-2xl p-5 sm:p-6 space-y-5">
                <div>
                  <span
                    style={{
                      backgroundColor: brandTintBg,
                      color: brandAccentText,
                      borderColor: brandTintBorder,
                    }}
                    className="inline-block font-mono text-[11px] font-bold px-2.5 py-0.5 rounded border"
                  >
                    RESUMEN DE RESERVA
                  </span>
                  <h3 className="text-lg font-bold text-white mt-2">{business.name}</h3>
                </div>

                <div className="space-y-3 pt-3 border-t border-white/[0.08] text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#8b9bb4]">Servicio</span>
                    <span className="font-semibold text-white text-right">
                      {selectedService ? selectedService.name : 'Por elegir'}
                    </span>
                  </div>

                  {staff.length > 0 && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#8b9bb4]">Especialista</span>
                      <span className="font-medium text-white text-right">
                        {selectedStaffId === 'any'
                          ? 'Cualquiera disponible'
                          : staff.find((s) => s.id === selectedStaffId)?.name || 'Por elegir'}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#8b9bb4]">Fecha</span>
                    <span className="font-medium text-white capitalize">
                      {formatReadableDate(selectedDate)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#8b9bb4]">Hora</span>
                    <span
                      style={{ color: selectedSlot ? brandAccentText : '#8b9bb4' }}
                      className="font-mono font-bold tabular-nums"
                    >
                      {selectedSlot
                        ? `${selectedSlot.startTime} – ${selectedSlot.endTime}`
                        : 'Elige una hora'}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
                    <span className="font-semibold text-white">Total estimado</span>
                    <span className="font-mono text-xl font-bold text-white tabular-nums">
                      {selectedService ? formatCurrencyPEN(selectedService.price) : 'S/ 0.00'}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!canConfirm}
                  style={
                    canConfirm
                      ? {
                          backgroundColor: brandColor,
                          color: brandContrast,
                          boxShadow: `0 4px 16px ${brandGlow}`,
                        }
                      : undefined
                  }
                  className="hidden lg:flex w-full min-h-[50px] px-5 py-3 hover:opacity-95 disabled:bg-[#161b26] disabled:text-[#8b9bb4]/50 font-bold text-sm rounded-lg items-center justify-center gap-2 transition-opacity cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Confirmando cita...
                    </>
                  ) : (
                    'Confirmar reserva'
                  )}
                </button>
              </div>
            </aside>
          </div>

          {/* Barra fija inferior en celular (Thumb Zone) */}
          <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 p-3.5 bg-[#11141e]/95 backdrop-blur-md border-t border-white/[0.08]">
            <div className="max-w-lg mx-auto flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[#8b9bb4] truncate">
                  {selectedSlot
                    ? `${selectedSlot.startTime} · ${formatReadableDate(selectedDate)}`
                    : 'Elige fecha y hora'}
                </p>
                <p className="font-mono text-base font-bold text-white tabular-nums">
                  {selectedService ? formatCurrencyPEN(selectedService.price) : 'S/ 0.00'}
                </p>
              </div>
              <button
                type="submit"
                disabled={!canConfirm}
                style={
                  canConfirm
                    ? {
                        backgroundColor: brandColor,
                        color: brandContrast,
                        boxShadow: `0 4px 16px ${brandGlow}`,
                      }
                    : undefined
                }
                className="min-h-[48px] px-5 py-3 hover:opacity-95 disabled:bg-[#161b26] disabled:text-[#8b9bb4]/50 font-bold text-sm rounded-lg flex items-center justify-center gap-2 transition-opacity shrink-0 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Reservando...
                  </>
                ) : (
                  'Confirmar cita'
                )}
              </button>
            </div>
          </div>
        </form>
      </main>

      <footer className="max-w-5xl w-full mx-auto px-4 sm:px-6 mt-10 pt-5 border-t border-white/[0.05] text-center">
        <div className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Powered by <span className="font-medium text-slate-300">F-Nexus Systems</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
