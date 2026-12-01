import { after, type NextRequest } from "next/server";
import { quoteForCabin } from "@/lib/bookings";
import { booking as bookingConfig, isProduction, isWhatsAppConfigured, site, whatsapp } from "@/lib/config";
import { repo } from "@/lib/data";
import { todayInMexico } from "@/lib/dates";
import { log } from "@/lib/log";
import { safeEqual } from "@/lib/security";
import { handleIncoming, type BotState } from "@/lib/whatsapp/bot";
import { notifyOwner, sendWhatsAppText, verifyMetaSignature } from "@/lib/whatsapp/client";

/** Horas que el bot se queda callado cuando el cliente pide hablar con una persona. */
const HUMAN_HANDOFF_HOURS = 12;

/** Verificación del webhook que hace Meta al configurarlo. */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  if (sp.get("hub.mode") === "subscribe" && whatsapp.verifyToken && safeEqual(sp.get("hub.verify_token") ?? "", whatsapp.verifyToken)) {
    return new Response(sp.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("forbidden", { status: 403 });
}

type IncomingMessage = { from: string; id: string; type: string; text?: { body: string }; interactive?: { button_reply?: { title: string }; list_reply?: { title: string } } };
type WebhookBody = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        contacts?: Array<{ wa_id: string; profile?: { name?: string } }>;
        messages?: IncomingMessage[];
      };
    }>;
  }>;
};

export async function POST(request: Request) {
  const raw = await request.text();
  // La firma de Meta es obligatoria siempre que el bot pueda enviar mensajes
  // reales o corra en producción. Sólo en desarrollo local con el bot en modo
  // demo (sin token) se aceptan mensajes sin firmar para poder probar.
  if (!whatsapp.appSecret) {
    if (isWhatsAppConfigured || isProduction) {
      log.error("whatsapp.app_secret_missing");
      return new Response("Webhook no configurado", { status: 503 });
    }
  } else if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"), whatsapp.appSecret)) {
    await log.security("webhook.whatsapp.invalid_signature");
    return new Response("firma inválida", { status: 401 });
  }
  let body: WebhookBody;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad request", { status: 400 });
  }

  const messages: Array<{ msg: IncomingMessage; name: string | null }> = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const names = new Map((change.value?.contacts ?? []).map((c) => [c.wa_id, c.profile?.name ?? null]));
      for (const msg of change.value?.messages ?? []) messages.push({ msg, name: names.get(msg.from) ?? null });
    }
  }

  // Meta espera respuesta rápida (200); el procesamiento sigue después.
  after(async () => {
    for (const { msg, name } of messages) {
      try {
        await processMessage(msg, name);
      } catch (e) {
        log.error("whatsapp.process_failed", { message: e instanceof Error ? e.message : String(e) });
      }
    }
  });
  return new Response("ok", { status: 200 });
}

async function processMessage(msg: IncomingMessage, contactName: string | null) {
  const text = msg.text?.body ?? msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title;
  const phone = msg.from;
  const { duplicate } = await repo.logWhatsAppMessage({ phone, direction: "in", body: text ?? `[${msg.type}]`, waMessageId: msg.id });
  if (duplicate) return; // reintento de Meta

  const session = (await repo.getWhatsAppSession(phone)) ?? { phone, contactName, state: {}, humanUntil: null };
  session.contactName = contactName ?? session.contactName;

  const wantsBot = text && /^\s*(men[uú]|inicio)\s*$/i.test(text);
  if (session.humanUntil && session.humanUntil > new Date().toISOString() && !wantsBot) {
    await repo.saveWhatsAppSession(session); // lo atiende una persona
    return;
  }
  if (!text) {
    await sendWhatsAppText(phone, "Por ahora sólo puedo leer mensajes de texto 🙏 Escribe *menú* para ver las opciones.");
    return;
  }

  const cabins = await repo.listCabins();
  const prevState = (session.state as { bot?: BotState }).bot ?? null;
  const result = await handleIncoming(
    prevState,
    text,
    {
      cabins,
      today: todayInMexico(),
      siteUrl: site.url,
      siteName: site.name,
      depositPercent: bookingConfig.depositPercent,
      quote: quoteForCabin,
    },
    session.contactName,
  );

  session.state = { ...session.state, bot: result.state };
  session.humanUntil = result.handoff ? new Date(Date.now() + HUMAN_HANDOFF_HOURS * 3_600_000).toISOString() : null;
  await repo.saveWhatsAppSession(session);

  for (const reply of result.replies) await sendWhatsAppText(phone, reply);
  if (result.handoff) {
    await notifyOwner(`🙋 ${session.contactName ?? "Un cliente"} (+${phone}) pidió hablar con un asesor por WhatsApp.`);
  }
}
