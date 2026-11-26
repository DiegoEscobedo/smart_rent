import { describe, expect, it } from "vitest";
import { demoCabins } from "../data/seed";
import { quoteStay } from "../pricing";
import type { DateRange } from "../types";
import { handleIncoming, type BotDeps, type BotState } from "../whatsapp/bot";

function deps(busyBySlug: Record<string, DateRange[]> = {}): BotDeps {
  return {
    cabins: demoCabins,
    today: "2026-11-26",
    siteUrl: "https://cabanas.test",
    siteName: "Cabañas Test",
    depositPercent: 50,
    quote: async (cabin, checkIn, checkOut, guests) =>
      quoteStay({ cabin, rates: [], busy: busyBySlug[cabin.slug] ?? [], checkIn, checkOut, guests, today: "2026-11-26", depositPercent: 50 }),
  };
}

async function converse(messages: string[], d = deps()) {
  let state: BotState | null = null;
  const all: string[] = [];
  let last;
  for (const m of messages) {
    last = await handleIncoming(state, m, d, "Ana López");
    state = last.state;
    all.push(...last.replies);
  }
  return { state, replies: all, last: last! };
}

describe("bot de WhatsApp", () => {
  it("saluda con el menú en el primer mensaje", async () => {
    const { replies } = await converse(["Hola, buenas tardes"]);
    expect(replies[0]).toContain("¡Hola, Ana!");
    expect(replies[0]).toContain("1️⃣");
  });

  it("cotiza de principio a fin con liga de reserva", async () => {
    const { replies, state } = await converse(["hola", "2", "1", "12/12 al 14/12", "4"]);
    const quote = replies.at(-1)!;
    expect(quote).toContain("Hay disponibilidad");
    expect(quote).toContain("https://cabanas.test/cabanas/cabana-bosque-avandaro?llegada=2026-12-12&salida=2026-12-14&huespedes=4");
    expect(state).toEqual({ step: "menu" });
  });

  it("ofrece alternativas si la cabaña está ocupada", async () => {
    const d = deps({ "cabana-bosque-avandaro": [{ start: "2026-12-12", end: "2026-12-14" }] });
    const { replies } = await converse(["hola", "2", "1", "12/12 al 14/12", "2"], d);
    const reply = replies.at(-1)!;
    expect(reply).toContain("ya está ocupada");
    expect(reply).toContain("Cabaña Mirador Malinalco");
  });

  it("vuelve a pedir fechas si no las entiende", async () => {
    const { last } = await converse(["hola", "2", "1", "el finde"]);
    expect(last.state.step).toBe("ask_dates");
    expect(last.replies[0]).toContain("No pude leer las fechas");
  });

  it("pasa a un asesor cuando se pide", async () => {
    const { last } = await converse(["hola", "quiero hablar con un asesor"]);
    expect(last.handoff).toBe(true);
  });

  it("respeta el máximo de huéspedes", async () => {
    const { last } = await converse(["hola", "2", "2", "12/12 al 14/12", "5"]);
    expect(last.state.step).toBe("ask_guests");
    expect(last.replies[0]).toContain("máximo 2");
  });
});
