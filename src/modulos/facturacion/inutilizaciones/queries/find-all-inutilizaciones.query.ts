import { DTEInutilizacion } from "@database/entity/facturacion/dte-inutilizacion.entity";
import { ESTADO_INUTILIZACION } from "@database/types/facturacion/estado-inutilizacion.type";
import { Repository, SelectQueryBuilder } from "typeorm";
import { QueriesType } from "../types/queries-type";

const COLUMNAS_ORDENABLES: {[columna: string]: string} = {
    id: 'id',
    idtalonario: 'idtalonario',
    nrodesde: 'nroDesde',
    estado: 'estado',
    fechahoradeteccion: 'fechaHoraDeteccion',
    fechahoraenvio: 'fechaHoraEnvio'
};

export function findAllInutilizacionesQuery(
    repository: Repository<DTEInutilizacion>,
    queries: QueriesType
): SelectQueryBuilder<DTEInutilizacion>{
    const { estado, idtalonario, fechadesde, fechahasta, sort, offset, limit } = queries;
    const alias = 'inu';
    // xml se consulta aparte: puede ser pesado y no hace falta en el listado
    let query = repository.createQueryBuilder(alias)
        .select([
            `${alias}.id`, `${alias}.idtalonario`, `${alias}.tipoDocumento`, `${alias}.nroTimbrado`,
            `${alias}.codEstablecimiento`, `${alias}.codPuntoEmision`, `${alias}.nroDesde`, `${alias}.nroHasta`,
            `${alias}.motivo`, `${alias}.estado`, `${alias}.fechaHoraDeteccion`, `${alias}.idusuarioDeteccion`,
            `${alias}.ideventoSifen`, `${alias}.fechaHoraEnvio`, `${alias}.idusuarioEnvio`, `${alias}.observacion`
        ]);

    if(estado){
        const estados = (Array.isArray(estado) ? estado : [estado]).filter(e => ESTADO_INUTILIZACION.includes(e));
        if(estados.length > 0) query = query.andWhere(`${alias}.estado IN (:...estados)`, {estados});
    }
    if(idtalonario) query = query.andWhere(`${alias}.idtalonario = :idtalonario`, {idtalonario});
    if(fechadesde) query = query.andWhere(`${alias}.fechaHoraDeteccion >= :fechadesde`, {fechadesde});
    if(fechahasta) query = query.andWhere(`${alias}.fechaHoraDeteccion < (CAST(:fechahasta AS date) + 1)`, {fechahasta});
    if(limit) query = query.take(limit);
    if(offset) query = query.skip(offset);

    const sortOrder: 'ASC' | 'DESC' = sort?.charAt(0) == '-' ? 'DESC' : 'ASC';
    const sortColumn = COLUMNAS_ORDENABLES[sort?.substring(1)];
    if(sortColumn) query = query.orderBy(`${alias}.${sortColumn}`, sortOrder);
    else query = query.orderBy(`${alias}.idtalonario`, 'ASC').addOrderBy(`${alias}.nroDesde`, 'ASC');
    return query;
}
