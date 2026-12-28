import { Resend } from 'resend';

// Inicializamos Resend con la variable de entorno
const resend = new Resend(import.meta.env.RESEND_API_KEY || process.env.RESEND_API_KEY);

interface OrderEmailInfo {
  email: string;
  orderId: string;
  address?: string;
  errorReason?: string;
  customerName?: string;
  customerPhone?: string;
  items?: any[];
  shippingCost?: number;
  deliveryType?: string;
  deliveryDate?: string;
  type: 'success' | 'payment_error';
}

export const sendOrderNotification = async (info: OrderEmailInfo) => {
  try {
    let subject = '';
    let htmlContent = '';

    if (info.type === 'success') {
      subject = 'Tu pedido ha sido generado con éxito';
      let parsedItems: any[] = [];
      if (Array.isArray(info.items)) {
        parsedItems = info.items;
      } else if (typeof info.items === 'string') {
        try {
          parsedItems = JSON.parse(info.items);
        } catch (e) {
          console.error("Failed to parse info.items", e);
        }
      }

      const itemsListHtml = parsedItems.length > 0 
        ? '<ul>' + parsedItems.map(item => {
            const sizeText = item.size ? ` · Tamaño: ${item.size}` : '';
            return `<li>${item.quantity}x ${item.name || 'Producto'}${sizeText} - $${item.price}</li>`;
          }).join('') + '</ul>'
        : '<p>Ver detalles en la plataforma.</p>';

      htmlContent = `
        <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
          <h2 style="color: #4CAF50;">¡Gracias por tu compra!</h2>
          <p>Tu pedido ha sido generado con éxito.</p>
          <p><strong>N° de orden:</strong> ${info.orderId}</p>
          <p><strong>Dirección de entrega:</strong> ${info.address ? info.address : 'No especificada'} ${info.deliveryDate ? `<br/><small>Fecha Programada: ${info.deliveryDate}</small>` : ''} ${info.deliveryType === 'express' ? `<br/><small><b>(DELIVERY EXPRESS PARA HOY)</b></small>` : ''}</p>
          <br/>
          <p>Pronto nos pondremos en contacto contigo para más detalles. ¡Que tengas un excelente día!</p>
          
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #888;">Este es un correo automático. Por favor, no respondas a este mensaje.</p>
        </div>
      `;

      // Email to the Owner
      const ownerSubject = `Nuevo pedido recibido - Orden ${info.orderId}`;
      const ownerHtmlContent = `
        <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
          <h2 style="color: #4CAF50;">¡Nuevo pedido web!</h2>
          <p>Se ha recibido una nueva compra exitosa.</p>
          <p><strong>N° de orden:</strong> ${info.orderId}</p>
          <h3>Detalles del Cliente</h3>
          <p><strong>Nombre:</strong> ${info.customerName || 'No especificado'}</p>
          <p><strong>Teléfono:</strong> ${info.customerPhone || 'No especificado'}</p>
          <p><strong>Email:</strong> ${info.email}</p>
          <p><strong>Dirección de entrega:</strong> ${info.address || 'No especificada'} 
             ${info.deliveryDate ? `<br/><b>Fecha Programada:</b> ${info.deliveryDate}` : ''}
             ${info.deliveryType === 'express' ? `<br/><b>¡ATENCIÓN! DELIVERY EXPRESS SOLICITADO PARA HOY</b>` : ''}
          </p>
          <h3>Productos:</h3>
          ${itemsListHtml}
          ${info.shippingCost !== undefined ? `<p><strong>Despacho cobrado:</strong> $${info.shippingCost}</p>` : ''}
        </div>
      `;

      try {
        const ownerEmail = process.env.OWNER_EMAIL || 'tapti.contacto@gmail.com'; // Change to actual owner email
        await resend.emails.send({
          from: 'Florería Tapti <noreply@tapti.cl>',
          to: [ownerEmail],
          subject: ownerSubject,
          html: ownerHtmlContent,
        });
      } catch (ownerErr) {
        console.error('Error enviando email a dueña:', ownerErr);
      }
    } else {
      subject = 'Aviso sobre tu intento de compra';
      htmlContent = `
        <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
          <h2 style="color: #f44336;">Aviso sobre tu pedido</h2>
          <p>Tu intento de compra para la orden <strong>${info.orderId}</strong> no se ha podido procesar correctamente.</p>
          <p><strong>Motivo:</strong> ${info.errorReason || 'Problemas en el pago, conexión o tiempo de espera expirado'}</p>
          <br/>
          <p>No te preocupes, puedes volver a intentar tu compra desde nuestra tienda.</p>
          <p>Si el problema persiste, contáctanos para ayudarte.</p>
        </div>
      `;
    }

    // Nota: Por defecto Resend (sin dominio verificado) solo permite enviar 
    // al correo del propietario de la cuenta, o desde 'onboarding@resend.dev'.
    // Si configuras un dominio, cámbialo en el "from".
    const response = await resend.emails.send({
      from: 'Florería Tapti <noreply@tapti.cl>', 
      to: [info.email],
      subject: subject,
      html: htmlContent,
    });

    if (response.error) {
      console.error('Error enviando email con Resend:', response.error);
    }
  } catch (error) {
    console.error('Excepción al intentar enviar correo con Resend:', error);
  }
};

const SUBSCRIPTION_PLAN_LABELS: Record<string, string> = {
  s: 'Ramo S (15-20 Varas)',
  m: 'Ramo M (20-25 Varas)',
  l: 'Ramo L (25-30 Varas)',
};

const SUBSCRIPTION_FREQUENCY_LABELS: Record<string, string> = {
  monthly: 'Una vez al mes',
  biweekly: 'Quincenal (2 ramos)',
  weekly: 'Todas las semanas (4 ramos)',
};

interface SubscriptionEmailInfo {
  orderId: string;
  email: string;
  customerName: string;
  customerRut: string;
  customerPhone: string;
  address: string;
  commune: string;
  plan: string;
  frequency: string;
  monthlyAmount: number;
  startDate: Date;
  endDate: Date;
}

export const sendSubscriptionActivatedNotification = async (info: SubscriptionEmailInfo) => {
  const planLabel = SUBSCRIPTION_PLAN_LABELS[info.plan] || info.plan;
  const frequencyLabel = SUBSCRIPTION_FREQUENCY_LABELS[info.frequency] || info.frequency;
  const formattedStart = info.startDate.toLocaleDateString('es-CL');
  const formattedEnd = info.endDate.toLocaleDateString('es-CL');

  try {
    const customerHtml = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #4CAF50;">¡Tu suscripción está activa!</h2>
        <p>Hemos recibido tu pago y tu suscripción de flores ya se encuentra activa.</p>
        <p><strong>N° de orden:</strong> ${info.orderId}</p>
        <p><strong>Plan:</strong> ${planLabel}</p>
        <p><strong>Frecuencia:</strong> ${frequencyLabel}</p>
        <p><strong>Vigencia:</strong> del ${formattedStart} al ${formattedEnd} (30 días)</p>
        <br/>
        <p>Una persona de Tapti se pondrá en contacto contigo a la brevedad para coordinar los días y detalles de distribución.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #888;">Este es un correo automático. Por favor, no respondas a este mensaje.</p>
      </div>
    `;

    await resend.emails.send({
      from: 'Florería Tapti <noreply@tapti.cl>',
      to: [info.email],
      subject: 'Tu suscripción Tapti está activa',
      html: customerHtml,
    });

    const ownerEmail = process.env.OWNER_EMAIL || 'tapti.contacto@gmail.com';
    const ownerHtml = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #4CAF50;">¡Nueva suscripción activa!</h2>
        <p><strong>N° de orden:</strong> ${info.orderId}</p>
        <p><strong>Vigencia:</strong> del ${formattedStart} al ${formattedEnd} (30 días)</p>
        <h3>Detalles del Plan</h3>
        <p><strong>Plan:</strong> ${planLabel}</p>
        <p><strong>Frecuencia:</strong> ${frequencyLabel}</p>
        <p><strong>Monto mensual:</strong> $${info.monthlyAmount.toLocaleString('es-CL')}</p>
        <h3>Datos del Cliente</h3>
        <p><strong>Nombre:</strong> ${info.customerName}</p>
        <p><strong>RUT:</strong> ${info.customerRut}</p>
        <p><strong>Email:</strong> ${info.email}</p>
        <p><strong>Teléfono:</strong> ${info.customerPhone}</p>
        <p><strong>Dirección:</strong> ${info.address}</p>
        <p><strong>Comuna:</strong> ${info.commune}</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #888;">Recuerda contactar al cliente para coordinar la distribución.</p>
      </div>
    `;

    await resend.emails.send({
      from: 'Florería Tapti <noreply@tapti.cl>',
      to: [ownerEmail],
      subject: `Nueva suscripción activa - Orden ${info.orderId}`,
      html: ownerHtml,
    });
  } catch (error) {
    console.error('Excepción al enviar email de suscripción:', error);
  }
};

interface ContactEmailInfo {
  name: string;
  email: string;
  phone: string;
  message: string;
  subject?: string;
  weddingDate?: string;
}

export const sendGeneralContactEmail = async (info: ContactEmailInfo) => {
  try {
    const ownerEmail = process.env.OWNER_EMAIL || 'tapti.contacto@gmail.com';
    const subject = info.subject || 'Nueva consulta desde la web';
    
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #D4AF37;">${subject}</h2>
        <p>Has recibido un nuevo mensaje desde el sitio web:</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p><strong>Nombre:</strong> ${info.name}</p>
        <p><strong>Email:</strong> ${info.email}</p>
        <p><strong>Teléfono:</strong> ${info.phone}</p>
        ${info.weddingDate ? `<p><strong>Fecha de Matrimonio:</strong> ${info.weddingDate}</p>` : ''}
        <p><strong>Mensaje:</strong></p>
        <p style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; font-style: italic;">
          ${info.message}
        </p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #888;">Este es un aviso automático generado por el sitio web de Tapti.</p>
      </div>
    `;

    const response = await resend.emails.send({
      from: 'Florería Tapti <noreply@tapti.cl>',
      to: [ownerEmail],
      subject: subject,
      html: htmlContent,
    });

    if (response.error) {
      console.error('Error enviando email de contacto con Resend:', response.error);
      return { success: false, error: response.error };
    }
    
    return { success: true };
  } catch (error) {
    console.error('Excepción al enviar email de contacto:', error);
    return { success: false, error };
  }
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export interface ContestEntryInfo {
  name: string;
  email: string;
  phone: string;
  age: number;
  gender: string;
  instagram?: string;
  importantDate?: string;
  motive: string;
  reason: string;
  period: string;
}

export const sendContestEntryEmail = async (info: ContestEntryInfo) => {
  try {
    const ownerEmail = process.env.OWNER_EMAIL || 'tapti.contacto@gmail.com';
    const e = (v?: string) => escapeHtml(v ?? '');
    const subject = `Nueva participación concurso ${info.period} — ${info.name}`;

    const html = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #D97A6A;">Nueva participación en el sorteo del ramo sorpresa</h2>
        <p><strong>Periodo:</strong> ${e(info.period)}</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p><strong>Nombre:</strong> ${e(info.name)}</p>
        <p><strong>Email:</strong> ${e(info.email)}</p>
        <p><strong>Teléfono:</strong> ${e(info.phone)}</p>
        <p><strong>Edad:</strong> ${e(String(info.age))}</p>
        <p><strong>Género:</strong> ${e(info.gender)}</p>
        ${info.instagram ? `<p><strong>Instagram:</strong> @${e(info.instagram)}</p>` : ''}
        ${info.importantDate ? `<p><strong>Fecha importante:</strong> ${e(info.importantDate)}</p>` : ''}
        <p><strong>Motivo:</strong> ${e(info.motive)}</p>
        <p><strong>¿Por qué debería ganarse el ramo?</strong></p>
        <p style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; font-style: italic; white-space: pre-wrap;">${e(info.reason)}</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #888;">Aviso automático generado por el formulario de concursos de tapti.cl.</p>
      </div>
    `;

    const response = await resend.emails.send({
      from: 'Florería Tapti <noreply@tapti.cl>',
      to: [ownerEmail],
      replyTo: info.email,
      subject,
      html,
    });

    if (response.error) {
      console.error('Error enviando participación de concurso:', response.error);
      return { success: false, error: response.error };
    }
    return { success: true };
  } catch (error) {
    console.error('Excepción al enviar participación de concurso:', error);
    return { success: false, error };
  }
};

export interface ContestConfirmationInfo {
  name: string;
  email: string;
  monthName: string;
  drawDateLabel: string;
  instagramUrl: string;
  instagramUsername: string;
}

export const sendContestConfirmationEmail = async (info: ContestConfirmationInfo) => {
  try {
    const e = (v: string) => escapeHtml(v);
    const firstName = info.name.trim().split(/\s+/)[0] || info.name;

    const html = `
      <div style="font-family: Arial, sans-serif; padding: 24px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 12px; color: #27485A;">
        <h2 style="color: #D97A6A; margin-top: 0;">¡Ya estás participando, ${e(firstName)}! 🌸</h2>
        <p>Recibimos tu participación en el sorteo del <strong>ramo sorpresa de ${e(info.monthName)}</strong>.</p>
        <p>El sorteo se realizará a fin de mes, el <strong>${e(info.drawDateLabel)}</strong>, y anunciaremos al ganador en nuestro Instagram.</p>
        <p style="text-align: center; margin: 28px 0;">
          <a href="${e(info.instagramUrl)}" style="background: #D97A6A; color: #fff; text-decoration: none; padding: 12px 28px; border-radius: 999px; font-weight: bold; display: inline-block;">
            Seguir a @${e(info.instagramUsername)}
          </a>
        </p>
        <p>¡Mucha suerte!<br/>Equipo Tapti</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #888;">Recibes este correo porque participaste en el concurso de tapti.cl. Si no fuiste tú, puedes ignorarlo.</p>
      </div>
    `;

    const response = await resend.emails.send({
      from: 'Florería Tapti <noreply@tapti.cl>',
      to: [info.email],
      subject: `¡Ya estás participando en el sorteo de ${info.monthName}! 🌸`,
      html,
    });

    if (response.error) {
      console.error('Error enviando confirmación de concurso:', response.error);
      return { success: false, error: response.error };
    }
    return { success: true };
  } catch (error) {
    console.error('Excepción al enviar confirmación de concurso:', error);
    return { success: false, error };
  }
};

export interface PasswordSetupEmailInfo {
  email: string;
  link: string;
  isNewUser: boolean;
}

// Envía el enlace para crear (usuario nuevo) o restablecer (usuario existente)
// la contraseña de acceso al panel de administración.
export const sendPasswordSetupEmail = async (info: PasswordSetupEmailInfo) => {
  try {
    const subject = info.isNewUser
      ? 'Crea tu contraseña - Tapti'
      : 'Restablece tu contraseña - Tapti';
    const intro = info.isNewUser
      ? 'Se habilitó una cuenta para ti en el panel de Tapti. Para activarla, crea tu contraseña con el siguiente botón:'
      : 'Recibimos una solicitud para crear una nueva contraseña para tu cuenta de Tapti. Para continuar, usa el siguiente botón:';
    const buttonLabel = info.isNewUser ? 'Crear contraseña' : 'Restablecer contraseña';
    const safeLink = escapeHtml(info.link);

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #e11d48;">${subject}</h2>
        <p>${intro}</p>
        <p style="text-align: center; margin: 30px 0;">
          <a href="${safeLink}" style="background-color: #f43f5e; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">${buttonLabel}</a>
        </p>
        <p style="font-size: 13px; color: #555;">Si el botón no funciona, copia y pega este enlace en tu navegador:<br/><span style="word-break: break-all;">${safeLink}</span></p>
        <p style="font-size: 13px; color: #555;">El enlace es de un solo uso y expira pronto. Si no solicitaste esto, puedes ignorar este correo.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
        <p style="font-size: 12px; color: #888;">Este es un correo automático. Por favor, no respondas a este mensaje.</p>
      </div>
    `;

    const response = await resend.emails.send({
      from: 'Florería Tapti <noreply@tapti.cl>',
      to: [info.email],
      subject,
      html: htmlContent,
    });

    if (response.error) {
      console.error('Error enviando email de contraseña con Resend:', response.error);
      return { success: false, error: response.error };
    }

    return { success: true };
  } catch (error) {
    console.error('Excepción al enviar email de contraseña:', error);
    return { success: false, error };
  }
};
