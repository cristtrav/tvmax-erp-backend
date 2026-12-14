import { AllowedIn } from '@auth/decorators/allowed-in.decorator';
import { AllowedInGuard } from '@auth/guards/allowed-in.guard';
import { LoginGuard } from '@auth/guards/login.guard';
import { Permissions } from '@auth/permission.list';
import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';
import { JwtUtilsService } from '@globalutil/services/jwt-utils.service';
import { Body, Controller, Get, Header, Headers, Param, ParseIntPipe, Post, Put, UseFilters, UseGuards } from '@nestjs/common';
import { GestionInutilizacionService, ResultadoComunicacion } from '../services/gestion-inutilizacion.service';

@Controller('inutilizaciones')
@UseFilters(HttpExceptionFilter)
@UseGuards(LoginGuard, AllowedInGuard)
export class GestionInutilizacionController {

    constructor(
        private jwtUtilSrv: JwtUtilsService,
        private gestionSrv: GestionInutilizacionService
    ){}

    @Get(':id/xml')
    @AllowedIn(Permissions.INUTILIZACIONES.ACCESOMODULO)
    @Header('Content-Type', 'application/xml; charset=utf-8')
    getXml(@Param('id', ParseIntPipe) id: number): Promise<string>{
        return this.gestionSrv.getXml(id);
    }

    @Put(':id')
    @AllowedIn(Permissions.INUTILIZACIONES.COMUNICAR)
    editarMotivo(
        @Headers('authorization') auth: string,
        @Param('id', ParseIntPipe) id: number,
        @Body() body: { motivo: string }
    ): Promise<DTEInutilizacion>{
        return this.gestionSrv.editarMotivo(id, body?.motivo, this.jwtUtilSrv.extractJwtSub(auth));
    }

    @Post(':id/comunicar')
    @AllowedIn(Permissions.INUTILIZACIONES.COMUNICAR)
    comunicar(
        @Headers('authorization') auth: string,
        @Param('id', ParseIntPipe) id: number
    ): Promise<ResultadoComunicacion>{
        return this.gestionSrv.comunicar(id, this.jwtUtilSrv.extractJwtSub(auth));
    }

    @Post(':id/descartar')
    @AllowedIn(Permissions.INUTILIZACIONES.DESCARTAR)
    descartar(
        @Headers('authorization') auth: string,
        @Param('id', ParseIntPipe) id: number,
        @Body() body: { observacion: string }
    ): Promise<DTEInutilizacion>{
        return this.gestionSrv.descartar(id, body?.observacion, this.jwtUtilSrv.extractJwtSub(auth));
    }

}
