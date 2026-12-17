import { neon } from './neon';
import type { AuthUser } from '../types/database';

export function extractErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const anyErr = err as Record<string, unknown>;
    if (typeof anyErr.message === 'string' && anyErr.message.trim()) {
      return anyErr.message;
    }
    if (
      anyErr.error &&
      typeof anyErr.error === 'object' &&
      typeof (anyErr.error as Record<string, unknown>).message === 'string'
    ) {
      return (anyErr.error as Record<string, unknown>).message as string;
    }
    if (typeof anyErr.code === 'string' && anyErr.code.trim()) {
      return anyErr.code;
    }
  }
  return fallback;
}

export function isPreviewOriginOrNetworkError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('invalid origin') ||
    lower.includes('origin') ||
    lower.includes('cors') ||
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('vite_neon') ||
    lower.includes('403')
  );
}

export function isNeonConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_NEON_AUTH_URL && import.meta.env.VITE_NEON_DATA_API_URL
  );
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await neon.auth.getSession();
    const user = res?.data?.user;
    if (!user || !user.id) return null;
    return {
      id: user.id,
      email: user.email || '',
      name: user.name || null,
    };
  } catch {
    return null;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  try {
    const res = await neon.auth.signIn.email({ email, password });
    if (res && 'error' in res && res.error) {
      throw new Error(res.error.message || 'Credenciales incorrectas.');
    }
    if (res && 'data' in res && res.data?.user) {
      return {
        id: res.data.user.id,
        email: res.data.user.email || '',
        name: res.data.user.name || null,
      };
    }
    const user = await getCurrentUser();
    if (!user) {
      throw new Error('No se pudo iniciar sesión. Verifica tu correo y contraseña.');
    }
    return user;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'No se pudo iniciar sesión.'));
  }
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<AuthUser> {
  try {
    const res = await neon.auth.signUp.email({ email, password, name });
    if (res && 'error' in res && res.error) {
      throw new Error(res.error.message || 'No se pudo completar el registro.');
    }
    if (res && 'data' in res && res.data?.user) {
      return {
        id: res.data.user.id,
        email: res.data.user.email || '',
        name: res.data.user.name || null,
      };
    }
    const user = await getCurrentUser();
    if (!user) {
      throw new Error('Cuenta creada, pero no se pudo obtener la sesión activa.');
    }
    return user;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'No se pudo crear la cuenta.'));
  }
}

export async function signOutUser(): Promise<void> {
  try {
    await neon.auth.signOut();
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Error al cerrar sesión.'));
  }
}
