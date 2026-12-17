import React, { useState } from 'react';
import { Loader2, Pencil, Plus, Power, Scissors, Users, X } from 'lucide-react';
import { neon } from '../../lib/neon';
import { extractErrorMessage } from '../../lib/auth';
import { mutateDemoState } from '../../lib/demoMode';
import { formatCurrencyPEN } from '../../lib/utils';
import type { Business, Service, StaffMember } from '../../types/database';

interface CatalogTabProps {
  business: Business;
  isDemoMode?: boolean;
  services: Service[];
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}

export default function CatalogTab({
  business,
  isDemoMode = false,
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
      if (isDemoMode) {
        mutateDemoState((prev) => ({
          ...prev,
          services: editingServiceId
            ? prev.services.map((s) =>
                s.id === editingServiceId
                  ? { ...s, name: cleanName, duration_minutes: durationNum, price: priceNum }
                  : s
              )
            : [
                ...prev.services,
                {
                  id: `demo-srv-${Date.now()}`,
                  business_id: business.id,
                  name: cleanName,
                  duration_minutes: durationNum,
                  price: priceNum,
                  is_active: true,
                },
              ],
        }));
      } else if (editingServiceId) {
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
      if (isDemoMode) {
        mutateDemoState((prev) => ({
          ...prev,
          services: prev.services.map((s) =>
            s.id === service.id ? { ...s, is_active: !s.is_active } : s
          ),
        }));
      } else {
        const { error } = await neon
          .from('services')
          .update({ is_active: !service.is_active })
          .eq('id', service.id);
        if (error) throw new Error(error.message);
      }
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
      if (isDemoMode) {
        mutateDemoState((prev) => ({
          ...prev,
          staff: editingStaffId
            ? prev.staff.map((st) =>
                st.id === editingStaffId
                  ? { ...st, name: cleanName, specialty: staffSpecialty.trim() || null }
                  : st
              )
            : [
                ...prev.staff,
                {
                  id: `demo-staff-${Date.now()}`,
                  business_id: business.id,
                  name: cleanName,
                  specialty: staffSpecialty.trim() || null,
                  is_active: true,
                },
              ],
        }));
      } else if (editingStaffId) {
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
      if (isDemoMode) {
        mutateDemoState((prev) => ({
          ...prev,
          staff: prev.staff.map((st) =>
            st.id === member.id ? { ...st, is_active: !st.is_active } : st
          ),
        }));
      } else {
        const { error } = await neon
          .from('staff')
          .update({ is_active: !member.is_active })
          .eq('id', member.id);
        if (error) throw new Error(error.message);
      }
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
            <h2 className="text-xl sm:text-2xl font-bold text-white">Servicios</h2>
            <p className="text-sm text-[#8b9bb4] mt-0.5">
              Configura tus servicios, duración y tarifas en Soles (S/).
            </p>
          </div>
          <button
            type="button"
            onClick={openNewService}
            className="min-h-[44px] px-4 py-2.5 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-semibold rounded-lg shadow-[0_4px_16px_rgba(99,102,241,0.25)] inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo servicio
          </button>
        </div>

        {showServiceForm && (
          <form
            onSubmit={handleSaveService}
            className="bg-[#11141e] border border-[#6366f1]/40 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editingServiceId ? 'Editar servicio' : 'Agregar nuevo servicio'}
              </h3>
              <button
                type="button"
                onClick={() => setShowServiceForm(false)}
                className="p-2 text-[#8b9bb4] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {servError && (
              <div className="p-3 text-sm text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg">
                {servError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                  Nombre del servicio
                </label>
                <input
                  type="text"
                  required
                  value={servName}
                  onChange={(e) => setServName(e.target.value)}
                  placeholder="Ej: Corte degradado"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                  Duración (minutos)
                </label>
                <select
                  value={servDuration}
                  onChange={(e) => setServDuration(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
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
                <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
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
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowServiceForm(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-[#8b9bb4] hover:text-white hover:bg-white/[0.05] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={servSaving}
                className="min-h-[42px] px-5 py-2 bg-[#6366f1] hover:bg-[#4f46e5] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                {servSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar servicio
              </button>
            </div>
          </form>
        )}

        {services.length === 0 ? (
          <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-6 text-center text-sm text-[#8b9bb4]">
            <Scissors className="w-7 h-7 text-[#6366f1] mx-auto mb-2" />
            Aún no tienes servicios registrados. Crea el primero arriba.
          </div>
        ) : (
          <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06]">
            {services.map((service) => (
              <div
                key={service.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !service.is_active ? 'opacity-60' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <p className="text-sm sm:text-base font-semibold text-white truncate">
                      {service.name}
                    </p>
                    {service.is_active ? (
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        ACTIVO
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-white/[0.06] text-[#8b9bb4] border border-white/[0.08]">
                        PAUSADO
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-[#8b9bb4] mt-1 tabular-nums">
                    <span className="font-mono font-bold text-[#a5b4fc]">
                      {formatCurrencyPEN(service.price)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{service.duration_minutes} min</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditService(service)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#c7d2fe] bg-[#6366f1]/15 border border-[#6366f1]/30 hover:bg-[#6366f1]/25 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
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
                        ? 'border-white/[0.08] bg-[#161b26] text-[#8b9bb4] hover:text-white'
                        : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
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
      <section className="space-y-4 pt-6 border-t border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              Especialistas y personal
            </h2>
            <p className="text-sm text-[#8b9bb4] mt-0.5">
              Opcional: si agregas especialistas, tus clientes podrán elegir con quién atenderse.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewStaff}
            className="min-h-[44px] px-4 py-2.5 bg-[#10b981] hover:bg-emerald-600 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo especialista
          </button>
        </div>

        {showStaffForm && (
          <form
            onSubmit={handleSaveStaff}
            className="bg-[#11141e] border border-emerald-500/40 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editingStaffId ? 'Editar especialista' : 'Agregar especialista'}
              </h3>
              <button
                type="button"
                onClick={() => setShowStaffForm(false)}
                className="p-2 text-[#8b9bb4] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {staffError && (
              <div className="p-3 text-sm text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg">
                {staffError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Ej: Mateo Vargas"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b9bb4] mb-1.5">
                  Especialidad (opcional)
                </label>
                <input
                  type="text"
                  value={staffSpecialty}
                  onChange={(e) => setStaffSpecialty(e.target.value)}
                  placeholder="Ej: Barbero Master / Odontóloga"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowStaffForm(false)}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-[#8b9bb4] hover:text-white hover:bg-white/[0.05] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={staffSaving}
                className="min-h-[42px] px-5 py-2 bg-[#10b981] hover:bg-emerald-600 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                {staffSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar especialista
              </button>
            </div>
          </form>
        )}

        {staff.length === 0 ? (
          <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl p-6 text-center text-sm text-[#8b9bb4]">
            <Users className="w-7 h-7 text-[#10b981] mx-auto mb-2" />
            Sin especialistas registrados. Los clientes reservarán directamente en la agenda
            general del negocio.
          </div>
        ) : (
          <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06]">
            {staff.map((member) => (
              <div
                key={member.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !member.is_active ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#6366f1] text-white flex items-center justify-center font-bold text-sm shrink-0">
                    {member.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm sm:text-base font-semibold text-white truncate">
                        {member.name}
                      </p>
                      {member.is_active ? (
                        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          ACTIVO
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-white/[0.06] text-[#8b9bb4] border border-white/[0.08]">
                          INACTIVO
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#8b9bb4] truncate mt-0.5">
                      {member.specialty || 'Especialista general'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditStaff(member)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#c7d2fe] bg-[#6366f1]/15 border border-[#6366f1]/30 hover:bg-[#6366f1]/25 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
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
                        ? 'border-white/[0.08] bg-[#161b26] text-[#8b9bb4] hover:text-white'
                        : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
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
