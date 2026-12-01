import type {
  BlockedDate,
  Booking,
  BookingStatus,
  Cabin,
  DateRange,
  ISODate,
  NewBooking,
  PaymentRecord,
  SeasonalRate,
  WhatsAppSession,
} from "../types";

export class UnavailableError extends Error {
  constructor() {
    super("UNAVAILABLE");
    this.name = "UnavailableError";
  }
}

/** El mismo teléfono ya tiene demasiados apartados sin pagar. */
export class TooManyHoldsError extends Error {
  constructor() {
    super("TOO_MANY_HOLDS");
    this.name = "TooManyHoldsError";
  }
}

/** Máximo de apartados activos (sin pagar) por teléfono. Igual que en SQL. */
export const MAX_HOLDS_PER_PHONE = 2;

export type AuditEntry = {
  actor: string;
  action: string;
  target?: string | null;
  ipHash?: string | null;
  details?: Record<string, unknown>;
};

export type CabinInput = Omit<Cabin, "id">;
export type SeasonalRateInput = Omit<SeasonalRate, "id">;
export type BlockInput = Omit<BlockedDate, "id">;

export type BookingFilter = {
  status?: BookingStatus | "active";
  cabinId?: string;
  from?: ISODate;
  limit?: number;
};

/** Contrato de acceso a datos. Lo implementan Supabase y el modo demo en memoria. */
export interface Repo {
  // Catálogo
  listCabins(opts?: { includeInactive?: boolean }): Promise<Cabin[]>;
  getCabinBySlug(slug: string): Promise<Cabin | null>;
  getCabinById(id: string): Promise<Cabin | null>;
  createCabin(input: CabinInput): Promise<Cabin>;
  updateCabin(id: string, input: Partial<CabinInput>): Promise<Cabin>;

  listSeasonalRates(cabinId?: string): Promise<SeasonalRate[]>;
  createSeasonalRate(input: SeasonalRateInput): Promise<SeasonalRate>;
  deleteSeasonalRate(id: string): Promise<void>;

  // Disponibilidad
  getBusyRanges(cabinId: string, from: ISODate, to: ISODate): Promise<DateRange[]>;
  listBlocks(cabinId: string): Promise<BlockedDate[]>;
  createBlock(input: BlockInput): Promise<BlockedDate>;
  deleteBlock(id: string): Promise<void>;

  // Reservas
  createBooking(input: NewBooking): Promise<Booking>;
  getBookingByCode(code: string): Promise<Booking | null>;
  getBookingById(id: string): Promise<Booking | null>;
  listBookings(filter?: BookingFilter): Promise<Booking[]>;
  /** `amountPaid` no se edita aquí: siempre es la suma de pagos aprobados (ver recordPayment). */
  updateBooking(
    id: string,
    patch: Partial<Pick<Booking, "status" | "notes" | "needsAttention" | "holdExpiresAt">>,
  ): Promise<Booking>;

  /**
   * Registra o actualiza un pago de forma atómica e idempotente (por provider +
   * providerPaymentId) y recalcula `amountPaid` como la suma de pagos aprobados.
   * `changed` es false si ese pago ya estaba registrado con el mismo estado.
   */
  recordPayment(payment: PaymentRecord): Promise<{ changed: boolean; amountPaid: number }>;

  // Seguridad
  /** Cuenta un intento; devuelve false si se superó el límite en la ventana. */
  hitRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean>;
  audit(entry: AuditEntry): Promise<void>;
  listAudit(limit?: number): Promise<Array<AuditEntry & { at: string }>>;

  // WhatsApp
  getWhatsAppSession(phone: string): Promise<WhatsAppSession | null>;
  saveWhatsAppSession(session: WhatsAppSession): Promise<void>;
  logWhatsAppMessage(msg: { phone: string; direction: "in" | "out"; body: string; waMessageId?: string }): Promise<{ duplicate: boolean }>;
  listWhatsAppContacts(limit?: number): Promise<Array<WhatsAppSession & { lastMessage: string; lastAt: string }>>;
}
