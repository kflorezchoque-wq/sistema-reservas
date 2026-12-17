export type SubscriptionStatus = 'trial' | 'active' | 'expired' | string;

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  whatsapp: string;
  logo_url?: string | null;
  primary_color?: string | null;
  subscription_status?: SubscriptionStatus | null;
  trial_ends_at?: string | null;
  created_at?: string | null;
}

export interface Service {
  id: string;
  business_id: string;
  name: string;
  duration_minutes: number;
  price: number;
  is_active: boolean;
}

export interface StaffMember {
  id: string;
  business_id: string;
  name: string;
  specialty?: string | null;
  is_active: boolean;
}

export interface Availability {
  id: string;
  business_id: string;
  day_of_week: number; // 0 = Domingo, 1 = Lunes ... 6 = Sábado
  start_time: string;
  end_time: string;
  is_closed: boolean;
}

export interface Appointment {
  id: string;
  business_id: string;
  service_id: string;
  staff_id?: string | null;
  customer_name: string;
  customer_phone: string;
  appointment_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM o HH:MM:SS
  end_time: string; // HH:MM o HH:MM:SS
  status: AppointmentStatus;
  notes?: string | null;
}

export interface PublicBusySlot {
  id: string;
  business_id: string;
  staff_id?: string | null;
  appointment_date: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
}

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
}
