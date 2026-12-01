import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BookingWidget } from "@/components/booking-widget";
import { CabinPhoto } from "@/components/cabin-card";
import { Reveal } from "@/components/motion";
import { WhatsAppIcon } from "@/components/site-chrome";
import { getAvailability } from "@/lib/bookings";
import { getCabin } from "@/lib/catalog";
import { booking, site } from "@/lib/config";
import { isValidISODate, todayInMexico } from "@/lib/dates";
import { formatMXN, whatsappLink } from "@/lib/format";
import { jsonForScript } from "@/lib/security";
import type { Cabin } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/cabanas/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const cabin = await getCabin(slug);
  if (!cabin) return { title: "Cabaña no encontrada" };
  return {
    title: `${cabin.name} en ${cabin.location}`,
    description: `${cabin.shortDescription} Hasta ${cabin.maxGuests} huéspedes desde ${formatMXN(cabin.basePrice)} por noche. Reserva directo.`,
    alternates: { canonical: `/cabanas/${cabin.slug}` },
  };
}

export default function CabinPage({ params, searchParams }: PageProps<"/cabanas/[slug]">) {
  return (
    <Suspense fallback={<CabinSkeleton />}>
      {params.then(({ slug }) => (
        <CabinDetail slug={slug} searchParams={searchParams} />
      ))}
    </Suspense>
  );
}

async function CabinDetail({ slug, searchParams }: { slug: string; searchParams: PageProps<"/cabanas/[slug]">["searchParams"] }) {
  const cabin = await getCabin(slug);
  if (!cabin) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/cabanas" className="text-sm font-semibold text-clay hover:underline">
        ← Todas las cabañas
      </Link>

      <Reveal effect="zoom">
        <div className="mt-4 grid gap-2 overflow-hidden rounded-3xl sm:grid-cols-4 sm:grid-rows-2">
          <CabinPhoto cabin={cabin} className="aspect-[4/3] sm:col-span-2 sm:row-span-2 sm:aspect-auto" priority animated />
          <CabinPhoto cabin={cabin} index={1} className="hidden aspect-[4/3] sm:block" animated />
          <CabinPhoto cabin={cabin} index={2} className="hidden aspect-[4/3] sm:block" animated />
          <CabinPhoto cabin={cabin} index={3} className="hidden aspect-[4/3] sm:block" animated />
          <CabinPhoto cabin={cabin} index={4} className="hidden aspect-[4/3] sm:block" animated />
        </div>
      </Reveal>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_420px]">
        <div>
          <Reveal>
            <p className="text-sm font-semibold tracking-wide text-moss uppercase">{cabin.location}</p>
            <h1 className="font-display mt-1 text-4xl font-semibold text-pine">{cabin.name}</h1>
            <p className="mt-2 text-muted">
              {cabin.maxGuests} huéspedes · {cabin.bedrooms} {cabin.bedrooms === 1 ? "recámara" : "recámaras"} · {cabin.beds}{" "}
              {cabin.beds === 1 ? "cama" : "camas"} · {cabin.bathrooms} {cabin.bathrooms === 1 ? "baño" : "baños"}
            </p>
          </Reveal>

          <Reveal delay={100}>
            <p className="mt-6 leading-relaxed whitespace-pre-line text-ink">{cabin.description}</p>
          </Reveal>

          <Reveal delay={150}>
            <h2 className="font-display mt-10 text-2xl font-semibold text-pine">Amenidades</h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {cabin.amenities.map((a, i) => (
                <li
                  key={a}
                  className="animate-pop flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <span className="text-moss">✓</span> {a}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={150}>
            <h2 className="font-display mt-10 text-2xl font-semibold text-pine">Bueno saber</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="card p-4 text-sm">
                <p className="font-semibold">Horarios</p>
                <p className="mt-1 text-muted">Entrada desde las {cabin.checkInTime} h · Salida hasta las {cabin.checkOutTime} h</p>
              </div>
              <div className="card p-4 text-sm">
                <p className="font-semibold">Pago</p>
                <p className="mt-1 text-muted">Aparta con el {booking.depositPercent}% y paga el resto al llegar.</p>
              </div>
              {cabin.houseRules && (
                <div className="card p-4 text-sm sm:col-span-2">
                  <p className="font-semibold">Reglas de la casa</p>
                  <p className="mt-1 text-muted">{cabin.houseRules}</p>
                </div>
              )}
            </div>
          </Reveal>

          {cabin.latitude != null && cabin.longitude != null && (
            <Reveal>
              <h2 className="font-display mt-10 text-2xl font-semibold text-pine">Ubicación</h2>
              <a
                className="mt-2 inline-block text-sm font-semibold text-clay hover:underline"
                href={`https://www.google.com/maps/search/?api=1&query=${cabin.latitude},${cabin.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver zona aproximada en Google Maps →
              </a>
              <p className="text-xs text-muted">La dirección exacta se comparte al confirmar tu reserva.</p>
            </Reveal>
          )}
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Reveal effect="right">
            <Suspense fallback={<div className="card h-[520px] animate-pulse" />}>
              <BookingSection cabin={cabin} searchParams={searchParams} />
            </Suspense>
            <a
              href={whatsappLink(site.whatsappNumber, `Hola, tengo dudas sobre ${cabin.name}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-whatsapp mt-3 w-full"
            >
              <WhatsAppIcon className="h-4 w-4" /> ¿Dudas? Escríbenos
            </a>
          </Reveal>
        </aside>
      </div>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonForScript({
            "@context": "https://schema.org",
            "@type": "VacationRental",
            name: cabin.name,
            description: cabin.description,
            address: { "@type": "PostalAddress", addressLocality: cabin.location, addressCountry: "MX" },
            containsPlace: { "@type": "Accommodation", occupancy: { "@type": "QuantitativeValue", maxValue: cabin.maxGuests } },
            amenityFeature: cabin.amenities.map((a) => ({ "@type": "LocationFeatureSpecification", name: a, value: true })),
          }),
        }}
      />
    </div>
  );
}

/** Parte dinámica: disponibilidad en tiempo real y parámetros de la URL. */
async function BookingSection({ cabin, searchParams }: { cabin: Cabin; searchParams: PageProps<"/cabanas/[slug]">["searchParams"] }) {
  const sp = await searchParams;
  await connection();
  const today = todayInMexico();
  const busy = await getAvailability(cabin.id, today);
  const pick = (v: string | string[] | undefined) => (typeof v === "string" && isValidISODate(v) ? v : null);
  const checkIn = pick(sp.llegada);
  const checkOut = pick(sp.salida);
  const guests = Number.parseInt(typeof sp.huespedes === "string" ? sp.huespedes : "", 10);

  return (
    <BookingWidget
      slug={cabin.slug}
      maxGuests={cabin.maxGuests}
      includedGuests={cabin.includedGuests}
      basePrice={cabin.basePrice}
      busy={busy}
      today={today}
      depositPercent={booking.depositPercent}
      initial={{
        checkIn: checkIn && checkIn >= today ? checkIn : null,
        checkOut: checkIn && checkOut && checkOut > checkIn ? checkOut : null,
        guests: Number.isFinite(guests) ? guests : Math.min(2, cabin.maxGuests),
      }}
    />
  );
}

function CabinSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-8">
      <div className="h-4 w-32 rounded bg-line" />
      <div className="mt-4 aspect-[2/1] rounded-3xl bg-line" />
      <div className="mt-8 h-8 w-1/2 rounded bg-line" />
    </div>
  );
}
