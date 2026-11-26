import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { simulatePaymentAction, startPaymentAction } from "@/app/(public)/actions";
import { CabinPhoto } from "@/components/cabin-card";
import { Fireflies } from "@/components/motion";
import { WhatsAppIcon } from "@/components/site-chrome";
import { booking as bookingConfig, isDemoMode, isMercadoPagoConfigured, site } from "@/lib/config";
import { repo } from "@/lib/data";
import { formatDateLong } from "@/lib/dates";
import { formatMXN, maskEmail, STATUS_LABELS, whatsappLink } from "@/lib/format";

export const metadata: Metadata = {
  title: "Tu reserva",
  robots: { index: false, follow: false },
};

export default function BookingPage({ params, searchParams }: PageProps<"/reserva/[code]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Suspense fallback={<div className="card h-96 animate-pulse" />}>
        {Promise.all([params, searchParams]).then(([{ code }, sp]) => (
          <BookingDetail code={code} paymentFlag={typeof sp.pago === "string" ? sp.pago : undefined} />
        ))}
      </Suspense>
    </div>
  );
}

async function BookingDetail({ code, paymentFlag }: { code: string; paymentFlag?: string }) {
  const booking = await repo.getBookingByCode(code.slice(0, 20));
  if (!booking) notFound();
  const cabin = await repo.getCabinById(booking.cabinId);
  if (!cabin) notFound();

  const confirmed = booking.status === "confirmed" || booking.status === "completed";
  const pending = booking.status === "pending_payment";
  const due = Math.max(0, booking.depositAmount - booking.amountPaid);
  const waText = `Hola, mi código de reserva es ${booking.code}`;

  return (
    <div className="animate-pop overflow-hidden rounded-3xl border border-line bg-paper shadow-xl shadow-pine/10">
      <div className={`relative px-6 py-10 text-center text-cream ${confirmed ? "bg-animated" : "bg-pine"}`}>
        {confirmed && <Fireflies count={16} />}
        <p className="relative text-5xl">{confirmed ? "🎉" : pending ? "⏳" : "📋"}</p>
        <h1 className="font-display relative mt-3 text-3xl font-semibold">
          {confirmed ? "¡Tu reserva está confirmada!" : pending ? "Tus fechas están apartadas" : STATUS_LABELS[booking.status]}
        </h1>
        <p className="relative mt-2 text-cream/80">
          Código de reserva <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-semibold tracking-wider">{booking.code}</span>
        </p>
        {paymentFlag === "ok" && confirmed && <p className="relative mt-2 text-sm text-cream/90">Recibimos tu anticipo. ¡Gracias!</p>}
      </div>

      <div className="grid gap-6 p-6 sm:grid-cols-[180px_1fr]">
        <CabinPhoto cabin={cabin} className="aspect-[4/3] rounded-2xl" animated />
        <div className="text-sm">
          <p className="font-display text-xl font-semibold text-pine">{cabin.name}</p>
          <p className="text-muted">{cabin.location}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <dt className="label">Llegada</dt>
              <dd>{formatDateLong(booking.checkIn)} · {cabin.checkInTime} h</dd>
            </div>
            <div>
              <dt className="label">Salida</dt>
              <dd>{formatDateLong(booking.checkOut)} · {cabin.checkOutTime} h</dd>
            </div>
            <div>
              <dt className="label">Huéspedes</dt>
              <dd>{booking.guestsCount}</dd>
            </div>
            <div>
              <dt className="label">A nombre de</dt>
              <dd>{booking.guestName} · {maskEmail(booking.guestEmail)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="mx-6 space-y-1.5 rounded-2xl bg-cream p-4 text-sm">
        <div className="flex justify-between"><span>Total ({booking.nights} {booking.nights === 1 ? "noche" : "noches"})</span><span>{formatMXN(booking.total)}</span></div>
        <div className="flex justify-between"><span>Pagado</span><span>{formatMXN(booking.amountPaid)}</span></div>
        <div className="flex justify-between font-semibold"><span>Restante a pagar al llegar</span><span>{formatMXN(Math.max(0, booking.total - booking.amountPaid))}</span></div>
      </div>

      <div className="space-y-3 p-6">
        {pending && (
          <>
            <p className="text-center text-sm text-muted">
              Para confirmar, paga tu anticipo de <strong className="text-ink">{formatMXN(due)}</strong>
              {booking.holdExpiresAt ? " antes de que venza el apartado." : "."}
            </p>
            {isMercadoPagoConfigured ? (
              <form action={startPaymentAction.bind(null, booking.code)}>
                <button className="btn-primary w-full py-3! text-base!">Pagar anticipo con tarjeta, OXXO o SPEI</button>
              </form>
            ) : isDemoMode ? (
              <form action={simulatePaymentAction.bind(null, booking.code)}>
                <button className="btn-primary w-full py-3! text-base!">Simular pago del anticipo (demo)</button>
              </form>
            ) : (
              <div className="rounded-2xl border border-line p-4 text-sm">
                <p className="font-semibold">Paga por transferencia</p>
                <p className="mt-1 whitespace-pre-line text-muted">
                  {bookingConfig.bankTransferInfo ?? "Te enviaremos los datos bancarios por WhatsApp."}
                </p>
                <p className="mt-2 text-muted">Envía tu comprobante por WhatsApp con tu código de reserva.</p>
              </div>
            )}
          </>
        )}
        <a href={whatsappLink(site.whatsappNumber, waText)} target="_blank" rel="noopener noreferrer" className="btn-whatsapp w-full">
          <WhatsAppIcon className="h-4 w-4" /> {confirmed ? "Pedir ubicación e instrucciones" : "¿Dudas? Escríbenos"}
        </a>
        <Link href="/cabanas" className="btn-secondary w-full">Ver otras cabañas</Link>
      </div>
    </div>
  );
}
