import React, { useState } from 'react';
import { Loader2, Pencil, Plus, Power, Scissors, Users, X } from 'lucide-react';
import { neon } from '../../lib/neon';
import { extractErrorMessage } from '../../lib/auth';
import { formatCurrencyPEN } from '../../lib/utils';
import type { Business, Service, StaffMember } from '../../types/database';

interface CatalogTabProps {
  business: Business;
  services: Service[];
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}

export default function CatalogTab({
  business,
  services,
  staff,
  onRefresh,
}: CatalogTabProps) {
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [servName, setServName] = useState('');
  const [servDuration, setServDuration] = useState('30');
  const [servPrice, setServPrice] = useState('');
  const [servSaving, setServSaving] = useState(false);
  const [servError, setServError] = useState<string | null>(null);

  const [showStaffForm, setShowStaffForm] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffSpecialty, setStaffSpecialty] = useState('');
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const openNewService = () => {
    setEditingServiceId(null);
    setServName('');
    setServDuration('30');
    setServPrice('');
    setServError(null);
    setShowServiceForm(true);
  };

  const openEditService = (service: Service) => {
    setEditingServiceId(service.id);
    setServName(service.name);
    setServDuration(String(service.duration_minutes));
    setServPrice(String(service.price));
    setServError(null);
    setShowServiceForm(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setServError(null);

    const cleanName = servName.trim();
    const durationNum = parseInt(servDuration, 10);
    const priceNum = parseFloat(servPrice);

    if (!cleanName) {
      setServError('Ingresa el nombre del servicio.');
      return;
    }
    if (Number.isNaN(durationNum) || durationNum < 15) {
      setServError('La duración debe ser de al menos 15 minutos.');
      return;
    }
    if (Number.isNaN(priceNum) || priceNum < 0) {
      setServError('Ingresa un precio válido en S/.');
      return;
    }

    setServSaving(true);
    try {
      if (editingServiceId) {
        const { error } = await neon
          .from('services')
          .update({
            name: cleanName,
            duration_minutes: durationNum,
            price: priceNum,
          })
          .eq('id', editingServiceId);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await neon.from('services').insert({
          business_id: business.id,
          name: cleanName,
          duration_minutes: durationNum,
          price: priceNum,
          is_active: true,
        });
        if (error) throw new Error(error.message);
      }

      setShowServiceForm(false);
      await onRefresh();
    } catch (err) {
      setServError(extractErrorMessage(err, 'No se pudo guardar el servicio.'));
    } finally {
      setServSaving(false);
    }
  };

  const toggleServiceActive = async (service: Service) => {
    setTogglingId(service.id);
    try {
      const { error } = await neon
        .from('services')
        .update({ is_active: !service.is_active })
        .eq('id', service.id);
      if (error) throw new Error(error.message);
      await onRefresh();
    } catch (err) {
      setServError(extractErrorMessage(err, 'Error al actualizar el estado del servicio.'));
    } finally {
      setTogglingId(null);
    }
  };

  const openNewStaff = () => {
    setEditingStaffId(null);
    setStaffName('');
    setStaffSpecialty('');
    setStaffError(null);
    setShowStaffForm(true);
  };

  const openEditStaff = (member: StaffMember) => {
    setEditingStaffId(member.id);
    setStaffName(member.name);
    setStaffSpecialty(member.specialty || '');
    setStaffError(null);
    setShowStaffForm(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError(null);

    const cleanName = staffName.trim();
    if (!cleanName) {
      setStaffError('Ingresa el nombre del especialista.');
      return;
    }

    setStaffSaving(true);
    try {
      if (editingStaffId) {
        const { error } = await neon
          .from('staff')
          .update({
            name: cleanName,
            specialty: staffSpecialty.trim() || null,
          })
          .eq('id', editingStaffId);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await neon.from('staff').insert({
          business_id: business.id,
          name: cleanName,
          specialty: staffSpecialty.trim() || null,
          is_active: true,
        });
        if (error) throw new Error(error.message);
      }

      setShowStaffForm(false);
      await onRefresh();
    } catch (err) {
      setStaffError(extractErrorMessage(err, 'No se pudo guardar el especialista.'));
    } finally {
      setStaffSaving(false);
    }
  };

  const toggleStaffActive = async (member: StaffMember) => {
    setTogglingId(member.id);
    try {
      const { error } = await neon
        .from('staff')
        .update({ is_active: !member.is_active })
        .eq('id', member.id);
      if (error) throw new Error(error.message);
      await onRefresh();
    } catch (err) {
      setStaffError(extractErrorMessage(err, 'Error al actualizar el estado del especialista.'));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-10">
      {/* Sección Servicios */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Servicios</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Configura tus servicios, duración y tarifas en Soles (S/).
            </p>
          </div>
          <button
            type="button"
            onClick={openNewService}
            className="min-h-[44px] px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo servicio
          </button>
        </div>

        {showServiceForm && (
          <form
            onSubmit={handleSaveService}
            className="bg-white border border-indigo-200 shadow-md rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingServiceId ? 'Editar servicio' : 'Agregar nuevo servicio'}
              </h3>
              <button
                type="button"
                onClick={() => setShowServiceForm(false)}
                className="p-2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {servError && (
              <div className="p-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
                {servError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-1">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nombre del servicio
                </label>
                <input
                  type="text"
                  required
                  value={servName}
                  onChange={(e) => setServName(e.target.value)}
                  placeholder="Ej: Corte degradado"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Duración (minutos)
                </label>
                <select
                  value={servDuration}
                  onChange={(e) => setServDuration(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 bg-white"
                >
                  <option value="30">30 minutos</option>
                  <option value="60">60 minutos (1 hora)</option>
                  <option value="90">90 minutos (1.5 horas)</option>
                  <option value="120">120 minutos (2 horas)</option>
                  <option value="45">45 minutos</option>
                  <option value="15">15 minutos</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Precio (S/)
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  required
                  value={servPrice}
                  onChange={(e) => setServPrice(e.target.value)}
                  placeholder="35.00"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowServiceForm(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={servSaving}
                className="min-h-[42px] px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {servSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar servicio
              </button>
            </div>
          </form>
        )}

        {services.length === 0 ? (
          <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl p-6 text-center text-sm text-slate-500">
            <Scissors className="w-7 h-7 text-indigo-300 mx-auto mb-2" />
            Aún no tienes servicios registrados. Crea el primero arriba.
          </div>
        ) : (
          <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl divide-y divide-slate-100">
            {services.map((service) => (
              <div
                key={service.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !service.is_active ? 'opacity-65' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <p className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                      {service.name}
                    </p>
                    {service.is_active ? (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Activo
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                        Pausado
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 tabular-nums">
                    <span className="font-mono font-bold text-indigo-700">
                      {formatCurrencyPEN(service.price)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{service.duration_minutes} min</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditService(service)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={togglingId === service.id}
                    onClick={() => toggleServiceActive(service)}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border cursor-pointer ${
                      service.is_active
                        ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {service.is_active ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sección Especialistas / Personal */}
      <section className="space-y-4 pt-4 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Especialistas y personal
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Opcional: si agregas especialistas, tus clientes podrán elegir con quién atenderse.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewStaff}
            className="min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo especialista
          </button>
        </div>

        {showStaffForm && (
          <form
            onSubmit={handleSaveStaff}
            className="bg-white border border-emerald-200 shadow-md rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingStaffId ? 'Editar especialista' : 'Agregar especialista'}
              </h3>
              <button
                type="button"
                onClick={() => setShowStaffForm(false)}
                className="p-2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {staffError && (
              <div className="p-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
                {staffError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Ej: Mateo Vargas"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Especialidad (opcional)
                </label>
                <input
                  type="text"
                  value={staffSpecialty}
                  onChange={(e) => setStaffSpecialty(e.target.value)}
                  placeholder="Ej: Barbero Master / Odontóloga"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowStaffForm(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={staffSaving}
                className="min-h-[42px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center gap-2 cursor-pointer"
              >
                {staffSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar especialista
              </button>
            </div>
          </form>
        )}

        {staff.length === 0 ? (
          <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl p-6 text-center text-sm text-slate-500">
            <Users className="w-7 h-7 text-emerald-300 mx-auto mb-2" />
            Sin especialistas registrados. Los clientes reservarán directamente en la agenda
            general del negocio.
          </div>
        ) : (
          <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl divide-y divide-slate-100">
            {staff.map((member) => (
              <div
                key={member.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !member.is_active ? 'opacity-65' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                    {member.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                        {member.name}
                      </p>
                      {member.is_active ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Activo
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                          Inactivo
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 truncate mt-0.5">
                      {member.specialty || 'Especialista general'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditStaff(member)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={togglingId === member.id}
                    onClick={() => toggleStaffActive(member)}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border cursor-pointer ${
                      member.is_active
                        ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {member.is_active ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
