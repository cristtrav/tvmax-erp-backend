/**
 * Estados del seguimiento de un rango de numeración a inutilizar ante SIFEN.
 * - DETECTADO: el escáner encontró el salto; aún no se comunicó.
 * - COMUNICADO: SIFEN aprobó el evento de inutilización.
 * - RECHAZADO: SIFEN rechazó el evento (ver observación); puede reintentarse.
 * - DESCARTADO: falso positivo o decisión del usuario; no se comunicará.
 */
export const ESTADO_INUTILIZACION = ['DETECTADO', 'COMUNICADO', 'RECHAZADO', 'DESCARTADO'] as const;
export type EstadoInutilizacionType = typeof ESTADO_INUTILIZACION[number];
