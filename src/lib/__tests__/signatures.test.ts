import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "../payments/mercadopago";
import { verifyMetaSignature } from "../whatsapp/client";

describe("firma de Mercado Pago", () => {
  const secret = "secreto";
  const ts = "1704908010";
  const manifest = `id:123456;request-id:req-1;ts:${ts};`;
  const v1 = createHmac("sha256", secret).update(manifest).digest("hex");

  it("acepta una firma válida", () => {
    expect(verifyWebhookSignature({ signatureHeader: `ts=${ts},v1=${v1}`, requestId: "req-1", dataId: "123456", secret })).toBe(true);
  });
  it("rechaza firmas alteradas o ausentes", () => {
    expect(verifyWebhookSignature({ signatureHeader: `ts=${ts},v1=${v1}`, requestId: "req-2", dataId: "123456", secret })).toBe(false);
    expect(verifyWebhookSignature({ signatureHeader: null, requestId: "req-1", dataId: "123456", secret })).toBe(false);
    expect(verifyWebhookSignature({ signatureHeader: "ts=1,v1=zz", requestId: "req-1", dataId: "123456", secret })).toBe(false);
  });
});

describe("firma de Meta (WhatsApp)", () => {
  const body = JSON.stringify({ entry: [] });
  const sig = "sha256=" + createHmac("sha256", "app-secret").update(body).digest("hex");
  it("acepta la firma correcta y rechaza otras", () => {
    expect(verifyMetaSignature(body, sig, "app-secret")).toBe(true);
    expect(verifyMetaSignature(body + " ", sig, "app-secret")).toBe(false);
    expect(verifyMetaSignature(body, null, "app-secret")).toBe(false);
  });
});
