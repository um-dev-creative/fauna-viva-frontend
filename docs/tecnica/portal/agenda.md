# Agenda del portal (`/agenda`)

Pantallas de la agenda y de las citas. Consumen el contrato de `fauna-viva-rest` a través del BFF; las reglas (horarios libres, plazos, transiciones) las decide la API, el portal solo las muestra.

## Rutas

| Ruta | Componente | Quién |
|---|---|---|
| `/agenda` | `AgendaComponent` | Personal: día o semana, con filtros por sede y profesional. Apoderado: sus próximas citas. |
| `/agenda/nueva` | `CitaBookingComponent` | Personal (cualquier paciente) y apoderado (sus pacientes de esta clínica). |
| `/agenda/:id` | `CitaDetailComponent` | Acciones según estado y rol, historial, archivo `.ics`. |

`app.routes.ts` registra la sección en el mapa `IMPLEMENTED`; las demás secciones siguen mostrando «próximamente».

## Llamadas a la API

| Pantalla | Endpoint |
|---|---|
| Agenda (personal) | `GET /calendario?desde&hasta&sedeId&profesional` |
| Agenda (apoderado) | `GET /me/citas`, `GET /me/pacientes` |
| Horarios libres | `GET /disponibilidad?sedeId&servicioId&profesional&desde&hasta` |
| Reservar | `POST /citas` con `Idempotency-Key` |
| Reglas de la clínica | `GET /citas/reglas` |
| Acciones | `POST /citas/{id}/confirmar\|llegada\|iniciar\|atender\|inasistencia\|cancelar\|reprogramar` con `If-Match: "<version>"` |
| Historial | `GET /citas/{id}/historial` (solo personal) |
| Calendario personal | `GET /citas/{id}/ics` (se descarga como Blob porque un enlace no puede llevar `X-Clinic-Id`) |
| Nombres | `GET /servicios`, `GET /personal`, `GET /pacientes/{id}` |

## Decisiones

- **Zona horaria**: el día se calcula en America/Caracas (`agenda-time.ts`); `desde`/`hasta` se envían como instantes UTC del inicio y fin de ese día.
- **Respuestas viejas**: la agenda y el selector de horarios descartan una respuesta que llega después de otra más nueva.
- **Idempotencia**: la clave de la reserva se conserva si el reintento es por red caída (`status 0`) y se renueva tras un rechazo o al elegir otro horario.
- **Concurrencia**: cada cambio envía la versión leída (`If-Match`); un `412` lo explica el interceptor de errores.
- **Roles**: personal = veterinario, técnico, recepción, administrador. «No asistió» solo recepción/administrador; «Terminar atención» solo veterinario/administrador; confirmar, cancelar y reprogramar también el apoderado. La API repite todas las reglas.

```mermaid
stateDiagram-v2
  [*] --> SOLICITADA
  SOLICITADA --> CONFIRMADA: confirmar
  SOLICITADA --> CANCELADA: cancelar
  CONFIRMADA --> CANCELADA: cancelar
  CONFIRMADA --> EN_SALA_ESPERA: llegada
  CONFIRMADA --> INASISTENCIA: inasistencia
  EN_SALA_ESPERA --> EN_ATENCION: iniciar
  EN_ATENCION --> ATENDIDA: atender
```

## Pendiente (no definido en los documentos disponibles)

- Vista con FullCalendar y arrastrar para reprogramar: la vista actual es una lista por día o semana, sin dependencias nuevas.
- Reservas recurrentes, lista de espera y recursos (no hay contrato en la API).
