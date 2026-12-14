import { EstadoDocumentoSifen } from '@database/entity/facturacion/estado-documento-sifen.entity';
import { DTE } from '@database/entity/facturacion/dte.entity';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import setApi from 'facturacionelectronicapy-setapi';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { DTECancelacion } from '@database/entity/facturacion/dte-cancelacion.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Lote } from '@database/entity/facturacion/lote.entity';
import { Usuario } from '@database/entity/usuario.entity';
import { ConsultaLoteMessageService } from '@modulos/sifen/sifen-utils/services/consultas/consulta-lote-message.service';
import { DetalleLote } from '@database/entity/facturacion/lote-detalle.entity';
import { ConsultaDTEResponse } from '@modulos/sifen/sifen-utils/interfaces/consultas/consulta-dte-response.interface';
import { ConsultaDTEMessageService } from '@modulos/sifen/sifen-utils/services/consultas/consulta-dte-message.service';
import { SifenUtilService } from './sifen-util.service';
import { ResultadoProcesamientoLoteType } from '../../types/lotes/resultado-procesamiento-lote.type';
import { DteXmlStorageService } from '../dte/dte-xml-storage.service';
import { EventoAuditoriaUtil } from '@globalutil/evento-auditoria-util';
import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';

@Injectable()
export class SifenApiUtilService {

    constructor(
        private dteXmlStorageSrv: DteXmlStorageService,
        private sifenUtilSrv: SifenUtilService,
        private sifenLoteMessageSrv: ConsultaLoteMessageService,
        private sifenConsultaDTEMsgSrv: ConsultaDTEMessageService,
        @InjectRepository(DTE)
        private facturaElectronicaRepo: Repository<DTE>,
        @InjectRepository(EstadoDocumentoSifen)
        private estadoDocumentoSifenRepo: Repository<EstadoDocumentoSifen>,
        @InjectRepository(Lote)
        private loteRepo: Repository<Lote>,
        @InjectRepository(DetalleLote)
        private detalleLoteRepo: Repository<DetalleLote>,
        private datasource: DataSource
    ){}

    public async enviar(factElectronica: DTE, manager: EntityManager){
        if(!factElectronica){
            console.log(factElectronica.id, `No se encuentra la factura electrónica`);
            return;
        }
        if(!factElectronica.firmado){
            console.log(factElectronica.id, 'No se envia a SIFEN, documento sin firma');
            factElectronica.observacion = `${factElectronica.id} - No se envia a SIFEN, documento sin firma`;
            if(manager) await manager.save(factElectronica);
            return;
        }

        if(!this.sifenUtilSrv.certDataExists()){
            console.log(factElectronica.id, 'No se envia a SIFEN, no se encuentra el certificado digital');
            factElectronica.observacion = `${factElectronica.id} - No se envia a SIFEN, no se encuentra el certificado digital`;
            if(manager) await manager.save(factElectronica);
        }
        
        const response = await setApi.recibe(
            Number(`${factElectronica.id}${factElectronica.version}`), //Antes tenia idventa
            await this.dteXmlStorageSrv.leer(factElectronica),
            this.sifenUtilSrv.getAmbiente(), 
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword
        );
        const estado = this.sifenUtilSrv.getEstadoApiDE(response);

        if(estado == 'Rechazado') throw new HttpException({
            message: this.sifenUtilSrv.getResumenEstadoApiDE(response)
        }, HttpStatus.INTERNAL_SERVER_ERROR);

        factElectronica.fechaCambioEstado = new Date();
        factElectronica.observacion = this.sifenUtilSrv.getResumenEstadoApiDE(response);
        factElectronica.idestadoDocumentoSifen = EstadoDocumentoSifen.APROBADO;
        await manager.save(factElectronica);
    }

    public async enviarCancelacion(cancelacion: DTECancelacion, entityManager: EntityManager){
        const factElect = await this.facturaElectronicaRepo.findOneBy({ id: cancelacion.iddte });

        if(factElect.idestadoDocumentoSifen != EstadoDocumentoSifen.APROBADO && factElect.idestadoDocumentoSifen != EstadoDocumentoSifen.APROBADO_CON_OBS){
            const estadoDoc = await this.estadoDocumentoSifenRepo.findOneBy({ id: factElect.idestadoDocumentoSifen });
            cancelacion.observacion = `El estado de la factura electrónica es ${estadoDoc.id} - ${estadoDoc.descripcion}. No se envía a SIFEN`;
            await entityManager.save(cancelacion);
            return;
        }
        
        if(!this.sifenUtilSrv.certDataExists()){
            cancelacion.observacion = `No se encuentra el certificado digital. No se envía a SIFEN`;
            await entityManager.save(cancelacion);
            return;
        }
    
        cancelacion.fechaHoraEnvio = new Date();
        const response = await setApi.evento(
            Number(cancelacion.id),
            cancelacion.xml, 
            this.sifenUtilSrv.getAmbiente(),
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword
        );
        
        const estado = this.sifenUtilSrv.getEstadoApiEvento(response);
        if(estado == 'Rechazado') throw new HttpException({
            message: this.sifenUtilSrv.getResumenEstadoApiEvento(response)
        }, HttpStatus.INTERNAL_SERVER_ERROR);

        cancelacion.envioCorrecto = true;
        cancelacion.observacion = this.sifenUtilSrv.getResumenEstadoApiEvento(response);
        await entityManager.save(cancelacion);
    }

    /**
     * Envía a SIFEN el evento de inutilización (xml ya firmado en inutilizacion.xml).
     * No modifica ni guarda el registro: devuelve si fue aprobado y el resumen de la respuesta.
     * Lanza error si no se pudo comunicar con SIFEN o la respuesta no tiene el formato esperado.
     */
    public async enviarInutilizacion(inutilizacion: DTEInutilizacion): Promise<{ aprobado: boolean, resumen: string }>{
        const response = await setApi.evento(
            Number(inutilizacion.ideventoSifen),
            inutilizacion.xml,
            this.sifenUtilSrv.getAmbiente(),
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword
        );
        const estado = this.sifenUtilSrv.getEstadoApiEvento(response);
        return {
            aprobado: `${estado}`.startsWith('Aprobado'),
            resumen: this.sifenUtilSrv.getResumenEstadoApiEvento(response)
        };
    }

    public async enviarLote(id: number){
        console.log(`Envio de Lote ${id} a SIFEN`);
        
        const lote = await this.loteRepo.findOneByOrFail({ id });
        const detalles = await this.detalleLoteRepo.find({
            where: { idlote: id },
            relations: { dte: true }
        });

        if(detalles.length == 0)
            throw new HttpException({
                message: 'Lotes sin detalles, no se puede enviar' 
            }, HttpStatus.INTERNAL_SERVER_ERROR)

        if(detalles.some(dl => dl.dte == null))
            throw new HttpException({
                message: `No se pudo obtener factura electrónica de algun detalle del lote`
            }, HttpStatus.INTERNAL_SERVER_ERROR);

        const response = await setApi.recibeLote(
            lote.id,
            await Promise.all(detalles.map(dl => this.dteXmlStorageSrv.leer(dl.dte))),
            this.sifenUtilSrv.getAmbiente(),
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword
        );
        console.log(response);
        const oldLote = { ...lote };
        lote.fechaHoraEnvio = new Date();
        lote.enviado = true;
        lote.aceptado = this.sifenLoteMessageSrv.isLoteAceptadoEnvio(response);
        lote.nroLoteSifen = this.sifenLoteMessageSrv.getNroLoteSifenEnvio(response);
        lote.observacion = this.sifenLoteMessageSrv.getResumenEnvio(response);
        await this.datasource.transaction(async manager => {
            
            if(this.sifenLoteMessageSrv.isLoteAceptadoEnvio(response))
                for(let detalleLote of detalles){
                    const factura = detalleLote.dte;
                    const oldFactura = { ...factura };
                    factura.idestadoDocumentoSifen = EstadoDocumentoSifen.ENVIADO;
                    factura.fechaCambioEstado = new Date();
                    factura.observacion = `Enviado a SIFEN. Lote id: «${lote.id}», Nro. lote: «${lote.nroLoteSifen}»`;
                    await EventoAuditoriaUtil.registrar(manager, DTE.getEventoAuditoria(Usuario.ID_USUARIO_SISTEMA, 'M', oldFactura, factura))
                    await manager.save(factura);
                }
            await manager.save(lote);
            await EventoAuditoriaUtil.registrar(manager, Lote.getEventoAuditoria(Usuario.ID_USUARIO_SISTEMA, 'M', oldLote, lote));
        })
    }

    public async consultarLote(lote: Lote): Promise<ResultadoProcesamientoLoteType>{
        if(lote.nroLoteSifen == null){
            console.log(`id:${lote.id} - Sin Nro. de lote de SIFEN, no se consulta`);
            return;
        }
        if(Number.isNaN(Number(lote.nroLoteSifen))){
            console.log(`id:${lote.id} - Nro. de lote no es un valor numérico, no se consulta`);
            return;
        }
        const response = await setApi.consultaLote(
            lote.id,
            //@ts-ignore
            lote.nroLoteSifen,
            this.sifenUtilSrv.getAmbiente(),
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword
        );
        console.log("Respuesta de consulta de lote SIFEN");
        console.log(response);
        console.log(response['ns2:rResEnviConsLoteDe']['ns2:gResProcLote']);
        return this.sifenLoteMessageSrv.buildResultadoProcesamientoLote(response);
    }

    public async consultarRuc(ci: string): Promise<string | null> {
        if(!this.sifenUtilSrv.certDataExists()){
            console.log('No existen datos de firma digital, no se puede consultar RUC');
            return;
        }
        
        return await setApi.consultaRUC(
            new Date().getTime(),
            ci,
            this.sifenUtilSrv.getAmbiente(),
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword
        );
    }

    public async consultarDTE(factura: DTE): Promise<ConsultaDTEResponse> {
        const response = await setApi.consulta(
            new Date().getTime(),
            factura.cdc,
            this.sifenUtilSrv.getAmbiente(),
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword
        );
        //console.log(response);
        return this.sifenConsultaDTEMsgSrv.buildRespuesta(response);
    }

}