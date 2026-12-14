import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { findAllInutilizacionesQuery } from '../queries/find-all-inutilizaciones.query';
import { QueriesType } from '../types/queries-type';

export type ResumenTalonarioInutilizacion = {
    idtalonario: number;
    tipoDocumento: string;
    nroTimbrado: number;
    codEstablecimiento: number;
    codPuntoEmision: number;
    rangosPendientes: number;
    numerosPendientes: number;
    rangosTotal: number;
};

@Injectable()
export class FindAllInutilizacionesService {

    constructor(
        @InjectRepository(DTEInutilizacion)
        private inutilizacionRepo: Repository<DTEInutilizacion>
    ){}

    findAll(queries: QueriesType): Promise<DTEInutilizacion[]>{
        return findAllInutilizacionesQuery(this.inutilizacionRepo, queries).getMany();
    }

    count(queries: QueriesType): Promise<number>{
        const { offset, limit, sort, ...filtros } = queries;
        return findAllInutilizacionesQuery(this.inutilizacionRepo, filtros).getCount();
    }

    /**
     * Talonarios que tienen rangos registrados, con la cantidad de rangos y números pendientes
     * (DETECTADO o RECHAZADO). Sirve para el filtro y el resumen de la pantalla sin requerir
     * el permiso de consulta de talonarios.
     */
    async resumenPorTalonario(): Promise<ResumenTalonarioInutilizacion[]>{
        const rows: any[] = await this.inutilizacionRepo.query(`
            SELECT idtalonario,
                   tipo_documento AS "tipoDocumento",
                   nro_timbrado AS "nroTimbrado",
                   cod_establecimiento AS "codEstablecimiento",
                   cod_punto_emision AS "codPuntoEmision",
                   COUNT(*) FILTER (WHERE estado IN ('DETECTADO', 'RECHAZADO')) AS "rangosPendientes",
                   COALESCE(SUM(nro_hasta - nro_desde + 1) FILTER (WHERE estado IN ('DETECTADO', 'RECHAZADO')), 0) AS "numerosPendientes",
                   COUNT(*) AS "rangosTotal"
            FROM facturacion.dte_inutilizacion
            GROUP BY idtalonario, tipo_documento, nro_timbrado, cod_establecimiento, cod_punto_emision
            ORDER BY cod_establecimiento, cod_punto_emision, tipo_documento, nro_timbrado
        `);
        return rows.map(r => ({
            ...r,
            idtalonario: Number(r.idtalonario),
            nroTimbrado: Number(r.nroTimbrado),
            codEstablecimiento: Number(r.codEstablecimiento),
            codPuntoEmision: Number(r.codPuntoEmision),
            rangosPendientes: Number(r.rangosPendientes),
            numerosPendientes: Number(r.numerosPendientes),
            rangosTotal: Number(r.rangosTotal)
        }));
    }

    findOne(id: number): Promise<DTEInutilizacion>{
        return findAllInutilizacionesQuery(this.inutilizacionRepo, {})
            .andWhere('inu.id = :id', {id})
            .getOneOrFail();
    }
}
