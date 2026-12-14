import { AllowedIn } from '@auth/decorators/allowed-in.decorator';
import { AllowedInGuard } from '@auth/guards/allowed-in.guard';
import { LoginGuard } from '@auth/guards/login.guard';
import { Permissions } from '@auth/permission.list';
import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';
import { Controller, Get, Param, ParseIntPipe, Query, UseFilters, UseGuards } from '@nestjs/common';
import { FindAllInutilizacionesService, ResumenTalonarioInutilizacion } from '../services/find-all-inutilizaciones.service';
import { QueriesType } from '../types/queries-type';

@Controller('inutilizaciones')
@UseFilters(HttpExceptionFilter)
@UseGuards(LoginGuard, AllowedInGuard)
export class FindAllInutilizacionesController {

    constructor(
        private findAllSrv: FindAllInutilizacionesService
    ){}

    @Get()
    @AllowedIn(Permissions.INUTILIZACIONES.ACCESOMODULO)
    findAll(@Query() queries: QueriesType): Promise<DTEInutilizacion[]>{
        return this.findAllSrv.findAll(queries);
    }

    // Debe declararse antes de ':id'
    @Get('total')
    @AllowedIn(Permissions.INUTILIZACIONES.ACCESOMODULO)
    count(@Query() queries: QueriesType): Promise<number>{
        return this.findAllSrv.count(queries);
    }

    // Debe declararse antes de ':id'
    @Get('talonarios')
    @AllowedIn(Permissions.INUTILIZACIONES.ACCESOMODULO)
    resumenPorTalonario(): Promise<ResumenTalonarioInutilizacion[]>{
        return this.findAllSrv.resumenPorTalonario();
    }

    @Get(':id')
    @AllowedIn(Permissions.INUTILIZACIONES.ACCESOMODULO)
    findOne(@Param('id', ParseIntPipe) id: number): Promise<DTEInutilizacion>{
        return this.findAllSrv.findOne(id);
    }

}
