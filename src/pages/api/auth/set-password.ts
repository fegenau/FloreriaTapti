import type { APIRoute } from 'astro';
import { createAuthClient } from '../../../lib/supabase';
import { isPasswordSetupEnabled } from '../../../lib/auth';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const ALLOWED_TYPES = ['invite', 'recovery'] as const;
type LinkType = (typeof ALLOWED_TYPES)[number];

// Paso 2 del flujo "crear contraseña": valida el token del enlace enviado por
// email, guarda la nueva contraseña e inicia la sesión del usuario.
export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    if (!isPasswordSetupEnabled()) {
      return json({ message: 'La creación de contraseña no está habilitada.' }, 403);
    }

    const { token_hash, type, password } = await request.json().catch(() => ({}));

    if (typeof token_hash !== 'string' || !token_hash || !ALLOWED_TYPES.includes(type)) {
      return json({ message: 'El enlace no es válido. Solicita uno nuevo.' }, 400);
    }

    if (typeof password !== 'string' || password.length < 6) {
      return json({ message: 'La contraseña debe tener al menos 6 caracteres' }, 400);
    }

    // Cliente nuevo por request: la sesión obtenida aquí no se comparte.
    const authClient = createAuthClient();

    const { data: verified, error: verifyError } = await authClient.auth.verifyOtp({
      token_hash,
      type: type as LinkType,
    });

    if (verifyError || !verified.session) {
      return json(
        { message: 'El enlace expiró o ya fue utilizado. Solicita uno nuevo.' },
        401
      );
    }

    const { error: updateError } = await authClient.auth.updateUser({ password });
    if (updateError) {
      return json(
        { message: updateError.message || 'No se pudo guardar la contraseña' },
        400
      );
    }

    // Tras updateUser la sesión vigente sigue siendo la del verifyOtp.
    const session = verified.session;
    const isSecureCookie = import.meta.env.PROD;

    cookies.set('sb-access-token', session.access_token, {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: 'lax',
      maxAge: session.expires_in,
      path: '/',
    });

    if (session.refresh_token) {
      cookies.set('sb-refresh-token', session.refresh_token, {
        httpOnly: true,
        secure: isSecureCookie,
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 365,
        path: '/',
      });
    }

    return json({
      message: 'Contraseña creada correctamente',
      redirectTo: '/dashboard',
    });
  } catch (error) {
    console.error('Error en set-password:', error);
    return json({ message: 'Error interno del servidor' }, 500);
  }
};
