// Roles del panel de administración y qué puede ver/editar cada uno.
// Este archivo no toca la base de datos: se puede importar desde cualquier lado.

export const ROLES = ['admin', 'dueno', 'jefe', 'trabajador', 'publicista'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  dueno: 'Dueño',
  jefe: 'Jefe',
  trabajador: 'Trabajador',
  publicista: 'Publicista',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: 'Super admin: acceso total, incluida la venta de prueba, el envío DDB7 y la asignación de roles.',
  dueno: 'Todo excepto la venta de prueba y el envío de reportes DDB7. Puede editar.',
  jefe: 'Gestión (catálogo, banner, códigos, concurso) y reportes. Puede editar.',
  trabajador: 'Puede ver la gestión y los reportes, pero no puede editar nada.',
  publicista: 'Puede ver los reportes y activar/desactivar la venta de prueba.',
};

// Secciones del panel.
export type Section =
  | 'catalogo' // /admin: productos y categorías
  | 'banner' // /admin/banner
  | 'codigos' // /admin/codigos
  | 'concurso' // /admin/concurso
  | 'reportes' // /admin/reportes
  | 'envio' // /admin/envioReportes: envío de reportes a DDB7 ("envío de prueba")
  | 'pruebas' // Modo compra de prueba ("venta de prueba"): /admin y /admin/prueba
  | 'roles'; // /admin/roles: asignación de roles

export type AccessMode = 'view' | 'write';

const ALL: Section[] = ['catalogo', 'banner', 'codigos', 'concurso', 'reportes', 'envio', 'pruebas', 'roles'];
const GESTION: Section[] = ['catalogo', 'banner', 'codigos', 'concurso', 'reportes'];

const PERMISSIONS: Record<Role, { view: Section[]; write: Section[] }> = {
  admin: { view: ALL, write: ALL },
  dueno: { view: GESTION, write: GESTION },
  jefe: { view: GESTION, write: GESTION },
  trabajador: { view: GESTION, write: [] },
  publicista: { view: ['reportes', 'pruebas'], write: ['pruebas'] },
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function can(role: Role | null | undefined, section: Section, mode: AccessMode = 'view'): boolean {
  if (!role) return false;
  return PERMISSIONS[role][mode].includes(section);
}
