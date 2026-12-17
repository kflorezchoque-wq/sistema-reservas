import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { neon } from '../../lib/neon';
import { extractErrorMessage } from '../../lib/auth';
import { DAYS_OF_WEEK, normalizeTimeHHMM } from '../../lib/utils';
import type { Availability, Business } from '../../types/database';

interface ScheduleTabProps {
  business: Business;
  availability: Availability[];
  onRefresh: () => Promise<void>;
}

interface DayRowState {
  id?: string;
  day_of_week: number;
  label: string;
  start_time: string;
  end_time: string;
  is_closed: boolean;
}

export default function ScheduleTab({
  business,
  availability,
  onRefresh,
}: ScheduleTabProps) {
  const [rows, setRows] = useState<DayRowState[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const built = DAYS_OF_WEEK.map((d) => {
      const existing = availability.find((a) => a.day_of_week === d.day);
      return {
        id: existing?.id,
        day_of_week: d.day,
        label: d.label,
        start_time: normalizeTimeHHMM(existing?.start_time || '09:00'),
        end_time: normalizeTimeHHMM(existing?.end_time || '20:00'),
        is_closed: existing ? existing.is_closed : d.day === 0,
      };
    });
    setRows(built);
  }, [availability]);

  const updateRow = (dayOfWeek: number, patch: Partial<DayRowState>) => {
    setSavedNotice(false);
    setRows((prev) =>
      prev.map((r) => (r.day_of_week === dayOfWeek ? { ...r, ...patch } : r))
    );
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    for (const row of rows) {
      if (!row.is_closed && row.start_time >= row.end_time) {
        setError(
          `En ${row.label}, la hora de apertura debe ser anterior a la hora de cierre.`
        );
        return;
      }
    }

    setSaving(true);
    try {
      const toUpdate = rows.filter((r) => Boolean(r.id));
      const toInsert = rows.filter((r) => !r.id);

      await Promise.all(
        toUpdate.map(async (r) => {
          const { error: upErr } = await neon
            .from('availability')
            .update({
              start_time: r.start_time,
              end_time: r.end_time,
              is_closed: r.is_closed,
            })
            .eq('id', r.id!);
          if (upErr) throw new Error(upErr.message);
        })
      );

      if (toInsert.length > 0) {
        const { error: insErr } = await neon.from('availability').insert(
          toInsert.map((r) => ({
            business_id: business.id,
            day_of_week: r.day_of_week,
            start_time: r.start_time,
            end_time: r.end_time,
            is_closed: r.is_closed,
          }))
        );
        if (insErr) throw new Error(insErr.message);
      }

      await onRefresh();
      setSavedNotice(true);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudieron guardar los horarios.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveSchedule} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Horarios de atención
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Define tus horas de apertura y cierre o marca los días que permaneces cerrado.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Guardando...
            </>
          ) : savedNotice ? (
            <>
              <Check className="w-4 h-4" />
              Horarios guardados
            </>
          ) : (
            'Guardar horarios'
          )}
        </button>
      </div>

      {error && (
        <div className="p-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200/80 shadow-md rounded-2xl divide-y divide-slate-100">
        {rows.map((row) => (
          <div
            key={row.day_of_week}
            className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-center justify-between sm:justify-start gap-4 min-w-[160px]">
              <span className="text-sm sm:text-base font-semibold text-slate-900 w-24">
                {row.label}
              </span>

              <button
                type="button"
                onClick={() => updateRow(row.day_of_week, { is_closed: !row.is_closed })}
                className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  row.is_closed
                    ? 'bg-slate-100 border-slate-200 text-slate-600'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                {row.is_closed ? 'Cerrado' : 'Abierto'}
              </button>
            </div>

            {!row.is_closed ? (
              <div className="flex items-center gap-2.5">
                <input
                  type="time"
                  value={row.start_time}
                  onChange={(e) =>
                    updateRow(row.day_of_week, { start_time: e.target.value })
                  }
                  className="min-h-[42px] px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
                <span className="text-sm text-slate-400">a</span>
                <input
                  type="time"
                  value={row.end_time}
                  onChange={(e) =>
                    updateRow(row.day_of_week, { end_time: e.target.value })
                  }
                  className="min-h-[42px] px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-400 sm:text-right">
                No se mostrarán citas disponibles este día
              </p>
            )}
          </div>
        ))}
      </div>
    </form>
  );
}
