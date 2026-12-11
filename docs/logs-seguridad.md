# Logs de seguridad

Registro de errores de autenticación y autorización en `logs.evento_seguridad`
(vista `logs.vw_evento_seguridad`). Pantalla: menú **Extras › Logs de seguridad**
(funcionalidades 1500 acceso / 1501 consultar, módulo 47).

## Qué se registra

| Tipo | Dónde | Severidad |
|---|---|---|
| `LOGIN_USUARIO_INEXISTENTE` / `LOGIN_USUARIO_SIN_ACCESO` / `LOGIN_PASSWORD_INCORRECTO` | `SesionService.login` | ADVERTENCIA |
| `ACCESS_TOKEN_AUSENTE` | `LoginGuard` | ADVERTENCIA |
| `ACCESS_TOKEN_EXPIRADO` | `LoginGuard` | INFO |
| `ACCESS_TOKEN_INVALIDO` | `LoginGuard` | CRITICO |
| `REFRESH_TOKEN_EXPIRADO` | `SesionService.refresh` | INFO |
| `REFRESH_TOKEN_INVALIDO` / `REFRESH_TOKEN_REVOCADO` | `SesionService.refresh` | CRITICO |
| `ACCESO_DENEGADO` | `AllowedInGuard`, `PropioUsuarioGuard` | ADVERTENCIA |

- `usuario_verificado = false` indica que el usuario se tomó de un token sin firma válida
  o de un login fallido: no hay certeza de que haya sido él.
- Las respuestas siguen siendo 403 (compatibilidad con el frontend) e incluyen `codigo` con el tipo.
- El registro no bloquea el request: si falla el insert, solo se escribe en el log del servidor.
- Para agregar un tipo: `src/global/auth/seguridad/tipo-evento-seguridad.ts` (backend) y
  `src/app/modules/logs-seguridad/etiquetas-eventos-seguridad.ts` (frontend).

## Variables de entorno

| Variable | Por defecto | Uso |
|---|---|---|
| `TRUST_PROXY` | (sin definir) | Si el backend está detrás de un proxy inverso, para registrar la IP real del cliente. `true`, cantidad de saltos (`1`) o lista de IPs/subredes (`loopback, 10.0.0.0/8`). |
| `LOG_SEGURIDAD_RETENCION_DIAS` | `180` | Días que se conservan los eventos. |
| `LOG_SEGURIDAD_PURGA_CRON` | `0 30 3 * * *` | Cuándo corre la purga. |
| `LOG_SEGURIDAD_PURGA_DISABLED` | — | `TRUE` para desactivar la purga. |

## Notas

- Las carpetas de código se llaman `logs-seguridad` (no `logs`) porque `.gitignore` ignora `logs`.
- Para excluir estos datos de un respaldo: `pg_dump --exclude-table-data='logs.*'`.
