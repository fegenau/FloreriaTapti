import type { APIRoute } from 'astro';
import { supabase } from '../../../lib/supabase';
import { initTransaction } from '../../../lib/webpay';
import { z } from 'zod';
import { validateRut } from '../../../lib/rutValidator';
import { getCommunePrice, EXPRESS_DELIVERY_PRICE, EXPRESS_DELIVERY_ENABLED } from '../../../utils/communes';
import { priceCartItems, PricingError } from '../../../lib/checkoutPricing';
import { DELIVERY_DATE_MESSAGE_PREFIX, getMinDeliveryDate, isValidDeliveryDate, formatDeliveryDate } from '../../../utils/deliveryDate';
import { findValidPromo, discountFor, PromoError } from '../../../lib/promoCodes';
import { hasTestProduct, isTestCommune, isTestOnlyCart, TEST_PRODUCT_NAME } from '../../../lib/testPurchase';

// Checkout is permanently enabled

const CheckoutSchema = z.object({
  name: z.string().min(3, "El nombre es muy corto"),
  rut: z.string().refine(validateRut, "RUT inválido (Formato 12.345.678-9)"),
  email: z.string().email("Email inválido"),
  phone: z.string().min(8, "Teléfono inválido"),
  address: z.string().trim().min(4, "Dirección inválida o muy corta (mínimo 4 caracteres)"),
  commune: z.string().min(1, "Debe seleccionar una comuna"),
  delivery_type: z.string().optional(),
  delivery_date: z.string().optional(),
  important_date: z.string().optional(),
  reason: z.string().optional(),
  receiver_name: z.string().optional(),
  receiver_phone: z.string().optional(),
  dedication: z.string().optional(),
  promo_code: z.string().max(50).optional().nullable(),
  items: z.array(z.object({
    id: z.string(),
    name: z.string().optional(),
    size: z.string().optional(),
    image: z.string().optional(),
    quantity: z.number().min(1).max(100, "Cantidad sospechosa"),
    price: z.number()
  }).passthrough()).min(1, "El carrito está vacío").max(50, "Límite de ítems excedido")
}).superRefine((data, ctx) => {
  if (data.delivery_type === 'express' && !EXPRESS_DELIVERY_ENABLED) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['delivery_type'],
      message: "El Delivery Express no está disponible por ahora.",
    });
    return;
  }
  if (data.delivery_type !== 'express' &&!isValidDeliveryDate(data.delivery_date)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['delivery_date'],
      message: `${DELIVERY_DATE_MESSAGE_PREFIX} Elige una fecha desde el ${formatDeliveryDate(getMinDeliveryDate())}.`,
    });
  }
});

export const POST: APIRoute = async ({ request }) => {


  try {
    const body = await request.json();
    const { name, rut, address, email, phone, commune, delivery_type, delivery_date, important_date, reason, items: cartItems, receiver_name, receiver_phone, dedication, promo_code } = CheckoutSchema.parse(body);

    // Precios siempre desde la BD; si el carrito tenía precios desactualizados
    // se devuelven para que el cliente los corrija antes de pagar.
    const { items, updates } = await priceCartItems(cartItems);
    if (updates.length > 0) {
      return new Response(JSON.stringify({
        error: "Algunos precios de tu carrito cambiaron. Revisa el total actualizado antes de pagar.",
        priceUpdates: updates
      }), {
        status: 409,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Compra de prueba (priceCartItems ya verificó que el modo prueba está activo):
    // va sola en el carrito y no paga despacho.
    const testOrder = isTestOnlyCart(items);
    if (!testOrder && hasTestProduct(items)) {
      throw new PricingError(`El "${TEST_PRODUCT_NAME}" debe comprarse solo. Quita los demás productos del carrito.`);
    }

    // Validate commune is within delivery coverage. La "Comuna de prueba" ($0)
    // solo vale para la compra de prueba.
    let communePrice = 0;
    try {
      if (isTestCommune(commune)) {
        if (!testOrder) throw new Error("Comuna de prueba fuera de una compra de prueba");
      } else {
        communePrice = getCommunePrice(commune || '');
      }
    } catch (err) {
      return new Response(JSON.stringify({
        error: "No realizamos despachos a esta comuna. Escríbenos por WhatsApp para consultar disponibilidad."
      }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    let shippingCost = 0;
    if (testOrder) {
      shippingCost = 0;
    } else if (delivery_type === 'express') {
      // Validate hour in Santiago
      const santiagoTime = new Date().toLocaleString("en-US", { timeZone: "America/Santiago" });
      const currentHour = new Date(santiagoTime).getHours();
      
      if (currentHour >= 13) {
        throw new Error("El Delivery Express no está disponible después de las 13:00 hrs");
      }
      shippingCost = EXPRESS_DELIVERY_PRICE;
    } else {
      shippingCost = communePrice;
    }

    // Código promocional: se valida de nuevo aquí; el descuento aplica solo a los productos.
    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const promo = promo_code?.trim() ? await findValidPromo(promo_code) : null;
    const discountAmount = promo ? discountFor(subtotal, promo.percent) : 0;

    // Calculate total incl. shipping
    const totalAmount = subtotal - discountAmount + shippingCost;
    if (totalAmount < 1) {
      throw new PromoError("El total a pagar debe ser mayor a $0. Escríbenos por WhatsApp para coordinar tu pedido.");
    }
    const buyOrder = `CART-${Date.now()}`;

    // Format the final shipping address including receiver details
    let finalAddress = address;
    if (receiver_name || receiver_phone || dedication) {
      finalAddress += `\n\n>> DETALLES DESTINATARIO:`;
      if (receiver_name) finalAddress += `\n- Recibe: ${receiver_name}`;
      if (receiver_phone) finalAddress += `\n- Teléfono: ${receiver_phone}`;
      if (dedication) finalAddress += `\n- Mensaje: "${dedication}"`;
    }

    // 1. Save Order (Draft)
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert([{ 
          customer_name: name,
          customer_rut: rut,
          customer_email: email,
          customer_phone: phone,
          shipping_address: finalAddress,
          shipping_commune: commune,
          shipping_cost: shippingCost,
          delivery_type: delivery_type || 'normal',
          delivery_date: delivery_type === 'express' ? 'HOY' : (delivery_date || null),
          total_amount: totalAmount,
          items: items,
          status: 'draft',
          // Solo se envían con un código aplicado, para que el checkout normal
          // siga funcionando aunque aún no se hayan creado las columnas.
          ...(promo ? { promo_code: promo.code, discount_amount: discountAmount } : {})
      }])
      .select()
      .single();

    if (orderError) {
        console.error('Supabase Order Error:', orderError);
        throw new Error(`DB Error: ${orderError.message}`);
    }

    // 1.5 Save Customer Event (Optional)
    if (important_date && reason) {
      const { error: eventError } = await supabase
        .from('customer_events')
        .insert([{
            customer_name: name,
            customer_rut: rut,
            customer_email: email,
            important_date: important_date,
            reason: reason
        }]);

      if (eventError) {
          console.error('Supabase Customer Event Error:', eventError);
      }
    }

    // 2. Initiate Webpay
    const host = request.headers.get('host');
    const protocol = host?.includes('localhost') ? 'http' : 'https';
    const returnUrl = `${protocol}://${host}/api/webpay/return`;
    const { url, token } = await initTransaction(totalAmount, buyOrder, order.id, returnUrl);

    // 3. Update to Pending Payment
    await supabase
        .from('orders')
        .update({ status: 'pending_payment' })
        .eq('id', order.id);

    return new Response(JSON.stringify({ url, token }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (e: any) {
    console.error("Checkout Error (Safe Log):");
    
    if (e instanceof z.ZodError) {
      const fieldErrors: Record<string, string> = {};
      e.errors.forEach((err) => {
        if (err.path) {
          fieldErrors[err.path[0]] = err.message;
        }
      });
      return new Response(JSON.stringify({ 
        error: "Error de validación", 
        fieldErrors 
      }), { 
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (e instanceof PromoError) {
      return new Response(JSON.stringify({ error: e.message, promoError: true }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (e instanceof PricingError) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    console.error(e?.message || String(e));
    if (e?.stack) console.error(e.stack);
    
    return new Response(JSON.stringify({ error: 'Server error: ' + (e?.message || String(e)) }), { status: 500 });
  }
}
