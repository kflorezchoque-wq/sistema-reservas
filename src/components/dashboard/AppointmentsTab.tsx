import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCheck,
  Loader2,
  MessageCircle,
  Search,
  X,
} from 'lucide-react';
import { neon } from '../../lib/neon';
import { extractErrorMessage } from '../../lib/auth';
import {
  formatCurrencyPEN,
  formatReadableDate,
  getLimaNow,
  normalizePeruWhatsapp,
  normalizeTimeHHMM,
  STATUS_META,
} from '../../lib/utils';
import type {
  Appointment,
  AppointmentStatus,
  Business,
  Service,
  StaffMember,
} from '../../types/database';

interface AppointmentsTabProps {
  business: Business;
  appointments: Appointment[];
  services: Service[];
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}

type DateScope = 'upcoming' | 'all';
type StatusFilter = 'all' | AppointmentStatus;

export default function AppointmentsTab({
  business,
  appointments,
  services,
  staff,
  onRefresh,
}: AppointmentsTabProps) {
  const [dateScope, setDateScope] = useState<DateScope>('upcoming');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { dateISO: todayISO } = useMemo(() => getLimaNow(), []);

  const serviceMap = useMemo(() => {
    const map = new Map<string, Service>();
    services.forEach((s) => map.set(s.id, s));
    return map;
  }, [services]);

  const staffMap = useMemo(() => {
    const map = new Map<string, StaffMember>();
    staff.forEach((st) => map.set(st.id, st));
    return map;
  }, [staff]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((appt) => {
      if (dateScope === 'upcoming' && appt.appointment_date < todayISO) {
        return false;
      }
      if (statusFilter !== 'all' && appt.status !== statusFilter) {
        return false;
      }
      if (q) {
        const matchesName = appt.customer_name.toLowerCase().includes(q);
        const matchesPhone = appt.customer_phone.toLowerCase().includes(q);
        if (!matchesName && !matchesPhone) return false;
      }
      return true;
    });
  }, [appointments, dateScope, todayISO, statusFilter, searchQuery]);

  const todayCount = useMemo(
    () =>
      appointments.filter(
        (a) => a.appointment_date === todayISO && a.status !== 'cancelled'
      ).length,
    [appointments, todayISO]
  );

  const pendingCount = useMemo(
    () =>
      appointments.filter(
        (a) => a.appointment_date >= todayISO && a.status === 'pending'
      ).length,
    [appointments, todayISO]
  );

  const handleStatusChange = async (id: string, newStatus: AppointmentStatus) => {
    setActionError(null);
    setUpdatingId(id);
    try {
      const { error } = await neon
        .from('appointments')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) throw new Error(error.message);
      await onRefresh();
    } catch (err) {
      setActionError(
        extractErrorMessage(err, 'No se pudo actualizar el estado de la cita.')
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const buildReminderUrl = (appt: Appointment) => {
    const service = serviceMap.get(appt.service_id);
    const staffMember = appt.staff_id ? staffMap.get(appt.staff_id) : null;
    const phone = normalizePeruWhatsapp(appt.customer_phone);

    const lines = [
      `Hola *${appt.customer_name}*, te escribimos de *${business.name}* para recordarte tu cita:`,
      ``,
      `• *Servicio:* ${service?.name || 'Servicio reservado'}`,
      staffMember ? `• *Especialista:* ${staffMember.name}` : null,
      `• *Fecha:* ${formatReadableDate(appt.appointment_date)} (${appt.appointment_date})`,
      `• *Hora:* ${normalizeTimeHHMM(appt.start_time)}`,
      ``,
      `¡Te esperamos! Avísanos si necesitas reprogramar.`,
    ].filter((l) => l !== null);

    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y métricas rápidas */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-900">Agenda de citas</h2>
          <p className="text-sm text-zinc-600 mt-1">
            Administra tus reservas de hoy y los próximos días.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm border border-zinc-200 bg-white rounded-xl px-4 py-2.5">
          <div>
            <span className="text-zinc-500">Hoy: </span>
            <span className="font-mono font-bold text-zinc-900 tabular-nums">{todayCount}</span>
          </div>
          <div className="h-4 w-px bg-zinc-200" />
          <div>
            <span className="text-zinc-500">Pendientes: </span>
            <span className="font-mono font-bold text-amber-700 tabular-nums">
              {pendingCount}
            </span>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
          {actionError}
        </div>
      )}

      {/* Filtros y buscador */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="inline-flex p-1 bg-zinc-200/70 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setDateScope('upcoming')}
            className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              dateScope === 'upcoming'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Hoy y próximos días
          </button>
          <button
            type="button"
            onClick={() => setDateScope('all')}
            className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              dateScope === 'all'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Historial completo
          </button>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por cliente o celular..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="min-h-[44px] px-3.5 py-2 text-sm bg-white border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">Todos los estados</option>
            <option value="pending">Pendientes</option>
            <option value="confirmed">Confirmadas</option>
            <option value="completed">Completadas</option>
            <option value="cancelled">Canceladas</option>
          </select>
        </div>
      </div>

      {/* Lista de citas */}
      {filteredAppointments.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center space-y-2">
          <Calendar className="w-8 h-8 text-zinc-400 mx-auto" />
          <p className="text-base font-semibold text-zinc-900">No hay citas para mostrar</p>
          <p className="text-sm text-zinc-500 max-w-md mx-auto">
            Cuando tus clientes reserven desde tu enlace público, aparecerán aquí ordenadas por
            fecha y hora.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAppointments.map((appt) => {
            const service = serviceMap.get(appt.service_id);
            const staffMember = appt.staff_id ? staffMap.get(appt.staff_id) : null;
            const statusInfo = STATUS_META[appt.status] || STATUS_META.pending;
            const isUpdating = updatingId === appt.id;
            const isToday = appt.appointment_date === todayISO;

            return (
              <div
                key={appt.id}
                className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500">
                      <span className="font-semibold text-zinc-900 capitalize">
                        {isToday ? 'Hoy' : formatReadableDate(appt.appointment_date)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                        {normalizeTimeHHMM(appt.start_time)} – {normalizeTimeHHMM(appt.end_time)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${statusInfo.textClass}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-zinc-900 truncate">
                      {appt.customer_name}
                    </h3>

                    <p className="text-sm text-zinc-600">
                      <span>{service?.name || 'Servicio'}</span>
                      {service && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono font-medium text-zinc-900 tabular-nums">
                            {formatCurrencyPEN(service.price)}
                          </span>
                        </>
                      )}
                      {staffMember && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>Con {staffMember.name}</span>
                        </>
                      )}
                    </p>

                    <p className="text-xs font-mono text-zinc-500 tabular-nums">
                      WhatsApp: {appt.customer_phone}
                    </p>

                    {appt.notes && (
                      <p className="text-xs text-zinc-600 pt-1 italic">
                        Nota: "{appt.notes}"
                      </p>
                    )}
                  </div>

                  {/* Botón Recordar por WhatsApp */}
                  <a
                    href={buildReminderUrl(appt)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    Recordar por WhatsApp
                  </a>
                </div>

                {/* Controles de cambio de estado */}
                <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center gap-2">
                  {isUpdating && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 mr-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Actualizando...
                    </span>
                  )}

                  {appt.status !== 'confirmed' && appt.status !== 'completed' && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleStatusChange(appt.id, 'confirmed')}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Confirmar
                    </button>
                  )}

                  {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleStatusChange(appt.id, 'completed')}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Marcar completada
                    </button>
                  )}

                  {appt.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleStatusChange(appt.id, 'cancelled')}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancelar
                    </button>
                  )}

                  {appt.status !== 'pending' && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleStatusChange(appt.id, 'pending')}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
                    >
                      Pasar a pendiente
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
