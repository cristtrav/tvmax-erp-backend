import { Controller, Get, Param, UseFilters, UseGuards } from '@nestjs/common';
import { LoginGuard } from '@auth/guards/login.guard';
import { AllowedInGuard } from '@auth/guards/allowed-in.guard';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';
import { FindByNroTimbradoTimbradosService } from '../services/find-by-nro-timbrado-timbrados.service';
import { AllowedIn } from '@auth/decorators/allowed-in.decorator';
import { Permissions } from '@auth/permission.list';
import { TimbradoView } from '@database/view/facturacion/timbrado.view';

@Controller('timbrados')
@UseFilters(HttpExceptionFilter)
@UseGuards(LoginGuard, AllowedInGuard)
export class FindByNroTimbradoTimbradosController {

    constructor(
        private service: FindByNroTimbradoTimbradosService
    ){}

    @Get(':nrotimbrado')
    @AllowedIn(
        Permissions.TIMBRADOS.CONSULTAR,
        // Lo usan también las pantallas de talonarios (detalle y formulario)
        Permissions.TALONARIOS.CONSULTAR,
        Permissions.TALONARIOS.ACCESOFORMULARIO
    )
    getByNroTimbrado(
        @Param('nrotimbrado') nrotimbrado: number
    ): Promise<TimbradoView>{
        return this.service.findByNroTimbrado(nrotimbrado);
    }

}
