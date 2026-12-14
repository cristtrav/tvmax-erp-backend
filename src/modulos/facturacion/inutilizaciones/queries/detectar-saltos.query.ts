import { EstadoDocumentoSifen } from "@database/entity/facturacion/estado-documento-sifen.entity";
import { TipoDocumentoType } from "@database/types/facturacion/tipo-documento.type";
import { EntityManager } from "typeorm";

export type SaltoDetectado = {
    idtalonario: number;
    tipoDocumento: TipoDocumentoType;
    nroTimbrado: number;
    codEstablecimiento: number;
    codPuntoEmision: number;
    desde: number;
    hasta: number;
};

export type FiltroDeteccion = {
    idtalonario?: number;
    soloActivos?: boolean;
};

/**
 * Estados de DTE que indican que el número fue aprobado por SIFEN (no se puede inutilizar).
 * CANCELADO implica que antes fue aprobado.
 */
export const ESTADOS_APROBADOS = [
    EstadoDocumentoSifen.APROBADO,
    EstadoDocumentoSifen.APROBADO_CON_OBS,
    EstadoDocumentoSifen.CANCELADO
];

/**
 * Busca los números sin usar entre nro_inicio y ultimo_nro_usado de los talonarios
 * electrónicos (FAC y NCR) y los agrupa en rangos consecutivos.
 *
 * Un número se considera usado si tiene una venta / nota de crédito no eliminada,
 * o una eliminada cuyo DTE fue aprobado por SIFEN. Una venta eliminada cuyo DTE
 * no fue aprobado (rechazado o no enviado) cuenta como salto.
 */
export async function detectarSaltosQuery(manager: EntityManager, filtro: FiltroDeteccion): Promise<SaltoDetectado[]> {
    const params: any[] = [ESTADOS_APROBADOS];
    let filtroTalonario = '';
    if (filtro.idtalonario != null) {
        params.push(filtro.idtalonario);
        filtroTalonario += ` AND t.id = $${params.length}`;
    }
    if (filtro.soloActivos) filtroTalonario += ` AND t.activo`;

    const rows: any[] = await manager.query(`
        WITH talon AS (
            SELECT t.id, t.tipo_documento, t.nro_timbrado, t.cod_establecimiento, t.cod_punto_emision,
                   t.nro_inicio, t.ultimo_nro_usado
            FROM facturacion.talonario t
            JOIN facturacion.timbrado tb ON tb.nro_timbrado = t.nro_timbrado
            WHERE tb.electronico
              AND NOT t.eliminado
              AND t.ultimo_nro_usado IS NOT NULL
              AND t.tipo_documento IN ('FAC', 'NCR')
              ${filtroTalonario}
        ), usados AS (
            SELECT v.idtalonario, v.nro_factura AS nro
            FROM public.venta v
            LEFT JOIN facturacion.dte d ON d.id = v.iddte
            WHERE v.idtalonario IN (SELECT id FROM talon WHERE tipo_documento = 'FAC')
              AND (NOT v.eliminado OR d.idestado_documento_sifen = ANY($1))
            UNION
            SELECT n.idtalonario, n.nro_nota AS nro
            FROM facturacion.nota_credito n
            LEFT JOIN facturacion.dte d ON d.id = n.iddte
            WHERE n.idtalonario IN (SELECT id FROM talon WHERE tipo_documento = 'NCR')
              AND (NOT n.eliminado OR d.idestado_documento_sifen = ANY($1))
        ), faltantes AS (
            SELECT t.id AS idtalonario, gs.nro
            FROM talon t
            CROSS JOIN LATERAL generate_series(t.nro_inicio, t.ultimo_nro_usado) gs(nro)
            LEFT JOIN usados u ON u.idtalonario = t.id AND u.nro = gs.nro
            WHERE u.nro IS NULL
        ), grupos AS (
            SELECT idtalonario, nro, nro - ROW_NUMBER() OVER (PARTITION BY idtalonario ORDER BY nro) AS grp
            FROM faltantes
        )
        SELECT g.idtalonario,
               t.tipo_documento AS "tipoDocumento",
               t.nro_timbrado AS "nroTimbrado",
               t.cod_establecimiento AS "codEstablecimiento",
               t.cod_punto_emision AS "codPuntoEmision",
               MIN(g.nro) AS desde,
               MAX(g.nro) AS hasta
        FROM grupos g
        JOIN talon t ON t.id = g.idtalonario
        GROUP BY g.idtalonario, g.grp, t.tipo_documento, t.nro_timbrado, t.cod_establecimiento, t.cod_punto_emision
        ORDER BY g.idtalonario, desde
    `, params);

    return rows.map(r => ({
        idtalonario: Number(r.idtalonario),
        tipoDocumento: r.tipoDocumento,
        nroTimbrado: Number(r.nroTimbrado),
        codEstablecimiento: Number(r.codEstablecimiento),
        codPuntoEmision: Number(r.codPuntoEmision),
        desde: Number(r.desde),
        hasta: Number(r.hasta),
    }));
}

/**
 * Devuelve los números del rango que están usados (con el mismo criterio que la detección).
 * Se usa para volver a verificar un rango justo antes de comunicarlo a SIFEN.
 */
export async function numerosUsadosEnRangoQuery(
    manager: EntityManager,
    idtalonario: number,
    tipoDocumento: TipoDocumentoType,
    desde: number,
    hasta: number
): Promise<number[]> {
    const sql = tipoDocumento == 'NCR'
        ? `SELECT DISTINCT n.nro_nota AS nro
           FROM facturacion.nota_credito n
           LEFT JOIN facturacion.dte d ON d.id = n.iddte
           WHERE n.idtalonario = $2 AND n.nro_nota BETWEEN $3 AND $4
             AND (NOT n.eliminado OR d.idestado_documento_sifen = ANY($1))
           ORDER BY 1`
        : `SELECT DISTINCT v.nro_factura AS nro
           FROM public.venta v
           LEFT JOIN facturacion.dte d ON d.id = v.iddte
           WHERE v.idtalonario = $2 AND v.nro_factura BETWEEN $3 AND $4
             AND (NOT v.eliminado OR d.idestado_documento_sifen = ANY($1))
           ORDER BY 1`;
    const rows: any[] = await manager.query(sql, [ESTADOS_APROBADOS, idtalonario, desde, hasta]);
    return rows.map(r => Number(r.nro));
}
