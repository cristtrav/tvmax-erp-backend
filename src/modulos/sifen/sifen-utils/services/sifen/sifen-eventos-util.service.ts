import { DTE } from '@database/entity/facturacion/dte.entity';
import { TalonarioView } from '@database/view/facturacion/talonario.view';
import { VentaView } from '@database/view/venta.view';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SifenUtilService } from './sifen-util.service';
import xmlgen from 'facturacionelectronicapy-xmlgen';
import xmlsign from 'facturacionelectronicapy-xmlsign';
import { DteUtilsService } from '../dte/dte-utils.service';
import { NotaCredito } from '@database/entity/facturacion/nota-credito.entity';
import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { TipoDocumentoType } from '@database/types/facturacion/tipo-documento.type';
import { DETipoDocumentoType } from '../../types/dte/de-tipo-documento.type';

const TIPO_DOCUMENTO_SIFEN: Record<TipoDocumentoType, DETipoDocumentoType> = {
    FAC: 1,
    NCR: 5,
    NDE: 6
};

@Injectable()
export class SifenEventosUtilService {

    constructor(
        private dteUtilsSrv: DteUtilsService,
        private sifenUtilSrv: SifenUtilService,
        @InjectRepository(VentaView)
        private ventaViewRepo: Repository<VentaView>,
        @InjectRepository(TalonarioView)
        private talonarioViewRepo: Repository<TalonarioView>,
        @InjectRepository(NotaCredito)
        private notaCreditoRepo: Repository<NotaCredito>
    ){}

    public async getCancelacionFactura(idevento: number, factura: DTE): Promise<string>{
        const data = {
            cdc: factura.cdc,
            motivo: 'Cancelación de CDC'
        }
        console.log("Anulacion DATA", data);
        const venta = await this.ventaViewRepo.findOneByOrFail({ iddte: factura.id, eliminado: false });
        const talonario = await this.talonarioViewRepo.findOneByOrFail({ id: venta.idtalonario });
        const documentoXML = await xmlgen.generateXMLEventoCancelacion(idevento, await this.dteUtilsSrv.getParams(talonario), data);
        return documentoXML;
    }

    public async getCancelacionNotaCredito(idevento: number, dte: DTE): Promise<string>{
        const data = {
            cdc: dte.cdc,
            motivo: 'Cancelación de CDC'
        }
        console.log("Anulacion DATA", data);
        const nota = await this.notaCreditoRepo.findOneByOrFail({ iddte: dte.id });
        const talonario = await this.talonarioViewRepo.findOneByOrFail({ id: nota.idtalonario });
        const documentoXML = await xmlgen.generateXMLEventoCancelacion(idevento, await this.dteUtilsSrv.getParams(talonario), data);
        return documentoXML;
    }

    public async getInutilizacion(idevento: number, inutilizacion: DTEInutilizacion): Promise<string>{
        const data = {
            timbrado: `${inutilizacion.nroTimbrado}`.padStart(8, '0'),
            establecimiento: `${inutilizacion.codEstablecimiento}`.padStart(3, '0'),
            punto: `${inutilizacion.codPuntoEmision}`.padStart(3, '0'),
            desde: inutilizacion.nroDesde,
            hasta: inutilizacion.nroHasta,
            tipoDocumento: TIPO_DOCUMENTO_SIFEN[inutilizacion.tipoDocumento],
            motivo: inutilizacion.motivo
        };
        const talonario = await this.talonarioViewRepo.findOneByOrFail({ id: inutilizacion.idtalonario });
        return await xmlgen.generateXMLEventoInutilizacion(idevento, await this.dteUtilsSrv.getParams(talonario), data);
    }

    public async getEventoFirmado(xml: string): Promise<string>{
        return await xmlsign.signXMLEvento(
            xml,
            this.sifenUtilSrv.getCertData().certFullPath,
            this.sifenUtilSrv.getCertData().certPassword,
            true
        );
    }

}
