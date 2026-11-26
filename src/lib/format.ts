const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

export function formatMXN(amount: number): string {
  return mxn.format(amount);
}

/** Normaliza teléfonos mexicanos a formato internacional sin "+" (5215512345678 → 525512345678). */
export function normalizeMxPhone(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 10) digits = `52${digits}`;
  // WhatsApp envía números móviles de México como 521XXXXXXXXXX; la API acepta 52XXXXXXXXXX.
  if (digits.length === 13 && digits.startsWith("521")) digits = `52${digits.slice(3)}`;
  return digits;
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  return `${user.slice(0, 2)}${"•".repeat(Math.max(1, user.length - 2))}@${domain}`;
}

export function whatsappLink(phone: string, text?: string): string {
  const base = `https://wa.me/${phone.replace(/\D/g, "")}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export const STATUS_LABELS: Record<string, string> = {
  pending_payment: "Pendiente de pago",
  confirmed: "Confirmada",
  cancelled: "Cancelada",
  completed: "Completada",
};
