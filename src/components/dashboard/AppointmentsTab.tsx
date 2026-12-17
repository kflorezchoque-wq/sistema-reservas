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
      <div className="bg-gradient-to-r from-indigo-50 via-white to-emerald-50 border border-indigo-100 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Agenda de citas</h2>
          <p className="text-sm text-slate-600 mt-1">
            Administra tus reservas de hoy y los próximos días.
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm bg-white border border-slate-200/80 shadow-sm rounded-xl px-4 py-2.5 self-start sm:self-auto">
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Hoy:</span>
            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono font-bold tabular-nums">
              {todayCount}
            </span>
          </div>
          <div className="h-4 w-px bg-slate-200" />
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Pendientes:</span>
            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 font-mono font-bold tabular-nums">
              {pendingCount}
            </span>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="p-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
          {actionError}
        </div>
      )}

      {/* Filtros y buscador */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setDateScope('upcoming')}
            className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              dateScope === 'upcoming'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hoy y próximos días
          </button>
          <button
            type="button"
            onClick={() => setDateScope('all')}
            className={`min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              dateScope === 'all'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Historial completo
          </button>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por cliente o celular..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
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
        <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl p-8 text-center space-y-2">
          <Calendar className="w-8 h-8 text-indigo-400 mx-auto" />
          <p className="text-base font-semibold text-slate-900">No hay citas para mostrar</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Cuando tus clientes reserven desde tu enlace público, aparecerán aquí ordenadas por
            fecha y hora.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredAppointments.map((appt) => {
            const service = serviceMap.get(appt.service_id);
            const staffMember = appt.staff_id ? staffMap.get(appt.staff_id) : null;
            const statusInfo = STATUS_META[appt.status] || STATUS_META.pending;
            const isUpdating = updatingId === appt.id;
            const isToday = appt.appointment_date === todayISO;

            return (
              <div
                key={appt.id}
                className="bg-white border border-slate-200/80 shadow-md rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-semibold border ${statusInfo.bgClass}`}
                      >
                        {statusInfo.label}
                      </span>
                      <span className="font-semibold text-slate-900 capitalize">
                        {isToday ? 'Hoy' : formatReadableDate(appt.appointment_date)}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-mono font-semibold text-indigo-700 tabular-nums">
                        {normalizeTimeHHMM(appt.start_time)} – {normalizeTimeHHMM(appt.end_time)}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate pt-0.5">
                      {appt.customer_name}
                    </h3>

                    <p className="text-sm text-slate-600">
                      <span>{service?.name || 'Servicio'}</span>
                      {service && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono font-semibold text-indigo-700 tabular-nums">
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

                    <p className="text-xs font-mono text-slate-500 tabular-nums">
                      WhatsApp: {appt.customer_phone}
                    </p>

                    {appt.notes && (
                      <p className="text-xs text-slate-600 pt-1 italic">
                        Nota: "{appt.notes}"
                      </p>
                    )}
                  </div>

                  {/* Botón Recordar por WhatsApp */}
                  <a
                    href={buildReminderUrl(appt)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2.5 bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    Recordar por WhatsApp
                  </a>
                </div>

                {/* Controles de cambio de estado */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  {isUpdating && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 mr-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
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
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                      className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50/60 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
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
