import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { neon } from '../../lib/neon';
import { extractErrorMessage } from '../../lib/auth';
import { mutateDemoState } from '../../lib/demoMode';
import { DAYS_OF_WEEK, normalizeTimeHHMM } from '../../lib/utils';
import type { Availability, Business } from '../../types/database';

interface ScheduleTabProps {
  business: Business;
  isDemoMode?: boolean;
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
  isDemoMode = false,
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
      if (isDemoMode) {
        mutateDemoState((prev) => ({
          ...prev,
          availability: rows.map((r) => ({
            id: r.id || `demo-av-${r.day_of_week}`,
            business_id: business.id,
            day_of_week: r.day_of_week,
            start_time: r.start_time,
            end_time: r.end_time,
            is_closed: r.is_closed,
          })),
        }));
      } else {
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
          <h2 className="text-xl sm:text-2xl font-bold text-white">Horarios de atención</h2>
          <p className="text-sm text-[#8b9bb4] mt-0.5">
            Define tus horas de apertura y cierre o marca los días que permaneces cerrado.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] px-5 py-2.5 bg-[#6366f1] hover:bg-[#4f46e5] disabled:opacity-60 text-white text-sm font-semibold rounded-lg shadow-[0_4px_16px_rgba(99,102,241,0.25)] inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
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
        <div className="p-3 text-sm text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg">
          {error}
        </div>
      )}

      <div className="bg-[#11141e] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06]">
        {rows.map((row) => (
          <div
            key={row.day_of_week}
            className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-center justify-between sm:justify-start gap-4 min-w-[170px]">
              <span className="text-sm sm:text-base font-semibold text-white w-24">
                {row.label}
              </span>

              <button
                type="button"
                onClick={() => updateRow(row.day_of_week, { is_closed: !row.is_closed })}
                className={`min-h-[34px] px-3 py-1 rounded font-mono text-[11px] font-bold border transition-colors cursor-pointer ${
                  row.is_closed
                    ? 'bg-white/[0.05] border-white/[0.08] text-[#8b9bb4]'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                }`}
              >
                {row.is_closed ? 'CERRADO' : 'ABIERTO'}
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
                  className="min-h-[42px] px-3 py-1.5 text-sm font-mono bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
                />
                <span className="text-sm text-[#8b9bb4]">a</span>
                <input
                  type="time"
                  value={row.end_time}
                  onChange={(e) =>
                    updateRow(row.day_of_week, { end_time: e.target.value })
                  }
                  className="min-h-[42px] px-3 py-1.5 text-sm font-mono bg-[#090b10] border border-white/[0.08] text-white rounded-lg outline-none focus:border-[#6366f1]"
                />
              </div>
            ) : (
              <p className="text-xs text-[#8b9bb4] sm:text-right">
                No se mostrarán citas disponibles este día
              </p>
            )}
          </div>
        ))}
      </div>
    </form>
  );
}
