import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { Usuario } from '@database/entity/usuario.entity';
import { EventoAuditoriaUtil } from '@globalutil/evento-auditoria-util';
import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { detectarSaltosQuery, FiltroDeteccion, SaltoDetectado } from '../queries/detectar-saltos.query';
import { partirRango, Rango, restarRangos } from '../util/rangos.util';

/** Datos del talonario que se copian al registro de inutilización. */
export type DatosTalonario = Omit<SaltoDetectado, 'desde' | 'hasta'>;

@Injectable()
export class EscanearSaltosService {

    static readonly MOTIVO_POR_DEFECTO = 'Salto en la numeración por error del sistema de facturación';

    constructor(
        private datasource: DataSource
    ){}

    /**
     * Escanea los talonarios electrónicos, registra en estado DETECTADO los rangos de
     * numeración sin usar que aún no estén registrados y devuelve los nuevos registros.
     * @param idusuario usuario que ejecuta el escaneo; null si lo ejecuta la tarea programada.
     */
    async escanear(filtro: FiltroDeteccion, idusuario: number | null): Promise<DTEInutilizacion[]> {
        return this.datasource.transaction(async manager => {
            // Evita que dos escaneos simultáneos registren los mismos rangos
            await manager.query(`SELECT pg_advisory_xact_lock(hashtext('facturacion.dte_inutilizacion.escaneo'))`);

            const saltos = await detectarSaltosQuery(manager, filtro);
            if (saltos.length == 0) return [];

            // Rangos ya registrados (en cualquier estado) por talonario, para no duplicar
            const idtalonarios = [...new Set(saltos.map(s => s.idtalonario))];
            const existentes = await manager.find(DTEInutilizacion, {
                select: { idtalonario: true, nroDesde: true, nroHasta: true },
                where: { idtalonario: In(idtalonarios) }
            });
            const cubiertosPorTalonario = new Map<number, Rango[]>();
            for (const e of existentes) {
                const lista = cubiertosPorTalonario.get(e.idtalonario) ?? [];
                lista.push({ desde: e.nroDesde, hasta: e.nroHasta });
                cubiertosPorTalonario.set(e.idtalonario, lista);
            }

            const fechaHoraDeteccion = new Date();
            const nuevos: DTEInutilizacion[] = [];
            for (const salto of saltos) {
                const pendientes = restarRangos(salto, cubiertosPorTalonario.get(salto.idtalonario) ?? []);
                for (const pendiente of pendientes) {
                    nuevos.push(...await this.registrarRango(
                        manager, salto, pendiente, EscanearSaltosService.MOTIVO_POR_DEFECTO, idusuario, fechaHoraDeteccion
                    ));
                }
            }
            return nuevos;
        });
    }

    /**
     * Registra en estado DETECTADO un rango de un talonario, partido en bloques de como máximo
     * MAX_NUMEROS_POR_RANGO números. Debe ejecutarse dentro de una transacción.
     */
    async registrarRango(
        manager: EntityManager,
        talonario: DatosTalonario,
        rango: Rango,
        motivo: string,
        idusuario: number | null,
        fechaHoraDeteccion: Date = new Date()
    ): Promise<DTEInutilizacion[]> {
        const registros: DTEInutilizacion[] = [];
        for (const bloque of partirRango(rango, DTEInutilizacion.MAX_NUMEROS_POR_RANGO)) {
            const registro = manager.create(DTEInutilizacion, {
                idtalonario: talonario.idtalonario,
                tipoDocumento: talonario.tipoDocumento,
                nroTimbrado: talonario.nroTimbrado,
                codEstablecimiento: talonario.codEstablecimiento,
                codPuntoEmision: talonario.codPuntoEmision,
                nroDesde: bloque.desde,
                nroHasta: bloque.hasta,
                motivo,
                estado: 'DETECTADO',
                fechaHoraDeteccion,
                idusuarioDeteccion: idusuario
            });
            await manager.save(registro);
            await EventoAuditoriaUtil.registrar(
                manager,
                DTEInutilizacion.getEventoAuditoria(idusuario ?? Usuario.ID_USUARIO_SISTEMA, 'R', null, registro)
            );
            registros.push(registro);
        }
        return registros;
    }

}
