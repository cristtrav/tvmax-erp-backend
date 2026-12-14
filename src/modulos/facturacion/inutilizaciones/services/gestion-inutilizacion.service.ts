import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { EstadoInutilizacionType } from '@database/types/facturacion/estado-inutilizacion.type';
import { EventoAuditoriaUtil } from '@globalutil/evento-auditoria-util';
import { SifenApiUtilService } from '@modulos/sifen/sifen-utils/services/sifen/sifen-api-util.service';
import { SifenEventosUtilService } from '@modulos/sifen/sifen-utils/services/sifen/sifen-eventos-util.service';
import { SifenUtilService } from '@modulos/sifen/sifen-utils/services/sifen/sifen-util.service';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { existsSync } from 'fs';
import { DataSource, EntityManager } from 'typeorm';
import { numerosUsadosEnRangoQuery } from '../queries/detectar-saltos.query';
import { Rango, restarRangos } from '../util/rangos.util';
import { EscanearSaltosService } from './escanear-saltos.service';

export type ResultadoComunicacion = {
    /** Registro actualizado (COMUNICADO, RECHAZADO, DESCARTADO o sin cambio de estado si falló la conexión). */
    inutilizacion: DTEInutilizacion;
    /** true si SIFEN aprobó el evento. */
    aprobado: boolean;
    /** Mensaje para mostrar al usuario. */
    mensaje: string;
    /** Rangos registrados en reemplazo, cuando el rango tenía números usados y se descartó. */
    nuevos: DTEInutilizacion[];
};

/** Estados desde los que se puede editar, comunicar o descartar. */
const ESTADOS_PENDIENTES: EstadoInutilizacionType[] = ['DETECTADO', 'RECHAZADO'];

@Injectable()
export class GestionInutilizacionService {

    constructor(
        private datasource: DataSource,
        private escanearSaltosSrv: EscanearSaltosService,
        private sifenUtilSrv: SifenUtilService,
        private sifenEventosUtilSrv: SifenEventosUtilService,
        private sifenApiUtilSrv: SifenApiUtilService
    ){}

    /**
     * Genera, firma y envía a SIFEN el evento de inutilización del rango.
     * Antes vuelve a verificar que ningún número del rango se haya usado: si alguno se usó,
     * descarta el registro, registra los números libres como rangos nuevos y no envía nada.
     */
    async comunicar(id: number, idusuario: number): Promise<ResultadoComunicacion> {
        if (this.sifenUtilSrv.isDisabled()) throw new HttpException({
            message: 'La comunicación con SIFEN está desactivada (SIFEN_DISABLED)'
        }, HttpStatus.BAD_REQUEST);

        if (!this.certificadoDisponible()) throw new HttpException({
            message: 'No se encuentra el certificado digital. No se envía a SIFEN'
        }, HttpStatus.BAD_REQUEST);

        return this.datasource.transaction(async manager => {
            const inutilizacion = await this.findPendienteParaActualizar(manager, id);
            const anterior = { ...inutilizacion };

            const usados = await numerosUsadosEnRangoQuery(
                manager, inutilizacion.idtalonario, inutilizacion.tipoDocumento, inutilizacion.nroDesde, inutilizacion.nroHasta
            );
            if (usados.length > 0) return this.reemplazarRangoConUsados(manager, inutilizacion, anterior, usados, idusuario);

            const [{ idevento }] = await manager.query(`SELECT NEXTVAL('facturacion.seq_id_evento_sifen') AS idevento`);
            let xml: string;
            try {
                xml = await this.sifenEventosUtilSrv.getInutilizacion(Number(idevento), inutilizacion);
            } catch (e) {
                throw new HttpException({
                    message: `No se pudo generar el evento de inutilización: ${this.mensajeError(e)}`
                }, HttpStatus.BAD_REQUEST);
            }
            const xmlFirmado = await this.sifenEventosUtilSrv.getEventoFirmado(xml);

            inutilizacion.ideventoSifen = `${idevento}`;
            inutilizacion.xml = xmlFirmado ?? xml;
            inutilizacion.fechaHoraEnvio = new Date();
            inutilizacion.idusuarioEnvio = idusuario;

            let aprobado = false;
            let mensaje: string;
            try {
                const respuesta = await this.sifenApiUtilSrv.enviarInutilizacion(inutilizacion);
                aprobado = respuesta.aprobado;
                inutilizacion.estado = aprobado ? 'COMUNICADO' : 'RECHAZADO';
                inutilizacion.observacion = respuesta.resumen;
                mensaje = respuesta.resumen;
            } catch (e) {
                // No se sabe si SIFEN lo procesó: se deja el estado como estaba para reintentar
                console.error(`Inutilización ${id}: error al comunicar con SIFEN`, e);
                inutilizacion.observacion = `Error al comunicar con SIFEN: ${this.mensajeError(e)}`;
                mensaje = inutilizacion.observacion;
            }

            await manager.save(inutilizacion);
            await EventoAuditoriaUtil.registrar(manager, DTEInutilizacion.getEventoAuditoria(idusuario, 'M', anterior, inutilizacion));
            return { inutilizacion, aprobado, mensaje, nuevos: [] };
        });
    }

    async editarMotivo(id: number, motivo: string, idusuario: number): Promise<DTEInutilizacion> {
        const motivoLimpio = `${motivo ?? ''}`.trim();
        if (motivoLimpio.length < 5 || motivoLimpio.length > DTEInutilizacion.MAX_LONGITUD_MOTIVO) throw new HttpException({
            message: `El motivo debe tener entre 5 y ${DTEInutilizacion.MAX_LONGITUD_MOTIVO} caracteres`
        }, HttpStatus.BAD_REQUEST);

        return this.datasource.transaction(async manager => {
            const inutilizacion = await this.findPendienteParaActualizar(manager, id);
            const anterior = { ...inutilizacion };
            inutilizacion.motivo = motivoLimpio;
            await manager.save(inutilizacion);
            await EventoAuditoriaUtil.registrar(manager, DTEInutilizacion.getEventoAuditoria(idusuario, 'M', anterior, inutilizacion));
            return inutilizacion;
        });
    }

    async descartar(id: number, observacion: string, idusuario: number): Promise<DTEInutilizacion> {
        const observacionLimpia = `${observacion ?? ''}`.trim();
        if (observacionLimpia.length < 5) throw new HttpException({
            message: 'Indique el motivo del descarte (al menos 5 caracteres)'
        }, HttpStatus.BAD_REQUEST);

        return this.datasource.transaction(async manager => {
            const inutilizacion = await this.findPendienteParaActualizar(manager, id);
            const anterior = { ...inutilizacion };
            inutilizacion.estado = 'DESCARTADO';
            inutilizacion.observacion = observacionLimpia;
            await manager.save(inutilizacion);
            await EventoAuditoriaUtil.registrar(manager, DTEInutilizacion.getEventoAuditoria(idusuario, 'M', anterior, inutilizacion));
            return inutilizacion;
        });
    }

    async getXml(id: number): Promise<string> {
        const inutilizacion = await this.datasource.getRepository(DTEInutilizacion).findOne({
            select: { id: true, xml: true },
            where: { id }
        });
        if (!inutilizacion) throw this.noEncontrado(id);
        if (!inutilizacion.xml) throw new HttpException({
            message: 'El rango todavía no fue comunicado a SIFEN: no tiene XML'
        }, HttpStatus.NOT_FOUND);
        return inutilizacion.xml;
    }

    /**
     * El rango tenía números usados: se descarta y los números libres se registran como rangos nuevos
     * (con el mismo motivo) para que el usuario los revise y comunique.
     */
    private async reemplazarRangoConUsados(
        manager: EntityManager,
        inutilizacion: DTEInutilizacion,
        anterior: DTEInutilizacion,
        usados: number[],
        idusuario: number
    ): Promise<ResultadoComunicacion> {
        const listaUsados = usados.length > 10 ? `${usados.slice(0, 10).join(', ')}… (${usados.length} en total)` : usados.join(', ');
        inutilizacion.estado = 'DESCARTADO';
        inutilizacion.observacion = `No se comunicó: los números ${listaUsados} ya fueron utilizados`;
        await manager.save(inutilizacion);
        await EventoAuditoriaUtil.registrar(manager, DTEInutilizacion.getEventoAuditoria(idusuario, 'M', anterior, inutilizacion));

        const usadosComoRangos: Rango[] = usados.map(nro => ({ desde: nro, hasta: nro }));
        const libres = restarRangos({ desde: inutilizacion.nroDesde, hasta: inutilizacion.nroHasta }, usadosComoRangos);
        const nuevos: DTEInutilizacion[] = [];
        for (const libre of libres) {
            nuevos.push(...await this.escanearSaltosSrv.registrarRango(manager, inutilizacion, libre, inutilizacion.motivo, idusuario));
        }

        return {
            inutilizacion,
            aprobado: false,
            mensaje: `${inutilizacion.observacion}. Se descartó el rango` +
                (nuevos.length > 0 ? ` y se registraron ${nuevos.length} rango(s) nuevo(s) con los números libres para revisar.` : '.'),
            nuevos
        };
    }

    /** Obtiene el registro bloqueándolo hasta el fin de la transacción y valida que esté pendiente. */
    private async findPendienteParaActualizar(manager: EntityManager, id: number): Promise<DTEInutilizacion> {
        const inutilizacion = await manager.findOne(DTEInutilizacion, {
            where: { id },
            lock: { mode: 'pessimistic_write' }
        });
        if (!inutilizacion) throw this.noEncontrado(id);
        if (!ESTADOS_PENDIENTES.includes(inutilizacion.estado)) throw new HttpException({
            message: `El rango está en estado ${inutilizacion.estado}: no se puede modificar`
        }, HttpStatus.BAD_REQUEST);
        return inutilizacion;
    }

    private certificadoDisponible(): boolean {
        return this.sifenUtilSrv.certDataExists() && existsSync(this.sifenUtilSrv.getCertData().certFullPath);
    }

    private noEncontrado(id: number): HttpException {
        return new HttpException({ message: `No se encuentra el rango de inutilización ${id}` }, HttpStatus.NOT_FOUND);
    }

    private mensajeError(e: any): string {
        return `${e?.message ?? e}`;
    }

}
