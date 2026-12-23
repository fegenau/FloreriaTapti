// Producto de prueba para verificar el flujo de compra completo (Webpay, correos,
// Meta Pixel) con un pago real de $50 y sin costo de despacho.
// Este archivo no importa nada del servidor: lo usa también el carrito en el navegador.
// El interruptor que lo activa vive en testPurchaseMode.ts (solo servidor).
import { slugify } from "../utils/slugify.js";

export const TEST_PRODUCT_NAME = "Producto de prueba";
export const TEST_PRODUCT_SLUG = slugify(TEST_PRODUCT_NAME); // "producto-de-prueba"
export const TEST_PRODUCT_PRICE = 50;
export const TEST_PRODUCT_SIZE = "Único";
// Comuna ficticia, sin costo, que el carrito ofrece solo para la compra de prueba.
// El servidor la rechaza en cualquier otro carrito.
export const TEST_COMMUNE_NAME = "Comuna de prueba";

export function isTestCommune(commune: unknown): boolean {
  return typeof commune === "string" && commune.trim().toLowerCase() === TEST_COMMUNE_NAME.toLowerCase();
}

export function isTestProductName(name: unknown): boolean {
  return typeof name === "string" && slugify(name) === TEST_PRODUCT_SLUG;
}

// Un carrito de prueba tiene solo el producto de prueba: así el despacho gratis
// no se puede aplicar a una compra real.
export function isTestOnlyCart(items: { name?: unknown }[]): boolean {
  return items.length > 0 && items.every((item) => isTestProductName(item.name));
}

export function hasTestProduct(items: { name?: unknown }[]): boolean {
  return items.some((item) => isTestProductName(item.name));
}
