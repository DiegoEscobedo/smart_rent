"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/admin/actions";
import type { Cabin } from "@/lib/types";

type Props = {
  cabin: Cabin | null;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

export function CabinForm({ cabin, action }: Props) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, {});
  const c = cabin;
  const field = (name: keyof Cabin, label: string, opts: { type?: string; step?: string; required?: boolean } = {}) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={opts.type ?? "text"}
        step={opts.step}
        required={opts.required ?? true}
        defaultValue={c ? String(c[name] ?? "") : ""}
        className="input"
      />
    </div>
  );

  return (
    <form action={formAction} className="space-y-6">
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        {field("name", "Nombre")}
        {field("slug", "Slug (URL)")}
        {field("location", "Ubicación")}
        {field("sortOrder", "Orden", { type: "number" })}
        <div className="sm:col-span-2">{field("shortDescription", "Descripción corta")}</div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="description">Descripción</label>
          <textarea id="description" name="description" rows={5} defaultValue={c?.description} className="input" />
        </div>
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-4">
        {field("maxGuests", "Máx. huéspedes", { type: "number" })}
        {field("includedGuests", "Huéspedes incluidos", { type: "number" })}
        {field("bedrooms", "Recámaras", { type: "number" })}
        {field("beds", "Camas", { type: "number" })}
        {field("bathrooms", "Baños", { type: "number", step: "0.5" })}
        {field("minNights", "Noches mínimas", { type: "number" })}
        {field("checkInTime", "Hora de entrada")}
        {field("checkOutTime", "Hora de salida")}
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-4">
        {field("basePrice", "Precio por noche", { type: "number" })}
        {field("weekendPrice", "Precio vie/sáb", { type: "number", required: false })}
        {field("extraGuestFee", "Persona extra / noche", { type: "number" })}
        {field("cleaningFee", "Limpieza", { type: "number" })}
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="amenities">Amenidades (una por línea)</label>
          <textarea id="amenities" name="amenities" rows={6} defaultValue={c?.amenities.join("\n")} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="images">URLs de fotos (https, una por línea)</label>
          <textarea id="images" name="images" rows={6} defaultValue={c?.images.join("\n")} className="input" />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="houseRules">Reglas de la casa</label>
          <textarea id="houseRules" name="houseRules" rows={3} defaultValue={c?.houseRules} className="input" />
        </div>
        {field("latitude", "Latitud", { type: "number", step: "any", required: false })}
        {field("longitude", "Longitud", { type: "number", step: "any", required: false })}
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="isActive" defaultChecked={c?.isActive ?? true} className="h-4 w-4" /> Publicada en el sitio
        </label>
      </div>

      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="animate-pop rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{state.ok}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Guardando…" : "Guardar cabaña"}</button>
    </form>
  );
}
