import type { APIRoute } from 'astro';
import { getLegacyImagePaths } from '../../../lib/catalog';
import { authorize } from '../../../lib/auth';

// GET - Imágenes del mapeo estático (catalog.json) para un producto, usadas como
// punto de partida al editar productos que aún no tienen `images` en la base de datos.
export const GET: APIRoute = async ({ url, cookies }) => {
  try {
    if (!(await authorize(cookies, 'catalogo', 'view'))) {
      return new Response(
        JSON.stringify({ message: 'No autenticado' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const name = url.searchParams.get('name') || '';
    const images = getLegacyImagePaths(name);

    return new Response(
      JSON.stringify({ images }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error en GET legacy-images:', error);
    return new Response(
      JSON.stringify({ message: 'Error interno del servidor' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
