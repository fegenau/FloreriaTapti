import type { APIRoute } from "astro";
import { z } from "zod";
import { getAuthUser, isAdminEmail } from "../../lib/auth";
import { isTestPurchaseEnabled, setTestPurchaseEnabled } from "../../lib/testPurchaseMode";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// GET - Estado del modo de compra de prueba (admin)
export const GET: APIRoute = async ({ cookies }) => {
  const user = await getAuthUser(cookies);
  if (!isAdminEmail(user?.email)) return json({ message: "No autenticado" }, 401);
  return json({ enabled: await isTestPurchaseEnabled() }, 200);
};

// PUT - Activa o desactiva el modo de compra de prueba (admin)
export const PUT: APIRoute = async ({ request, cookies }) => {
  const user = await getAuthUser(cookies);
  if (!isAdminEmail(user?.email)) return json({ message: "No autenticado" }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ message: "Solicitud inválida" }, 400);
  }
  const parsed = z.object({ enabled: z.boolean() }).safeParse(body);
  if (!parsed.success) return json({ message: "Datos inválidos" }, 400);

  const { error } = await setTestPurchaseEnabled(parsed.data.enabled, user?.email ?? null);
  if (error) {
    console.error("Error guardando el modo de compra de prueba:", error);
    return json({ message: "No se pudo guardar el estado del modo prueba" }, 500);
  }
  return json({ enabled: parsed.data.enabled }, 200);
};
