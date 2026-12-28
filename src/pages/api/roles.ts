import type { APIRoute } from "astro";
import { z } from "zod";
import { authorize, isAdminEmail } from "../../lib/auth";
import { ROLES } from "../../lib/roles";
import { supabase } from "../../lib/supabase";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Correo electrónico inválido");

const readBody = async (request: Request) => {
  try {
    return await request.json();
  } catch {
    return null;
  }
};

// GET - Lista de roles asignados (solo administrador)
export const GET: APIRoute = async ({ cookies }) => {
  if (!(await authorize(cookies, "roles", "view"))) return json({ message: "No autorizado" }, 403);

  const { data, error } = await supabase
    .from("user_roles")
    .select("email, role, updated_at, updated_by")
    .order("email");
  if (error) {
    console.error("Roles: error leyendo user_roles:", error);
    return json({ message: "No se pudieron leer los roles" }, 500);
  }
  return json({ roles: data ?? [] }, 200);
};

// PUT - Asigna o cambia el rol de un correo (solo administrador)
export const PUT: APIRoute = async ({ request, cookies }) => {
  const access = await authorize(cookies, "roles", "write");
  if (!access) return json({ message: "No autorizado" }, 403);

  const parsed = z
    .object({ email: emailSchema, role: z.enum(ROLES) })
    .safeParse(await readBody(request));
  if (!parsed.success) {
    return json({ message: parsed.error.issues[0]?.message ?? "Datos inválidos" }, 400);
  }

  const { email, role } = parsed.data;
  if (isAdminEmail(email)) {
    return json({ message: "Este correo es administrador fijo (ADMIN_EMAILS); su rol no se cambia aquí." }, 400);
  }

  const { error } = await supabase.from("user_roles").upsert({
    email,
    role,
    updated_by: access.user.email ?? null,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("Roles: error guardando rol:", error);
    return json({ message: "No se pudo guardar el rol" }, 500);
  }
  return json({ email, role }, 200);
};

// DELETE - Quita el rol de un correo (pierde el acceso al panel)
export const DELETE: APIRoute = async ({ request, cookies }) => {
  if (!(await authorize(cookies, "roles", "write"))) return json({ message: "No autorizado" }, 403);

  const parsed = z.object({ email: emailSchema }).safeParse(await readBody(request));
  if (!parsed.success) return json({ message: "Correo electrónico inválido" }, 400);

  const { error } = await supabase.from("user_roles").delete().eq("email", parsed.data.email);
  if (error) {
    console.error("Roles: error eliminando rol:", error);
    return json({ message: "No se pudo quitar el rol" }, 500);
  }
  return json({ email: parsed.data.email }, 200);
};
