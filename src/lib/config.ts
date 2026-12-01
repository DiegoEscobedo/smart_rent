/**
 * Configuración del negocio y de integraciones, leída de variables de entorno.
 * Ver `.env.example` para la lista completa.
 */

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

function num(name: string, fallback: number): number {
  const v = env(name);
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

export const site = {
  name: env("NEXT_PUBLIC_SITE_NAME") ?? "Smart Rent Cabañas",
  url: (env("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000").replace(/\/$/, ""),
  tagline: "Cabañas en el bosque a menos de 2 horas de la CDMX",
  /** Número de WhatsApp del negocio para el botón flotante (formato 52XXXXXXXXXX). */
  whatsappNumber: env("NEXT_PUBLIC_WHATSAPP_NUMBER") ?? "525500000000",
  email: env("NEXT_PUBLIC_CONTACT_EMAIL") ?? "reservas@ejemplo.com",
};

export const booking = {
  /** Porcentaje del total que se cobra como anticipo para confirmar. */
  depositPercent: num("BOOKING_DEPOSIT_PERCENT", 50),
  /** Minutos que se apartan las fechas mientras el huésped paga. */
  holdMinutes: num("BOOKING_HOLD_MINUTES", 60),
  /** Horas que se extiende el apartado si el pago queda pendiente (OXXO/SPEI). */
  pendingPaymentHoldHours: num("BOOKING_PENDING_PAYMENT_HOLD_HOURS", 72),
  /** Datos para transferencia manual cuando no hay pasarela configurada. */
  bankTransferInfo: env("BANK_TRANSFER_INFO"),
};

export const supabaseConfig = {
  url: env("NEXT_PUBLIC_SUPABASE_URL"),
  anonKey: env("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  serviceRoleKey: env("SUPABASE_SERVICE_ROLE_KEY"),
};

export const mercadoPago = {
  accessToken: env("MERCADOPAGO_ACCESS_TOKEN"),
  webhookSecret: env("MERCADOPAGO_WEBHOOK_SECRET"),
};

export const whatsapp = {
  accessToken: env("WHATSAPP_ACCESS_TOKEN"),
  phoneNumberId: env("WHATSAPP_PHONE_NUMBER_ID"),
  verifyToken: env("WHATSAPP_VERIFY_TOKEN"),
  appSecret: env("WHATSAPP_APP_SECRET"),
  /** Teléfono del dueño/encargado que recibe avisos (formato 52XXXXXXXXXX). */
  ownerPhone: env("WHATSAPP_OWNER_PHONE"),
  graphVersion: env("WHATSAPP_GRAPH_VERSION") ?? "v21.0",
};

export const isSupabaseConfigured = Boolean(
  supabaseConfig.url && supabaseConfig.anonKey && supabaseConfig.serviceRoleKey,
);

// Falla cerrado: una configuración a medias (p. ej. olvidar la service role key
// en producción) no debe degradar en silencio al modo demo con datos en memoria.
const supabaseVarsSet = [supabaseConfig.url, supabaseConfig.anonKey, supabaseConfig.serviceRoleKey].filter(Boolean).length;
if (supabaseVarsSet > 0 && supabaseVarsSet < 3) {
  throw new Error(
    "Configuración incompleta de Supabase: define NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY (o ninguna para el modo demo).",
  );
}

/**
 * Modo demo: sin Supabase la app usa datos de ejemplo en memoria (se pierden al
 * reiniciar) para poder probarla sin configurar nada. El sitio muestra un aviso
 * visible mientras esté activo.
 */
export const isDemoMode = !isSupabaseConfigured;

export const isProduction = process.env.NODE_ENV === "production";

export const security = {
  /**
   * Contraseña del panel en modo demo cuando corre en producción (p. ej. una
   * demo publicada en Vercel). Sin ella, el panel demo queda cerrado.
   */
  demoAdminPassword: env("DEMO_ADMIN_PASSWORD"),
  /** Hosts extra (separados por coma) permitidos para optimizar fotos con next/image. */
  imageHosts: env("IMAGE_HOSTS"),
};

export const isMercadoPagoConfigured = Boolean(mercadoPago.accessToken);
export const isWhatsAppConfigured = Boolean(whatsapp.accessToken && whatsapp.phoneNumberId);
