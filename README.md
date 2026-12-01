# Smart Rent — Cabañas en Estado de México / CDMX

Sitio de reservas directas para cabañas propias: atrae clientes, automatiza cotizaciones y cobra anticipos sin depender de plataformas con comisión.

**Qué incluye**

- **Sitio público con animaciones**: portada con paisaje animado (parallax, luciérnagas), catálogo de cabañas, página de cada cabaña con calendario de disponibilidad en tiempo real y cotizador.
- **Reservas**: apartado temporal de fechas, anticipo configurable (50% por defecto), código de reserva y página de seguimiento. La base de datos impide reservas traslapadas.
- **Pagos con Mercado Pago** (tarjeta, OXXO, SPEI) con webhook firmado. Sin Mercado Pago se muestra transferencia manual.
- **Bot de WhatsApp** (WhatsApp Cloud API): menú, lista de cabañas, cotización con disponibilidad real, liga de reserva prellenada, alternativas si la cabaña está ocupada y paso a un asesor.
- **Panel de administración** (`/admin`): resumen, reservas (confirmar, cancelar, registrar pagos), cabañas (precios, fotos, temporadas, fechas bloqueadas) y contactos de WhatsApp.
- **SEO**: metadatos, sitemap, robots y datos estructurados (schema.org) para Google.

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md): componentes, base de datos, flujos y decisiones técnicas.
- [Seguridad](docs/SEGURIDAD.md): modelo de amenazas, controles, auditoría de 15 pruebas y lista de verificación para producción.
- [Plan de implementación](docs/PLAN.md): fases, entregables y criterios de aceptación.

## Probarlo en 1 minuto (modo demo)

Sin configurar nada, la app usa datos de ejemplo en memoria (se borran al reiniciar):

```bash
npm install
npm run dev
```

Abre http://localhost:3000. El panel está en http://localhost:3000/admin y el pago se simula con un botón. En desarrollo local el panel demo no pide contraseña; **publicado (Vercel, `npm start`) exige `DEMO_ADMIN_PASSWORD`** y sin ella queda cerrado.

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Cache Components, `proxy.ts`), React 19, Tailwind CSS 4
- [Supabase](https://supabase.com): Postgres + Auth
- Mercado Pago Checkout Pro y WhatsApp Cloud API mediante `fetch` (sin SDKs)
- Vitest para pruebas

## Estructura

```
src/
  app/(public)/          Sitio: portada, /cabanas, /cabanas/[slug], /reserva/[code], acciones
  app/admin/             Panel: login, resumen, reservas, cabañas, WhatsApp
  app/api/webhooks/      Mercado Pago y WhatsApp
  components/            UI (animaciones en motion.tsx y forest-scene.tsx)
  lib/pricing.ts         Cálculo de precios (base, fin de semana, temporadas, extras)
  lib/dates.ts           Fechas sin problemas de zona horaria + lectura de fechas en texto
  lib/bookings.ts        Crear reservas, aplicar pagos
  lib/whatsapp/bot.ts    Lógica del bot (máquina de estados, sin I/O)
  lib/data/              Acceso a datos: Supabase o memoria (demo)
supabase/migrations/     Esquema de la base de datos con RLS
supabase/seed.sql        Cabañas de ejemplo
```

## Pasar a producción

### 1. Supabase

1. Crea un proyecto en Supabase.
2. Aplica **todas** las migraciones de `supabase/migrations/` en orden (con Supabase CLI: `supabase db push`, o pegándolas en el SQL Editor) y, si quieres, `supabase/seed.sql`.
3. En **Authentication → Providers → Email** desactiva el registro público ("Allow new users to sign up"). En **Authentication → Users** crea tu usuario administrador (activa MFA) y luego ejecuta:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'tu@correo.com';
   ```
4. Copia `.env.example` a `.env.local` y llena `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`.

### 2. Mercado Pago

1. Crea una aplicación en el panel de desarrolladores y copia el **Access Token** a `MERCADOPAGO_ACCESS_TOKEN` (usa las credenciales de prueba primero).
2. En **Webhooks** registra `https://TU-DOMINIO/api/webhooks/mercadopago` con el evento **Pagos** y copia la clave secreta a `MERCADOPAGO_WEBHOOK_SECRET`.

### 3. WhatsApp Cloud API

1. En Meta for Developers crea una app de tipo Business y agrega WhatsApp.
2. Copia el token permanente (usuario del sistema) a `WHATSAPP_ACCESS_TOKEN` y el **Phone number ID** a `WHATSAPP_PHONE_NUMBER_ID`.
3. Configura el webhook con la URL `https://TU-DOMINIO/api/webhooks/whatsapp`, el `WHATSAPP_VERIFY_TOKEN` que tú elijas y suscríbete al campo **messages**.
4. Copia el **App Secret** a `WHATSAPP_APP_SECRET`.

> WhatsApp sólo permite mensajes libres dentro de las 24 h posteriores al último mensaje del cliente. Para avisos al encargado o al huésped fuera de esa ventana hay que registrar **plantillas** en Meta (pendiente, ver siguientes pasos).

### 4. Desplegar

La forma más simple es [Vercel](https://vercel.com): importa el repositorio, pega las variables de entorno y define `NEXT_PUBLIC_SITE_URL` con tu dominio.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Compilar y correr en producción |
| `npm test` | Pruebas (precios, fechas, bot, firmas, seguridad y base de datos con RLS) |
| `npm run lint` / `npm run typecheck` | Revisión de código |

## Siguientes pasos sugeridos

- Fotos reales de cada cabaña (subida a Supabase Storage desde el panel).
- Sincronizar calendarios con Airbnb/Booking vía iCal para evitar dobles reservas.
- Plantillas de WhatsApp para confirmaciones y recordatorios automáticos (día previo a la llegada, solicitud de reseña).
- Correos de confirmación (p. ej. Resend).
- Bot con IA para responder preguntas abiertas además del menú.
- Píxel de Meta y Google Analytics para medir campañas de anuncios.
