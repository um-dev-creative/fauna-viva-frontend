# Pantallas de pacientes (P-04, portal)

Consumen `fauna-viva-rest` módulo `personas` (contrato `personas.json`). Todo pasa por el BFF, que reenvía `/api/v1/*` con el `session-token` y el `X-Clinic-Id` de la clínica activa (ver `ARCHITECTURE.md`).

## Rutas (`/pacientes`, carga diferida)
| Ruta | Pantalla | Quién |
| --- | --- | --- |
| `/pacientes` | `PacienteListComponent` | todos los roles de la sección |
| `/pacientes/nuevo` | `PacienteFormComponent` (alta) | `roleGuard`: veterinario, técnico, recepción, administrador |
| `/pacientes/:id` | `PacienteDetailComponent` | todos los roles de la sección |
| `/pacientes/:id/editar` | `PacienteFormComponent` (corrección) | igual que el alta |

`app.routes.ts` sustituye «en construcción» solo para las secciones listadas en `IMPLEMENTED`; el menú y la guarda siguen saliendo de `nav.config.ts`.

```mermaid
flowchart LR
    L[Lista / búsqueda] -->|nombre| D[Ficha]
    L -->|Registrar| F[Formulario]
    F -->|201| D
    F -->|409 duplicados| C{¿Es otro animal?}
    C -->|sí: confirmarDuplicado| F
    C -->|no| D
    D -->|Corregir datos| F
```

## Vista por rol
`permisos.ts` define `STAFF`, `MAY_WRITE` y `CLINICAL`. Quien no tiene ningún rol de personal en la clínica activa (solo `APODERADO`) ve la **vista de apoderado**: la lista sale de `GET /me/pacientes` (todas sus clínicas) y la ficha de `GET /me/pacientes/{id}`; sin búsqueda, alertas, apoderados ni acciones. Ocultar es comodidad: **la autorización real es del backend** (RLS y roles por clínica).

## Llamadas (`PacientesService`)
| Acción | Llamada |
| --- | --- |
| Buscar | `GET /pacientes?q&chip&apoderado&estado` (solo se envían los filtros con texto) |
| Ficha | `GET /pacientes/{id}`, `GET /pacientes/{id}/apoderados`, `GET /especies`, `GET /catalogos/RAZA?especieId`, `GET /pacientes/{id}/foto` |
| Alta | `POST /pacientes` |
| Corregir / estado | `PATCH /pacientes/{id}` con `If-Match: "<version>"` |
| Alertas | `POST /pacientes/{id}/alertas`; `PATCH …/alertas/{alertaId}` (`activa:false`) con `If-Match` de la alerta |
| Foto | `POST /pacientes/{id}/foto {contentType}` → `PUT` directo a la URL firmada (con `fetch`, fuera de `/api/v1`: no pasa por los interceptores ni por el BFF) |

El `ETag` del backend es la versión entre comillas; el portal lo arma desde el campo `version` (`etagOf`).

## Reglas que el formulario valida (el backend las repite)
- Nombre y especie obligatorios; especie y apoderado no cambian después del alta.
- Chip: se le quitan espacios y guiones y debe tener 9–15 letras o dígitos.
- Fecha de nacimiento **o** edad estimada en meses, no ambas. Un `<input type=number>` vacío entrega `null` (no `''`): el formulario lo trata así, para no enviar una edad de 0.
- Solo se ofrecen especies y razas activas.

## Errores
Los `403`, `412`, `429` y `5xx` ya los explica el `errorInterceptor`. La pantalla muestra el `detail` del `problem+json` en los rechazos de negocio (`400`, `409`, `422`) o un texto genérico si no hay. El `409` de posible duplicado trae `duplicados[{id,nombre,estado}]`: se listan con enlace y el botón de confirmar reenvía con `confirmarDuplicado: true`.

## Fechas sin hora
`core/format` tiene `formatCalendarDate` y el pipe `fvDay` para fechas de calendario (`YYYY-MM-DD`, como el nacimiento). `fvDate` las leería como medianoche UTC y en Caracas mostraría el día anterior.

## Accesibilidad
Controles de al menos 44 px, etiquetas asociadas, errores en `role="alert"`, estados de carga en `role="status"`, tabla con `caption` y `scope`, confirmación en dos pasos del fallecimiento sin diálogos del navegador.

## Pruebas
`pacientes.service.spec.ts`, `paciente-util.spec.ts`, `paciente-list|detail|form.component.spec.ts` y las rutas en `app.routes.spec.ts`. Los textos de las pruebas son los reales de `es-VE.json` (importados), así que una clave que falte rompe la prueba.

## Pendiente
- Vincular y desvincular apoderados, y traspasar la titularidad (P-05), desde la ficha: hoy solo se listan.
- Fusión de pacientes provisionales (P-07).
- Paginación: el backend devuelve hasta 50 resultados.
- Verificación manual contra un backend real (las pruebas usan dobles del servicio).
