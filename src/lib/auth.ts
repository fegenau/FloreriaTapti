import type { AstroCookies } from 'astro';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { can, isRole, type AccessMode, type Role, type Section } from './roles';

const ADMIN_EMAILS = (import.meta.env.ADMIN_EMAILS || '')
  .split(',')
  .map((email: string) => email.trim().toLowerCase())
  .filter(Boolean);

export async function getAuthUser(cookies: AstroCookies) {
  const token = cookies.get('sb-access-token')?.value;
  if (!token) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export async function verifyAuth(cookies: AstroCookies): Promise<boolean> {
  return (await getAuthUser(cookies)) !== null;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

// Rol del usuario en el panel. Los correos de ADMIN_EMAILS son siempre
// administradores (así nadie queda fuera aunque la tabla esté vacía); el resto
// se lee de la tabla user_roles (ver db_user_roles.sql). Sin rol = sin acceso.
export async function getUserRole(email: string | null | undefined): Promise<Role | null> {
  if (!email) return null;
  if (isAdminEmail(email)) return 'admin';

  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('email', email.trim().toLowerCase())
    .maybeSingle();

  if (error) {
    console.error('Roles: no se pudo leer user_roles:', error.message);
    return null;
  }
  return isRole(data?.role) ? data.role : null;
}

export interface PanelAccess {
  user: User;
  role: Role;
}

// Sesión válida + rol asignado, o null.
export async function getPanelAccess(cookies: AstroCookies): Promise<PanelAccess | null> {
  const user = await getAuthUser(cookies);
  if (!user) return null;
  const role = await getUserRole(user.email);
  return role ? { user, role } : null;
}

// Para rutas API: devuelve el acceso si el rol puede ver/editar la sección, o null.
export async function authorize(
  cookies: AstroCookies,
  section: Section,
  mode: AccessMode = 'view'
): Promise<PanelAccess | null> {
  const access = await getPanelAccess(cookies);
  return access && can(access.role, section, mode) ? access : null;
}

// Para páginas del panel: sin sesión o sin rol -> /login; con rol pero sin
// permiso para la sección -> /dashboard. readOnly indica que puede ver pero no editar.
export async function requirePageAccess(
  cookies: AstroCookies,
  section: Section
): Promise<{ redirect: string } | (PanelAccess & { readOnly: boolean })> {
  const access = await getPanelAccess(cookies);
  if (!access) return { redirect: '/login' };
  if (!can(access.role, section, 'view')) return { redirect: '/dashboard' };
  return { ...access, readOnly: !can(access.role, section, 'write') };
}

// Switch del flujo "crear contraseña" en /login (PASSWORD_SETUP_ENABLED=true|false).
// Apagado por defecto: si la variable falta o no es "true", el enlace no se muestra
// y los endpoints /api/auth/request-password y /api/auth/set-password responden 403.
export function isPasswordSetupEnabled(): boolean {
  const value = import.meta.env.PASSWORD_SETUP_ENABLED ?? process.env.PASSWORD_SETUP_ENABLED ?? '';
  return String(value).trim().toLowerCase() === 'true';
}
