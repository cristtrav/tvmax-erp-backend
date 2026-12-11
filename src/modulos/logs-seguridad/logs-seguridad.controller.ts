import { Controller, Get, Query, UseFilters, UseGuards } from '@nestjs/common';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';
import { LoginGuard } from '@auth/guards/login.guard';
import { AllowedInGuard } from '@auth/guards/allowed-in.guard';
import { AllowedIn } from '@auth/decorators/allowed-in.decorator';
import { Permissions } from '@auth/permission.list';
import { EventoSeguridadView } from '@database/view/logs-seguridad/evento-seguridad.view';
import { LogsSeguridadService, ResumenEventosSeguridad } from './logs-seguridad.service';

@Controller('logs/seguridad')
@UseGuards(LoginGuard, AllowedInGuard)
@UseFilters(HttpExceptionFilter)
export class LogsSeguridadController {

    constructor(
        private logsSeguridadSrv: LogsSeguridadService
    ) { }

    @Get()
    @AllowedIn(Permissions.LOGSSEGURIDAD.CONSULTAR)
    findAll(@Query() queries: { [name: string]: any }): Promise<EventoSeguridadView[]> {
        return this.logsSeguridadSrv.findAll(queries);
    }

    @Get('total')
    @AllowedIn(Permissions.LOGSSEGURIDAD.CONSULTAR)
    count(@Query() queries: { [name: string]: any }): Promise<number> {
        return this.logsSeguridadSrv.count(queries);
    }

    @Get('resumen')
    @AllowedIn(Permissions.LOGSSEGURIDAD.CONSULTAR)
    resumen(@Query() queries: { [name: string]: any }): Promise<ResumenEventosSeguridad> {
        return this.logsSeguridadSrv.resumen(queries);
    }
}
