# Smart Rent — Seguridad

| | |
| --- | --- |
| **Versión** | 1.0 — diciembre 2026 |
| **Auditoría base** | Commit `25ed085` (antes de correcciones) |
| **Estado actual** | Correcciones aplicadas y verificadas con pruebas automáticas y ataques reproducidos en navegador |
| **Documentos relacionados** | [ARQUITECTURA.md](./ARQUITECTURA.md) · [PLAN.md](./PLAN.md) |

> "Que una app funcione no quiere decir que sea segura." Este documento describe qué protegemos, de quién, cómo, y el resultado de auditar el sistema como lo haría un atacante.

---

## 1. Principios

1. **El navegador es territorio enemigo.** Precios, disponibilidad, permisos y pagos se deciden en el servidor y en la base de datos.
2. **Defensa en profundidad.** Cada control tiene un respaldo: proxy → `requireAdmin()` → RLS en Postgres; firma del webhook → consulta directa a la pasarela → registro idempotente.
3. **Fallar cerrado.** Si falta una llave o la configuración está incompleta, el sistema se niega a operar en lugar de degradarse a un modo inseguro.
4. **Mínimo privilegio.** La llave pública (`anon`) sólo puede leer el catálogo publicado. Las funciones internas de la base de datos sólo las ejecuta el servidor.
5. **Todo deja rastro.** Acciones de administración, pagos y eventos de seguridad se registran en `audit_log` y en logs estructurados.

## 2. Modelo de amenazas

### Activos

| Activo | Por qué importa |
| --- | --- |
| Datos personales de huéspedes (nombre, teléfono, correo) | Obligación legal (LFPDPPP) y confianza |
| Dinero: anticipos y estado de pago | Fraude, reservas confirmadas sin pagar |
| Calendario de disponibilidad | Si se acapara, el negocio deja de vender |
| Panel de administración | Control total de precios, reservas y contenido del sitio |
| Número de WhatsApp del negocio | Reputación; Meta puede bloquearlo por spam |
| Llaves de Supabase, Mercado Pago y Meta | Acceso total a datos y cobros |

### Actores

- **Visitante malicioso anónimo**: manipula formularios, URLs y peticiones; usa scripts.
- **Bot / competidor**: automatiza reservas falsas para bloquear fechas.
- **Atacante de webhooks**: envía notificaciones falsas de pago o de WhatsApp.
- **Usuario registrado en Supabase Auth**: intenta escalar a administrador.
- **Credencial filtrada**: llave subida por error a GitHub o expuesta en el navegador.

### Superficie de ataque

Formularios y Server Actions públicas (cotizar, reservar, pagar) · página `/reserva/[code]` · login y Server Actions del panel · `/api/webhooks/mercadopago` · `/api/webhooks/whatsapp` · optimizador de imágenes `/_next/image` · llave pública de Supabase · repositorio de GitHub.

## 3. Controles implementados

| Capa | Control | Dónde |
| --- | --- | --- |
| Configuración | Falla cerrado si Supabase está configurado a medias | `src/lib/config.ts:65` |
| Autenticación | Supabase Auth; `getUser()` valida el token contra el servidor | `src/lib/auth.ts:37` |
| Autorización | Rol de admin en tabla `admins` (no en metadatos editables por el usuario); `requireAdmin()` en cada página y acción | `src/lib/auth.ts:42`, `src/app/admin/actions.ts` |
| Panel en modo demo | Cerrado en producción salvo `DEMO_ADMIN_PASSWORD`; cookie `httpOnly` firmada con HMAC | `src/lib/auth.ts:20-33` |
| Base de datos | RLS en todas las tablas; funciones `security definer` sólo para `service_role` | migraciones |
| Integridad | Restricción de exclusión contra reservas dobles; precios recalculados en servidor | `init.sql`, `src/lib/bookings.ts:48` |
| Pagos | Firma del webhook + consulta a la API + registro idempotente con bloqueo de fila + confirmación sólo si lo pagado cubre el anticipo | `mercadopago/route.ts`, `security.sql:30`, `bookings.ts:124` |
| WhatsApp | Firma `X-Hub-Signature-256` obligatoria; idempotencia por `wa_message_id` | `whatsapp/route.ts:40-48` |
| Abuso | Rate limit en BD (reservas por IP, login por IP y por cuenta); máximo 2 apartados sin pagar por teléfono | `src/lib/security.ts:25-31`, `security.sql:131` |
| Inyección | Consultas parametrizadas (supabase-js / RPC); validación con zod; React escapa HTML; JSON-LD escapado | `src/lib/security.ts:59` |
| Navegador | CSP `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, HSTS, `Referrer-Policy`, `Permissions-Policy` | `next.config.ts:5-13` |
| Imágenes | Optimizador limitado a Supabase Storage + `IMAGE_HOSTS` | `next.config.ts:21`, `src/lib/image-hosts.ts` |
| Secretos | `.env*` ignorado; sólo variables `NEXT_PUBLIC_*` llegan al navegador (verificado) | `.gitignore:34` |
| Trazabilidad | Logs JSON + `audit_log` + página Bitácora en el panel | `src/lib/log.ts`, `/admin/bitacora` |

## 4. Auditoría: 15 pruebas de un atacante

Metodología: revisión del código línea por línea, más ataques reproducidos contra la compilación de producción con Playwright, más pruebas automáticas en un Postgres real (PGlite) con los roles de Supabase simulados.

| # | Prueba | Estado inicial | Estado actual | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | Cambiar el ID en la URL para ver datos de otro | Protegida | Protegida | `/reserva/[code]` usa un código aleatorio de 40 bits (`bookings.ts:28-30`), no un ID consecutivo; muestra correo enmascarado. Páginas del panel exigen admin (`cabanas/[id]/page.tsx:17`). RLS impide leer `bookings` con la llave pública (prueba SQL) |
| 2 | Registrarse con `role=admin` | Protegida | Protegida | No hay registro público; el rol vive en la tabla `admins` (`auth.ts:42`) cuya RLS sólo permite leer la propia fila (`init.sql:280`). Prueba SQL: un usuario autenticado no puede insertarse en `admins` |
| 3 | Entrar a `/admin` sin sesión | **Vulnerable** (modo demo en producción) | Corregida | Antes `auth.ts:14` devolvía un admin ficticio sin login en modo demo: en la demo de Vercel el panel estaba abierto (HTTP 200). Ahora redirige al login; cookie falsificada rechazada |
| 4 | API keys en el frontend | Protegida | Protegida | Compilación con llaves "canario": 0 apariciones en los 16 archivos JS del navegador |
| 5 | `.env` en GitHub | Protegida | Protegida | `.gitignore:34`; historial de git sin archivos `.env` ni patrones de llaves |
| 6 | Editar el precio antes de pagar | Protegida | Protegida | El formulario sólo envía fechas y huéspedes; el precio se recalcula en `bookings.ts:48` y el monto a cobrar sale de la base de datos (`mercadopago.ts:30`) |
| 7 | Falsificar webhooks de pago | **Parcial** | Corregida | Mercado Pago: el pago siempre se consultaba a la API (no falsificable), pero la firma era opcional. WhatsApp: **sin `WHATSAPP_APP_SECRET` aceptaba mensajes falsos** (`whatsapp/route.ts:35` antes). Ahora la firma es obligatoria |
| 8 | Mismo cupón 100 veces en paralelo | No aplica (no hay cupones) → variante **vulnerable** | Corregida | Variante real: el mismo webhook de pago en paralelo se contaba dos veces (`supabase.ts:260-284` + `bookings.ts:85` antes). Ahora `record_payment()` es atómico e idempotente |
| 9 | Fuerza bruta a códigos de 6 dígitos | No aplica → variante **vulnerable** | Corregida | No hay OTP. Variantes: código de reserva (40 bits, infactible) y **login del panel sin límite propio** (`admin/actions.ts:26` antes). Ahora 10 intentos/15 min por IP y 5 por cuenta |
| 10 | Inyección de prompts en el chatbot | No aplica | No aplica | El bot es una máquina de estados sin IA (`bot.ts:85`); el texto del usuario nunca se interpreta como instrucciones |
| 11 | Scripts maliciosos guardados (XSS) | **Vulnerable** | Corregida | `JSON.stringify` dentro de `<script type="application/ld+json">` no escapa `</script>` (`[slug]/page.tsx:144`, `page.tsx:213,267` antes). Reproducido: un script guardado en la descripción se ejecutaba en la página pública |
| 12 | Web shell disfrazada de foto | No aplica | No aplica | No hay subida de archivos; las fotos son ligas `https://` (`admin/actions.ts:159`). Vercel no ejecuta archivos subidos |
| 13 | Inyección SQL | Protegida | Protegida | supabase-js parametriza; RPC con parámetros tipados; sin SQL dinámico (`EXECUTE`) en funciones. Única interpolación (`supabase.ts:240`) usa un valor generado por el servidor |
| 14 | Ransomware / ejecutar código en el servidor | Protegida | Protegida | Sin `eval`, `child_process` ni ejecución de comandos; `npm audit` 0 vulnerabilidades; Vercel serverless con sistema de archivos de sólo lectura |
| 15 | Sin logs del servidor | **Vulnerable** | Corregida | Sólo había un `console.error`. Ahora logs JSON + `audit_log` + página Bitácora |

### Hallazgos adicionales (fuera de las 15 pruebas)

| Hallazgo | Riesgo | Estado |
| --- | --- | --- |
| Acaparamiento del calendario con reservas falsas sin pagar | Alto en producción | Corregido: rate limit por IP + máximo 2 apartados por teléfono |
| Optimizador de imágenes como proxy abierto (`hostname: "**"`) | Medio (abuso de ancho de banda) | Corregido: sólo hosts autorizados (responde 400 a otros) |
| Configuración a medias degradaba en silencio al modo demo | Alto | Corregido: falla cerrado |
| Pago aprobado por cualquier monto confirmaba la reserva | Bajo (requiere pago real) | Corregido: confirma sólo si lo pagado ≥ anticipo |
| Faltaban cabeceras de seguridad (clickjacking del panel) | Medio | Corregido |

## 5. Lista de verificación antes de producción

**Supabase**
- [ ] Authentication → Providers → Email: **desactivar "Allow new users to sign up"** (sólo invitaciones).
- [ ] Activar MFA (TOTP) para las cuentas de administrador.
- [ ] Contraseña de administrador ≥ 14 caracteres, única, en un gestor de contraseñas.
- [ ] Plan con respaldos diarios / recuperación a un punto en el tiempo.
- [ ] Revisar *Advisors → Security* (sin tablas sin RLS).

**Vercel**
- [ ] Secretos sólo como variables de entorno de Production / Preview (nunca en el código).
- [ ] `MERCADOPAGO_WEBHOOK_SECRET` y `WHATSAPP_APP_SECRET` definidos (sin ellos los webhooks responden 503).
- [ ] Log drain hacia un servicio externo con retención ≥ 90 días y alertas para `security.*`.
- [ ] Proteger los despliegues de Preview (Vercel Authentication) para que no queden públicos.
- [ ] Dominio propio con HTTPS.
- [ ] No definir `DEMO_ADMIN_PASSWORD` en producción real.

**GitHub**
- [ ] Repositorio privado; protección de la rama principal; 2FA obligatorio.
- [ ] Activar secret scanning y Dependabot.

**Mercado Pago / Meta**
- [ ] Credenciales de prueba en Preview; productivas sólo en Production.
- [ ] Token de WhatsApp de usuario del sistema con permisos mínimos.

## 6. Logs y retención

- Cada evento sale como una línea JSON (`level`, `event`, `at`, datos) en los logs de Vercel.
- Eventos de seguridad, pagos y acciones de administración se guardan además en `audit_log` y se ven en **Panel → Bitácora**.
- No se registran contraseñas, tokens ni datos de tarjeta. IPs y correos en eventos de seguridad se guardan como hash SHA-256.
- La retención de logs en Vercel es limitada; configurar un **log drain** (Axiom, Better Stack, Datadog…) para conservar al menos 90 días.

## 7. Respuesta a incidentes

1. **Contener**: rotar la llave comprometida (Supabase → Settings → API; Mercado Pago; Meta) y redesplegar.
2. **Investigar**: revisar `audit_log` (Bitácora) y el log drain por `security.*`, `admin.*` y `payment.*`.
3. **Corregir** la causa y agregar una prueba que la cubra.
4. **Notificar**: si hubo acceso a datos personales, avisar a los titulares según la LFPDPPP.
5. **Documentar** en este archivo.

## 8. Datos personales (México)

- Publicar **aviso de privacidad** (integral y simplificado) en el sitio y enlazarlo en el formulario de reserva.
- Recabar sólo lo necesario: nombre, WhatsApp y correo.
- Definir plazo de conservación (por ejemplo, 2 años tras la estancia) y un procedimiento de borrado (derechos ARCO).
- Los datos de tarjeta nunca pasan por nuestros sistemas (Mercado Pago Checkout Pro).

## 9. Pendientes de seguridad para fases siguientes

| Tema | Cuándo |
| --- | --- |
| Subida de fotos a Supabase Storage: validar tipo real (magic bytes), tamaño máximo, nombres aleatorios, bucket con política de sólo lectura pública | Al implementar la subida |
| Si el bot usa IA: sin herramientas con efectos secundarios, respuestas validadas, sin datos de otros clientes en el contexto, límite por número | Al implementar el bot con IA |
| CSP completa para scripts (nonces) | Endurecimiento posterior |
| Captcha invisible (Cloudflare Turnstile) en el formulario de reserva si aparecen bots | Si se detecta abuso en la Bitácora |
| Pruebas de penetración externas antes de campañas grandes | Antes de lanzar publicidad |
