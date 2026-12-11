import { Controller, Get, Query, UseFilters, UseGuards } from '@nestjs/common';
import { LoginGuard } from '@auth/guards/login.guard';
import { AllowedInGuard } from '@auth/guards/allowed-in.guard';
import { AllowedIn } from '@auth/decorators/allowed-in.decorator';
import { Permissions } from '@auth/permission.list';
import { CountNotasCreditoService } from '../services/count-notas-credito.service';
import { QueriesType } from '../types/queries-type';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';

@Controller('notascredito')
@UseFilters(HttpExceptionFilter)
@UseGuards(LoginGuard, AllowedInGuard)
export class CountNotasCreditoController {

    constructor(
        private countService: CountNotasCreditoService
    ){}

    @Get('total')
    @AllowedIn(Permissions.NOTASCREDITO.CONSULTAR)
    count(@Query() queries: QueriesType): Promise<number>{
        return this.countService.count(queries);
    }

}
