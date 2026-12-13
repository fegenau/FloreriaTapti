// Eventos del Meta Pixel (Facebook/Instagram Ads).
// El código base (fbq init + PageView) está en Layout.astro; aquí solo se
// envían los eventos estándar. Si el pixel no cargó (bloqueador de anuncios,
// páginas sin Layout), las llamadas no hacen nada y no rompen la página.
import { slugify } from "../utils/slugify.js";

type FbqParams = Record<string, unknown>;

export interface PixelItem {
  name: string;
  price: number;
  quantity?: number;
}

const CURRENCY = "CLP";

// content_id de un producto: el slug de su nombre, el mismo que usa la URL
// /producto/<slug>. Es estable y es igual en todas las páginas.
export function productContentId(name: string): string {
  return slugify(name || "");
}

export function track(event: string, params: FbqParams = {}, eventId?: string) {
  if (typeof window === "undefined") return;
  const fbq = (window as any).fbq;
  if (typeof fbq !== "function") return;
  if (eventId) fbq("track", event, params, { eventID: eventId });
  else fbq("track", event, params);
}

// Parámetros comunes para eventos con varios productos (carro, checkout, compra).
export function itemsParams(items: PixelItem[], value: number): FbqParams {
  const valid = items.filter((i) => i && i.name);
  return {
    content_ids: valid.map((i) => productContentId(i.name)),
    contents: valid.map((i) => ({
      id: productContentId(i.name),
      quantity: Number(i.quantity) || 1,
      item_price: Number(i.price) || 0,
    })),
    content_type: "product",
    num_items: valid.reduce((n, i) => n + (Number(i.quantity) || 1), 0),
    value: Math.round(Number(value) || 0),
    currency: CURRENCY,
  };
}

// Parámetros para eventos de un solo producto (ViewContent, AddToCart).
export function productParams(name: string, price: number, quantity = 1): FbqParams {
  const id = productContentId(name);
  return {
    content_ids: [id],
    content_name: name,
    contents: [{ id, quantity, item_price: Number(price) || 0 }],
    content_type: "product",
    value: Math.round((Number(price) || 0) * quantity),
    currency: CURRENCY,
  };
}
