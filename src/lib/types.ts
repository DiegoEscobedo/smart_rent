/** Fecha de calendario en formato ISO `YYYY-MM-DD` (sin hora ni zona horaria). */
export type ISODate = string;

export type Cabin = {
  id: string;
  slug: string;
  name: string;
  location: string;
  shortDescription: string;
  description: string;
  maxGuests: number;
  includedGuests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  basePrice: number;
  weekendPrice: number | null;
  extraGuestFee: number;
  cleaningFee: number;
  minNights: number;
  amenities: string[];
  images: string[];
  latitude: number | null;
  longitude: number | null;
  checkInTime: string;
  checkOutTime: string;
  houseRules: string;
  isActive: boolean;
  sortOrder: number;
};

export type SeasonalRate = {
  id: string;
  cabinId: string;
  name: string;
  /** Inclusiva */
  startDate: ISODate;
  /** Inclusiva */
  endDate: ISODate;
  nightlyPrice: number;
  minNights: number | null;
};

/** Rango ocupado: `end` es exclusivo (día de salida). */
export type DateRange = { start: ISODate; end: ISODate };

export type BlockedDate = DateRange & {
  id: string;
  cabinId: string;
  reason: string;
  source: string;
};

export type BookingStatus = "pending_payment" | "confirmed" | "cancelled" | "completed";

export type Booking = {
  id: string;
  code: string;
  cabinId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  guestsCount: number;
  checkIn: ISODate;
  checkOut: ISODate;
  nights: number;
  subtotal: number;
  extraGuestTotal: number;
  cleaningFee: number;
  total: number;
  depositAmount: number;
  amountPaid: number;
  status: BookingStatus;
  source: string;
  notes: string;
  needsAttention: boolean;
  holdExpiresAt: string | null;
  createdAt: string;
};

export type NewBooking = Omit<
  Booking,
  "id" | "amountPaid" | "status" | "needsAttention" | "holdExpiresAt" | "createdAt"
> & { holdMinutes: number | null };

export type PaymentRecord = {
  bookingId: string;
  provider: string;
  providerPaymentId: string;
  status: string;
  amount: number;
  raw: unknown;
};

export type WhatsAppSession = {
  phone: string;
  contactName: string | null;
  state: Record<string, unknown>;
  humanUntil: string | null;
};
