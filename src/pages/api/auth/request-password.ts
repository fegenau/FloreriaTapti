import type { APIRoute } from 'astro';
import { supabase } from '../../../lib/supabase';
import { getUserRole, isPasswordSetupEnabled } from '../../../lib/auth';
import { sendPasswordSetupEmail } from '../../../lib/email';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Mensaje único para cualquier email válido: no revela si el correo está
// habilitado ni si ya tiene cuenta.
const GENERIC_MESSAGE =
  'Si el correo está habilitado, recibirás un enlace para crear tu contraseña. Revisa tu bandeja de entrada (y spam).';

// Paso 1 del flujo "crear contraseña": genera un enlace de un solo uso
// (invite si el usuario no existe, recovery si ya existe) y lo envía por email.
// El enlace apunta a /login?token_hash=...&type=..., donde se define la contraseña.
export const POST: APIRoute = async ({ request }) => {
  try {
    if (!isPasswordSetupEnabled()) {
      return json({ message: 'La creación de contraseña no está habilitada.' }, 403);
    }

    const { email } = await request.json().catch(() => ({}));
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return json({ message: 'Ingresa un correo electrónico válido' }, 400);
    }

    // Solo los correos con un rol asignado (ADMIN_EMAILS o tabla user_roles)
    // pueden crear contraseña: el login da acceso al panel de administración.
    if (!(await getUserRole(normalizedEmail))) {
      return json({ message: GENERIC_MESSAGE });
    }

    const origin = new URL(request.url).origin;

    // Intentar como usuario nuevo; si ya existe, generar enlace de recuperación.
    let isNewUser = true;
    let result = await supabase.auth.admin.generateLink({
      type: 'invite',
      email: normalizedEmail,
    });

    if (result.error) {
      isNewUser = false;
      result = await supabase.auth.admin.generateLink({
        type: 'recovery',
        email: normalizedEmail,
      });
    }

    const tokenHash = result.data?.properties?.hashed_token;
    if (result.error || !tokenHash) {
      console.error('Error generando enlace de contraseña:', result.error);
      return json({ message: 'No se pudo generar el enlace. Intenta nuevamente.' }, 500);
    }

    const type = isNewUser ? 'invite' : 'recovery';
    const link = `${origin}/login?token_hash=${encodeURIComponent(tokenHash)}&type=${type}`;

    const sent = await sendPasswordSetupEmail({ email: normalizedEmail, link, isNewUser });
    if (!sent.success) {
      return json({ message: 'No se pudo enviar el correo. Intenta nuevamente.' }, 500);
    }

    return json({ message: GENERIC_MESSAGE });
  } catch (error) {
    console.error('Error en request-password:', error);
    return json({ message: 'Error interno del servidor' }, 500);
  }
};
