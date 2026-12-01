import Link from "next/link";
import { CabinCard } from "@/components/cabin-card";
import { ForestScene } from "@/components/forest-scene";
import { CountUp, Fireflies, ParallaxHero, Reveal } from "@/components/motion";
import { WhatsAppIcon } from "@/components/site-chrome";
import { getActiveCabins } from "@/lib/catalog";
import { booking, site } from "@/lib/config";
import { formatMXN, whatsappLink } from "@/lib/format";
import { jsonForScript } from "@/lib/security";

const BENEFITS = [
  { icon: "💸", title: "Sin comisiones", text: "Reserva directo con nosotros y paga lo justo: sin cargos de servicio de apps." },
  { icon: "🔒", title: "Aparta con anticipo", text: `Asegura tus fechas con el ${booking.depositPercent}% y liquida el resto al llegar. Tarjeta, OXXO o SPEI.` },
  { icon: "⚡", title: "Respuesta inmediata", text: "Nuestro asistente de WhatsApp te cotiza y te dice qué fechas hay libres al instante, 24/7." },
  { icon: "🌲", title: "A menos de 2 h de la CDMX", text: "Bosque, chimenea y aire limpio en Valle de Bravo, Malinalco, La Marquesa y el Ajusco." },
];

const STEPS = [
  { n: "1", title: "Elige tu cabaña y fechas", text: "Ve el calendario con disponibilidad en tiempo real y cotiza al instante." },
  { n: "2", title: "Paga tu anticipo", text: "Tus fechas quedan apartadas mientras pagas de forma segura con Mercado Pago." },
  { n: "3", title: "Recibe tu confirmación", text: "Te mandamos ubicación, instrucciones de llegada y contacto directo por WhatsApp." },
];

const PLACES = ["Valle de Bravo", "Malinalco", "La Marquesa", "Ajusco", "Avándaro", "Ixtapan de la Sal", "Zempoala", "Desierto de los Leones"];

const REVIEWS = [
  { name: "Mariana G.", from: "CDMX", text: "La cabaña está preciosa, la chimenea y el bosque son otro nivel. Reservar fue rapidísimo por WhatsApp.", stars: 5 },
  { name: "Luis y Fer", from: "Naucalpan", text: "El jacuzzi con vista a los cerros de Malinalco… volvemos seguro. Todo muy limpio.", stars: 5 },
  { name: "Familia Ortega", from: "Toluca", text: "Fuimos 9 personas y cupimos perfecto. Los niños felices con la fogata.", stars: 5 },
];

const FAQ = [
  { q: "¿Cómo aparto mi fecha?", a: `Elige tu cabaña, selecciona fechas y paga el ${booking.depositPercent}% de anticipo. El resto se liquida al llegar.` },
  { q: "¿Qué métodos de pago aceptan?", a: "Tarjeta de crédito o débito, pago en efectivo en OXXO y transferencia SPEI a través de Mercado Pago." },
  { q: "¿Aceptan mascotas?", a: "Varias de nuestras cabañas son pet friendly. Revisa las amenidades y reglas en la página de cada cabaña." },
  { q: "¿A qué hora es la entrada y la salida?", a: "La entrada es a partir de las 15:00 h y la salida hasta las 12:00 h, salvo que se indique otra cosa." },
  { q: "¿Puedo cambiar mi fecha?", a: "Escríbenos por WhatsApp con tu código de reserva y te ayudamos a cambiar de fecha o revisar tu caso." },
];

export default function HomePage() {
  return (
    <>
      {/* HERO animado con parallax */}
      <ParallaxHero className="relative h-[calc(100svh-61px)] min-h-[600px] overflow-hidden bg-[#2b1d3a] text-cream">
        <ForestScene scene="dusk" animated className="absolute inset-0 h-full w-full" />
        <Fireflies />
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/50" />
        <div className="hero-copy relative mx-auto flex h-full max-w-6xl flex-col justify-center px-4">
          <p className="hero-line text-sm font-semibold tracking-[0.3em] text-cream/80 uppercase" style={{ animationDelay: "0.1s" }}>
            Estado de México · CDMX
          </p>
          <h1 className="font-display mt-4 max-w-4xl text-[2.6rem] leading-[1.05] font-semibold sm:text-7xl">
            <span className="hero-line" style={{ animationDelay: "0.25s" }}>Tu escapada</span>{" "}
            <span className="hero-line" style={{ animationDelay: "0.4s" }}>al bosque,</span>{" "}
            <span className="hero-line text-shine" style={{ animationDelay: "0.55s" }}>a menos de 2 horas</span>
          </h1>
          <p className="hero-line mt-6 max-w-xl text-lg text-cream/85" style={{ animationDelay: "0.75s" }}>
            Cabañas con chimenea, jacuzzi y vistas increíbles. Revisa disponibilidad, cotiza y reserva en línea en minutos.
          </p>
          <div className="hero-line mt-9 flex flex-wrap gap-3" style={{ animationDelay: "0.9s" }}>
            <Link href="/cabanas" className="btn-primary px-7! py-3.5! text-base! shadow-lg shadow-clay/40 transition hover:scale-105">
              Ver cabañas y fechas
            </Link>
            <a
              href={whatsappLink(site.whatsappNumber, "Hola, quiero cotizar una cabaña")}
              target="_blank"
              rel="noopener noreferrer"
              className="btn border border-cream/40 bg-white/10 px-7! py-3.5! text-base! text-cream backdrop-blur transition hover:scale-105 hover:bg-white/20"
            >
              <WhatsAppIcon /> Cotizar por WhatsApp
            </a>
          </div>
        </div>
        <a href="#cabanas" className="absolute bottom-8 left-1/2 hidden -translate-x-1/2 animate-bounce text-cream/80 sm:block" aria-label="Bajar">
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </a>
      </ParallaxHero>

      {/* Marquesina de destinos */}
      <div className="overflow-hidden border-b border-line bg-pine py-4 text-cream/90">
        <div className="marquee flex w-max gap-10 text-lg whitespace-nowrap">
          {[...PLACES, ...PLACES].map((p, i) => (
            <span key={i} className="font-display flex items-center gap-10">
              {p} <span className="text-clay">✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* Cabañas */}
      <section id="cabanas" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <Reveal>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold tracking-widest text-clay uppercase">Nuestras cabañas</p>
              <h2 className="font-display mt-2 text-4xl font-semibold text-pine sm:text-5xl">Elige tu refugio</h2>
            </div>
            <Link href="/cabanas" className="hidden text-sm font-semibold text-clay hover:underline sm:block">
              Ver todas →
            </Link>
          </div>
        </Reveal>
        <FeaturedCabins />
      </section>

      {/* Cifras */}
      <section className="bg-animated text-cream">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-16 text-center sm:grid-cols-4">
          {[
            { to: 1200, suffix: "+", label: "huéspedes felices" },
            { to: 4, suffix: "", label: "cabañas en el bosque" },
            { to: 98, suffix: "%", label: "reseñas de 5 estrellas" },
            { to: 90, suffix: " min", label: "desde la CDMX" },
          ].map((s, i) => (
            <Reveal key={s.label} delay={i * 120} effect="zoom">
              <p className="font-display text-5xl font-semibold">
                <CountUp to={s.to} suffix={s.suffix} />
              </p>
              <p className="mt-1 text-sm text-cream/80">{s.label}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Beneficios */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <Reveal>
          <h2 className="font-display text-center text-4xl font-semibold text-pine">¿Por qué reservar con nosotros?</h2>
        </Reveal>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((b, i) => (
            <Reveal key={b.title} delay={i * 120}>
              <div className="card h-full p-6 transition duration-300 hover:-translate-y-2 hover:shadow-xl hover:shadow-pine/10">
                <span className="animate-float inline-block text-4xl" style={{ animationDelay: `${i * 0.4}s` }}>
                  {b.icon}
                </span>
                <h3 className="mt-4 font-semibold text-pine">{b.title}</h3>
                <p className="mt-1 text-sm text-muted">{b.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Cómo reservar */}
      <section id="como-reservar" className="relative scroll-mt-20 overflow-hidden bg-pine py-20 text-cream">
        <ForestScene scene="night" animated showCabin={false} className="absolute inset-0 h-full w-full opacity-40" />
        <div className="relative mx-auto max-w-6xl px-4">
          <Reveal effect="blur">
            <h2 className="font-display text-center text-4xl font-semibold">Reservar es muy fácil</h2>
          </Reveal>
          <ol className="mt-12 grid gap-6 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 200} effect={i === 0 ? "left" : i === 2 ? "right" : "up"}>
                <li className="h-full list-none rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-md">
                  <span className="pulse-ring flex h-11 w-11 items-center justify-center rounded-full bg-clay text-lg font-semibold text-white">
                    {s.n}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-cream/75">{s.text}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Reseñas */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <Reveal>
          <h2 className="font-display text-center text-4xl font-semibold text-pine">Lo que dicen nuestros huéspedes</h2>
          <p className="mt-2 text-center text-sm text-muted">Reseñas de ejemplo para la demo</p>
        </Reveal>
        <div className="mt-12 grid gap-6 sm:grid-cols-3">
          {REVIEWS.map((r, i) => (
            <Reveal key={r.name} delay={i * 150} effect="zoom">
              <figure className="card h-full p-6 transition duration-300 hover:rotate-1 hover:shadow-xl">
                <p className="text-amber-500">{"★".repeat(r.stars)}</p>
                <blockquote className="mt-3 text-ink">“{r.text}”</blockquote>
                <figcaption className="mt-4 text-sm font-semibold text-pine">
                  {r.name} <span className="font-normal text-muted">· {r.from}</span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="preguntas" className="mx-auto max-w-3xl scroll-mt-20 px-4 pb-20">
        <Reveal>
          <h2 className="font-display text-center text-4xl font-semibold text-pine">Preguntas frecuentes</h2>
        </Reveal>
        <Reveal delay={150}>
          <div className="mt-8 divide-y divide-line rounded-2xl border border-line bg-paper">
            {FAQ.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center gap-3 font-semibold text-ink">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-clay/10 text-clay transition duration-300 group-open:rotate-45 group-open:bg-clay group-open:text-white">
                    +
                  </span>
                  {f.q}
                </summary>
                <p className="animate-pop mt-2 pl-9 text-sm text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </Reveal>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonForScript({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
            }),
          }}
        />
      </section>

      {/* CTA final */}
      <section className="px-4 pb-24">
        <Reveal effect="zoom">
          <div className="bg-animated relative mx-auto max-w-5xl overflow-hidden rounded-3xl px-6 py-14 text-center text-cream shadow-2xl shadow-pine/30">
            <Fireflies count={14} />
            <h2 className="font-display relative text-4xl font-semibold sm:text-5xl">¿Listo para desconectarte?</h2>
            <p className="relative mx-auto mt-3 max-w-lg text-cream/85">Cotiza en segundos por WhatsApp o aparta tus fechas en línea.</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/cabanas" className="btn bg-cream px-7! py-3.5! text-base! text-pine transition hover:scale-105">
                Reservar ahora
              </Link>
              <a
                href={whatsappLink(site.whatsappNumber, "Hola, quiero cotizar una cabaña")}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-whatsapp pulse-ring px-7! py-3.5! text-base!"
              >
                <WhatsAppIcon /> WhatsApp
              </a>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}

async function FeaturedCabins() {
  const cabins = await getActiveCabins();
  if (cabins.length === 0) {
    return <p className="mt-8 text-muted">Muy pronto publicaremos nuestras cabañas.</p>;
  }
  const minPrice = Math.min(...cabins.map((c) => c.basePrice));
  return (
    <>
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {cabins.slice(0, 4).map((c, i) => (
          <Reveal key={c.id} delay={i * 120}>
            <CabinCard cabin={c} />
          </Reveal>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonForScript({
            "@context": "https://schema.org",
            "@type": "LodgingBusiness",
            name: site.name,
            url: site.url,
            priceRange: `Desde ${formatMXN(minPrice)} por noche`,
            areaServed: ["Estado de México", "Ciudad de México"],
            telephone: `+${site.whatsappNumber}`,
          }),
        }}
      />
    </>
  );
}
