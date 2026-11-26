import { formatDateShort, parseDateRange } from "../dates";
import { formatMXN } from "../format";
import type { QuoteResult } from "../pricing";
import type { Cabin, ISODate } from "../types";

/**
 * Bot de WhatsApp como máquina de estados pura: recibe el estado anterior y el
 * texto del cliente, y devuelve el nuevo estado y las respuestas. No hace I/O,
 * por lo que es fácil de probar y de extender.
 */

export type BotState =
  | { step: "menu" }
  | { step: "pick_cabin" }
  | { step: "ask_dates"; cabinSlug: string }
  | { step: "ask_guests"; cabinSlug: string; checkIn: ISODate; checkOut: ISODate };

export type BotDeps = {
  cabins: Cabin[];
  today: ISODate;
  siteUrl: string;
  siteName: string;
  depositPercent: number;
  quote: (cabin: Cabin, checkIn: ISODate, checkOut: ISODate, guests: number) => Promise<QuoteResult>;
};

export type BotResult = {
  state: BotState;
  replies: string[];
  /** El cliente pidió hablar con una persona: pausar el bot y avisar al encargado. */
  handoff?: boolean;
};

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¡!¿?.,]/g, "")
    .trim();

const GREETINGS = /^(hola|buen(os|as)( dias| tardes| noches)?|buenas|hi|hello|que tal|saludos|info|informacion|menu|inicio|empezar|0)\b/;
const HUMAN = /\b(asesor|humano|persona|agente|llamar|llamada|hablar con alguien)\b/;

export function bookingUrl(siteUrl: string, slug: string, checkIn?: ISODate, checkOut?: ISODate, guests?: number) {
  const url = new URL(`${siteUrl}/cabanas/${slug}`);
  if (checkIn) url.searchParams.set("llegada", checkIn);
  if (checkOut) url.searchParams.set("salida", checkOut);
  if (guests) url.searchParams.set("huespedes", String(guests));
  return url.toString();
}

function menuText(deps: BotDeps, name?: string | null) {
  const hi = name ? `¡Hola, ${name.split(" ")[0]}! 👋` : "¡Hola! 👋";
  return [
    `${hi} Bienvenido a *${deps.siteName}* 🌲`,
    "",
    "Escribe el número de la opción:",
    "1️⃣ Ver cabañas y precios",
    "2️⃣ Cotizar y revisar disponibilidad",
    "3️⃣ Ubicación, horarios y políticas",
    "4️⃣ Hablar con un asesor",
  ].join("\n");
}

function cabinList(deps: BotDeps) {
  return deps.cabins
    .map((c, i) => `${i + 1}. *${c.name}* — ${c.location}\n   Hasta ${c.maxGuests} personas · desde ${formatMXN(c.basePrice)}/noche`)
    .join("\n");
}

function pickCabin(text: string, cabins: Cabin[]): Cabin | undefined {
  const t = normalize(text);
  const n = Number.parseInt(t, 10);
  if (Number.isInteger(n) && String(n) === t) return cabins[n - 1];
  return cabins.find((c) => {
    const name = normalize(c.name);
    return name.includes(t) || t.includes(name) || normalize(c.location).split(",")[0] === t;
  });
}

const askDatesText = (cabin: Cabin) =>
  `Perfecto, *${cabin.name}* 🏡\n¿Qué fechas te interesan? Escríbelas así:\n*12/12 al 14/12*  ó  *12 al 14 de diciembre*`;

export async function handleIncoming(
  prev: BotState | null,
  rawText: string,
  deps: BotDeps,
  contactName?: string | null,
): Promise<BotResult> {
  const text = normalize(rawText);
  const menu = (replies: string[] = []): BotResult => ({ state: { step: "menu" }, replies: [...replies, menuText(deps, contactName)] });

  if (!prev || GREETINGS.test(text)) return menu();

  if (HUMAN.test(text) || (prev.step === "menu" && text === "4")) {
    return {
      state: { step: "menu" },
      handoff: true,
      replies: ["¡Claro! 🙌 En un momento te atiende una persona de nuestro equipo. Si quieres volver al menú automático escribe *menú*."],
    };
  }

  switch (prev.step) {
    case "menu": {
      if (text === "1") {
        return {
          state: { step: "menu" },
          replies: [
            `Estas son nuestras cabañas 🌲\n\n${cabinList(deps)}\n\nVe fotos y reserva en línea: ${deps.siteUrl}/cabanas\n\nResponde *2* para cotizar tus fechas.`,
          ],
        };
      }
      if (text === "2" || /\b(cotiza|precio|disponib|reserv|fecha)/.test(text)) {
        if (deps.cabins.length === 1) {
          return { state: { step: "ask_dates", cabinSlug: deps.cabins[0].slug }, replies: [askDatesText(deps.cabins[0])] };
        }
        return {
          state: { step: "pick_cabin" },
          replies: [`¿Qué cabaña te interesa? Responde con el número:\n\n${cabinList(deps)}`],
        };
      }
      if (text === "3" || /\b(ubicacion|donde|direccion|horario|politica|mascota|pago)/.test(text)) {
        return {
          state: { step: "menu" },
          replies: [
            [
              "📍 *Ubicaciones*",
              ...deps.cabins.map((c) => `• ${c.name}: ${c.location}`),
              "",
              `🕒 *Horarios*: entrada desde las ${deps.cabins[0]?.checkInTime ?? "15:00"} h, salida hasta las ${deps.cabins[0]?.checkOutTime ?? "12:00"} h.`,
              `💳 *Pago*: apartas con el ${deps.depositPercent}% de anticipo (tarjeta, OXXO o transferencia) y el resto lo liquidas al llegar.`,
              "📋 Las reglas de cada cabaña (mascotas, ruido, etc.) están en su página.",
              "",
              "Responde *2* para cotizar o *4* para hablar con un asesor.",
            ].join("\n"),
          ],
        };
      }
      return menu(["No te entendí 🙈"]);
    }

    case "pick_cabin": {
      const cabin = pickCabin(rawText, deps.cabins);
      if (!cabin) {
        return { state: prev, replies: [`Responde con el número de la cabaña (1 a ${deps.cabins.length}) o escribe *menú*.`] };
      }
      return { state: { step: "ask_dates", cabinSlug: cabin.slug }, replies: [askDatesText(cabin)] };
    }

    case "ask_dates": {
      const cabin = deps.cabins.find((c) => c.slug === prev.cabinSlug);
      if (!cabin) return menu();
      const range = parseDateRange(rawText, deps.today);
      if (!range) {
        return { state: prev, replies: ["No pude leer las fechas 😅 Escríbelas así: *12/12 al 14/12*"] };
      }
      if (range.start < deps.today) {
        return { state: prev, replies: ["Esa fecha de llegada ya pasó. ¿Qué otras fechas te interesan?"] };
      }
      return {
        state: { step: "ask_guests", cabinSlug: cabin.slug, checkIn: range.start, checkOut: range.end },
        replies: [`Del *${formatDateShort(range.start)}* al *${formatDateShort(range.end)}*. ¿Cuántas personas serían? (máximo ${cabin.maxGuests})`],
      };
    }

    case "ask_guests": {
      const cabin = deps.cabins.find((c) => c.slug === prev.cabinSlug);
      if (!cabin) return menu();
      const guests = Number.parseInt(text.replace(/\D/g, ""), 10);
      if (!Number.isInteger(guests) || guests < 1) {
        return { state: prev, replies: ["Escribe sólo el número de personas, por ejemplo *4*."] };
      }
      const result = await deps.quote(cabin, prev.checkIn, prev.checkOut, guests);
      if (result.ok) {
        const q = result.quote;
        const lines = [
          `✅ ¡Hay disponibilidad en *${cabin.name}*!`,
          "",
          `📅 ${formatDateShort(prev.checkIn)} → ${formatDateShort(prev.checkOut)} (${q.nights} ${q.nights === 1 ? "noche" : "noches"})`,
          `👥 ${guests} ${guests === 1 ? "persona" : "personas"}`,
          `🏡 Hospedaje: ${formatMXN(q.subtotal)}`,
          ...(q.extraGuestTotal > 0 ? [`➕ Personas extra: ${formatMXN(q.extraGuestTotal)}`] : []),
          ...(q.cleaningFee > 0 ? [`🧹 Limpieza: ${formatMXN(q.cleaningFee)}`] : []),
          `*Total: ${formatMXN(q.total)}*`,
          `Apartas con ${formatMXN(q.deposit)} de anticipo.`,
          "",
          `👉 Reserva aquí en 2 minutos:\n${bookingUrl(deps.siteUrl, cabin.slug, prev.checkIn, prev.checkOut, guests)}`,
          "",
          "Responde *2* para cotizar otras fechas o *4* para hablar con un asesor.",
        ];
        return { state: { step: "menu" }, replies: [lines.join("\n")] };
      }

      const err = result.error;
      if (err.code === "TOO_MANY_GUESTS") {
        return { state: prev, replies: [`${err.message} ¿Cuántas personas serían?`] };
      }
      if (err.code === "MIN_NIGHTS" || err.code === "PAST_DATE" || err.code === "INVALID_DATES" || err.code === "MAX_NIGHTS") {
        return { state: { step: "ask_dates", cabinSlug: cabin.slug }, replies: [`${err.message} ¿Qué otras fechas te funcionan?`] };
      }

      // Sin disponibilidad: ofrecer otras cabañas libres en esas mismas fechas.
      const alternatives: string[] = [];
      for (const other of deps.cabins) {
        if (other.slug === cabin.slug || other.maxGuests < guests) continue;
        const alt = await deps.quote(other, prev.checkIn, prev.checkOut, guests);
        if (alt.ok) {
          alternatives.push(
            `• *${other.name}* (${other.location}) — total ${formatMXN(alt.quote.total)}\n  ${bookingUrl(deps.siteUrl, other.slug, prev.checkIn, prev.checkOut, guests)}`,
          );
        }
      }
      const reply = alternatives.length
        ? `😔 *${cabin.name}* ya está ocupada en esas fechas, pero estas cabañas sí están libres:\n\n${alternatives.join("\n")}\n\nO responde *2* para probar otras fechas.`
        : `😔 *${cabin.name}* ya está ocupada en esas fechas y no tenemos otra cabaña libre. Responde *2* para probar otras fechas o *4* para hablar con un asesor.`;
      return { state: { step: "menu" }, replies: [reply] };
    }
  }
}
