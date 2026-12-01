import { describe, expect, it } from "vitest";
import { registerPayment } from "../bookings";
import { memoryRepo } from "../data/memory";
import { TooManyHoldsError } from "../data/repo";
import { demoCabins } from "../data/seed";
import { allowedImageHosts, isOptimizableImage } from "../image-hosts";
import { demoSessionToken, jsonForScript, safeEqual } from "../security";
import type { NewBooking } from "../types";

function newBooking(over: Partial<NewBooking> = {}): NewBooking {
  return {
    code: `SR-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
    cabinId: demoCabins[1].id,
    guestName: "Ana",
    guestEmail: "a@b.c",
    guestPhone: `52${Math.floor(1e9 + Math.random() * 9e9)}`,
    guestsCount: 2,
    checkIn: "2027-06-01",
    checkOut: "2027-06-03",
    nights: 2,
    subtotal: 4000,
    extraGuestTotal: 0,
    cleaningFee: 300,
    total: 4300,
    depositAmount: 2150,
    source: "web",
    notes: "",
    holdMinutes: 60,
    ...over,
  };
}

describe("XSS en JSON-LD", () => {
  it("no permite cerrar la etiqueta <script>", () => {
    const out = jsonForScript({ description: "</script><script>alert(1)</script> &  " });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
    expect(JSON.parse(out).description).toBe("</script><script>alert(1)</script> &  ");
  });
});

describe("optimizador de imágenes", () => {
  it("sólo acepta hosts autorizados", () => {
    const hosts = allowedImageHosts({ NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", IMAGE_HOSTS: "fotos.ejemplo.com, bad host" });
    expect(hosts).toEqual(["abc.supabase.co", "fotos.ejemplo.com"]);
    expect(isOptimizableImage("https://abc.supabase.co/storage/v1/x.jpg", hosts)).toBe(true);
    expect(isOptimizableImage("https://evil.com/x.jpg", hosts)).toBe(false);
    expect(isOptimizableImage("http://abc.supabase.co/x.jpg", hosts)).toBe(false);
  });
});

describe("sesión del panel demo", () => {
  it("el token depende de la contraseña y se compara en tiempo constante", () => {
    expect(demoSessionToken("a")).not.toBe(demoSessionToken("b"));
    expect(safeEqual(demoSessionToken("a"), demoSessionToken("a"))).toBe(true);
    expect(safeEqual(demoSessionToken("a"), "x")).toBe(false);
  });
});

describe("pagos (modo demo / memoria)", () => {
  it("webhooks repetidos o en paralelo no cuentan el pago dos veces", async () => {
    const b = await memoryRepo.createBooking(newBooking({ checkIn: "2027-06-10", checkOut: "2027-06-12" }));
    const pay = () => registerPayment(b, { provider: "mercadopago", providerPaymentId: "999", status: "approved", amount: 2150 });
    await Promise.all([pay(), pay(), pay()]);
    const after = await memoryRepo.getBookingById(b.id);
    expect(after).toMatchObject({ amountPaid: 2150, status: "confirmed" });
  });

  it("un pago menor al anticipo no confirma la reserva", async () => {
    const b = await memoryRepo.createBooking(newBooking({ checkIn: "2027-06-20", checkOut: "2027-06-22" }));
    const { booking } = await registerPayment(b, { provider: "mercadopago", providerPaymentId: "1000", status: "approved", amount: 10 });
    expect(booking.status).toBe("pending_payment");
    expect(booking.needsAttention).toBe(true);
  });
});

describe("acaparamiento de fechas", () => {
  it("un mismo teléfono no puede tener más de 2 apartados sin pagar", async () => {
    const phone = "525511110000";
    await memoryRepo.createBooking(newBooking({ guestPhone: phone, cabinId: demoCabins[3].id, checkIn: "2027-07-01", checkOut: "2027-07-02" }));
    await memoryRepo.createBooking(newBooking({ guestPhone: phone, cabinId: demoCabins[3].id, checkIn: "2027-07-05", checkOut: "2027-07-06" }));
    await expect(
      memoryRepo.createBooking(newBooking({ guestPhone: phone, cabinId: demoCabins[3].id, checkIn: "2027-07-10", checkOut: "2027-07-11" })),
    ).rejects.toBeInstanceOf(TooManyHoldsError);
  });
});

describe("rate limit (memoria)", () => {
  it("bloquea al superar el límite", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await memoryRepo.hitRateLimit("t:1", 3, 60));
    expect(results).toEqual([true, true, true, false]);
  });
});
