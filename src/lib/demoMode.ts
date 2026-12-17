import { getLimaNow } from './utils';
import type {
  Appointment,
  AuthUser,
  Availability,
  Business,
  Service,
  StaffMember,
  SubscriptionStatus,
} from '../types/database';

const DEMO_ACTIVE_KEY = 'turnope_demo_active_v1';
const DEMO_STATE_KEY = 'turnope_demo_state_v1';
const LEGACY_EXTRA_BIZ_KEY = 'turnope_demo_extra_businesses_v1';

export interface DemoStoreState {
  user: AuthUser;
  business: Business;
  services: Service[];
  staff: StaffMember[];
  availability: Availability[];
  appointments: Appointment[];
}

function addDaysISO(baseISO: string, daysOffset: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + daysOffset, 12, 0, 0));
  return dt.toISOString();
}

function createInitialDemoState(): DemoStoreState {
  const { dateISO } = getLimaNow();
  const bizId = 'demo-barberia-1';

  return {
    user: {
      id: 'demo-owner-1',
      email: 'demo@turnope.pe',
      name: 'Carlos Mendoza (Demo)',
    },
    business: {
      id: bizId,
      owner_id: 'demo-owner-1',
      name: 'Barbería Demo',
      slug: 'barberia-demo',
      whatsapp: '51999888777',
      logo_url: null,
      primary_color: '#6366f1',
      subscription_status: 'trial',
      trial_ends_at: addDaysISO(dateISO, 3),
      created_at: addDaysISO(dateISO, -11),
    },
    services: [
      {
        id: 'demo-srv-1',
        business_id: bizId,
        name: 'Corte Clásico',
        duration_minutes: 30,
        price: 30,
        is_active: true,
      },
      {
        id: 'demo-srv-2',
        business_id: bizId,
        name: 'Corte + Barba Premium',
        duration_minutes: 60,
        price: 45,
        is_active: true,
      },
      {
        id: 'demo-srv-3',
        business_id: bizId,
        name: 'Perfilado de Cejas',
        duration_minutes: 30,
        price: 15,
        is_active: true,
      },
    ],
    staff: [
      {
        id: 'demo-staff-1',
        business_id: bizId,
        name: 'Carlos Quispe',
        specialty: 'Barbero Master',
        is_active: true,
      },
      {
        id: 'demo-staff-2',
        business_id: bizId,
        name: 'Mateo Vargas',
        specialty: 'Fade y Barba',
        is_active: true,
      },
    ],
    availability: [
      { id: 'demo-av-1', business_id: bizId, day_of_week: 1, start_time: '09:00', end_time: '20:00', is_closed: false },
      { id: 'demo-av-2', business_id: bizId, day_of_week: 2, start_time: '09:00', end_time: '20:00', is_closed: false },
      { id: 'demo-av-3', business_id: bizId, day_of_week: 3, start_time: '09:00', end_time: '20:00', is_closed: false },
      { id: 'demo-av-4', business_id: bizId, day_of_week: 4, start_time: '09:00', end_time: '20:00', is_closed: false },
      { id: 'demo-av-5', business_id: bizId, day_of_week: 5, start_time: '09:00', end_time: '20:00', is_closed: false },
      { id: 'demo-av-6', business_id: bizId, day_of_week: 6, start_time: '09:00', end_time: '20:00', is_closed: false },
      { id: 'demo-av-0', business_id: bizId, day_of_week: 0, start_time: '09:00', end_time: '14:00', is_closed: true },
    ],
    appointments: [
      {
        id: 'demo-appt-1',
        business_id: bizId,
        service_id: 'demo-srv-2',
        staff_id: 'demo-staff-1',
        customer_name: 'Luis Paredes',
        customer_phone: '51987654321',
        appointment_date: dateISO,
        start_time: '11:00',
        end_time: '12:00',
        status: 'pending',
        notes: 'Degradado bajo',
      },
      {
        id: 'demo-appt-2',
        business_id: bizId,
        service_id: 'demo-srv-1',
        staff_id: 'demo-staff-2',
        customer_name: 'Diego Rojas',
        customer_phone: '51912345678',
        appointment_date: dateISO,
        start_time: '16:00',
        end_time: '16:30',
        status: 'confirmed',
        notes: null,
      },
    ],
  };
}

export function isDemoSessionActive(): boolean {
  try {
    return window.localStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getDemoState(): DemoStoreState {
  const { dateISO } = getLimaNow();
  try {
    const raw = window.localStorage.getItem(DEMO_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStoreState;
      if (parsed && parsed.business && parsed.user) {
        if (!parsed.business.trial_ends_at && !parsed.business.created_at) {
          parsed.business.trial_ends_at = addDaysISO(dateISO, 3);
          parsed.business.created_at = addDaysISO(dateISO, -11);
        }
        return parsed;
      }
    }
  } catch {
    // Usar estado inicial si localStorage falla
  }
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}

export function saveDemoState(state: DemoStoreState): void {
  try {
    window.localStorage.setItem(DEMO_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar error de almacenamiento
  }
}

export function enableDemoSession(): DemoStoreState {
  try {
    window.localStorage.setItem(DEMO_ACTIVE_KEY, 'true');
  } catch {
    // Ignorar
  }
  return getDemoState();
}

export function disableDemoSession(): void {
  try {
    window.localStorage.removeItem(DEMO_ACTIVE_KEY);
  } catch {
    // Ignorar
  }
}

export function updateDemoBusiness(patch: Partial<Business>): DemoStoreState {
  const current = getDemoState();
  const next: DemoStoreState = {
    ...current,
    business: {
      ...current.business,
      ...patch,
    },
  };
  saveDemoState(next);
  return next;
}

export function updateDemoSubscriptionStatus(
  status: SubscriptionStatus
): DemoStoreState {
  return updateDemoBusiness({ subscription_status: status });
}

export function mutateDemoState(
  updater: (prev: DemoStoreState) => DemoStoreState
): DemoStoreState {
  const next = updater(getDemoState());
  saveDemoState(next);
  return next;
}

export function getDemoAdminBusinesses(): Business[] {
  try {
    window.localStorage.removeItem(LEGACY_EXTRA_BIZ_KEY);
  } catch {
    // Ignorar
  }
  return [getDemoState().business];
}

export function updateAnyDemoBusinessStatus(
  businessId: string,
  status: SubscriptionStatus
): Business[] {
  const mainState = getDemoState();
  if (mainState.business.id === businessId) {
    updateDemoSubscriptionStatus(status);
  }
  return [getDemoState().business];
}
