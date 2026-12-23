// Interruptor del modo de compra de prueba. Se activa desde /admin y se guarda
// en la tabla site_settings (key 'test_purchase_mode'), igual que el banner.
// Si la tabla no existe o el valor es inválido, el modo queda desactivado.
// Sin caché: se lee solo en la página del producto de prueba y al pagar, y así
// apagarlo tiene efecto inmediato en todas las instancias.
import { supabase } from "./supabase";
import { DEFAULT_CATALOG_IMAGE } from "./catalogImage";
import { TEST_PRODUCT_NAME, TEST_PRODUCT_PRICE, TEST_PRODUCT_SIZE } from "./testPurchase";
import type { CatalogProduct } from "./catalog";

export const TEST_PURCHASE_SETTINGS_KEY = "test_purchase_mode";

export async function isTestPurchaseEnabled(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", TEST_PURCHASE_SETTINGS_KEY)
      .maybeSingle();
    if (error) {
      console.error("Modo prueba: no se pudo leer site_settings:", error.message);
      return false;
    }
    return (data?.value as { enabled?: unknown } | undefined)?.enabled === true;
  } catch (error) {
    console.error("Modo prueba: error inesperado leyendo la configuración:", error);
    return false;
  }
}

export async function setTestPurchaseEnabled(enabled: boolean, updatedBy: string | null) {
  return supabase.from("site_settings").upsert({
    key: TEST_PURCHASE_SETTINGS_KEY,
    value: { enabled },
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
  });
}

export function getTestProduct(): CatalogProduct {
  return {
    currency: "CLP",
    Description:
      `Artículo de fantasía para probar el sitio. Cuesta $${TEST_PRODUCT_PRICE}, no tiene costo de despacho y no se entrega nada.`,
    categories: ["Prueba"],
    flowerType: [],
    hasForm: false,
    isQuote: false,
    name: TEST_PRODUCT_NAME,
    price_range: null,
    sizes: { [TEST_PRODUCT_SIZE]: { total: TEST_PRODUCT_PRICE } },
    unit_price: TEST_PRODUCT_PRICE,
    image: [DEFAULT_CATALOG_IMAGE],
    isAvailable: true,
  };
}
