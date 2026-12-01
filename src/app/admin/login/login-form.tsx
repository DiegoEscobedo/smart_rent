"use client";

import { useActionState } from "react";
import { loginAction, type ActionState } from "../actions";

export function LoginForm({ demo }: { demo: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(loginAction, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      {!demo && (
        <div>
          <label className="label" htmlFor="email">Correo</label>
          <input id="email" name="email" type="email" required autoComplete="email" maxLength={200} className="input" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="password">{demo ? "Contraseña del panel demo" : "Contraseña"}</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" maxLength={200} className="input" />
      </div>
      {state.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
