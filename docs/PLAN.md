# Smart Rent — Plan de implementación

Guía para llevar la demo a producción con el cliente. Cada fase tiene entregables y **criterios de aceptación**: no se avanza a la siguiente sin cumplirlos. Marca las casillas conforme se completen.

Leyenda de responsable: **D** = desarrollo · **C** = cliente · **D+C** = ambos.

---

## Fase 0 — Base y seguridad ✅ (completada)

- [x] Sitio público con animaciones, catálogo, detalle, calendario y cotizador
- [x] Motor de reservas con apartado y anticipo; sin reservas dobles (restricción SQL)
- [x] Integraciones Mercado Pago y WhatsApp (código listo, sin credenciales)
- [x] Panel: resumen, reservas, cabañas, temporadas, bloqueos, WhatsApp, bitácora
- [x] Auditoría de seguridad de 15 pruebas + correcciones ([SEGURIDAD.md](./SEGURIDAD.md))
- [x] 44 pruebas automáticas (incluye SQL real con RLS)

**Aceptación:** `npm run lint && npm run typecheck && npm test && npm run build` sin errores.

---

## Fase 1 — Información y cuentas del cliente (semana 1)

| Tarea | Resp. |
| --- | --- |
| Datos reales de cada cabaña: nombre, ubicación, capacidad, recámaras, amenidades, reglas, horarios | C |
| Precios: base, fin de semana, persona extra, limpieza, noches mínimas, temporadas del año | C |
| Fotos profesionales (mínimo 8 por cabaña, horizontales, ≥ 2000 px) | C |
| Política de cancelación y porcentaje de anticipo | C |
| Aviso de privacidad (abogado o plantilla revisada) | C |
| Dominio (`.mx` o `.com.mx`) | D+C |
| Cuentas a nombre del cliente: GitHub (organización), Vercel, Supabase, Mercado Pago, Meta Business | C (D asiste) |

**Aceptación:** toda la información recibida; cuentas creadas con 2FA y con el desarrollador como colaborador (no como dueño).

---

## Fase 2 — Infraestructura de producción (semana 2)

- [ ] Proyectos Supabase: `staging` y `produccion` (región más cercana disponible) — D
- [ ] Aplicar migraciones con Supabase CLI (`supabase db push`) en ambos — D
- [ ] Desactivar registro público en Auth; crear usuario admin del cliente con MFA; insertarlo en `admins` — D+C
- [ ] Vercel: proyecto ligado a GitHub; variables de entorno de Preview (staging) y Production — D
- [ ] Proteger despliegues Preview (Vercel Authentication) — D
- [ ] Dominio y HTTPS; `NEXT_PUBLIC_SITE_URL` con el dominio final — D
- [ ] Log drain con retención ≥ 90 días y alerta por eventos `security.*` — D
- [ ] CI en GitHub Actions: lint, typecheck, test, build en cada PR — D

**Aceptación:**
- El aviso de "Modo demo" ya no aparece.
- `/admin` sin sesión redirige al login; con sesión de un usuario que no está en `admins` tampoco entra.
- Supabase Advisors → Security sin alertas.

---

## Fase 3 — Contenido real y fotos (semana 2–3)

- [ ] Subida de fotos desde el panel a Supabase Storage (bucket público de sólo lectura; validar tipo real y tamaño ≤ 8 MB; renombrar con UUID; convertir a WebP) — D
- [ ] Cargar cabañas, precios y temporadas reales — D+C
- [ ] Sustituir reseñas y cifras de ejemplo de la portada por reales (o retirarlas) — D+C
- [ ] Páginas: aviso de privacidad, términos y política de cancelación; casilla de aceptación en el formulario — D
- [ ] SEO: título y descripción por cabaña, imagen para compartir en redes (Open Graph), alta en Google Search Console y Google Business Profile — D+C

**Aceptación:** el cliente revisa y aprueba todas las páginas en staging desde su celular.

---

## Fase 4 — Pagos con Mercado Pago (semana 3)

- [ ] Credenciales de prueba en staging; webhook `…/api/webhooks/mercadopago` con clave secreta — D
- [ ] Probar: tarjeta aprobada, tarjeta rechazada, OXXO pendiente → pagado, SPEI, pago duplicado (webhook repetido) — D
- [ ] Probar apartado vencido: pago que llega tarde con fechas ya ocupadas → la reserva se marca "requiere atención" — D
- [ ] Credenciales productivas sólo en Production; un pago real de $10 y reembolso — D+C

**Aceptación:** en todas las pruebas, el estado de la reserva y "Pagado" coinciden con Mercado Pago; la Bitácora registra cada pago.

---

## Fase 5 — WhatsApp (semana 3–4)

- [ ] Meta Business verificado; número dedicado del negocio — C
- [ ] App de Meta, token de usuario del sistema, webhook con verify token y App Secret — D
- [ ] Plantillas aprobadas: confirmación de reserva, recordatorio un día antes, solicitud de reseña después de la estancia — D+C
- [ ] Enviar confirmación por plantilla al confirmar el pago; avisos al encargado — D
- [ ] Pruebas con 3 personas reales recorriendo el bot completo — D+C

**Aceptación:** el bot cotiza correctamente fechas libres y ocupadas; "asesor" pausa el bot y avisa al encargado; mensajes sin firma se rechazan.

---

## Fase 6 — Operación del negocio (semana 4)

- [ ] Sincronización iCal con Airbnb/Booking (importar sus reservas como bloqueos; exportar las nuestras) — D
- [ ] Correos de confirmación (Resend u otro) con instrucciones de llegada — D
- [ ] Capacitación del panel (1 h, grabada) y guía rápida en PDF — D
- [ ] Métricas: Google Analytics 4 y píxel de Meta con consentimiento — D

**Aceptación:** el cliente opera una semana real (crear bloqueos, registrar pagos manuales, confirmar y completar reservas) sin ayuda.

---

## Fase 7 — Lanzamiento y garantía (semana 5)

- [ ] Revisión final de [SEGURIDAD.md §5](./SEGURIDAD.md#5-lista-de-verificación-antes-de-producción) punto por punto — D
- [ ] Prueba de carga ligera y revisión de Lighthouse (≥ 90 en móvil) — D
- [ ] Respaldo inicial y prueba de restauración en staging — D
- [ ] Publicación; monitoreo diario de la Bitácora la primera semana — D
- [ ] Periodo de garantía (30 días) para corrección de errores — D

**Aceptación:** primera reserva real pagada y confirmada de punta a punta.

---

## Después del lanzamiento (mantenimiento mensual)

- Actualizar dependencias (Dependabot) y revisar `npm audit`.
- Revisar la Bitácora por eventos `security.*`.
- Rotar llaves cada 6–12 meses o de inmediato ante cualquier sospecha.
- Mejoras opcionales: bot con IA (con los controles de SEGURIDAD.md §9), cupones con uso único atómico en SQL, programa de clientes frecuentes, varias monedas o idiomas.

## Riesgos del proyecto

| Riesgo | Mitigación |
| --- | --- |
| Verificación de Meta Business tarda semanas | Iniciarla en la Fase 1 |
| Fotos de baja calidad reducen conversión | Sesión profesional antes de la Fase 3 |
| Doble reserva con Airbnb mientras no haya iCal | Bloquear manualmente en el panel hasta la Fase 6 |
| Cambios de precios de terceros (Vercel, Supabase, Meta) | Revisar costos al cotizar; planes gratuitos al inicio |
