import type { Metadata } from "next";
import { isDemoMode } from "@/lib/config";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Acceso administrador", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="bg-animated flex min-h-screen items-center justify-center p-4">
      <div className="animate-pop w-full max-w-sm rounded-3xl bg-paper p-8 shadow-2xl">
        <h1 className="font-display text-2xl font-semibold text-pine">Panel de administración</h1>
        <p className="mt-1 text-sm text-muted">
          {isDemoMode ? "Modo demo: entra con la contraseña definida en DEMO_ADMIN_PASSWORD." : "Entra con tu cuenta de administrador."}
        </p>
        <LoginForm demo={isDemoMode} />
      </div>
    </div>
  );
}
