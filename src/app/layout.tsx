import type { Metadata } from "next";
import { Fraunces, Geist } from "next/font/google";
import { site } from "@/lib/config";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} | Cabañas cerca de la CDMX`,
    template: `%s | ${site.name}`,
  },
  description:
    "Renta de cabañas en el bosque en Estado de México y CDMX: Valle de Bravo, Malinalco, La Marquesa y Ajusco. Reserva directo, sin comisiones, con anticipo seguro.",
  keywords: [
    "cabañas cerca de CDMX",
    "renta de cabañas Estado de México",
    "cabañas Valle de Bravo",
    "cabañas Malinalco",
    "cabañas La Marquesa",
    "cabañas Ajusco",
    "escapada fin de semana",
  ],
  openGraph: {
    type: "website",
    locale: "es_MX",
    siteName: site.name,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className={`${geistSans.variable} ${fraunces.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Activa las animaciones de aparición sólo si el JavaScript llega a cargar.
            Si no carga en 2.5 s, todo el contenido se muestra sin animar. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.classList.add('reveal-on');setTimeout(function(){if(!window.__revealReady)document.documentElement.classList.remove('reveal-on')},2500)",
          }}
        />
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
