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
  updateBooking(
    id: string,
    patch: Partial<Pick<Booking, "status" | "amountPaid" | "notes" | "needsAttention" | "holdExpiresAt">>,
  ): Promise<Booking>;

  // Pagos (idempotente por provider + providerPaymentId). Devuelve si ya existía con ese estado.
  upsertPayment(payment: PaymentRecord): Promise<{ alreadyProcessed: boolean }>;

  // WhatsApp
  getWhatsAppSession(phone: string): Promise<WhatsAppSession | null>;
  saveWhatsAppSession(session: WhatsAppSession): Promise<void>;
  logWhatsAppMessage(msg: { phone: string; direction: "in" | "out"; body: string; waMessageId?: string }): Promise<{ duplicate: boolean }>;
  listWhatsAppContacts(limit?: number): Promise<Array<WhatsAppSession & { lastMessage: string; lastAt: string }>>;
}
