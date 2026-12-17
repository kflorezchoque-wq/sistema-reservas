import type { AppointmentStatus, Availability, PublicBusySlot, StaffMember } from '../types/database';

export const DAYS_OF_WEEK: { day: number; label: string; short: string }[] = [
  { day: 1, label: 'Lunes', short: 'Lun' },
  { day: 2, label: 'Martes', short: 'Mar' },
  { day: 3, label: 'Miércoles', short: 'Mié' },
  { day: 4, label: 'Jueves', short: 'Jue' },
  { day: 5, label: 'Viernes', short: 'Vie' },
  { day: 6, label: 'Sábado', short: 'Sáb' },
  { day: 0, label: 'Domingo', short: 'Dom' },
];

export const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export const STATUS_META: Record<
  AppointmentStatus,
  { label: string; textClass: string; bgClass: string; dotClass: string }
> = {
  pending: {
    label: 'Pendiente',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
    dotClass: 'bg-amber-400',
  },
  confirmed: {
    label: 'Confirmada',
    textClass: 'text-emerald-300',
    bgClass: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  completed: {
    label: 'Completada',
    textClass: 'text-indigo-300',
    bgClass: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300',
    dotClass: 'bg-indigo-400',
  },
  cancelled: {
    label: 'Cancelada',
    textClass: 'text-rose-300',
    bgClass: 'bg-rose-500/15 border-rose-500/30 text-rose-300',
    dotClass: 'bg-rose-400',
  },
};

export function formatCurrencyPEN(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return 'S/ 0.00';
  return `S/ ${num.toFixed(2)}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 3 && slug.length <= 60;
}

export function normalizePeruWhatsapp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('51') && digits.length >= 11) {
    return digits;
  }
  if (digits.length === 9 && digits.startsWith('9')) {
    return `51${digits}`;
  }
  return digits;
}

export function isValidPeruWhatsapp(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return (digits.startsWith('51') && digits.length === 11) || (digits.startsWith('9') && digits.length === 9);
}

export function normalizeTimeHHMM(timeStr: string | null | undefined): string {
  if (!timeStr) return '09:00';
  const parts = timeStr.split(':');
  const h = (parts[0] || '09').padStart(2, '0');
  const m = (parts[1] || '00').padStart(2, '0');
  return `${h}:${m}`;
}

export function timeToMinutes(timeStr: string): number {
  const [hStr, mStr] = normalizeTimeHHMM(timeStr).split(':');
  return parseInt(hStr, 10) * 60 + parseInt(mStr, 10);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getLimaNow(): { dateISO: string; minutesNow: number } {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    const dateISO = `${get('year')}-${get('month')}-${get('day')}`;
    const hour = parseInt(get('hour'), 10) % 24;
    const minute = parseInt(get('minute'), 10);
    return { dateISO, minutesNow: hour * 60 + minute };
  } catch {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return {
      dateISO: `${yyyy}-${mm}-${dd}`,
      minutesNow: now.getHours() * 60 + now.getMinutes(),
    };
  }
}

export function getUpcomingDates(count = 14): {
  dateISO: string;
  dayOfWeek: number;
  dayShort: string;
  dayLabel: string;
  dayNum: string;
  monthShort: string;
  isToday: boolean;
}[] {
  const { dateISO: todayISO } = getLimaNow();
  const [y, m, d] = todayISO.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));

  const results = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(base.getTime() + i * 86400000);
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    const dow = dt.getUTCDay();
    const dayMeta = DAYS_OF_WEEK.find((item) => item.day === dow) || DAYS_OF_WEEK[0];
    results.push({
      dateISO: iso,
      dayOfWeek: dow,
      dayShort: dayMeta.short,
      dayLabel: dayMeta.label,
      dayNum: dd,
      monthShort: MONTHS_SHORT[dt.getUTCMonth()],
      isToday: iso === todayISO,
    });
  }
  return results;
}

export function formatReadableDate(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dow = dt.getUTCDay();
  const dayMeta = DAYS_OF_WEEK.find((item) => item.day === dow);
  return `${dayMeta?.label || ''} ${d} de ${MONTHS_SHORT[m - 1] || ''}`;
}

export interface TimeSlotOption {
  startTime: string;
  endTime: string;
  assignedStaffId: string | null;
}

export function computeAvailableSlots(params: {
  dateISO: string;
  availabilityForDay: Availability | undefined;
  durationMinutes: number;
  busySlots: PublicBusySlot[];
  activeStaff: StaffMember[];
  selectedStaffId: string; // 'any' o un uuid específico
}): TimeSlotOption[] {
  const { dateISO, availabilityForDay, durationMinutes, busySlots, activeStaff, selectedStaffId } =
    params;

  if (!availabilityForDay || availabilityForDay.is_closed) {
    return [];
  }

  const openMin = timeToMinutes(availabilityForDay.start_time);
  const closeMin = timeToMinutes(availabilityForDay.end_time);
  const duration = Math.max(15, durationMinutes || 30);

  if (closeMin - openMin < duration) {
    return [];
  }

  const { dateISO: todayISO, minutesNow } = getLimaNow();
  const isToday = dateISO === todayISO;

  const activeBusy = busySlots.filter(
    (b) => b.appointment_date === dateISO && b.status !== 'cancelled'
  );

  const slots: TimeSlotOption[] = [];

  for (let start = openMin; start + duration <= closeMin; start += 30) {
    if (isToday && start <= minutesNow + 15) {
      continue;
    }

    const end = start + duration;
    const overlaps = (b: PublicBusySlot) => {
      const bStart = timeToMinutes(b.start_time);
      const bEnd = timeToMinutes(b.end_time);
      return start < bEnd && end > bStart;
    };

    if (activeStaff.length === 0) {
      const isBusy = activeBusy.some(overlaps);
      if (!isBusy) {
        slots.push({
          startTime: minutesToTime(start),
          endTime: minutesToTime(end),
          assignedStaffId: null,
        });
      }
    } else if (selectedStaffId && selectedStaffId !== 'any') {
      const isBusy = activeBusy.some(
        (b) => (b.staff_id === selectedStaffId || !b.staff_id) && overlaps(b)
      );
      if (!isBusy) {
        slots.push({
          startTime: minutesToTime(start),
          endTime: minutesToTime(end),
          assignedStaffId: selectedStaffId,
        });
      }
    } else {
      const freeMember = activeStaff.find(
        (member) => !activeBusy.some((b) => (b.staff_id === member.id || !b.staff_id) && overlaps(b))
      );
      if (freeMember) {
        slots.push({
          startTime: minutesToTime(start),
          endTime: minutesToTime(end),
          assignedStaffId: freeMember.id,
        });
      }
    }
  }

  return slots;
}

export const DEFAULT_BRAND_COLOR = '#6366f1';

export const BRAND_COLOR_PRESETS: { name: string; hex: string }[] = [
  { name: 'Índigo', hex: '#6366f1' },
  { name: 'Esmeralda', hex: '#10b981' },
  { name: 'Azul Cielo', hex: '#0ea5e9' },
  { name: 'Violeta', hex: '#8b5cf6' },
  { name: 'Rosa', hex: '#ec4899' },
  { name: 'Ámbar', hex: '#f59e0b' },
  { name: 'Rojo Rubí', hex: '#ef4444' },
  { name: 'Turquesa', hex: '#14b8a6' },
];

export function normalizeHexColor(input: string | null | undefined): string {
  if (!input) return DEFAULT_BRAND_COLOR;
  const trimmed = input.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
    return withHash.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return DEFAULT_BRAND_COLOR;
}

export function isValidHexColor(input: string): boolean {
  const trimmed = input.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return /^#[0-9a-fA-F]{6}$/.test(withHash);
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHexColor(hex);
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return { r, g, b };
}

function getRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Devuelve '#090a0f' o '#ffffff' asegurando contraste legible sobre botones/tarjetas con color de marca.
 */
export function getContrastTextColor(bgHex: string): string {
  const lum = getRelativeLuminance(bgHex);
  return lum > 0.36 ? '#090a0f' : '#ffffff';
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Garantiza que un color usado como texto o icono sobre fondo oscuro (#090a0f / #11141e)
 * mantenga suficiente luminosidad para ser legible en celular.
 */
export function getAccentReadableOnDark(hex: string): string {
  const lum = getRelativeLuminance(hex);
  if (lum >= 0.18) return normalizeHexColor(hex);
  const { r, g, b } = parseHexRgb(hex);
  const mix = (channel: number) => Math.min(255, Math.round(channel + (255 - channel) * 0.55));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

