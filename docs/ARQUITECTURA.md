# Smart Rent — Arquitectura de la solución

| | |
| --- | --- |
| **Proyecto** | Plataforma de reservas directas para cabañas (Estado de México / CDMX) |
| **Versión del documento** | 1.0 — diciembre 2026 |
| **Alcance** | Sitio público, motor de reservas, pagos, bot de WhatsApp, panel de administración |
| **Documentos relacionados** | [SEGURIDAD.md](./SEGURIDAD.md) · [PLAN.md](./PLAN.md) · [README](../README.md) |

---

## 1. Objetivos del sistema

1. **Atraer clientes**: sitio rápido, atractivo y optimizado para Google (SEO) y para compartir en redes.
2. **Automatizar**: cotización y disponibilidad en tiempo real, en la web y por WhatsApp, 24/7.
3. **Cobrar sin intermediarios**: apartado con anticipo en línea (tarjeta, OXXO, SPEI) sin comisiones de plataformas de hospedaje.
4. **Operar fácil**: un panel para que el dueño gestione cabañas, precios, temporadas, reservas y prospectos.
5. **Seguro por diseño**: los datos de los huéspedes y el dinero se protegen en el servidor y en la base de datos, no en el navegador.

### Requisitos no funcionales

| Atributo | Meta |
| --- | --- |
| Disponibilidad | 99.9 % (infraestructura administrada de Vercel y Supabase) |
| Velocidad | Página inicial servida desde CDN; navegación instantánea entre páginas |
| Consistencia | Cero reservas dobles (garantizado por la base de datos) |
| Seguridad | Controles del documento SEGURIDAD.md; sin datos de tarjeta en nuestros sistemas |
| Costo inicial | $0 – $1,000 MXN/mes con planes gratuitos o de entrada |
| Mantenibilidad | TypeScript estricto, pruebas automáticas, lógica de negocio separada de la interfaz |

---

## 2. Vista general

```mermaid
flowchart LR
  subgraph Clientes
    H[Huésped<br/>navegador / celular]
    W[Huésped<br/>WhatsApp]
    A[Administrador<br/>panel]
  end

  subgraph Vercel["Vercel (Next.js 16)"]
    CDN[CDN + páginas<br/>prerenderizadas]
    PX[proxy.ts<br/>sesión / acceso al panel]
    RSC[Server Components<br/>y Server Actions]
    API[Route Handlers<br/>/api/webhooks/*]
  end

  subgraph Supabase
    DB[(Postgres<br/>+ RLS)]
    AUTH[Auth]
    ST[Storage<br/>fotos]
  end

  MP[Mercado Pago<br/>Checkout Pro]
  META[WhatsApp<br/>Cloud API]
  LOG[Log drain<br/>retención de logs]

  H --> CDN --> RSC
  A --> PX --> RSC
  RSC -->|service role, sólo servidor| DB
  PX --> AUTH
  RSC -->|crea preferencia| MP
  MP -->|webhook firmado| API
  W <--> META
  META -->|webhook firmado| API
  API --> DB
  API -->|respuestas del bot| META
  RSC -. fotos .-> ST
  Vercel -. logs JSON .-> LOG
```

**Principio rector:** el navegador nunca habla directo con la base de datos ni con las pasarelas. Toda operación pasa por código de servidor que valida, autoriza y registra.

---

## 3. Componentes

### 3.1 Frontend (Next.js App Router)

| Ruta | Tipo | Descripción |
| --- | --- | --- |
| `/` | Prerenderizada + caché | Portada con animaciones, cabañas destacadas, beneficios, reseñas, FAQ |
| `/cabanas` | Prerenderizada + caché | Catálogo |
| `/cabanas/[slug]` | Shell estático + streaming | Detalle, calendario de disponibilidad en tiempo real, cotizador y formulario de reserva |
| `/reserva/[code]` | Dinámica | Estado de la reserva y pago del anticipo (acceso por código no adivinable) |
| `/admin/*` | Dinámica, protegida | Panel: resumen, reservas, cabañas, WhatsApp, bitácora |
| `/api/webhooks/mercadopago` | Route Handler | Notificaciones de pago |
| `/api/webhooks/whatsapp` | Route Handler | Mensajes entrantes del bot |
| `/sitemap.xml`, `/robots.txt` | Metadatos | SEO |

**Estrategia de renderizado (Cache Components):** el catálogo se cachea (`"use cache"` + etiqueta `catalog`) y se invalida al editar en el panel. La disponibilidad, las reservas y todo lo que depende de la sesión se resuelven por request dentro de límites `<Suspense>` / `loading.tsx`.

### 3.2 Capa de servidor (`src/lib`)

```
src/lib/
  config.ts          Variables de entorno; falla cerrado si la configuración está incompleta
  auth.ts            getAdmin()/requireAdmin(): autorización en el servidor
  security.ts        IP del cliente, rate limit, comparación en tiempo constante, JSON seguro para <script>
  log.ts             Logs estructurados (JSON) + bitácora de auditoría en base de datos
  catalog.ts         Lecturas públicas cacheadas
  bookings.ts        Cotizar, crear reservas, registrar pagos (idempotente) y confirmar
  pricing.ts         Motor de precios (función pura, con pruebas)
  dates.ts           Fechas sin errores de zona horaria + lectura de fechas en texto libre
  data/              Repositorio: Supabase (producción) o memoria (modo demo)
  payments/          Mercado Pago: preferencia, consulta de pago, verificación de firma
  whatsapp/          Cliente de la API + bot (máquina de estados pura, con pruebas)
  supabase/          Clientes: sesión del usuario (cookies) y service role (sólo servidor)
```

- **Repositorio de datos (`Repo`)**: una sola interfaz con dos implementaciones. Producción usa Supabase; sin configuración se usa un modo demo en memoria para presentaciones. El resto del código no sabe cuál está activa.
- **Lógica pura** (`pricing.ts`, `dates.ts`, `whatsapp/bot.ts`): sin E/S, lo que permite probarla a fondo y cambiarla con confianza.

### 3.3 Base de datos (Supabase Postgres)

```mermaid
erDiagram
  cabins ||--o{ seasonal_rates : "tarifas"
  cabins ||--o{ blocked_dates : "bloqueos"
  cabins ||--o{ bookings : "reservas"
  bookings ||--o{ payments : "pagos"
  admins }o--|| auth_users : "es"
  whatsapp_sessions ||--o{ whatsapp_messages : "conversación"

  cabins { uuid id PK; text slug UK; numeric base_price; numeric weekend_price; int max_guests; bool is_active }
  seasonal_rates { uuid id PK; date start_date; date end_date; numeric nightly_price; int min_nights }
  blocked_dates { uuid id PK; date start_date; date end_date; text reason; text source }
  bookings { uuid id PK; text code UK; date check_in; date check_out; numeric total; numeric deposit_amount; numeric amount_paid; booking_status status; timestamptz hold_expires_at }
  payments { uuid id PK; text provider; text provider_payment_id; text status; numeric amount }
  admins { uuid user_id PK }
  whatsapp_sessions { text phone PK; jsonb state; timestamptz human_until }
  whatsapp_messages { uuid id PK; text phone; text direction; text wa_message_id UK }
  audit_log { bigint id PK; text actor; text action; text target; jsonb details }
  rate_limits { text key PK; timestamptz window_start; int count }
```

Reglas de integridad en la base de datos (no dependen del código de la aplicación):

| Regla | Mecanismo |
| --- | --- |
| Sin reservas traslapadas | Restricción `EXCLUDE USING gist (cabin_id WITH =, stay WITH &&)` sobre reservas activas |
| Fechas bloqueadas respetadas | `create_booking()` valida dentro de la misma transacción |
| Apartados vencidos se liberan | `create_booking()` cancela apartados expirados antes de insertar |
| Máximo 2 apartados sin pagar por teléfono | `create_booking()` |
| `amount_paid` = suma de pagos aprobados | `record_payment()` con bloqueo de fila; idempotente por `(provider, provider_payment_id)` |
| Acceso por rol | Row Level Security en todas las tablas; funciones internas sólo para `service_role` |

Migraciones versionadas en `supabase/migrations/` y probadas automáticamente (`supabase/__tests__/database.test.ts`).

---

## 4. Flujos principales

### 4.1 Reserva y pago del anticipo

```mermaid
sequenceDiagram
  autonumber
  actor H as Huésped
  participant N as Next.js (servidor)
  participant DB as Supabase
  participant MP as Mercado Pago

  H->>N: Elige fechas (calendario)
  N->>DB: cabin_busy_ranges() + tarifas
  N-->>H: Cotización calculada en el servidor
  H->>N: Reservar (nombre, WhatsApp, correo)
  N->>N: Validación (zod) + rate limit por IP
  N->>N: Recalcula el precio (nunca se confía en el navegador)
  N->>DB: create_booking() → apartado 60 min
  N-->>H: /reserva/SR-XXXXXXXX
  H->>N: Pagar anticipo
  N->>MP: Crea preferencia (monto calculado en servidor)
  N-->>H: Redirección a Checkout Pro
  H->>MP: Paga (tarjeta / OXXO / SPEI)
  MP->>N: Webhook con firma x-signature
  N->>N: Verifica firma
  N->>MP: GET /v1/payments/{id} (fuente de verdad)
  N->>DB: record_payment() idempotente
  N->>DB: Confirma si lo pagado ≥ anticipo
  N-->>H: Reserva confirmada
  N->>N: Aviso al encargado por WhatsApp + bitácora
```

### 4.2 Bot de WhatsApp

1. Meta envía el mensaje a `/api/webhooks/whatsapp` con firma `X-Hub-Signature-256`.
2. Se verifica la firma; el mensaje se registra (idempotente por `wa_message_id`).
3. La máquina de estados (`bot.ts`) decide la respuesta: menú → cabaña → fechas → personas → cotización con disponibilidad real → liga de reserva prellenada. Si la cabaña está ocupada, ofrece alternativas libres en las mismas fechas.
4. "Hablar con un asesor" pausa el bot 12 h para ese número y avisa al encargado.

### 4.3 Administración

`proxy.ts` revisa la sesión de forma optimista; cada página y cada Server Action vuelve a autorizar con `requireAdmin()`, que valida el token contra Supabase Auth y la tabla `admins`. Cada cambio queda en `audit_log`.

---

## 5. Decisiones técnicas

| # | Decisión | Motivo | Alternativas descartadas |
| --- | --- | --- | --- |
| D1 | Next.js 16 + Vercel | SEO, CDN global, despliegues automáticos desde GitHub, sin servidores que mantener | WordPress + plugins (más superficie de ataque y mantenimiento) |
| D2 | Supabase (Postgres + Auth) | Integridad con restricciones SQL reales, RLS, respaldos administrados, plan gratuito | Firebase (sin restricciones de exclusión de rangos) |
| D3 | Lógica de dinero y disponibilidad en el servidor y en SQL | El navegador es territorio del atacante | Cálculo en el cliente |
| D4 | Mercado Pago Checkout Pro | Tarjeta, OXXO y SPEI; datos de tarjeta nunca tocan nuestro servidor (PCI) | Stripe (menos uso de OXXO/SPEI), cobro directo con tarjeta |
| D5 | Bot por máquina de estados | Predecible, sin costo por mensaje y sin riesgo de inyección de prompts | LLM desde el inicio (se evaluará después con controles) |
| D6 | Modo demo en memoria | Presentaciones sin infraestructura | — |
| D7 | Logs JSON + bitácora en BD | Investigación de incidentes y trazabilidad de acciones | Sólo `console.log` |

---

## 6. Entornos y despliegue

| Entorno | Dónde | Datos | Pagos | WhatsApp |
| --- | --- | --- | --- | --- |
| Local | `npm run dev` | Modo demo o proyecto Supabase de desarrollo | Credenciales de prueba | Número de prueba de Meta |
| Preview | Vercel (cada rama) | Proyecto Supabase de staging | Credenciales de prueba | Número de prueba |
| Producción | Vercel (rama principal) + dominio propio | Proyecto Supabase de producción | Credenciales productivas | Número del negocio verificado |

- **Variables de entorno**: ver `.env.example`. Los secretos (`SUPABASE_SERVICE_ROLE_KEY`, `MERCADOPAGO_*`, `WHATSAPP_*`) viven sólo en Vercel, nunca en el repositorio.
- **Migraciones**: se aplican con Supabase CLI (`supabase db push`) antes de desplegar código que las use.
- **CI**: en cada push: `lint`, `typecheck`, `test` (incluye pruebas SQL) y `build`.

## 7. Operación, respaldos y escalabilidad

- **Respaldos**: Supabase hace respaldos diarios (en planes de pago, con recuperación a un punto en el tiempo). Se recomienda plan Pro en producción.
- **Monitoreo**: log drain de Vercel hacia un servicio de logs; alertas por eventos `security.*` y errores 5xx.
- **Escalabilidad**: el sitio público se sirve desde CDN; la base de datos soporta con holgura el volumen de un negocio de hospedaje (cientos de reservas al mes). El cuello de botella esperado es la cuota de mensajes de WhatsApp, no la infraestructura.

## 8. Costos estimados de operación (referencia)

| Servicio | Inicio | Con tráfico |
| --- | --- | --- |
| Vercel | Gratis (Hobby) | Plan Pro (≈ USD 20/mes) para uso comercial |
| Supabase | Gratis | Pro (≈ USD 25/mes) con respaldos |
| Dominio `.mx` | ≈ $300–600 MXN/año | — |
| Mercado Pago | Comisión por cobro | — |
| WhatsApp Cloud API | Conversaciones de servicio sin costo en ciertas condiciones; plantillas con costo | Según volumen |

> Los precios de terceros cambian; verificar en sus sitios al cotizar.
